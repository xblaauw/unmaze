// Something to send in a chat: pictures, a PDF, one html file and a message, as loose files in a folder. For somebody on a phone, without Unmaze.
// The pictures are drawn by the browser that is there: it opens a page of this computer, which draws them and posts them back. That works the same
// in every browser and needs nothing to install. Where no browser comes, the rest is made without them.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { readUnmaze } from './parse.mjs';
import { writePdf, sizeOf } from './pdf.mjs';
import { phonePage } from './phone.mjs';
import { appName } from './place.mjs';
import { firstMap } from './render.mjs';
import { nonce, policy } from './safe.mjs';
import { fill, speak } from './speak.mjs';
import { storyOf } from './story.mjs';
import { esc } from './views.mjs';

const MOST = { picture: 10, page: 400 }, LARGEST = 8e6, ALTOGETHER = 4e8;

/** Waits for a browser that draws the story, and gives back { pictures, pages } as JPEGs. Fails with what to tell when none does. */
export function drawn(story, { onReady, wait = 60000, busy = 60000 } = {}) {
  // The address can be opened twice, by the command and by hand, or be loaded again. Every tab has its own pictures, and the first that is ready wins.
  const key = randomBytes(18).toString('base64url'), tabs = [];
  const html = (tab) => `<!doctype html><html lang="${esc(story.lang)}"><head><meta charset="utf-8">${policy}<meta name="viewport" content="width=device-width"><title>${esc(story.app)}</title><link rel="icon" href="data:,"></head><body><h1>${esc(story.app)}</h1><p>${esc(story.say.making)}</p><progress value="0"></progress><script nonce="${nonce}">window.UNMAZE=${JSON.stringify({ story, tab }).replace(/</g, '\\u003c')}</script><script type="module" src="media.mjs" nonce="${nonce}"></script></body></html>`;
  return new Promise((resolve, reject) => {
    let timer, size = 0, open = 0, failed = null;
    const server = createServer((req, res) => {
      const send = (status, body, type = 'text/plain') => { res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' }); res.end(body); };
      const own = server.address().port, hosts = [`localhost:${own}`, `127.0.0.1:${own}`];
      // Other websites must not read the map or send pictures, and nobody else on this computer knows the key.
      if (!hosts.includes(req.headers.host)) return send(403, 'Wrong host');
      const [, given, ...path] = req.url.split('/');
      if (given !== key) return send(404, 'Not here');
      const later = (ms, why) => { clearTimeout(timer); timer = setTimeout(() => end(new Error(failed ?? why)), ms); };
      if (req.method === 'GET' && path.length === 1) {
        if (path[0] === '') { later(busy, 'the browser opened the page, but did not finish the pictures in time'); open++; return send(200, html(tabs.push({ picture: new Map(), page: new Map() })), 'text/html'); }
        if (path[0] === 'media.mjs') return send(200, readFileSync(new URL('../ui/media.mjs', import.meta.url), 'utf8'), 'text/javascript');
        return send(404, 'Not here');
      }
      if (req.method !== 'POST') return send(405, 'Not allowed');
      if (!hosts.some((h) => req.headers.origin === `http://${h}`)) return send(403, 'Wrong origin');
      const [tab, what, number, more] = path, got = /^\d+$/.test(tab) && tabs[tab - 1];
      if (!got || more != null) return send(404, 'Not here');
      const parts = [];
      let length = 0;
      req.on('data', (d) => { length += d.length; if (length <= LARGEST) parts.push(d); });
      req.on('end', () => {
        const body = Buffer.concat(parts);
        if (length > LARGEST || (size += length) > ALTOGETHER) return send(413, 'Too large');
        later(busy, 'the browser stopped halfway through the pictures');
        if (what === 'failed') {
          failed = body.toString('utf8').replace(/[\p{C}\s]+/gu, ' ').slice(0, 300);
          if (!--open) res.on('finish', () => end(new Error(failed))); // another tab can still make it
          return send(200, 'ok');
        }
        if (what === 'done') {
          const whole = ['picture', 'page'].every((k) => got[k].size && [...got[k].keys()].every((n) => n <= got[k].size));
          if (!whole) return send(400, 'Not everything came in');
          const list = (k) => [...got[k]].sort(([m], [n]) => m - n).map(([, x]) => x);
          res.on('finish', () => end(null, { pictures: list('picture'), pages: list('page') }));
          return send(200, 'ok');
        }
        const n = Number(number);
        if (!Object.hasOwn(MOST, what) || !Number.isInteger(n) || n < 1 || n > MOST[what] || got[what].has(n)) return send(400, 'Not expected');
        if (!sizeOf(body)) return send(415, 'Not a JPEG');
        got[what].set(n, body);
        return send(200, 'ok');
      });
    });
    const end = (err, result) => { clearTimeout(timer); server.close(); server.closeIdleConnections?.(); setTimeout(() => server.closeAllConnections?.(), 500).unref(); if (err) reject(err); else resolve(result); };
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      timer = setTimeout(() => end(new Error(`no browser opened the page within ${Math.round(wait / 1000)} seconds`)), wait);
      onReady?.(`http://localhost:${server.address().port}/${key}/`);
    });
  });
}

