// The graphs of a version as pictures, in images/ beside it. They are drawn from the dashboard by the browser that is there: it opens a page of
// this computer, which draws them and posts them back. That works the same in every browser and needs nothing to install.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { analyseAll } from './analyse.mjs';
import { readUnmaze } from './parse.mjs';
import { dashboard, firstMap } from './render.mjs';
import { graphsOf } from './views.mjs';

const LARGEST = 20e6;
export const FOLDER = 'images';
/** What belongs in that folder. */
export const IMAGE = /^images\/[^/]+\.png$/;

/** The width and height of a PNG, or null when it is something else. */
export function sizeOf(png) {
  if (png.length < 45 || png.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n' || png.toString('latin1', 12, 16) !== 'IHDR' || png.toString('latin1', png.length - 8, png.length - 4) !== 'IEND') return null;
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  return width && height && width <= 20000 && height <= 20000 ? { width, height } : null;
}

/** Which pictures there are of a folder with a brief and maps: [{ map, id, file }]. The map that comes first has plain names. */
export function picturesOf(unmaze) {
  const first = firstMap(unmaze);
  return [first, ...unmaze.maps.filter((m) => m !== first)].filter(Boolean).flatMap((m) => graphsOf(unmaze.brief).map((id) => ({ map: m.name, id, file: `${m === first ? '' : `${m.name}-`}${id}.png` })));
}

/** The pictures that a version has, as [path, bytes] pairs, and the names of those that it could have and does not. `v` is the folder around unmaze/. */
export function imagesIn(v, unmaze) {
  const at = join(v, FOLDER), has = existsSync(at) ? readdirSync(at).filter((f) => IMAGE.test(`${FOLDER}/${f}`)).sort() : [];
  return { files: has.map((f) => [`${FOLDER}/${f}`, readFileSync(join(at, f))]), missing: picturesOf(unmaze).map((x) => x.file).filter((f) => !has.includes(f)) };
}

/** Waits for a browser that draws them, and gives back [file, bytes] pairs. Fails with what to tell when none does. `onReady` gets the address, and a way to say that there is no browser. */
export function drawn(unmaze, { by = '', onReady, wait = 60000, busy = 60000 } = {}) {
  const wanted = picturesOf(unmaze), maps = [...new Set(wanted.map((x) => x.map))], results = analyseAll(unmaze);
  // The address can be opened twice, by the command and by hand, or be loaded again. Every tab has its own pictures, and the first that is ready wins.
  const key = randomBytes(18).toString('base64url'), tabs = [];
  const page = (tab, i) => dashboard(unmaze, results, maps[i], {
    site: { shared: false, by, map: () => '#' },
    draw: { next: i + 1 < maps.length ? `./${i + 1}` : null, files: Object.fromEntries(wanted.filter((x) => x.map === maps[i]).map((x) => [x.id, encodeURIComponent(x.file)])) },
  });
  return new Promise((resolve, reject) => {
    let timer, open = 0, failed = null;
    const server = createServer((req, res) => {
      const send = (status, body, type = 'text/plain', more = {}) => { res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', ...more }); res.end(body); };
      const own = server.address().port, hosts = [`localhost:${own}`, `127.0.0.1:${own}`];
      // Other websites must not read the map or send pictures, and nobody else on this computer knows the key.
      if (!hosts.includes(req.headers.host)) return send(403, 'Wrong host');
      const [, given, tab, what, more] = req.url.split('/');
      if (given !== key) return send(404, 'Not here');
      const later = (ms, why) => { clearTimeout(timer); timer = setTimeout(() => end(new Error(failed ?? why)), ms); };
      if (req.method === 'GET' && tab === '') { open++; return send(302, '', 'text/plain', { location: `/${key}/${tabs.push(new Map())}/0` }); }
      const got = /^\d+$/.test(tab) && tabs[tab - 1];
      if (!got || !what || more != null) return send(404, 'Not here');
      if (req.method === 'GET') {
        if (!/^\d+$/.test(what) || !maps[what]) return send(404, 'Not here');
        later(busy, 'the browser opened the page, but did not finish the pictures in time');
        return send(200, page(tab, Number(what)), 'text/html');
      }
      if (req.method !== 'POST') return send(405, 'Not allowed');
      if (!hosts.some((h) => req.headers.origin === `http://${h}`)) return send(403, 'Wrong origin');
      const parts = [];
      let length = 0;
      req.on('data', (d) => { length += d.length; if (length <= LARGEST) parts.push(d); });
      req.on('end', () => {
        if (length > LARGEST) return send(413, 'Too large');
        const body = Buffer.concat(parts);
        later(busy, 'the browser stopped halfway through the pictures');
        if (what === 'failed') {
          failed = body.toString('utf8').replace(/[\p{C}\s]+/gu, ' ').slice(0, 300);
          if (!--open) res.on('finish', () => end(new Error(failed))); // another tab can still make it
          return send(200, 'ok');
        }
        if (what === 'done') {
          if (got.size < wanted.length) return send(400, 'Not everything came in');
          res.on('finish', () => end(null, wanted.map(({ file }) => [file, got.get(file)])));
          return send(200, 'ok');
        }
        const file = wanted.find((x) => encodeURIComponent(x.file) === what)?.file;
        if (!file) return send(400, 'Not expected');
        if (!sizeOf(body)) return send(415, 'Not a PNG');
        got.set(file, body);
        return send(200, 'ok');
      });
    });
    const end = (err, result) => { clearTimeout(timer); server.close(); server.closeIdleConnections?.(); setTimeout(() => server.closeAllConnections?.(), 500).unref(); if (err) reject(err); else resolve(result); };
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      timer = setTimeout(() => end(new Error(`no browser opened the page within ${Math.round(wait / 1000)} seconds`)), wait);
      onReady?.(`http://localhost:${server.address().port}/${key}/`, (why) => { if (!open) end(new Error(why)); });
    });
  });
}

/** Makes the pictures of a version that are not there yet. A version never changes, so what is there stays. Gives the files that were added. `dir` holds its brief and maps. */
export async function makeImages(dir, options) {
  const unmaze = readUnmaze(dir), at = join(dirname(dir), FOLDER), { missing } = imagesIn(dirname(dir), unmaze);
  if (!missing.length) return [];
  const made = (await drawn(unmaze, options)).filter(([f]) => missing.includes(f));
  mkdirSync(at, { recursive: true });
  for (const [f, png] of made) writeFileSync(join(at, f), png, { flag: 'wx' });
  return made.map(([f, png]) => ({ file: join(at, f), bytes: png.length, ...sizeOf(png) }));
}
