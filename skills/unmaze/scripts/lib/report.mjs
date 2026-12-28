// Turns the event journal of an exploring session into something an agent can act on.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { actionsOf, goalsOf } from './analyse.mjs';
import { follow, isFormal } from './goals.mjs';
import { readJson, walksIn } from './place.mjs';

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

export function walksOf(events) {
  const walks = new Map();
  for (const e of events) {
    if (e.type === 'walk-start') walks.set(e.walk, { map: e.map, goal: e.goal, journey: e.journey, as: e.as, path: [], clicks: [], outcome: 'left unfinished' });
    const w = walks.get(e.walk);
    if (!w) continue;
    if (e.type === 'visit') {
      if (w.path[w.path.length - 1] !== e.page) w.path.push(e.page);
      if (e.via) w.clicks.push({ from: e.from, to: e.page, label: e.via });
    }
    if (e.type === 'walk-end') { w.outcome = { done: 'said done', 'gave-up': 'gave up', looked: 'was only looking around' }[e.outcome] ?? w.outcome; }
  }
  return [...walks.values()];
}

const clicks = (n) => `${n} ${n === 1 ? 'click' : 'clicks'}`;

/** Everything that happened, in order, with how long each thing took. */
export function timeline(unmaze, events) {
  const maps = new Map(unmaze.maps.map((m) => [m.name, m]));
  const name = (e) => `${maps.get(e.map)?.pages.find((p) => p.id === e.page)?.title ?? e.page} (${e.map})`;
  const tabs = [...new Set(events.map((e) => e.tab).filter(Boolean))];
  let last = events[0]?.t;
  return events.map((e) => {
    const waited = Math.round((Date.parse(e.t) - Date.parse(last)) / 1000);
    last = e.t;
    const what = {
      visit: () => (e.via ? `clicked "${e.via}", to ${name(e)}` : e.back ? `went back to ${name(e)}` : `opened ${name(e)}`),
      follow: () => `clicked "${e.via}" on ${name(e)}, which leads nowhere in the map`,
      note: () => `${e.kind === 'missing' ? 'expected something' : 'wrote a note'} on ${name(e)}: ${e.text}`,
      'walk-start': () => `started ${e.goal} in ${e.map}`,
      'walk-end': () => `ended ${e.goal}: ${e.outcome}`,
      overview: () => `looked at the overview of ${e.map}`,
      look: () => `${e.what} (${e.map})`,
      judge: () => `said ${e.verdict || 'nothing yet'} to the change "${e.change}"${e.text ? `: ${e.text}` : ''}`,
      prefer: () => `prefers ${e.map}`,
      'hand-back': () => (e.approved ? `approved ${e.map}` : 'handed back'),
    }[e.type]?.() ?? e.type;
    return `- ${e.t.slice(11, 19)} +${waited}s ${what}${tabs.indexOf(e.tab) > 0 ? ` [tab ${tabs.indexOf(e.tab) + 1}]` : ''}`;
  });
}

