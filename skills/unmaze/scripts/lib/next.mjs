// Works out from the folder which step comes next, so that nobody has to remember.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { STEPS, analyseMap, goalsOf } from './analyse.mjs';
import { readUnmaze } from './parse.mjs';
import { asWalked } from './place.mjs';
import { readQuizzes } from './quiz.mjs';
import { versionOf } from './rehearse.mjs';
import { readEvents, sessionFiles } from './report.mjs';

const FILES = { 1: '1-pour-out.md', 2: '2-ground-up.md', 3: '3-brief.md', 4: '4-map.md', 5: '5-improve.md', 6: '6-walk.md', 7: '7-align.md', 8: '8-hand-over.md' };
const step = (n, why) => ({ step: n, file: `steps/${FILES[n]}`, why });

export function nextStep(dir) {
  if (!existsSync(dir)) return step(1, 'there is no unmaze folder yet');
  const { brief, maps } = readUnmaze(dir);
  if (!existsSync(join(dir, 'idea.md')) && !brief?.settled.length && !maps.length) return step(1, 'the idea has not been told yet');
  const open = STEPS.filter((s) => !brief?.settled.includes(s));
  if (open.length) return step(2, `next to settle with the user: ${open[0]}${open.length > 1 ? `, and after that ${open.slice(1).join(', ')}` : ''}`);
  if (!brief.settled.includes('brief') && !maps.length) return step(3, 'the user has not agreed to the brief yet');
  if (brief.accepted) return step(8, `the map "${brief.accepted}" is approved`);
  if (!maps.length) return step(4, 'there is no map yet');

  // What the user last handed back, and whether the map is still as they saw it.
  const file = sessionFiles(dir).pop();
  const end = file && readEvents(file).filter((e) => e.type === 'hand-back').pop();
  const walked = end && asWalked(dirname(file)), then = walked ? readUnmaze(walked) : null;
  const seen = then?.maps.find((m) => m.name === end.map);
  const same = seen && maps.find((m) => versionOf(m, brief) === versionOf(seen, then.brief));
  if (same && !end.approved) return step(7, `the user handed "${same.name}" back, and it has not changed since`);
  if (same) {
    const left = brief.goals.filter((g) => !goalsOf(same, brief).includes(g)).map((g) => g.id);
    return left.length ? step(4, `"${same.name}" is approved as a part. Next part: ${left.join(', ')}`) : step(7, `"${same.name}" is approved. Finish the gate of this step`);
  }

  const broken = maps.filter((m) => m.name !== 'current' && analyseMap(m, brief).findings.some((f) => f.level === 'error'));
  if (broken.length) return step(4, `check still finds errors in ${broken.map((m) => `"${m.name}"`).join(', ')}`);
  const tried = new Set(readQuizzes(dir).filter((q) => q.answers.length).map((q) => q.version));
  if (!maps.some((m) => tried.has(versionOf(m, brief)))) return step(5, 'nobody new has tried the map as it is now');
  return step(6, 'the map has been tried by agents, and the user has not walked it like this yet');
}
