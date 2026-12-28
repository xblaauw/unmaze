// Compares what a map makes possible with what its journeys intend.

import { withGroup } from './findings.mjs';
import { goalFindings } from './goals.mjs';
import { findIcons, hasIcon } from './icons.mjs';
import { agreedWords, pattern, says, withoutLonger, wordOfId, wordsIn } from './words.mjs';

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

/** Links between pages, as seen by all of the given users. */
export function adjacency(map, users = [], open = access(null)) {
  const allowed = (list) => users.every((u) => open(list, u));
  const pages = map.pages.filter((p) => allowed(p.users));
  const known = new Set(pages.map((p) => p.id));
  return new Map(pages.map((p) => [p.id, uniq(p.links.filter((l) => !l.external && l.to !== p.id && known.has(l.to) && allowed(l.users)).map((l) => l.to))]));
}

export function distances(adj, starts) {
  const dist = new Map(starts.filter((s) => adj.has(s)).map((s) => [s, 0]));
  const queue = [...dist.keys()];
  for (let i = 0; i < queue.length; i++) {
    for (const next of adj.get(queue[i])) if (!dist.has(next)) { dist.set(next, dist.get(queue[i]) + 1); queue.push(next); }
  }
  return dist;
}

export function shortestPath(adj, from, to) {
  if (!adj.has(from) || !adj.has(to)) return null;
  const prev = new Map([[from, null]]);
  const queue = [from];
  for (let i = 0; i < queue.length && !prev.has(to); i++) {
    for (const next of adj.get(queue[i])) if (!prev.has(next)) { prev.set(next, queue[i]); queue.push(next); }
  }
  if (!prev.has(to)) return null;
  const path = [];
  for (let at = to; at != null; at = prev.get(at)) path.unshift(at);
  return path;
}

