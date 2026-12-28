// What it means to reach a goal, whatever the route. A goal is reached by doing something (data-done),
// or by having seen something (data-needs without data-done). Without either, its journeys decide.
import { access, actionsOf } from './analyse.mjs';
import { agreedWords, says, smallWords, tokens, wordsIn } from './words.mjs';

export const isFormal = (goal) => !!(goal?.done?.length || goal?.needs?.length);

const mineOf = (brief, user) => { const open = access(brief); return (users) => !user || open(users, user); };

function seenOn(page, mine) {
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

/** The links this person can use on a page, and that lead to a page they may open. */
export function usable(map, brief, user, pageId) {
  const mine = mineOf(brief, user);
  const page = map.pages.find((p) => p.id === pageId);
  if (!page || !mine(page.users)) return [];
  return page.links.filter((l) => !l.external && mine(l.users) && map.pages.some((p) => p.id === l.to && mine(p.users)));
}

/**
 * The shortest way to reach a goal from a page, as the pages passed and the links used. Null when there is none.
 * With `unconditional`, only links that are always there. With `blind`, only ways that finish without having seen everything the goal needs.
 */
export function wayTo(map, brief, goal, user, from, { seen = [], clicks = 0, blind = false, unconditional = false } = {}) {
  const pages = new Map(map.pages.map((p) => [p.id, p]));
  const mine = mineOf(brief, user);
  const finish = finishOf(map, brief, goal, user);
  if (!pages.has(from) || !mine(pages.get(from).users)) return null;
  const relevant = (id, before) => new Set([...before, ...seenOn(pages.get(id), mine).filter((x) => goal.needs.includes(x))]);
  const key = (s) => `${s.page}|${[...s.seen].sort().join()}|${s.clicks > 0}`;
  const start = { page: from, seen: relevant(from, seen), clicks, links: [], pages: [from] };
  const known = new Set([key(start)]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i];
    if (!blind && finish.byPage(s.page, s.seen, s.clicks)) return s;
    const links = usable(map, brief, user, s.page).filter((l) => !unconditional || !l.when);
    const missing = goal.needs.filter((n) => !s.seen.has(n));
    const last = links.find((l) => finish.byClick(s.page, l));
    if (last && (!blind || missing.length)) return { ...s, links: [...s.links, last], pages: [...s.pages, last.to], missing };
    for (const l of links) {
      const next = { page: l.to, seen: relevant(l.to, s.seen), clicks: s.clicks + 1, links: [...s.links, l], pages: [...s.pages, l.to] };
      if (!known.has(key(next))) { known.add(key(next)); queue.push(next); }
    }
  }
  return null;
}

/** How good a click is: 'right' brings the goal closer, 'detour' keeps it as far away, 'wrong' takes it further. */
export function judge(map, brief, goal, user, from, link, seen = []) {
  // Each outcome counts by itself: rejecting may take a click more than approving, and is just as right.
  if (goal.done.length > 1) {
    const each = goal.done.map((d) => judge(map, brief, { ...goal, done: [d] }, user, from, link, seen));
    return ['right', 'detour', 'wrong'].find((r) => each.includes(r));
  }
  if (finishOf(map, brief, goal, user).byClick(from, link)) return 'right';
  const now = wayTo(map, brief, goal, user, from, { seen });
  const then = usable(map, brief, user, from).includes(link) ? wayTo(map, brief, goal, user, link.to, { seen: now ? [...now.seen, ...seen] : seen, clicks: 1 }) : null;
  if (!now || !then) return 'wrong';
  const left = then.links.length - now.links.length;
  return left < 0 ? 'right' : left === 0 ? 'detour' : 'wrong';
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

const FILLER = new Set(['a', 'an', 'the', 'all', 'my', 'your', 'this', 'one', 'view', 'see', 'open', 'show', 'go', 'to', 'i', 'you', 'have', 'already', 'no', 'not', 'yet', 'do', 'it', 'is', 'and', 'of', 'in']);
export const core = (label) => label.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !FILLER.has(w)).map((w) => w.replace(/ies$/, 'y').replace(/s$/, '')).sort().join(' ');
const VAGUE = new Set(['more', 'click here', 'here', 'detail', 'more detail', 'manage', 'other', 'option', 'link', 'page', 'item', 'read more', 'more read', 'info', 'information']);

