// What somebody who has never heard of Unmaze gets to see of a map: what it is for, for whom, the words, the parts and the paths. As plain data.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { access, analyseMap } from './analyse.mjs';
import { iconOf, wordOfPage } from './icons.mjs';
import { all, parseHtml, text } from './parse.mjs';
import { firstMap } from './render.mjs';
import { fill, speak } from './speak.mjs';
import { groupsOf, model } from './views.mjs';
import { agreedWords, wordOfId } from './words.mjs';

/** The number of a page in the html file, which is also how the paths point at it. */
export const pageNumber = (map, id) => map.pages.findIndex((p) => p.id === id) + 1;

export function storyOf(unmaze, { version = null, author = '', date = '' } = {}) {
  const { brief } = unmaze, map = firstMap(unmaze), say = speak(brief.lang), agreed = agreedWords(brief), open = access(brief);
  const a = analyseMap(map, brief), sees = (lists) => brief.users.filter((u) => lists.every((l) => open(l, u.id))).map((u) => u.id);
  const person = (id) => brief.users.findIndex((u) => u.id === id);
  const people = brief.users.map((u) => ({ name: u.name, about: u.about, icon: iconOf(agreed.find((w) => w.id === u.id || w.word.toLowerCase() === u.name.toLowerCase())) }));
  const words = [...brief.words.map((w) => ({ ...agreed.find((x) => x.word === w.word), own: w })), ...agreed.filter((w) => !brief.words.some((x) => x.word === w.word)).map((w) => ({ ...w, own: null }))]
    .map((w) => ({ word: w.word, meaning: w.meaning, icon: iconOf(w), person: people.some((p) => p.name === w.word), of: (w.own?.of ?? []).map((id, i) => ({ as: w.own.ofAs[i] ?? say.belongs, word: wordOfId(id, brief, agreed)?.word ?? id })) }));

  const home = (page) => (page.id === 'index.html' ? iconOf({ icon: 'home' }) : null);
  const kind = (p) => (p.collections.length ? 0 : p.item ? 1 : 2); // the list first, then one of them, then what is done with it
  // The parts of the app: its pages by the thing they are about, in the order of the words.
  const m = model({ map, a, brief, agreed, sees, site: null }), order = (g) => (g.pages.some((p) => p.id === 'index.html') ? -1 : g.key === 'other' ? 999 : g.word ? words.findIndex((w) => w.word === g.word.word) : 500);
  const parts = groupsOf(m, agreed).sort((g, h) => order(g) - order(h)).map((g) => ({
    name: g.key === 'other' && g.pages.length > 1 ? say.other : g.name, icon: iconOf(g.word) ?? (g.pages.length === 1 ? home(g.pages[0].p) : null), pages: [...g.pages].sort((x, y) => kind(x.p) - kind(y.p)).map((p) => ({ title: p.title, at: pageNumber(map, p.id) })), people: [...new Set(g.pages.flatMap((p) => p.for))].map(person).sort((x, y) => x - y),
  }));

  // What a page says to all of these people, not what is only for one of them.
  const list = (s) => (s ?? '').split(/[\s,]+/).filter(Boolean);
  function saysTo(page, users) {
    const tree = parseHtml(readFileSync(join(unmaze.dir, 'maps', map.name, page.id), 'utf8')), mine = (n) => users.every((u) => open(list(n.attrs['data-users']), u));
    const holds = all(tree, (n) => list(n.attrs.class).includes('contains')).filter(mine).flatMap((n) => all(n, (c) => c.tag === 'li' && c.attrs['data-confirms'] == null)).filter(mine);
    return { about: text(all(tree, (n) => n.tag === 'p').find(mine)) || page.summary, holds: holds.map(text) };
  }
  const pageOf = (id) => map.pages.find((p) => p.id === id);
  function stepsOf(j, users) {
    const user = users[0], out = [];
    j.steps.forEach((id, i) => {
      const page = pageOf(id), last = i && pageOf(j.steps[i - 1]);
      const links = last ? last.links.filter((l) => l.to === id && (!user || open(l.users, user))) : [];
      // When something is done here that is what counts, then a link of the page itself, then the menu.
      const link = links.find((l) => l.kind === 'action') ?? links.find((l) => !l.global) ?? links[0], by = link?.label ?? null;
      if (last === page) out.at(-1).then = by;
      else out.push({ title: page.title, ...saysTo(page, users), icon: iconOf(wordOfPage(page, agreed)) ?? home(page), at: pageNumber(map, id), by });
    });
    return out;
  }
  const goals = [], undrawn = [];
  for (const g of brief.goals) {
    const own = a.journeys.filter((j) => j.goal === g.id && j.ok && j.steps.length);
    if (!own.length) { undrawn.push(g.text); continue; }
    // Two kinds of people can get there in another way, or tap something else on the same way. Who goes the same way shares a path.
    const listed = g.users.filter((u) => person(u) >= 0), all = listed.length ? listed : brief.users.map((u) => u.id), paths = [], known = [];
    const wayOf = (j, users) => { const key = JSON.stringify(stepsOf(j, users).map((s) => [s.at, s.by, s.then])); return known.includes(key) ? known.indexOf(key) : known.push(key) - 1; };
    for (const u of all) {
      const can = own.filter((j) => j.works[u]), ways = [...new Set(can.map((j) => wayOf(j, [u])))];
      if (!can.length) { if (listed.length) undrawn.push(`${g.text} (${brief.users[person(u)].name})`); continue; }
      const same = paths.find((p) => p.ways[0] === ways[0]);
      if (same) { same.users.push(u); same.ways = [...new Set([...same.ways, ...ways])]; } else paths.push({ j: can[0], users: [u], ways });
    }
    if (!paths.length) paths.push({ j: own[0], users: [], ways: own.map((j) => wayOf(j, [])) });
    // `ways` are the numbers of the ways these people can go, the one that is shown first.
    for (const { j, users, ways } of paths) goals.push({ id: g.id, text: g.text, start: g.start, people: !listed.length && users.length === all.length ? [] : users.map(person), steps: stepsOf(j, users), ways: [...new Set(ways)] });
  }
  return {
    lang: brief.lang, rtl: brief.dir ? brief.dir === 'rtl' : /^(ar|he|fa|ur|ps|yi|dv|sd|ug|ckb)\b/i.test(brief.lang), say, app: brief.name, purpose: brief.purpose, map: { name: map.name, title: map.title, idea: map.idea }, by: [version && fill(say.version, { x: version }), author, date].filter(Boolean).join(' · '),
    people, words, parts, goals, undrawn, pages: map.pages.length,
  };
}
