// What a walk tells. It runs in node, for the agent, and in the page, for who walks, so that both read the same. That is why it imports nothing.

const uniq = (a) => [...new Set(a)];

/**
 * Who can open what. No list means everyone. A user type that is a kind of another one
 * (data-is) can open whatever that one can, so a new subset needs no relabelling.
 */
export function access(brief) {
  const byId = new Map((brief?.users ?? []).map((u) => [u.id, u]));
  const kinds = new Map([...byId.keys()].map((id) => {
    const set = new Set();
    for (let at = id; at && !set.has(at); at = byId.get(at)?.is) set.add(at);
    return [id, set];
  }));
  return (list, user) => !list?.length || list.some((x) => x === user || kinds.get(user)?.has(x));
}

/** The steps of a journey that do something. Arriving at the last page without them is not finishing. */
export function actionsOf(map, steps) {
  const pages = new Map(map.pages.map((p) => [p.id, p]));
  const out = [];
  for (let i = 0; i + 1 < steps.length; i++) {
    const links = (pages.get(steps[i])?.links ?? []).filter((l) => l.to === steps[i + 1]);
    const acts = links.filter((l) => l.kind === 'action');
    if (acts.length && !links.some((l) => l.kind === 'go')) out.push({ at: i, from: steps[i], to: steps[i + 1], labels: uniq(acts.map((l) => l.label)) });
  }
  return out;
}

/** The goals that this map is meant to hold. */
export const goalsOf = (map, brief) => (brief?.goals ?? []).filter((g) => !map.slice?.length || map.slice.includes(g.id));

export const isFormal = (goal) => !!(goal?.done?.length || goal?.needs?.length);

export const mineOf = (brief, user) => { const open = access(brief); return (users) => !user || open(users, user); };

export function seenOn(page, mine) {
  return page.shows.filter((s) => mine(s.users)).flatMap((s) => s.ids);
}

/** The test for one goal and one person: does this click, or being on this page, finish it? */
export function finishOf(map, brief, goal, user) {
  const mine = mineOf(brief, user);
  const never = () => false;
  if (goal.done.length) return { byClick: (from, l) => l.kind === 'action' && l.does.some((d) => goal.done.includes(d)), byPage: never };
  if (goal.needs.length) return { byClick: never, byPage: (page, seen) => goal.needs.every((n) => seen.has(n)) };
  const own = map.journeys.filter((j) => j.goal === goal.id && j.steps.length > 1 && mine(j.users));
  const ends = own.map((j) => ({ last: j.steps[j.steps.length - 1], act: actionsOf(map, j.steps).pop() }));
  return {
    byClick: (from, l) => ends.some(({ act }) => act && act.from === from && act.to === l.to && act.labels.includes(l.label)),
    byPage: (page, seen, clicks) => clicks > 0 && ends.some(({ act, last }) => !act && last === page),
  };
}

/** Follows a recorded walk: was the goal reached, after how many clicks, and with what still unseen? */
export function follow(map, brief, goal, user, walk) {
  const mine = mineOf(brief, user);
  const finish = finishOf(map, brief, goal, user);
  const pages = new Map(map.pages.map((p) => [p.id, p]));
  const seen = new Set();
  const look = (id) => { if (pages.has(id)) seenOn(pages.get(id), mine).forEach((x) => seen.add(x)); };
  look(walk.path[0]);
  if (finish.byPage(walk.path[0], seen, 0)) return { reached: true, clicks: 0, missing: [] };
  for (const [i, c] of walk.clicks.entries()) {
    const link = pages.get(c.from)?.links.find((l) => l.to === c.to && l.label === c.label);
    if (link && finish.byClick(c.from, link)) return { reached: true, clicks: i + 1, missing: goal.needs.filter((n) => !seen.has(n)) };
    look(c.to);
    if (finish.byPage(c.to, seen, i + 1)) return { reached: true, clicks: i + 1, missing: [] };
  }
  return { reached: false, clicks: walk.clicks.length, missing: [] };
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
      'end-session': () => 'ended the session',
      'hand-back': () => (e.approved ? `approved ${e.map}` : 'handed back'),
    }[e.type]?.() ?? e.type;
    return `- ${e.t.slice(11, 19)} +${waited}s ${what}${tabs.indexOf(e.tab) > 0 ? ` [tab ${tabs.indexOf(e.tab) + 1}]` : ''}`;
  });
}

/** Of those lines, the ones of the walk that is going on. What was looked at before it can give the way away. */
export const ofThisWalk = (steps) => steps.slice(Math.max(0, steps.findLastIndex((s) => /^- \S+ \+\S+ started /.test(s))));

/** Everything an agent has to know of a session, as text. `raw` is the file it comes from, and `open` says why it was not handed back, when it did not just stop. */
export function tell(unmaze, events, { by, raw, open } = {}) {
  const out = [];
  const maps = new Map(unmaze.maps.map((m) => [m.name, m]));
  const name = (map, page) => maps.get(map)?.pages.find((p) => p.id === page)?.title ?? page;
  const arrow = (map, path) => path.map((p) => name(map, p)).join(' → ') || '(no pages)';
  const quote = (s) => String(s).split('\n').map((l) => `  > ${l}`).join('\n');
  const mins = events.length ? Math.round((Date.parse(events[events.length - 1].t) - Date.parse(events[0].t)) / 60000) : 0;

  out.push(`# Unmaze session`, '', ...(typeof by === 'string' ? [`Walked by ${by}.`] : []), `${events.length} events over ${mins} min.${raw ? ` Raw: ${raw}` : ''}`, '');

  const end = events.filter((e) => e.type === 'hand-back').pop(), ended = events.filter((e) => e.type === 'end-session').pop();
  out.push('## Verdict', '');
  if (!end && ended) out.push('The user ended the session. No map is approved, and no changes are asked for. Read what is kept below and ask what they want to do next. Do not start another walk before they say so.');
  else if (!end) out.push(`${open ?? 'Not handed back: the session stopped before the user finished.'} Do not treat any map as approved.`);
  else if (end.approved) {
    const map = maps.get(end.map);
    const covered = map ? goalsOf(map, unmaze.brief) : [];
    const rest = (unmaze.brief?.goals ?? []).filter((g) => !covered.includes(g));
    out.push(map && rest.length
      ? `APPROVED as a part: map "${end.map}" is right for ${covered.map((g) => g.id).join(', ')}. Still to do: ${rest.map((g) => g.id).join(', ')}.`
      : `APPROVED map "${end.map}".`);
  }
  else out.push('Handed back for changes. No map is approved.');
  if ((end ?? ended)?.text) out.push('', quote((end ?? ended).text));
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

/** The same, to send to somebody in a message. `about` says which version was walked. It names no folder of this computer. */
export const message = (app, about, text) => [`# A walk in Unmaze: ${app}`, '', ...(about ? [about, ''] : []), text.replace(/ Raw: .*$/m, ''), '', '---',
  'Give this to a coding agent that has the skill Unmaze, and it knows what to do with it.',
  'Unmaze is free. It finds out how people get through an app before anybody builds it: https://github.com/xblaauw/unmaze',
  'To install it: npx skills add xblaauw/unmaze'].join('\n');