/** Every loop-free route up to maxClicks. Bounded, so `capped` says when there are more. */
export function routes(adj, from, to, maxClicks, limit = 200, budget = 50000) {
  const found = [];
  let capped = false;
  const walk = (path) => {
    if (found.length >= limit || budget-- <= 0) { capped = true; return; }
    const at = path[path.length - 1];
    if (at === to) { found.push([...path]); return; }
    if (path.length > maxClicks) return;
    for (const next of adj.get(at) ?? []) if (!path.includes(next)) walk([...path, next]);
  };
  if (adj.has(from) && adj.has(to)) walk([from]);
  return { found: found.sort((a, b) => a.length - b.length), capped };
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

/** Splits a journey at its actions: the stretches between them can go any way, the actions must happen. */
function stretches(steps, actions) {
  const out = [];
  let start = 0;
  for (const act of actions) { out.push([steps[start], act.from]); start = act.at + 1; }
  out.push([steps[start], steps[steps.length - 1]]);
  return out;
}

function shortestJourney(adj, steps, actions) {
  const parts = stretches(steps, actions).map(([a, b]) => shortestPath(adj, a, b));
  return parts.every(Boolean) ? parts.flat() : null;
}

function otherJourneys(adj, steps, actions, maxClicks, limit = 200) {
  let capped = false;
  let found = [[]];
  for (const [a, b] of stretches(steps, actions)) {
    const part = routes(adj, a, b, maxClicks, limit);
    capped ||= part.capped;
    const next = [];
    for (const head of found) {
      for (const tail of part.found) {
        if (head.length + tail.length - 1 > maxClicks) break; // sorted by length
        if (next.length >= limit) { capped = true; break; }
        next.push([...head, ...tail]);
      }
    }
    found = next;
  }
  return { found: found.filter((r) => r.join() !== steps.join()).sort((a, b) => a.length - b.length), capped };
}

/** A map may cover only some goals. Then the rest of the brief is not its concern. */
export const goalsOf = (map, brief) => (brief?.goals ?? []).filter((g) => !map.slice?.length || map.slice.includes(g.id));

export const STEPS = ['why', 'people', 'things', 'life', 'jobs'];

export function analyseBrief(brief, hasMaps = false) {
  const out = [];
  const add = (level, rule, message) => out.push({ level, rule, message });
  if (!brief) return [withGroup({ level: 'error', rule: 'no-brief', message: 'brief.html is missing' })];
  if (!brief.purpose) add('error', 'no-purpose', 'The brief has no purpose (an element with id="purpose")');
  const unsettled = STEPS.filter((s) => !brief.settled?.includes(s));
  if (hasMaps && unsettled.length) add('warn', 'not-settled', `There is a map, but the user has not agreed yet on: ${unsettled.join(', ')} (unmaze:settled). Is that right as it is?`);
  const things = new Set((brief.words ?? []).map((w) => w.id).filter(Boolean));
  for (const { thing, states } of brief.lives ?? []) {
    if (!things.has(thing)) add('error', 'unknown-thing', `The brief describes the life of "${thing}", which is not among its things`);
    for (const s of states) {
      if (!s.id) add('error', 'no-id', `"${s.text}" in the life of ${thing} has no id`);
      if (!s.by.length) add('warn', 'nobody-does', `Who or what makes it so that a ${thing} is "${s.text}"? (data-by)`);
      for (const u of s.by) if (!['outside', 'time'].includes(u) && !brief.users.some((x) => x.id === u)) add('error', 'unknown-user', `"${s.text}" in the life of ${thing} is done by "${u}", who is not in the brief`);
    }
  }
  const agreed = agreedWords(brief);
  for (const w of brief.words ?? []) for (const to of w.of) if (!wordOfId(to, brief, agreed)) add('warn', 'unknown-relation', `${w.word} belongs to "${to}", which is not the id of a word or a user type in the brief`);
  const drawn = agreed.filter((w) => w.icon);
  for (const w of drawn.filter((x) => !hasIcon(x.icon))) add('error', 'unknown-icon', `The icon "${w.icon}" of ${w.word} is not in the set. Close to it: ${findIcons(w.icon, 5).join(', ') || 'nothing, search with: unmaze icons'}`);
  for (const icon of uniq(drawn.map((w) => w.icon))) {
    const same = drawn.filter((w) => w.icon === icon);
    if (same.length > 1) add('warn', 'same-icon', `${same.map((w) => w.word).join(' and ')} have the same icon, "${icon}"`);
  }
  if (drawn.length < agreed.length) add('info', 'no-icon', `No icon yet for: ${agreed.filter((w) => !w.icon).map((w) => w.word).join(', ')} (data-icon)`);
  if (!brief.system) add('info', 'no-system', 'No design system is chosen yet: which one will it be? It decides how people expect to get around');
  const reqs = new Set(brief.requirements.map((r) => r.id));
  const users = new Set(brief.users.map((u) => u.id));
  for (const item of [...brief.requirements, ...brief.capabilities, ...brief.goals]) if (!item.id) add('error', 'no-id', `"${item.text}" has no id`);
  const ids = [...brief.requirements, ...brief.capabilities, ...brief.goals].map((x) => x.id).filter(Boolean);
  for (const id of uniq(ids.filter((x, i) => ids.indexOf(x) !== i))) add('error', 'duplicate-id', `${id} is used more than once in the brief`);
  for (const item of [...brief.capabilities, ...brief.goals]) {
    for (const r of item.for) if (!reqs.has(r)) add('error', 'unknown-requirement', `${item.id} refers to ${r}, which is not in the brief`);
  }
  for (const c of brief.capabilities) if (!c.for.length) add('warn', 'orphan-capability', `${c.id} "${c.text}" serves no requirement: is it needed, and for what?`);
  for (const r of brief.requirements) {
    if (!brief.capabilities.some((c) => c.for.includes(r.id))) add('warn', 'unmet-requirement', `${r.id} "${r.text}" has no capability: what should people be able to do for it?`);
    if (!brief.goals.some((g) => g.for.includes(r.id))) add('info', 'no-goal', `${r.id} "${r.text}" is not exercised by any goal: who does what for it?`);
  }
  for (const g of brief.goals) for (const u of g.users) if (!users.has(u)) add('error', 'unknown-user', `${g.id} is for "${u}", who is not in the brief`);
  const open = access(brief);
  for (const u of brief.users) {
    if (u.is && !users.has(u.is)) add('error', 'unknown-user', `${u.name} is a kind of "${u.is}", who is not in the brief`);
    if (!brief.goals.some((g) => open(g.users, u.id))) add('warn', 'idle-user', `${u.name} has no goal: what do they come to do?`);
  }
  return out.map(withGroup);
}

/** What the overview needs: the findings on the brief under '', and those on each map under its name. */
export const analyseAll = ({ brief, maps }) => new Map([['', { findings: analyseBrief(brief) }], ...maps.map((m) => [m.name, analyseMap(m, brief)])]);

export function analyseMap(map, brief) {
  const findings = [];
  const add = (level, rule, message, pages = [], more = {}) => findings.push({ level, rule, message, pages, ...more });
  const pages = new Map(map.pages.map((p) => [p.id, p]));
  const adj = adjacency(map);
  const name = (id) => pages.get(id)?.title ?? id;
  const arrow = (path) => path.map(name).join(' → ');
  const open = access(brief);
  const people = brief?.users ?? [];
  const who = (ids) => ids.map((id) => people.find((u) => u.id === id)?.name ?? id).join(', ');

  if (!pages.has('index.html')) add('error', 'no-start', 'The map has no index.html, the page people start on');
  const entries = map.pages.filter((p) => p.id === 'index.html' || p.entry != null).map((p) => p.id);
  const dist = distances(adj, entries);
  const home = distances(adj, ['index.html']);
  // Someone who arrived from outside only needs to get back to where they came in.
  const canReturn = (id) => (home.has(id) ? ['index.html'] : entries).some((e) => shortestPath(adj, id, e));

  // Pages and links
  const caps = new Set(brief?.capabilities.map((c) => c.id));
  const users = new Set(brief?.users.map((u) => u.id));
  for (const p of map.pages) {
    for (const l of p.links) {
      if (!l.external && !pages.has(l.to)) add('error', 'broken-link', `"${l.label}" on ${p.title} goes to ${l.to}, which does not exist`, [p.id]);
      if (!l.label) add('error', 'no-label', `A link on ${p.title} to ${l.to} has no text`, [p.id]);
    }
    if (p.unsure) add('info', 'unsure', `Not confirmed on ${p.title}, is it right? ${p.unsure}`, [p.id]);
    if (!p.summary) add('warn', 'no-summary', `${p.title} has no summary`, [p.id]);
    if (!dist.has(p.id)) add('warn', 'unreachable', `Nothing leads to ${p.title}`, [p.id]);
    if (!p.links.some((l) => l.to !== p.id) && p.end == null) add('warn', 'dead-end', `${p.title} leads nowhere`, [p.id]);
    else if (p.end == null && dist.has(p.id) && !p.links.some((l) => l.external) && !canReturn(p.id)) {
      add('warn', 'one-way', `There is no way back to the start from ${p.title}`, [p.id]);
    }
    for (const l of p.links) {
      const target = pages.get(l.to);
      const shut = target ? people.filter((u) => open(p.users, u.id) && open(l.users, u.id) && !open(target.users, u.id)) : [];
      if (shut.length) add('warn', 'locked-link', `"${l.label}" on ${p.title} is shown to ${who(shut.map((u) => u.id))}, who cannot open ${target.title}`, [p.id]);
      if (brief) for (const u of l.users) if (!users.has(u)) add('error', 'unknown-user', `"${l.label}" on ${p.title} is for "${u}", who is not in the brief`, [p.id]);
    }
    if (brief) {
      for (const c of p.capabilities) if (!caps.has(c)) add('error', 'unknown-capability', `${p.title} refers to ${c}, which is not in the brief`, [p.id]);
      for (const u of p.users) if (!users.has(u)) add('error', 'unknown-user', `${p.title} is for "${u}", who is not in the brief`, [p.id]);
    }
  }

  // The map as each user type gets it
  const perUser = people.map((u) => {
    const mine = adjacency(map, [u.id], open);
    const reach = distances(mine, entries);
    for (const p of map.pages) {
      if (p.users.length && mine.has(p.id) && dist.has(p.id) && !reach.has(p.id)) add('warn', 'cut-off', `${u.name} may open ${p.title}, but no link they can see leads there`, [p.id]);
    }
    const seen = [...reach.keys()];
    return {
      id: u.id, name: u.name, reach: seen, pages: seen.length,
      nav: uniq(seen.flatMap((id) => pages.get(id).links.filter((l) => l.global && open(l.users, u.id)).map((l) => l.label))),
      choices: seen.length ? +(seen.reduce((n, id) => n + mine.get(id).length, 0) / seen.length).toFixed(1) : 0,
    };
  });

  // Things: one page lists them, one page shows one, and related things link to each other
  const things = new Map((brief?.words ?? []).filter((w) => w.id).map((w) => [w.id, w]));
  const viewers = (people.length ? people : [null]).map((u) => ({ name: u?.name, links: u ? adjacency(map, [u.id], open) : adj }));
  const as = (some) => (some.length < viewers.length ? ` (as ${some.map((v) => v.name).join(', ')})` : '');
  const flag = (level, rule, page, test, message) => {
    const some = viewers.filter((v) => v.links.has(page.id) && test(v.links));
    if (some.length) add(level, rule, message + as(some), [page.id]);
  };
  for (const p of map.pages) {
    for (const id of [p.item, ...p.collections]) if (id && brief && !things.has(id)) add('error', 'unknown-thing', `${p.title} is about "${id}", which is not among the words in the brief`, [p.id]);
    for (const id of p.collections) if (!map.pages.some((q) => q.item === id)) add('warn', 'no-item', `${p.title} lists ${things.get(id)?.word ?? id}, but no page shows a single one`, [p.id]);
    if (!p.item) continue;
    const word = things.get(p.item)?.word ?? p.item;
    const lists = map.pages.filter((q) => q.collections.includes(p.item));
    const seen = (links) => lists.filter((q) => links.has(q.id));
    flag('warn', 'no-collection', p, (links) => !seen(links).length, `${p.title} shows one ${word}, but no page lists them`);
    flag('warn', 'not-listed', p, (links) => seen(links).length && !seen(links).some((q) => links.get(q.id).includes(p.id)), `No list of ${word} leads to ${p.title}`);
    flag('warn', 'no-way-up', p, (links) => seen(links).length && !seen(links).some((q) => links.get(p.id).includes(q.id)), `There is no link from ${p.title} back to its list`);
    for (const other of things.get(p.item)?.of ?? []) {
      for (const q of map.pages.filter((x) => x.item === other)) {
        flag('warn', 'no-relation', p, (links) => links.has(q.id) && !links.get(p.id).includes(q.id), `${p.title} belongs to a ${things.get(other)?.word ?? other}, but does not link to ${q.title}`);
        flag('info', 'no-relation-back', q, (links) => links.has(p.id) && ![p, ...lists].some((x) => links.get(q.id).includes(x.id)), `${q.title} does not lead to its ${word}`);
      }
    }
  }
  // The agreed words: on the page of a thing, on what leads there, and on what can be done with it
  const agreed = agreedWords(brief);
  for (const p of map.pages.filter((x) => things.has(x.item))) {
    const thing = agreed.find((w) => w.id === p.item);
    if (p.id !== 'index.html' && !says(p.title, thing)) add('warn', 'title-word', `${p.title} is the page of a ${thing.word}, but its title does not say so`, [p.id]);
    const silent = map.pages.flatMap((q) => q.links
      .filter((l) => l.to === p.id && q.id !== p.id && l.kind === 'go' && !l.global && l.label && !says(l.label, thing) && !l.label.toLowerCase().includes(p.title.toLowerCase()))
      .map((l) => ({ q, l })));
    if (silent.length) add('warn', 'link-word', `Links to ${p.title} do not say "${thing.word}": ${uniq(silent.map(({ q, l }) => `"${l.label}" on ${q.title}`)).join(', ')}`, uniq(silent.map(({ q }) => q.id)));
  }
  for (const p of agreed.length ? map.pages : []) {
    const vague = uniq(p.links.filter((l) => l.kind === 'action' && l.label && !agreed.some((w) => says(l.label, w))).map((l) => `"${l.label}"`));
    if (vague.length) add('warn', 'button-word', `${vague.join(', ')} on ${p.title}: say on the button what it is done to, in an agreed word`, [p.id]);
    if (p.plain && !wordsIn(p.plain, agreed).length) add('warn', 'text-word', `The text of ${p.title} has none of the agreed words, apart from its title and links`, [p.id]);
    // Names cannot be told from other words, but a thing with a number behind it is one of them, not the kind.
    const example = uniq([p.title, p.plain, ...p.links.map((l) => l.label)].flatMap((s) => agreed.map((w) => s.match(new RegExp(`${w.pattern}\\s+#?\\d{3,}`, 'iu'))?.[0]).filter(Boolean)));
    if (example.length) add('warn', 'example', `${p.title} gives an example, ${example.map((s) => `"${s}"`).join(', ')}: describe what is there instead`, [p.id]);
  }
  // Goals and user types without a journey are reported below. A map that names its goals is a part on purpose.
  const unused = map.slice?.length ? [] : [...things].filter(([id]) => !map.pages.some((p) => p.item === id || p.collections.includes(id)));
  if (unused.length) add('warn', 'unused-thing', `The brief has things that no page of this map shows or lists: ${unused.map(([, w]) => w.word).join(', ')}. Where do they belong, or are they not needed?`);
  if (map.pages.length > 12) add('info', 'big-map', `${map.pages.length} pages is a lot to take in at once: consider walking it in parts`);

  // Consistency: the things that drift as an app grows
  const group = (list, key) => {
    const m = new Map();
    for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return m;
  };
  for (const [title, same] of group(map.pages, (p) => p.title.toLowerCase())) {
    if (same.length > 1) add('warn', 'same-title', `${same.length} pages are called "${same[0].title}": ${same.map((p) => p.id).join(', ')}`, same.map((p) => p.id));
  }
  for (const { word, not } of brief?.words ?? []) {
    for (const bad of not) {
      const re = new RegExp(pattern(bad), 'iu');
      for (const p of map.pages) {
        const wrong = (s) => re.test(withoutLonger(s, bad, agreed));
        const uses = uniq([...[p.title, ...p.links.filter((l) => !l.external).map((l) => l.label)].filter(wrong), ...(wrong(p.plain) ? [bad] : [])]);
        if (uses.length) add('warn', 'wrong-word', `${p.title} says ${uses.map((s) => `"${s}"`).join(', ')}, but the agreed word is "${word}"`, [p.id]);
      }
    }
  }
  // User types may have different navs, but each one should keep theirs from page to page.
  const drift = new Map();
  for (const u of people.length ? people : [null]) {
    const visible = (list) => !u || open(list, u.id);
    const navOf = (p) => p.links.filter((l) => l.global && visible(l.users)).map((l) => `${l.label} (${l.to})`).join(', ');
    const navs = group(map.pages.filter((p) => visible(p.users) && navOf(p)), navOf);
    const [usual, ...rest] = [...navs].sort((a, b) => b[1].length - a[1].length);
    for (const [nav, odd] of rest) {
      const message = `The global nav on ${odd.map((p) => p.title).join(', ')} is [${nav}], but elsewhere it is [${usual[0]}]`;
      if (!drift.has(message)) drift.set(message, { users: [], pages: odd.map((p) => p.id) });
      if (u) drift.get(message).users.push(u.id);
    }
  }
  for (const [message, d] of drift) add('warn', 'nav-drift', d.users.length ? `${message} (as ${who(d.users)})` : message, d.pages);
  const named = map.pages.flatMap((p) => p.links.filter((l) => l.kind === 'go' && !l.external && l.label).map((l) => ({ ...l, from: p.id })));
  for (const same of group(named, (l) => l.label.toLowerCase()).values()) {
    const targets = uniq(same.map((l) => l.to));
    if (targets.length > 1) add('warn', 'label-drift', `"${same[0].label}" leads to different pages: ${targets.map(name).join(', ')}`, uniq(same.map((l) => l.from)));
  }
  for (const [to, same] of group(named, (l) => l.to)) {
    // A name with something added, such as a relation, is still the same name.
    const target = pages.get(to);
    const its = agreed.filter((w) => w.id && (w.id === target?.item || target?.collections.includes(w.id)));
    const own = (l) => target && (l.toLowerCase().includes(target.title.toLowerCase()) || its.some((w) => says(l, w)));
    const all = uniq(same.map((l) => l.label));
    const labels = [...all.filter(own).slice(0, 1), ...all.filter((l) => !own(l))];
    if (labels.length > 2) add('info', 'many-names', `${name(to)} is linked under ${labels.length} names: ${labels.map((l) => `"${l}"`).join(', ')}`, [to]);
  }

  // Intended journeys against possible routes
  const goals = new Map(brief?.goals.map((g) => [g.id, g]));
  const used = new Set();
  const onJourney = new Set();
  const journeys = map.journeys.map((j) => {
    const goal = goals.get(j.goal);
    const label = `${j.goal} "${j.title}"`;
    if (brief && !goal) add('error', 'unknown-goal', `Journey ${label} is not for a goal in the brief`);
    if (!j.steps.length) add('error', 'empty-journey', `Journey ${label} has no steps`);
    if (j.steps.length === 1) add('warn', 'no-walk', `Journey ${label} starts on its last page, so there is nothing to walk: start it where the person is when they think of it`, [j.steps[0]]);
    let ok = j.steps.length > 0;
    const forUsers = j.users.length ? j.users : goal?.users ?? [];
    const mine = adjacency(map, forUsers, open);
    if (brief) for (const u of j.users) if (!users.has(u)) { ok = false; add('error', 'unknown-user', `Journey ${label} is for "${u}", who is not in the brief`); }
    for (const s of new Set(j.steps)) {
      onJourney.add(s);
      if (!pages.has(s)) { ok = false; add('error', 'journey-page', `Journey ${label} uses ${s}, which does not exist`); }
      else if (!mine.has(s)) {
        ok = false;
        add('error', 'journey-access', `Journey ${label} is for ${who(forUsers)}, but ${name(s)} is only for ${who(pages.get(s).users)}`, [s]);
      }
    }
    let choices = 0;
    for (let i = 0; i + 1 < j.steps.length; i++) {
      const [a, b] = [j.steps[i], j.steps[i + 1]];
      if (!pages.has(a) || !pages.has(b)) continue;
      used.add(`${a}>${b}`);
      if (!mine.has(a) || !mine.has(b)) continue;
      choices += mine.get(a).length;
      if (a !== b && !mine.get(a).includes(b)) {
        ok = false;
        add('error', 'journey-gap', `Journey ${label} goes from ${name(a)} to ${name(b)}, but there is no link${adj.get(a).includes(b) ? ` that ${who(forUsers)} can see` : ''}`, [a, b]);
      }
    }
    if (j.steps.length && pages.has(j.steps[0]) && !entries.includes(j.steps[0])) {
      add('info', 'mid-start', `Journey ${label} starts on ${name(j.steps[0])}, which is not a place people arrive`, [j.steps[0]]);
    }
    const clicks = Math.max(0, j.steps.length - 1);
    const actions = actionsOf(map, j.steps);
    // With no action and the same first and last page, nothing marks the journey as done.
    const comparable = ok && (actions.length > 0 || j.steps[0] !== j.steps[clicks]);
    const shortest = comparable ? shortestJourney(mine, j.steps, actions) : null;
    const { found: others, capped } = comparable ? otherJourneys(mine, j.steps, actions, clicks + 2) : { found: [], capped: false };
    if (shortest && shortest.length < j.steps.length) {
      const fewest = shortest.length - 1;
      const much = clicks - fewest > 1 && fewest <= clicks / 2;
      add('info', 'shortcut', `Journey ${label} takes ${clicks} clicks as intended, but ${fewest} is possible: ${arrow(shortest)}${much ? '. Is the longer way needed?' : ''}`, shortest, { much });
    }
    // One person at a time: a journey can work for one user type and not yet for another.
    const works = Object.fromEntries((forUsers.length ? people.filter((u) => open(forUsers, u.id)) : people).map((u) => {
      const own = adjacency(map, [u.id], open);
      const can = j.steps.length > 0 && j.steps.every((s, i) => own.has(s) && (!i || s === j.steps[i - 1] || own.get(j.steps[i - 1]).includes(s)));
      return [u.id, can ? { clicks, choices: j.steps.slice(0, -1).reduce((n, s) => n + own.get(s).length, 0) } : null];
    }));
    return { ...j, users: forUsers, works, ok, clicks, choices, actions, shortest, others: others.slice(0, 20), otherCount: others.length, capped };
  });

  if (brief) {
    const inScope = goalsOf(map, brief);
    for (const id of map.slice ?? []) if (!goals.has(id)) add('error', 'unknown-goal', `The map covers ${id}, which is not a goal in the brief`);
    for (const g of inScope) {
      const own = journeys.filter((j) => j.goal === g.id);
      if (!own.length) { add('warn', 'no-journey', `Goal ${g.id} "${g.text}" has no journey in this map`); continue; }
      const paths = g.users.map((u) => ({ u, paths: own.filter((j) => open(j.users, u)).map((j) => j.steps.join()) }));
      for (const { u } of paths.filter((x) => !x.paths.length)) add('warn', 'no-journey', `Goal ${g.id} "${g.text}" has no journey for ${who([u])}`);
      const [base, ...rest] = paths.filter((x) => x.paths.length);
      for (const x of rest) {
        if (!x.paths.some((p) => base.paths.includes(p))) add('warn', 'split-path', `Goal ${g.id} "${g.text}" goes one way for ${who([base.u])} and another for ${who([x.u])}: is that needed?`);
      }
    }
    const needed = new Set(inScope.flatMap((g) => g.for));
    const present = new Set(inScope.flatMap((g) => g.users));
    const relevant = (c) => !map.slice?.length || (c.for.some((r) => needed.has(r)) && (!c.users.length || c.users.some((u) => present.has(u))));
    for (const c of brief.capabilities) if (relevant(c) && !map.pages.some((p) => p.capabilities.includes(c.id))) add('warn', 'unplaced-capability', `${c.id} "${c.text}" is not on any page: where does it belong, or is it not needed?`);
  }
  const passed = map.pages.filter((p) => map.journeys.length && !onJourney.has(p.id));
  if (passed.length) add('info', 'off-journey', `No journey passes through ${passed.map((p) => p.title).join(', ')}. For each: which goal needs it, or can it go?`, passed.map((p) => p.id));
  const unintended = map.pages.flatMap((p) => p.links
    .filter((l) => !l.external && !l.global && pages.has(l.to) && l.to !== p.id && !used.has(`${p.id}>${l.to}`))
    .map((l) => ({ from: p.id, to: l.to, label: l.label })));

  for (const j of journeys.filter((x) => x.otherCount)) add('info', 'other-ways', `${j.goal} has ${j.otherCount}${j.capped ? '+' : ''} other ways within ${j.clicks + 2} clicks`);
  if (unintended.length) add('info', 'unused-links', `${unintended.length} links are used by no journey: ${unintended.slice(0, 8).map((l) => `"${l.label}" on ${name(l.from)}`).join(', ')}${unintended.length > 8 ? `, and ${unintended.length - 8} more` : ''}`);

  const done = new Set(map.pages.flatMap((p) => p.links.flatMap((l) => l.does)));
  for (const { thing, states } of brief?.lives ?? []) {
    const left = states.filter((s) => s.by.some((u) => people.some((x) => x.id === u)) && !done.has(s.id));
    if (left.length) add('info', 'state-not-on-map', `Nobody can bring a ${thing} to ${left.map((s) => `"${s.text}"`).join(', ')} in this map${map.slice?.length ? ', which covers only a part' : ': where does that happen?'}`, [], { part: !!map.slice?.length });
  }
  if (brief) findings.push(...goalFindings(map, brief, goalsOf(map, brief)));

  const order = { error: 0, warn: 1, info: 2 };
  findings.sort((a, b) => order[a.level] - order[b.level]);
  const count = (level) => findings.filter((f) => f.level === level).length;
  const traced = journeys.filter((j) => j.ok);
  return {
    entries, dist, adj, journeys, findings: findings.map(withGroup), unintended, users: perUser,
    stats: {
      pages: map.pages.length,
      links: map.pages.reduce((n, p) => n + p.links.filter((l) => !l.global).length, 0),
      deepest: Math.max(0, ...dist.values()),
      goals: brief ? `${goalsOf(map, brief).filter((g) => traced.some((j) => j.goal === g.id)).length} of ${goalsOf(map, brief).length}` : String(traced.length),
      clicks: traced.reduce((n, j) => n + j.clicks, 0),
      choices: traced.length && traced.some((j) => j.clicks) ? +(traced.reduce((n, j) => n + j.choices, 0) / traced.reduce((n, j) => n + j.clicks, 0)).toFixed(1) : 0,
      unintended: unintended.length,
      errors: count('error'), warnings: count('warn'),
    },
  };
}
