// A walk in text, for agents who have never seen the map. They get one page at a time, and never the intended path.
import { appendFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { access } from './analyse.mjs';
import { follow, judge, wayTo } from './goals.mjs';
import { testsIn } from './place.mjs';
import { readEvents, walksOf } from './report.mjs';

const MAX_STEPS = 20;
export const CLEAR = ['yes', 'partly', 'no'];
export const folder = testsIn;
const fileOf = (dir, id) => join(folder(dir), `${id}.jsonl`);

/** Changes when the map does, so rehearsals of an older version do not count. */
// Icons and the plain text are not what the agents chose by, so they do not make it another version.
export const versionOf = (map, brief) => createHash('sha256').update(JSON.stringify([map.pages, map.journeys, brief?.goals, brief?.users], (k, v) => (['plain', 'icon'].includes(k) ? undefined : v))).digest('hex').slice(0, 12);

/** By version and not by name, so what was found stays with a map that gets renamed. */
export function findMap(unmaze, { map, version }) {
  const same = unmaze.maps.filter((m) => versionOf(m, unmaze.brief) === version);
  return same.find((m) => m.name === map) ?? same[0];
}

/** One page as one person sees it. `order` says in which order the links are shown, `where` names the page behind each. */
export function pageText(unmaze, map, as, page, order, where) {
  const open = access(unmaze.brief);
  const p = map.pages.find((x) => x.id === page);
  const links = pageText.links(unmaze, map, as, page, order);
  const show = (l) => `  [${links.indexOf(l) + 1}] ${l.label}${l.when ? ` (only when ${l.when})` : ''}${where ? ` -> ${l.external ? 'leaves the app' : l.to}` : ''}`;
  const menu = links.filter((l) => l.global), rest = links.filter((l) => !l.global);
  const lines = p.lines.filter((l) => !as || open(l.users, as));
  const here = p.links.filter((l) => l.global && l.to === page && (!as || open(l.users, as)));
  return [
    `=== ${p.title} ===`, p.intros ? p.intros.find((i) => !as || open(i.users, as))?.text ?? '' : p.summary,
    ...(lines.length ? ['', 'On this page:', ...lines.map((l) => `  - ${l.text}`)] : []),
    ...(menu.length || here.length ? ['', 'Menu:', ...here.map((l) => `  ( ) ${l.label} (you are here)`), ...menu.map(show)] : []),
    '', rest.length ? 'You can click:' : 'There is nothing else to click.', ...rest.map(show),
  ].join('\n');
}
pageText.links = (unmaze, map, as, page, order) => {
  const open = access(unmaze.brief);
  const all = map.pages.find((x) => x.id === page).links;
  return (order ? order.map((i) => all[i]) : all).filter((l) => !(l.global && l.to === page) && (!as || open(l.users, as)));
};

/** One page for one person, without a goal and without keeping anything: for whoever judges a page, or lives through days in the map. */
export function look(unmaze, map, page, as) {
  const { brief } = unmaze, id = page.endsWith('.html') ? page : `${page}.html`;
  const person = brief?.users.find((u) => u.id === as);
  if (!person) throw new Error(`say who looks, with --as <user>. Users: ${brief?.users.map((u) => u.id).join(', ') || 'none'}`);
  const p = map.pages.find((x) => x.id === id);
  if (!p) throw new Error(`there is no page "${id}" in "${map.name}"`);
  if (!access(brief)(p.users, as)) throw new Error(`${person.name} cannot open ${id}`);
  return pageText(unmaze, map, as, id, null, true);
}

function screen(unmaze, map, id, as, page) {
  const next = `Next: unmaze step ${id} <number | back | done | stuck> --clear <yes | partly | no> --why "..."`;
  return { text: `${pageText(unmaze, map, as, page)}\n\n${next}`, links: pageText.links(unmaze, map, as, page) };
}

export function startRehearsal(unmaze, map, goalId, as) {
  const { brief, dir } = unmaze;
  const goal = brief?.goals.find((g) => g.id === goalId);
  if (!goal) throw new Error(`there is no goal "${goalId}" in the brief`);
  const user = as ?? goal.users[0] ?? null;
  const person = brief.users.find((u) => u.id === user);
  if (user && !person) throw new Error(`there is no user "${user}" in the brief`);
  const open = access(brief);
  const journey = map.journeys.find((j) => j.goal === goalId && j.steps.length && (!user || open(j.users, user)));
  if (!journey) throw new Error(`map "${map.name}" has no journey for ${goalId}${person ? ` as ${person.name}` : ''}`);
  if (!map.pages.some((p) => p.id === journey.steps[0])) throw new Error(`${goalId} starts on ${journey.steps[0]}, which does not exist`);
  const id = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  mkdirSync(folder(dir), { recursive: true });
  const write = (e) => appendFileSync(fileOf(dir, id), `${JSON.stringify({ t: new Date().toISOString(), walk: id, map: map.name, ...e })}\n`);
  write({ type: 'walk-start', goal: goalId, journey: journey.index, as: user, version: versionOf(map, brief) });
  write({ type: 'visit', page: journey.steps[0] });
  return [
    person ? `You are: ${person.name}. ${person.about}` : '',
    goal.start ? `The situation: ${goal.start}` : '',
    `You want to: ${goal.text}`, '',
    screen(unmaze, map, id, user, journey.steps[0]).text,
  ].filter((l, i) => l || i > 1).join('\n').trim();
}

export function stepRehearsal(unmaze, id, action, why, clear) {
  const { dir, brief } = unmaze;
  if (!/^r[a-z0-9]+$/.test(id) || !existsSync(fileOf(dir, id))) throw new Error(`there is no rehearsal "${id}"`);
  if (!CLEAR.includes(clear)) throw new Error('say how clear this page is to you, with --clear yes, partly or no');
  if (!why) throw new Error('say what you expect or looked for, with --why "..."');
  const events = readEvents(fileOf(dir, id));
  if (events.some((e) => e.type === 'walk-end')) throw new Error('this rehearsal has ended');
  const { as } = events[0];
  const map = findMap(unmaze, events[0]);
  if (!map) throw new Error('the map has changed since this rehearsal began: start a new one');
  const write = (e) => appendFileSync(fileOf(dir, id), `${JSON.stringify({ t: new Date().toISOString(), walk: id, map: map.name, why, clear, ...e })}\n`);
  const visits = events.filter((e) => e.type === 'visit');
  const at = visits[visits.length - 1].page;
  const again = (note) => `${note}\n\n${screen(unmaze, map, id, as, at).text}`;

  if (action === 'done' || action === 'stuck') {
    write({ type: 'walk-end', page: at, outcome: action === 'done' ? 'done' : 'gave-up' });
    return 'Thank you, that was all.';
  }
  if (visits.length > MAX_STEPS) {
    write({ type: 'walk-end', page: at, outcome: 'gave-up' });
    return `That is ${MAX_STEPS} clicks. The rehearsal ends here.`;
  }
  if (action === 'back') {
    // Like a browser: going back twice goes two pages back.
    const trail = [];
    for (const v of visits) if (v.back) trail.pop(); else trail.push(v.page);
    if (trail.length < 2) return again('This is where you started.');
    write({ type: 'visit', page: trail[trail.length - 2], back: true });
    return screen(unmaze, map, id, as, trail[trail.length - 2]).text;
  }
  const link = screen(unmaze, map, id, as, at).links[Number(action) - 1];
  if (!link || !/^\d+$/.test(action)) throw new Error(`there is no choice "${action}" on this page`);
  const target = map.pages.find((p) => p.id === link.to);
  if (link.external || !target || (as && !access(brief)(target.users, as))) {
    write({ type: 'follow', page: at, to: link.to, via: link.label });
    return again(link.external ? `"${link.label}" leaves the app.` : target ? `You are not allowed to open "${link.label}".` : `"${link.label}" does not exist yet.`);
  }
  write({ type: 'visit', page: target.id, from: at, via: link.label });
  const next = screen(unmaze, map, id, as, target.id).text;
  // Sketches do not change, so without this people think that what they did was lost.
  return link.kind === 'action' ? `(You did "${link.label}". This is a sketch, so the pages do not change with it.)\n\n${next}` : next;
}

/** Every rehearsal of this version of the map, measured by whether the goal was reached and not by the route. */
export function walkResults(unmaze, map) {
  const { dir, brief } = unmaze;
  const files = existsSync(folder(dir)) ? readdirSync(folder(dir)).filter((f) => f.endsWith('.jsonl')).sort() : [];
  const version = versionOf(map, brief);
  return files.map((f) => readEvents(join(folder(dir), f))).filter((e) => e[0]?.version === version).map((events) => {
    const { goal: id, as: user } = events[0];
    const goal = brief.goals.find((g) => g.id === id);
    const walk = walksOf(events)[0];
    const { reached, clicks, missing } = follow(map, brief, goal, user, walk);
    const best = wayTo(map, brief, goal, user, walk.path[0])?.links.length ?? 0;
    const intended = map.journeys.some((j) => j.goal === id && j.steps.join() === walk.path.join());
    const direct = reached && walk.clicks.length === clicks && (clicks <= best || intended) && !events.some((e) => e.back);
    const stumbles = [];
    let at = walk.path[0];
    for (const e of events.slice(2)) {
      const link = e.type === 'visit' && e.via && map.pages.find((p) => p.id === at)?.links.find((l) => l.to === e.page && l.label === e.via);
      const turn = link ? judge(map, brief, goal, user, at, link) : 'right';
      const doubt = e.unsure || (e.clear && e.clear !== 'yes');
      if (doubt || e.back || e.type === 'follow' || turn !== 'right' || (e.type === 'walk-end' && e.outcome !== 'done')) {
        const did = e.type === 'walk-end' ? (e.outcome === 'done' ? 'said done' : 'gave up') : e.back ? 'went back' : e.type === 'follow' ? `tried "${e.via}" in vain` : `took "${e.via}"`;
        stumbles.push({ page: at, text: `${did}${turn !== 'right' ? ` (${turn === 'detour' ? 'a detour' : 'the wrong way'})` : ''}${doubt ? `, ${e.clear === 'no' ? 'page not clear' : e.clear ? 'page partly clear' : 'unsure'}` : ''}: ${e.why}` });
      }
      if (e.type === 'visit') at = e.page;
    }
    const last = events[events.length - 1];
    return { goal: id, user, path: walk.path, outcome: walk.outcome, reached, direct, missing, stumbles, last: last.type === 'walk-end' ? last.why : null };
  });
}

/** What the rehearsals of the current maps showed, by goal, with the places where people hesitated. */
export function rehearsalReport(unmaze, only) {
  const { dir, brief } = unmaze;
  const out = ['# Rehearsals', '', 'By agents who had not seen the map. This is not the user, and approves nothing.'];
  const groups = new Map();
  const stumbles = new Map();
  for (const map of unmaze.maps.filter((m) => !only || m.name === only)) {
    const name = (id) => map.pages.find((p) => p.id === id)?.title ?? id;
    for (const [n, w] of walkResults(unmaze, map).entries()) {
      const verdict = w.outcome === 'left unfinished' ? 'UNFINISHED' : w.direct && w.outcome === 'said done' ? 'straight there'
        : w.reached ? (w.outcome === 'gave up' ? 'GOT THERE, BUT DID NOT NOTICE' : 'got there with a detour')
          : w.outcome === 'said done' ? 'THOUGHT THEY WERE DONE, BUT WERE NOT' : 'GAVE UP';
      const who = brief.users.find((u) => u.id === w.user)?.name;
      const key = `${w.goal} "${brief.goals.find((g) => g.id === w.goal).text}" in "${map.name}"${who ? ` as ${who}` : ''}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push([w.reached, `- ${verdict}: ${w.path.map(name).join(' → ')}`, ...(w.missing.length ? [`  without having seen: ${w.missing.join(', ')}`] : []), ...(w.last ? [`  > at the end: ${w.last}`] : [])]);
      for (const x of w.stumbles) {
        const place = `${name(x.page)} (${map.name})`;
        if (!stumbles.has(place)) stumbles.set(place, { walks: new Set(), said: [] });
        stumbles.get(place).walks.add(`${map.name}${n}`);
        stumbles.get(place).said.push(x.text);
      }
    }
  }
  if (!groups.size) out.push('', 'None of the current maps.');
  for (const [key, walks] of groups) out.push('', `## ${key}`, '', `${walks.filter(([ok]) => ok).length} of ${walks.length} got there.`, '', ...walks.flatMap(([, ...lines]) => lines));
  if (stumbles.size) {
    out.push('', '## Where they stumbled', '');
    for (const [place, s] of [...stumbles].sort((a, b) => b[1].walks.size - a[1].walks.size)) {
      out.push(`- ${place}: ${s.walks.size} ${s.walks.size === 1 ? 'walker' : 'walkers'}`, ...s.said.map((x) => `  > ${x}`));
    }
  }
  const files = existsSync(folder(dir)) ? readdirSync(folder(dir)).filter((f) => f.endsWith('.jsonl')) : [];
  const old = files.map((f) => readEvents(join(folder(dir), f))[0]).filter((e) => e && !findMap(unmaze, e)).length;
  if (old) out.push('', `${old} ${old === 1 ? 'rehearsal is' : 'rehearsals are'} left out, because the map has changed since.`);
  return out.join('\n');
}