/** Nothing is ever written over: a name that is taken gets a number. */
export function freeFolder(wanted) {
  for (let n = 1; ; n++) { const at = n === 1 ? wanted : `${wanted}-${n}`; if (!existsSync(at)) return at; }
}

function messageOf(story, html, withPictures) {
  const { say } = story, sentences = story.purpose.split(/(?<=[.!?])\s+/);
  while (sentences.length > 1 && sentences.join(' ').length > 400) sentences.pop(); // under an album there is room for about a thousand characters
  const purpose = sentences.join(' '), short = purpose.length > 400 ? `${purpose.slice(0, 400).replace(/\s+\S*$/, '')}…` : purpose;
  return `${[story.app, short, say.message, [withPictures && say.pictures, fill(say.click, { x: html })].filter(Boolean).join(' '), say.think].filter(Boolean).join('\n\n')}\n`;
}

function dateIn(lang, date) { try { return date.toLocaleDateString(lang, { dateStyle: 'long' }); } catch { return date.toISOString().slice(0, 10); } }

/** Makes the folder. `dir` holds the brief and the maps. `open` gets the address that a browser has to open. */
export async function makeMedia(dir, to, { version = null, author = '', kept = null, open, wait } = {}) {
  const unmaze = readUnmaze(dir), { brief } = unmaze, map = firstMap(unmaze);
  if (!brief) throw new Error('there is no brief yet, so there is nothing to share');
  if (!map?.pages.length) throw new Error('there is no map yet, and this shows how people get through the app');
  const date = dateIn(brief.lang, new Date(kept ?? Date.now())), story = storyOf(unmaze, { version, author, date });
  const folder = freeFolder(to), name = appName(brief.name), files = [], html = `${name}.html`;
  mkdirSync(folder, { recursive: true });
  const write = (file, content) => { writeFileSync(join(folder, file), content, { flag: 'wx' }); files.push([file, Buffer.byteLength(content)]); };
  write(html, phonePage(unmaze, map, story));
  let problem = null, sheets = 0, pictures = 0;
  try {
    const made = await drawn(story, { onReady: open, ...(wait && { wait }) });
    made.pictures.forEach((x, i) => write(`${name}-${String(i + 1).padStart(2, '0')}.jpg`, x));
    write(`${name}.pdf`, writePdf(made.pages, { title: story.app, lang: story.lang }));
    [sheets, pictures] = [made.pages.length, made.pictures.length];
  } catch (err) { problem = err.message; }
  const message = messageOf(story, html, !problem);
  write('message.txt', message);
  return { folder, files, message, story, problem, sheets, pictures, spoken: speak(brief.lang) !== speak('en') || /^en\b/i.test(brief.lang), others: unmaze.maps.filter((x) => x !== map).map((x) => x.name) };
}
