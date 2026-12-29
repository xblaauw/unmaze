// Reads what was written down of a session. What it tells is in telling.mjs.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readJson, walksIn } from './place.mjs';
import { tell, timeline, walksOf } from './telling.mjs';

export { timeline, walksOf };

export function sessionFiles(dir) {
  const base = walksIn(dir);
  if (!existsSync(base)) return [];
  return readdirSync(base).sort().map((f) => (f.endsWith('.jsonl') ? join(base, f) : join(base, f, 'events.jsonl'))).filter((f) => existsSync(f));
}

export function readEvents(file) {
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)].filter((e) => e && typeof e === 'object'); } catch { return []; } // a crash can cut the last line short
  });
}

/** What a session tells, for the agent. The page shows the same text while it happens. */
export function report(unmaze, file, open) {
  const { author } = readJson(join(dirname(file), 'walk.json'));
  return tell(unmaze, readEvents(file), { by: author, raw: file, open });
}