export function report(unmaze, file) {
  const events = readEvents(file);
  const out = [];
  const maps = new Map(unmaze.maps.map((m) => [m.name, m]));
  const name = (map, page) => maps.get(map)?.pages.find((p) => p.id === page)?.title ?? page;
  const arrow = (map, path) => path.map((p) => name(map, p)).join(' → ') || '(no pages)';
  const quote = (s) => String(s).split('\n').map((l) => `  > ${l}`).join('\n');
  const mins = events.length ? Math.round((Date.parse(events[events.length - 1].t) - Date.parse(events[0].t)) / 60000) : 0;

  const { author } = readJson(join(dirname(file), 'walk.json'));
  out.push(`# Unmaze session`, '', ...(typeof author === 'string' ? [`Walked by ${author}.`] : []), `${events.length} events over ${mins} min. Raw: ${file}`, '');

  const end = events.filter((e) => e.type === 'hand-back').pop();
  out.push('## Verdict', '');
  if (!end) out.push('Not handed back: the session stopped before the user finished. Do not treat any map as approved.');
  else if (end.approved) {
    const map = maps.get(end.map);
    const covered = map ? goalsOf(map, unmaze.brief) : [];
    const rest = (unmaze.brief?.goals ?? []).filter((g) => !covered.includes(g));
    out.push(map && rest.length
      ? `APPROVED as a part: map "${end.map}" is right for ${covered.map((g) => g.id).join(', ')}. Still to do: ${rest.map((g) => g.id).join(', ')}.`
      : `APPROVED map "${end.map}".`);
  }
  else out.push('Handed back for changes. No map is approved.');
  if (end?.text) out.push('', quote(end.text));
  const prefer = events.filter((e) => e.type === 'prefer').pop();
  if (prefer) out.push('', `Prefers map "${prefer.map}".`);

  const walks = walksOf(events);
  out.push('', '## Walks', '');
  if (!walks.length) out.push('None. The user did not try a goal.');
  for (const w of walks) {
    const map = maps.get(w.map);
    const intended = map?.journeys[w.journey]?.steps ?? [];
    const target = intended[intended.length - 1];
    const last = w.path[w.path.length - 1];
    const goal = unmaze.brief?.goals.find((g) => g.id === w.goal)?.text ?? w.goal;
    let result = w.outcome;
    const skipped = map ? actionsOf(map, intended).filter((a) => !w.clicks.some((c) => c.from === a.from && c.to === a.to && a.labels.includes(c.label))) : [];
    const reached = !skipped.length && w.path.lastIndexOf(target) > 0;
    const formal = map && unmaze.brief?.goals.find((g) => g.id === w.goal && isFormal(g));
    if (formal && w.path.length) {
      const got = follow(map, unmaze.brief, formal, w.as, w);
      if (got.reached) result += `, and did reach the goal, in ${clicks(got.clicks)}${got.missing.length ? `, but without having seen ${got.missing.join(', ')}` : ''}`;
      else result += ', but did not reach the goal';
    } else if (intended.length === 1) result += ' (it starts on its last page, so there was nothing to walk)';
    else if (w.outcome === 'said done' && reached && last !== target) result += `, having reached the goal at ${name(w.map, target)} and gone on to ${name(w.map, last)}`;
    else if (w.outcome === 'left unfinished' && reached) result += ', although they had reached the goal';
    else if (w.outcome === 'said done') {
      const problems = [];
      if (last !== target) problems.push(`ended on ${name(w.map, last)}, not on ${name(w.map, target)}`);
      if (skipped.length) problems.push(`never used ${skipped.map((a) => `"${a.labels.join('" or "')}" on ${name(w.map, a.from)}`).join(', ')}`);
      result += problems.length ? `, but ${problems.join(', and ')}` : ', and did reach the goal';
    }
    out.push(`- ${w.goal} "${goal}" in "${w.map}"${w.as ? ` as ${unmaze.brief?.users.find((u) => u.id === w.as)?.name ?? w.as}` : ''}: ${result}`);
    out.push(`  - intended (${clicks(Math.max(0, intended.length - 1))}): ${arrow(w.map, intended)}`);
    out.push(`  - walked (${clicks(Math.max(0, w.path.length - 1))}): ${arrow(w.map, w.path)}`);
    const split = w.path.findIndex((p, i) => p !== intended[i]);
    if (split > 0) out.push(`  - left the intended path at: ${name(w.map, w.path[split - 1])}`);
    const again = [...new Set(w.path.filter((p, i) => w.path.indexOf(p) !== i))];
    if (again.length) out.push(`  - came back to: ${again.map((p) => name(w.map, p)).join(', ')}`);
  }

  const notes = events.filter((e) => e.type === 'note');
  for (const [kind, title] of [['missing', 'Expected but not found'], ['note', 'Notes']]) {
    const some = notes.filter((n) => (n.kind ?? 'note') === kind);
    if (!some.length) continue;
    out.push('', `## ${title}`, '');
    for (const n of some) {
      out.push(`- ${n.map ? `"${n.map}"` : 'Overview'}${n.page ? `, ${name(n.map, n.page)} (${n.page})` : ''}${n.goal ? `, while trying ${n.goal}` : ''}`, quote(n.text));
    }
  }

  // The last answer counts: people change their mind while they go through the list.
  const judged = [...new Map(events.filter((e) => e.type === 'judge').map((e) => [`${e.map} ${e.version} ${e.change}`, e])).values()].filter((e) => e.verdict || e.text);
  if (judged.length) out.push('', '## What they said about the changes', '');
  for (const e of judged) out.push(`- ${{ yes: 'YES', no: 'NO' }[e.verdict] ?? 'No answer'}: ${e.change} ("${e.map}", ${e.version === 'now' ? 'not kept as a version yet' : `version ${e.version}`})`, ...(e.text ? [quote(e.text)] : []));

  const people = new Map((unmaze.brief?.users ?? []).map((u) => [u.id, u.name]));
  const untried = [...maps.values()].filter((m) => walks.some((w) => w.map === m.name)).flatMap((m) => m.journeys.flatMap((j) => {
    const own = walks.filter((w) => w.map === m.name && w.goal === j.goal);
    const goal = unmaze.brief?.goals.find((g) => g.id === j.goal);
    // Two journeys for one goal start alike, so go by what was walked and not by which button was used.
    const done = own.some((w) => w.path.join().includes(j.steps.join()));
    const missing = (j.users.length ? j.users : goal?.users ?? []).filter((u) => own.length && !own.some((w) => w.as === u)).map((u) => people.get(u) ?? u);
    return [...(done ? [] : [`${j.goal} "${j.title}": the intended path was not walked`]), ...(missing.length ? [`${j.goal} was not walked as ${missing.join(', ')}`] : [])];
  }));
  if (untried.length) out.push('', '## Not tried', '', ...[...new Set(untried)].map((u) => `- ${u}`));

  const seen = new Set(events.filter((e) => e.type === 'visit').map((e) => `${e.map}/${e.page}`));
  out.push('', '## Pages not opened', '');
  for (const m of unmaze.maps) {
    const unseen = m.pages.filter((p) => !seen.has(`${m.name}/${p.id}`));
    out.push(`- "${m.name}": ${unseen.length ? (unseen.length === m.pages.length ? 'none were opened' : unseen.map((p) => p.title).join(', ')) : 'all were opened'}`);
  }
  return out.join('\n');
}