/** Failures that can be worked out from the map alone, for every goal and everyone who has it. */
export function goalFindings(map, brief, goals) {
  const found = new Map();
  const add = (level, rule, message, pages, user) => {
    const k = `${rule}|${message}`;
    if (!found.has(k)) found.set(k, { level, rule, message, pages, users: [] });
    if (user) found.get(k).users.push(user.name);
  };
  const name = (id) => map.pages.find((p) => p.id === id)?.title ?? id;
  const people = brief?.users ?? [];
  const does = new Set(map.pages.flatMap((p) => p.links.flatMap((l) => l.does)));
  const shows = new Set(map.pages.flatMap((p) => p.shows.flatMap((s) => s.ids)));

  const agreed = agreedWords(brief);
  const named = new Set(agreed.flatMap((w) => tokens(w.word)).map(core));
  const small = smallWords([...agreed.map((w) => w.meaning), ...(brief?.goals ?? []).flatMap((g) => [g.text, g.start ?? '']), ...map.pages.flatMap((p) => [p.summary, ...p.contains, ...p.links.filter((l) => !l.global).map((l) => l.label)])]);
  const telling = (text) => new Set(core(tokens(text).filter((w) => named.has(core(w)) || !small(w)).join(' ')).split(' ').filter((w) => w && !/^\d+$/.test(w)));

  for (const goal of goals) {
    // A situation that uses the words on the links gives the answer away. The agreed words alone do not: they are everywhere.
    const told = telling(goal.start ?? '');
    const given = [...new Set(map.pages.flatMap((p) => p.links.map((l) => l.label)))].filter((l) => {
      const own = [...telling(l)];
      const same = own.filter((w) => told.has(w));
      return same.length > 1 && same.length >= own.length / 2 && same.some((w) => !named.has(w));
    });
    if (given.length) add('warn', 'gives-away', `The situation of ${goal.id} uses the text of a link: ${given.map((l) => `"${l}"`).join(', ')}. Say it as someone would who has never seen the app`, []);
    if (!isFormal(goal)) { add('info', 'no-finish', `${goal.id} "${goal.text}" does not say when it is reached (data-done or data-needs), so only its journeys count: when is somebody done?`, []); continue; }
    if (goal.done.length && !goal.done.some((d) => does.has(d))) { add('error', 'goal-undoable', `Nothing in the map does what ${goal.id} "${goal.text}" needs: no action has data-does="${goal.done.join('" or "')}"`, []); continue; }
    for (const n of goal.needs) if (!shows.has(n)) add('error', 'never-shown', `${goal.id} "${goal.text}" needs "${n}", but no page shows it`, []);
    const starts = [...new Set(map.journeys.filter((j) => j.goal === goal.id && j.steps.length).map((j) => j.steps[0]))];
    for (const u of goal.users.length ? people.filter((x) => goal.users.includes(x.id)) : [null]) {
      for (const start of starts.length ? starts : ['index.html']) {
        const way = wayTo(map, brief, goal, u?.id, start);
        if (!way) { add('error', 'goal-blocked', `${goal.id} "${goal.text}" cannot be reached from ${name(start)}`, [start], u); continue; }
        const iffy = way.links.find((l) => l.when);
        if (iffy && !wayTo(map, brief, goal, u?.id, start, { unconditional: true })) add('info', 'conditional-only', `${goal.id} "${goal.text}" only works when ${iffy.when} ("${iffy.label}"): what do they see when it is not so?`, [], u);
        if (!goal.done.length) continue;
        const blind = wayTo(map, brief, goal, u?.id, start, { blind: true });
        const missing = blind?.missing.filter((n) => shows.has(n));
        if (missing?.length) add('warn', 'blind-decision', `"${blind.links[blind.links.length - 1].label}" on ${name(blind.page)} can be used without having seen ${missing.map((m) => `"${m}"`).join(', ')}: show it there`, [blind.page], u);
      }
    }
  }

  const answers = new Set(map.pages.flatMap((p) => p.confirms.flatMap((c) => c.ids)));
  for (const u of people.length ? people : [null]) {
    const mine = mineOf(brief, u?.id);
    for (const p of map.pages.filter((x) => mine(x.users))) {
      const links = usable(map, brief, u?.id, p.id);
      for (const l of links.filter((x) => x.kind === 'action' && x.does.length)) {
        const target = map.pages.find((x) => x.id === l.to);
        const told = target.confirms.some((c) => mine(c.users) && c.ids.some((x) => l.does.includes(x)));
        if (!told) add('warn', 'no-confirmation', `After "${l.label}" on ${p.title}, ${target.title} does not say that it worked${l.does.some((d) => answers.has(d)) ? '' : ' (data-confirms)'}`, [p.id, l.to], u);
      }
      const doors = new Map();
      // The text names the thing and says which are meant, or of what: that is not a second door.
      const narrowed = (l) => {
        const target = map.pages.find((x) => x.id === l.to);
        const its = agreed.filter((w) => w.id && (w.id === target.item || target.collections.includes(w.id)));
        return its.length && (l.label.toLowerCase().includes(target.title.toLowerCase()) || its.some((w) => says(l.label, w))) && core(l.label) !== core(target.title);
      };
      for (const l of links.filter((x) => x.kind === 'go' && x.to !== p.id && !narrowed(x))) doors.set(l.to, new Set([...(doors.get(l.to) ?? []), l.label]));
      for (const labels of doors.values()) if (labels.size > 1) add(p.collections.length || p.id === 'index.html' ? 'warn' : 'info', 'two-doors', `On ${p.title}, ${[...labels].map((x) => `"${x}"`).join(' and ')} lead to the same page`, [p.id], u);
      const byCore = new Map();
      for (const l of links) { const k = core(l.label) && `${core(l.label)}|${wordsIn(l.label, agreed)[0]?.word ?? ''}`; if (k) byCore.set(k, [...(byCore.get(k) ?? []), l]); }
      const about = (l) => map.pages.find((x) => x.id === l.to);
      for (const group of byCore.values()) {
        // "Loans" and "Loan" are the list and one from it, which is what people expect.
        const same = group.filter((l) => !about(l).item || !group.some((o) => o.to !== l.to && about(o).collections.includes(about(l).item)));
        const labels = [...new Set(same.map((l) => l.label))];
        if (labels.length > 1 && new Set(same.map((l) => l.to)).size > 1) add(p.collections.length || p.id === 'index.html' ? 'warn' : 'info', 'look-alike', `On ${p.title}, ${labels.map((x) => `"${x}"`).join(' and ')} look alike but lead to different pages`, [p.id], u);
      }
    }
  }
  for (const p of map.pages) for (const l of p.links) if (VAGUE.has(core(l.label)) && l.label) add('warn', 'vague-label', `"${l.label}" on ${p.title} does not say where it goes`, [p.id]);

  const everyone = people.length;
  return [...found.values()].map(({ users, ...f }) => {
    const who = [...new Set(users)];
    return { ...f, message: who.length && who.length < everyone ? `${f.message} (as ${who.join(', ')})` : f.message };
  });
}
