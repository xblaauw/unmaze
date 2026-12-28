// Serves an unmaze folder on localhost and writes down what the user does.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { readFileSync, appendFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readUnmaze } from './parse.mjs';
import { analyseAll } from './analyse.mjs';
import { changed, firstMap, overview, page } from './render.mjs';
import { appOf, walksIn } from './place.mjs';
import { between, markWalk } from './versions.mjs';

const UI = fileURLToPath(new URL('../ui/', import.meta.url));
const MAX_BODY = 64 * 1024;
const TYPES = new Set(['visit', 'follow', 'note', 'walk-start', 'walk-end', 'prefer', 'hand-back', 'overview', 'look', 'judge']);
const FIELDS = ['map', 'page', 'from', 'to', 'via', 'kind', 'text', 'walk', 'goal', 'journey', 'outcome', 'approved', 'back', 'as', 'tab', 'what', 'change', 'verdict', 'version'];

export function startServer(dir, { port = 4747, tries = 20, onHandBack } = {}) {
  const session = new Date().toISOString().replace(/[:.]/g, '-');
  const folder = join(walksIn(dir), session);
  const file = join(folder, 'events.jsonl');
  const record = (event) => {
    if (!existsSync(folder)) {
      // Keep what was walked with the walk: the maps will change, and the clicks mean nothing without them.
      mkdirSync(folder, { recursive: true });
      markWalk(dir, folder);
    }
    appendFileSync(file, JSON.stringify({ t: new Date().toISOString(), ...event }) + '\n');
  };

  const server = createServer((req, res) => {
    const send = (status, body, type = 'text/html') => {
      res.writeHead(status, {
        'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store',
        'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY',
      });
      res.end(body);
    };
    try {
      const own = server.address().port;
      const hosts = [`localhost:${own}`, `127.0.0.1:${own}`];
      // Other websites must not read the map or post into the journal.
      if (!hosts.includes(req.headers.host)) return send(403, 'Wrong host', 'text/plain');
      const { pathname, searchParams } = new URL(req.url, `http://${req.headers.host}`);

      if (req.method === 'POST' && pathname === '/_unmaze/event') {
        if (!hosts.some((h) => req.headers.origin === `http://${h}`)) return send(403, 'Wrong origin', 'text/plain');
        let body = '';
        req.setEncoding('utf8');
        req.on('data', (d) => { if (body.length <= MAX_BODY) body += d; });
        req.on('end', () => {
          if (body.length > MAX_BODY) return send(413, 'Too large', 'text/plain');
          let e;
          try { e = JSON.parse(body); } catch { return send(400, 'Not JSON', 'text/plain'); }
          if (!TYPES.has(e?.type)) return send(400, 'Unknown event', 'text/plain');
          const event = { type: e.type };
          for (const f of FIELDS) if (['string', 'number', 'boolean'].includes(typeof e[f])) event[f] = e[f];
          try { record(event); } catch (err) { return send(500, err.message, 'text/plain'); }
          if (event.type === 'hand-back') res.on('finish', () => setTimeout(() => onHandBack?.(file), 100));
          return send(200, '{"ok":true}', 'application/json');
        });
        return;
      }
      if (req.method !== 'GET') return send(405, 'Not allowed', 'text/plain');
      if (pathname === '/_unmaze/unmaze.css') return send(200, readFileSync(join(UI, 'unmaze.css'), 'utf8'), 'text/css');
      if (pathname === '/_unmaze/unmaze.js') return send(200, readFileSync(join(UI, 'unmaze.js'), 'utf8'), 'text/javascript');
      if (pathname === '/_unmaze/alive') return send(200, JSON.stringify({ session, dir }), 'application/json');

      const unmaze = readUnmaze(dir); // read every time, so edits show on reload
      if (pathname === '/') {
        const since = (name) => { try { return between(dir, name, null, null, session); } catch { return null; } }; // the overview does without
        const shown = unmaze.maps.find((x) => x.name === searchParams.get('map')) ?? firstMap(unmaze);
        return send(200, overview(unmaze, analyseAll(unmaze), searchParams.get('map'), undefined, shown && since(shown.name)));
      }
      if (pathname === '/compare') {
        const map = unmaze.maps.find((x) => x.name === searchParams.get('map')) ?? firstMap(unmaze);
        const v = map && between(dir, map.name, searchParams.get('from'), searchParams.get('to'), session);
        if (v?.list.length) return send(200, changed(map.name, v));
        return send(404, '<!doctype html><title>Nothing to compare</title><p>No version has been kept yet. <a href="/">Overview</a></p>');
      }
      // Only names found on disk are served, so a path cannot leave the folder.
      const m = pathname.match(/^\/m\/([^/]+)\/([^/]+)$/);
      const map = m && unmaze.maps.find((x) => x.name === decodeURIComponent(m[1]));
      const p = map && map.pages.find((x) => x.id === decodeURIComponent(m[2]));
      if (p) return send(200, page(unmaze, map, p, readFileSync(join(dir, 'maps', map.name, p.id), 'utf8')));
      return send(404, '<!doctype html><title>Not in this map</title><p>This page is not in the map. <a href="/">Overview</a></p>');
    } catch (err) {
      if (!res.headersSent) send(500, `Unmaze could not do this: ${err.message}`, 'text/plain');
    }
  });

  return new Promise((resolve, reject) => {
    let at = port;
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && port !== 0 && at < port + tries) server.listen(++at, '127.0.0.1');
      else reject(err);
    });
    server.on('listening', () => { try { writeFileSync(runningFile(dir), JSON.stringify({ port: server.address().port, session }), { mode: 0o600 }); } catch { /* then only its port tells */ } });
    server.on('listening', () => resolve({ server, file, hasEvents: () => existsSync(file), url: `http://localhost:${server.address().port}/` }));
    server.listen(at, '127.0.0.1');
  });
}

const runningFile = (dir) => join(tmpdir(), `unmaze-walk-${createHash('sha256').update(dir).digest('hex').slice(0, 16)}.json`);

/** Is somebody walking this folder now? Asks the walk that was started last, and whatever answers on the ports that walks take. */
export async function walkRunning(dir, port = 4747, tries = 20) {
  const ask = async (at) => { try { const r = await fetch(`http://127.0.0.1:${at}/_unmaze/alive`, { signal: AbortSignal.timeout(500) }); const x = await r.json(); return typeof x?.session === 'string' ? x : null; } catch { return null; } };
  let last = null;
  try { last = JSON.parse(readFileSync(runningFile(dir), 'utf8')); } catch { /* none was started here */ }
  if (Number.isInteger(last?.port) && (await ask(last.port))?.session === last.session) return `a walk of this folder is running on port ${last.port}`;
  const found = await Promise.all(Array.from({ length: tries }, async (_, i) => [port + i, await ask(port + i)]));
  // An older Unmaze does not say which folder it serves, so it could be this one. But not in the layout with versions, which it does not know.
  const hit = found.find(([, x]) => x && (x.dir === dir || (x.dir == null && !appOf(dir))));
  return hit ? `a walk is running on port ${hit[0]}${hit[1].dir ? '' : ', and it does not say of which folder'}` : null;
}
