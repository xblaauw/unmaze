// Versions of the work, one for each decision, so that the difference between two neighbours is that decision.
import { createHash, randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { everyone, once, same } from './changes.mjs';
import { nextStep } from './next.mjs';
import { readUnmaze } from './parse.mjs';
import { KEPT, MOVING, appName, appOf, appsIn, authorOf, halfway, oneLine, readJson, safeName, sameLines } from './place.mjs';
import { readEvents, sessionFiles } from './report.mjs';
import { pack, sourcesOf, writeFolder } from './share.mjs';

const uniq = (list) => [...new Set(list)];
const equal = (x, y) => JSON.stringify(x) === JSON.stringify(y);

const by = (list, key) => new Map(list.map((x) => [key(x), x]));
const linkText = (l) => `"${l.label}"${l.when ? `, only when ${l.when}` : ''}${l.users.length ? `, for ${l.users.join(', ')}` : ''}`;
const linkKey = (l) => JSON.stringify([l.to, l.label, l.when, l.global, [...l.users].sort()]);
const lines = (p) => uniq([p.summary, ...p.lines.map((l) => (l.users.length ? `${l.text} (for ${everyone(l.users)})` : l.text))].filter(Boolean));
const wordKey = (w) => w.id ?? w.word;
const states = (brief) => new Map((brief?.lives ?? []).flatMap((x) => x.states.map((s) => [`${x.thing} > ${s.id ?? s.text}`, { ...s, thing: x.thing }])));
const relations = (brief) => new Map((brief?.words ?? []).flatMap((w) => w.of.map((of, i) => [`${wordKey(w)} > ${of}`, { word: wordKey(w), of, as: w.ofAs[i] || 'belongs to' }])));

/**
 * Every difference, each with a name (`id`) that says what it is about: "page loan.html", "link a.html > b.html".
 * The id of a page, word, person or goal is its identity. With the same id and another name it is renamed; anything else is gone and new.
 * `on` says where it is in a drawing. `with` names the page or word it came along with.
 */
export function differences(before, after) {
  const out = [];
  const add = (what, key, kind, name, was, now, on = {}, more = {}) => out.push({ id: `${what} ${key}`, what, kind, name, was, now, on, ...more });
  /** Goes through two lists that belong together by key; `each` looks at what is in both. */
  const both = (what, old, now, { name, on, text = () => null, come = () => [], each }) => {
    for (const [k, x] of now) if (!old.has(k)) add(what, k, 'new', name(x), null, text(x), on(x, k), { with: come(x) });
    for (const [k, x] of old) if (!now.has(k)) add(what, k, 'gone', name(x), text(x), null, on(x, k), { with: come(x) });
    for (const [k, x] of now) if (old.has(k)) each(old.get(k), x, k);
  };
  const [a, b] = [before.brief, after.brief];

  const words = [a, b].map((x) => by(x?.words ?? [], wordKey));
  both('word', ...words, {
    name: (w) => w.word, on: (w, k) => ({ word: k }), text: (w) => w.meaning,
    each(was, w, k) {
      if (was.word !== w.word) add('word', k, 'changed', w.word, was.word, w.word, { word: k });
      if (was.meaning !== w.meaning) add('meaning', k, 'changed', w.word, was.meaning, w.meaning, { word: k });
      if (!same(was.not, w.not)) add('not', k, 'changed', w.word, was.not.join(', ') || 'nothing', w.not.join(', ') || 'nothing', { word: k });
    },
  });
  const called = (id) => words[1].get(id)?.word ?? words[0].get(id)?.word ?? [b, a].flatMap((x) => x?.users ?? []).find((u) => u.id === id)?.name ?? id;
  both('belongs', relations(a), relations(b), {
    name: (r) => `${called(r.word)} → ${called(r.of)}`, on: (r) => ({ word: r.word, of: r.of }), text: (r) => (r.as === 'belongs to' ? null : r.as), come: (r) => [`word ${r.word}`, `word ${r.of}`],
    each(was, r, k) { if (was.as !== r.as) add('belongs', k, 'changed', `${called(r.word)} → ${called(r.of)}`, was.as, r.as, { word: r.word, of: r.of }); },
  });
  both('state', states(a), states(b), {
    name: (s) => `${called(s.thing)}: ${s.text}`, on: (s, k) => ({ state: k }), come: (s) => [`word ${s.thing}`],
    each(was, s, k) {
      const say = (x) => `${x.text}${x.by.length ? `, by ${x.by.map(called).join(', ')}` : ''}`;
      if (say(was) !== say(s)) add('state', k, 'changed', `${called(s.thing)}: ${s.text}`, say(was), say(s), { state: k });
    },
  });
  const icons = [...words[1]].filter(([k, w]) => words[0].has(k) && words[0].get(k).icon !== w.icon).map(([, w]) => w.word);
  if (icons.length) add('icons', 'words', 'changed', icons.join(', '), null, null);

  both('person', ...[a, b].map((x) => by(x?.users ?? [], (u) => u.id)), {
    name: (u) => u.name, on: () => ({}), text: (u) => u.about,
    each(was, u, k) { if (was.name !== u.name || was.about !== u.about) add('person', k, 'changed', u.name, `${was.name}: ${was.about}`, `${u.name}: ${u.about}`); },
  });

  const pages = [before, after].map((x) => by(x.map.pages, (p) => p.id));
  const title = (id) => pages[1].get(id)?.title ?? pages[0].get(id)?.title ?? id;
  const about = (p) => uniq([p.item, ...p.collections].filter(Boolean)).map(called).join(', ') || 'no agreed word';
  both('page', ...pages, {
    name: (p) => p.title, on: (p) => ({ page: p.id }), text: (p) => p.summary,
    each(was, p, k) {
      const on = { page: k };
      if (was.title !== p.title) add('page', k, 'changed', p.title, was.title, p.title, on);
      if (!same(was.users, p.users)) add('access', k, 'changed', p.title, everyone(was.users.map(called)), everyone(p.users.map(called)), on);
      if (about(was) !== about(p)) add('about', k, 'changed', p.title, about(was), about(p), on);
      const [x, y] = [lines(was), lines(p)], gone = x.filter((l) => !y.includes(l)), fresh = y.filter((l) => !x.includes(l));
      if (gone.length || fresh.length || was.plain !== p.plain) add('text', k, 'changed', p.title, gone, gone.length || fresh.length ? fresh : same(x, y) && !equal(x, y) ? ['The same lines, in another order'] : ['Something outside the summary and the list of what is on it'], on);
    },
  });

  // Links, for each two pages. The menu is the same on every page, so there it counts once.
  const nav = [before, after].map((x) => by(once(x.map.pages.flatMap((p) => p.links.filter((l) => l.global))), (l) => l.to));
  both('nav', ...nav, {
    name: (l) => l.label, on: (l) => ({ page: l.to }), text: linkText, come: (l) => [`page ${l.to}`],
    each(was, l, k) { if (linkText(was) !== linkText(l)) add('nav', k, 'changed', l.label, linkText(was), linkText(l), { page: k }); },
  });
  const links = [before, after].map((x) => {
    const pairs = new Map();
    for (const p of x.map.pages) for (const l of p.links.filter((y) => !y.global)) { const k = `${p.id} > ${l.to}`; pairs.set(k, { from: p.id, to: l.to, list: [...(pairs.get(k)?.list ?? []), l] }); }
    return pairs;
  });
  const say = (x) => uniq(x.list.map(linkText)).sort().join(' / ');
  both('link', ...links, {
    name: (x) => `${title(x.from)} → ${title(x.to)}`, on: ({ from, to }) => ({ from, to }), text: say, come: (x) => [`page ${x.from}`, `page ${x.to}`],
    each(was, x, k) { if (say(was) !== say(x)) add('link', k, 'changed', `${title(x.from)} → ${title(x.to)}`, say(was), say(x), { from: x.from, to: x.to }); },
  });

  const goals = [before, after].map((x) => by((x.brief?.goals ?? []).map((g) => ({ ...g, way: x.map.journeys.filter((j) => j.goal === g.id).map((j) => j.steps.map(title).join(' → ')) })), (g) => g.id));
  both('goal', ...goals, {
    name: (g) => `${g.id} ${g.text}`, on: () => ({}), text: (g) => g.way.join(' / ') || null,
    each(was, g, k) {
      const say = (x) => `${x.text} (${x.users.map(called).join(', ')})`;
      if (say(was) !== say(g)) add('goal', k, 'changed', `${g.id} ${g.text}`, say(was), say(g));
      if (!equal(was.way, g.way)) add('way', k, 'changed', `${g.id} ${g.text}`, was.way.join(' / ') || 'no journey', g.way.join(' / ') || 'no journey');
    },
  });

  // What came along with a new page or word is explained by it. Only when that page or word is itself new or gone in the same way.
  const kinds = new Map(out.map((d) => [d.id, d.kind]));
  for (const d of out) d.with = (d.with ?? []).filter((id) => kinds.get(id) === d.kind);
  return out;
}

/** All versions in one, to be laid out once, so that nothing moves between them. What is not in all of them says with `in` where it is; what had several names has them in `names`. */
export function unite(list) {
  const all = list.length;
  // The last version says how a thing is; what is gone by then comes after it.
  const join2 = (lists, key, name = null, mix = (x) => x) => {
    const found = new Map();
    for (let i = all - 1; i >= 0; i--) {
      for (const x of lists[i] ?? []) {
        const k = key(x);
        if (!found.has(k)) found.set(k, []);
        if (found.get(k).at(-1)?.[0] !== i) found.get(k).push([i, x]);
      }
    }
    return [...found.values()].map((seen) => {
      const names = name && uniq(seen.map(([, y]) => name(y))).map((text) => ({ text, in: seen.filter(([, y]) => name(y) === text).map(([i]) => i).reverse() }));
      return { ...mix(seen[0][1], seen), ...(seen.length < all ? { in: seen.map(([i]) => i).reverse() } : {}), ...(names?.length > 1 ? { names } : {}) };
    });
  };
  const each = (seen, get) => { const out = []; for (const [i, x] of seen) out[i] = get(x); return out; };
  const pages = join2(list.map((v) => v.map.pages), (p) => p.id, (p) => p.title, (p, seen) => ({ ...p, links: join2(each(seen, (x) => x.links), linkKey) }));
  const map = { ...list.at(-1).map, pages, journeys: [] }, briefs = list.map((v) => v.brief), last = briefs.findLast((b) => b);
  if (!last) return { map, brief: null };
  const words = join2(briefs.map((b) => b?.words), wordKey, (w) => w.word, (w, seen) => {
    const of = new Map();
    for (const [, x] of seen) x.of.forEach((id, i) => { if (!of.has(id)) of.set(id, x.ofAs[i] ?? ''); });
    return { ...w, of: [...of.keys()], ofAs: [...of.values()] };
  });
  const lives = uniq(briefs.flatMap((b) => b?.lives ?? []).map((x) => x.thing)).map((thing) => ({ thing, states: join2(briefs.map((b) => (b?.lives ?? []).filter((l) => l.thing === thing).flatMap((l) => l.states)), (s) => s.id ?? s.text, (s) => s.text) }));
  return { map, brief: { ...last, users: join2(briefs.map((b) => b?.users), (u) => u.id), goals: [], words, lives } };
}

/** In which versions each relation between two words is, for those that are not in all of them. */
export function relationsIn(list) {
  const keys = list.map((v) => [...relations(v.brief).keys()]);
  return Object.fromEntries(uniq(keys.flat()).map((k) => [k, keys.flatMap((x, i) => (x.includes(k) ? [i] : []))]).filter(([, where]) => where.length < list.length));
}

const count = (n, one, more = `${one}s`) => (n ? [`${n} ${n === 1 ? one : more}`] : []);
/** "1 word, 2 pages, 6 links": each thing once, whatever changed about it. */
export function counts(parts) {
  const n = (...whats) => uniq(parts.filter((d) => whats.includes(d.what)).map((d) => (d.on.of ? d.id : d.on.state ? d.on.state.split(' > ')[0] : d.on.word ?? d.on.page ?? d.id))).length;
  return [...count(n('word', 'meaning', 'not', 'state'), 'word'), ...count(n('belongs'), 'relation'), ...count(n('page', 'access', 'about'), 'page'), ...count(n('nav'), 'menu item'), ...count(n('link'), 'link'), ...count(uniq(parts.filter((d) => ['goal', 'way'].includes(d.what)).map((d) => d.id.split(' ')[1])).length, 'goal'),
    ...count(n('person'), 'user type'), ...count(n('icons'), 'set of icons', 'sets of icons'), ...(n('text') ? [`text on ${count(n('text'), 'page')}`] : [])].join(', ');
}

const REST = [
  ['New words', (d) => d.what === 'word' && d.kind === 'new'], ['Words that are gone', (d) => d.what === 'word' && d.kind === 'gone'], ['Words with another name', (d) => d.what === 'word'],
  ['What the words mean', (d) => ['meaning', 'not', 'belongs', 'state'].includes(d.what)],
  ['New pages', (d) => d.what === 'page' && d.kind === 'new'], ['Pages that are gone', (d) => d.what === 'page' && d.kind === 'gone'], ['Pages with another title', (d) => d.what === 'page'],
  ['Who can open a page, and what it is about', (d) => ['access', 'about'].includes(d.what)], ['The menu', (d) => d.what === 'nav'],
  ['New links', (d) => d.what === 'link' && d.kind === 'new'], ['Links that are gone', (d) => d.what === 'link' && d.kind === 'gone'], ['Links that say something else', (d) => d.what === 'link'],
  ['Goals and their paths', (d) => ['goal', 'way'].includes(d.what)], ['User types', (d) => d.what === 'person'], ['Icons', (d) => d.what === 'icons'], ['Only the text on a page', (d) => d.what === 'text'],
];

/** What nobody kept as a decision, by kind. What came along with a new page or word stays with it. */
function byKind(diffs) {
  const known = new Map(diffs.map((d) => [d.id, d]));
  const kindOf = (d, seen = []) => { const host = d.with.find((id) => !seen.includes(id)); return host ? kindOf(known.get(host), [...seen, d.id]) : REST.findIndex(([, test]) => test(d)); };
  return REST.map(([title], i) => ({ title, parts: diffs.filter((d) => kindOf(d) === i) })).filter((g) => g.parts.length);
}

/** Tells whether two folders hold the same brief and maps. The idea and the log are talk about it, and no decision by themselves. */
export function contentOf(dir) {
  const files = existsSync(join(dir, 'brief.html')) ? ['brief.html'] : [], maps = join(dir, 'maps');
  if (existsSync(maps)) for (const m of readdirSync(maps, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) files.push(...readdirSync(join(maps, m)).filter((f) => f.endsWith('.html')).map((f) => `maps/${m}/${f}`));
  return contentOfFiles(files.map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
}
/** What counts as the content of a version: the brief and the pages. */
export const isContent = (f) => /^(brief\.html|maps\/[^/]+\/[^/]+\.html)$/.test(f);
/** The same for [path, text] pairs that are not in a folder yet. Git and editors on Windows change the line endings, and that is no change. */
export function contentOfFiles(files) {
  const hash = createHash('sha256');
  for (const pair of files.filter(([f]) => isContent(f)).sort(([a], [b]) => (a < b ? -1 : 1))) hash.update(JSON.stringify(pair.map(sameLines)));
  return hash.digest('hex');
}

const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const day = (at) => `${at.getDate()} ${MONTHS[at.getMonth()]}`;
const date = (x) => { const at = new Date(x); return typeof x !== 'string' || Number.isNaN(+at) ? null : at; };

const numberOf = (folder) => Number(folder.match(KEPT)[1]);
/**
 * The kept versions, the first one first. The layout of before has none. `id` is the folder; `uid` stays the same wherever the version goes.
 * `after` holds the uid of every version it came from, the first one first, also of those that are not here. `aside` is one that came with a zip, and that the work here does not go on from.
 */
export function versionsOf(dir) {
  const app = appOf(dir);
  if (!app) return [];
  const list = readdirSync(app).filter((f) => KEPT.test(f) && existsSync(join(app, f, 'unmaze.json'))).map((f) => {
    const x = readJson(join(app, f, 'unmaze.json')), say = (y) => (typeof y === 'string' && y ? y : null);
    return { n: numberOf(f), id: f, dir: join(app, f, 'unmaze'), title: say(x.title) ?? f, at: date(x.kept), author: say(x.author), uid: say(x.id), app: say(x.app),
      from: say(x.from), after: Array.isArray(x.after) ? x.after.filter(say) : null, step: x.step, kept: say(x.kept), received: !!say(x.received) };
  }).sort((a, b) => a.n - b.n);
  const known = new Map(list.map((v) => [v.uid, v]));
  const after = (v, seen = []) => v.after ?? (!v.from || seen.includes(v.from) ? [] : [...(known.has(v.from) ? after(known.get(v.from), [...seen, v.from]) : []), v.from]);
  const base = known.get(readJson(join(dir, GOES_ON)).from), line = base && [...after(base), base.uid];
  return list.map((v) => ({ ...v, after: after(v), aside: v.received && !!line && !line.includes(v.uid) }));
}

/** now/ remembers of which app it is, and from which version it goes on. Numbers and names are for people; these ids are not. */
const GOES_ON = 'goes-on-from.json';
export const goesOn = (dir, what) => writeFileSync(join(dir, GOES_ON), `${JSON.stringify({ app: what?.app ?? randomUUID(), from: what?.from ?? null }, null, 2)}\n`);

export const appId = (dir) => readJson(join(dir, GOES_ON)).app ?? versionsOf(dir).at(-1)?.app ?? null;
/** The version that now/ goes on from. Not always the last one: one from somebody else can lie beside it. */
export function baseOf(dir) {
  const list = versionsOf(dir), { from } = readJson(join(dir, GOES_ON));
  return list.find((v) => from && v.uid === from) ?? list.findLast((v) => !v.aside) ?? null;
}
/** Whether the work holds anything that is not in the version it goes on from. */
export const notKept = (dir, base = baseOf(dir)) => !base || contentOf(base.dir) !== contentOf(dir);

/**
 * Writes one version in the folder of an app: with its own number, or the next free one when that is taken. It is never changed after that.
 * It is a shared zip of the kind "work", unpacked. `about` is what its unmaze.json says of it. `images` are pictures that came along: they are not content, and can also be made later.
 */
export function placeVersion(app, sources, about, aside = false, images = []) {
  const taken = readdirSync(app).filter((f) => KEPT.test(f)).map(numberOf);
  const n = about.number && !taken.includes(about.number) ? about.number : Math.max(0, ...taken) + 1;
  const from = aside ? `-${about.author ? `from-${safeName(about.author, 'elsewhere').slice(0, 20)}` : 'received'}` : '';
  const id = `${String(n).padStart(3, '0')}-${safeName(safeName(about.title, 'version').slice(0, 40 - from.length), 'version')}${from}`, dir = join(app, id), work = join(dir, 'unmaze');
  writeFolder(sources, work);
  // unmaze.json comes last: without it, the folder does not count.
  const { files } = pack(work, `${id}.zip`, { author: about.author ?? '', about: { ...about, number: n } });
  writeFolder([...files.filter(([f]) => !f.startsWith('unmaze')), ...images], dir);
  writeFolder(files.filter(([f]) => f === 'unmaze.json'), dir);
  return versionsOf(join(app, 'now')).find((v) => v.id === id);
}

/** Keeps the work as it is now as one version, named after the decision that led to it. */
export function keep(dir, title, author = authorOf(dir)) {
  const name = oneLine(title, 200);
  if (!appOf(dir)) throw new Error('this folder has the layout of before, which has no place for versions. Run first: unmaze upgrade');
  if (!name) throw new Error('say what was decided, in the agreed words: unmaze keep "Reminder is an agreed word"');
  if (!existsSync(join(dir, 'brief.html'))) throw new Error('there is no brief yet, so there is nothing to keep');
  const base = baseOf(dir);
  if (!notKept(dir, base)) return { same: base };
  const on = readJson(join(dir, GOES_ON)).from ?? null, id = randomUUID(), app = appId(dir) ?? randomUUID();
  pack(dir, 'version.zip'); // what cannot be shared later is not kept: this says why, before anything is written
  const v = placeVersion(appOf(dir), sourcesOf(dir), { app, id, from: base?.uid ?? on, after: base ? [...base.after, base.uid] : on ? [on] : [], title: name, author, kept: new Date().toISOString(), step: nextStep(dir).step });
  goesOn(dir, { app, from: id });
  return v;
}

/** One line that says which version this is, for a text that leaves the computer. The id finds it back, also under another number. */
export const aboutLine = ({ number, title, id }, changed = false) => `Version ${String(number).padStart(3, '0')} "${title}"${changed ? ', with changes after it that are not kept yet' : ''}. Its id: ${id}`;
export function aboutWork(dir) {
  const base = appOf(dir) ? baseOf(dir) : null;
  return base && aboutLine({ number: base.n, title: base.title, id: base.uid }, notKept(dir, base));
}

/** Says in the folder of a walk who walked, and which version. Only work that was not kept yet is copied into it. */
export function markWalk(dir, folder) {
  const base = appOf(dir) ? baseOf(dir) : null, kept = base && !notKept(dir, base);
  if (!kept) for (const part of ['brief.html', 'maps']) if (existsSync(join(dir, part))) cpSync(join(dir, part), join(folder, part), { recursive: true });
  if (appOf(dir)) writeWalk(folder, base, authorOf(dir), !kept);
}
const writeWalk = (folder, version, author, now = false) => writeFileSync(join(folder, 'walk.json'), `${JSON.stringify({ author, version: version?.n ?? null, id: version?.uid ?? null, folder: version?.id ?? null, now }, null, 2)}\n`, { flag: 'wx' });

/**
 * Moves a folder of the layout of before into that of now, and keeps the work in it as the first version. Walks go along as they are.
 * It moves and adds, and never deletes or writes over anything. Until all is moved, now/ has another name: what was stopped halfway is found by that, and goes on.
 */
export function upgrade(root, name, title, author = authorOf(root)) {
  const half = halfway(root), app = join(root, half ?? appName(name)), moving = join(app, MOVING), dir = join(app, 'now'), others = appsIn(root);
  if (existsSync(app) && !existsSync(moving)) throw new Error(`${app} exists already. Give the app another name: unmaze upgrade <name>`);
  // What cannot be kept as a version is said before anything is moved.
  if (existsSync(join(root, 'brief.html'))) try { pack(root, 'version.zip'); } catch (err) { throw new Error(`${err.message.replace(/\.?$/, '.')} Nothing was moved. Repair that first, also in the links to it, and try again`); }
  const place = { feedback: 'walks', rehearsals: 'rehearsals', talks: 'talks' };
  // The work goes first, so that a stop anywhere after that can be seen.
  const list = readdirSync(root).filter((f) => ![...others, 'author.txt', basename(app)].includes(f)).sort((a, b) => (a in place) - (b in place)).map((f) => [join(root, f), join(app, place[f] ?? join(MOVING, f))]);
  mkdirSync(moving, { recursive: true });
  const done = [];
  try {
    for (const [from, to] of [...list, [moving, dir]]) {
      if (existsSync(to)) throw new Error(`${to} exists already`);
      renameSync(from, to);
      done.push([from, to]);
    }
  } catch (err) {
    for (const [from, to] of done.reverse()) renameSync(to, from);
    throw new Error(`${err.message}. Everything is back where it was. Try again when nothing else uses the folder`);
  }
  if (existsSync(join(dir, 'brief.html'))) return { app, dir, version: keep(dir, oneLine(title, 200) || 'Everything so far', author) };
  goesOn(dir);
  return { app, dir, version: null };
}

const versionOfWalk = (versions, { id, version }) => versions.find((v) => (typeof id === 'string' ? v.uid === id : v.n === version));

/** The version of the last walk, one that was handed back if there is any. `skip` is the walk that is going on. A walk of before versions says none. */
function lastWalked(dir, versions, skip) {
  const walks = sessionFiles(dir).filter((f) => basename(dirname(f)) !== skip).reverse(), back = walks.filter((f) => readEvents(f).some((e) => e.type === 'hand-back'));
  return [...back, ...walks].map((f) => versionOfWalk(versions, readJson(join(dirname(f), 'walk.json')))).find(Boolean) ?? null;
}

/**
 * What changed in one map between two versions, kept version by kept version: each is one decision, so each is one line.
 * `from` and `to` are the number or folder of a version, or "now". Without them: from the version last walked, to now.
 * Only versions that go on from each other are gone through one by one. Two that do not are laid next to each other.
 */
export function between(dir, name, from = null, to = null, skip = null) {
  const kept = versionsOf(dir), base = baseOf(dir);
  const all = [...kept, { n: null, id: 'now', dir, title: 'Now', at: null, author: null, after: base ? [...base.after, base.uid] : [] }];
  if (!kept.length) return { all, list: [], groups: [] };
  const find = (what, otherwise) => {
    if (what == null) return otherwise;
    const i = all.findIndex((v) => v.id === what || (v.n != null && v.n === Number(what)));
    if (i < 0) throw new Error(`there is no version "${what}". Versions: ${all.map((v) => v.n ?? v.id).join(', ')}`);
    return i;
  };
  const b = find(to, all.length - 1), last = all[b];
  const line = [...last.after.map((uid) => kept.find((v) => v.uid === uid)).filter(Boolean), last];
  const walked = line.findIndex((v) => v.id === lastWalked(dir, kept, skip)?.id);
  const first = all[find(from, all.indexOf(line[Math.min(line.length - 2, Math.max(0, walked))]))], at = line.indexOf(first);
  if (!first || first === last || (at < 0 && all.indexOf(first) > b)) throw new Error('the first version has to be older than the second');
  const list = at < 0 ? [first, last] : line.slice(at), read = list.map((v) => {
    const u = readUnmaze(v.dir);
    return { brief: u.brief, map: u.maps.find((m) => m.name === name) ?? { name, title: name, idea: '', slice: [], pages: [], journeys: [] } };
  });
  const groups = [];
  for (let i = 1; i < list.length; i++) {
    const v = list[i], diffs = differences(read[i - 1], read[i]);
    const add = (g) => groups.push({ version: v, from: i - 1, to: i, heading: null, ...g, counts: counts(g.parts) });
    // Without a decision to name them after, or with several at once, differences are told apart by their kind.
    const next = v.after.at(-1) === list[i - 1].uid;
    const heading = at < 0 ? `${versionName(v)}, next to ${versionName(first)}` : v.id === 'now' ? 'Not kept as a decision yet' : `${versionName(v)}${next ? '' : ', and the versions before it that are not here'}`;
    if (v.id === 'now' || !next) byKind(diffs).forEach((g) => add({ ...g, heading }));
    else add({ title: v.title, parts: diffs });
  }
  return { all, list, read, groups, from: list[0], to: list.at(-1) };
}

export const versionName = (v) => (v.id === 'now' ? 'now' : `${String(v.n).padStart(3, '0')} ${v.title}${v.aside ? (v.author ? ` (from ${v.author})` : ' (received)') : ''}`);
/** "Kim, 28 December": who kept it, and when. */
export const byWhom = (v) => [v.author, v.at && day(v.at)].filter(Boolean).join(', ');

export function versionText(v, name) {
  const sign = { new: '+', gone: '-', changed: '~' }, flat = (x) => (Array.isArray(x) ? x.join(' | ') : x);
  const out = [`${name}: from ${versionName(v.from)}, to ${versionName(v.to)}`];
  let heading = null;
  for (const g of v.groups) {
    if (g.heading !== heading && g.heading) out.push('', g.heading.toUpperCase());
    heading = g.heading;
    out.push('', `${g.heading ? g.title : [versionName(g.version), byWhom(g.version)].filter(Boolean).join(', ')} (${g.counts || 'nothing in this map or its words'})`);
    for (const d of g.parts) {
      out.push(`  ${sign[d.kind]} ${d.id}  "${d.name}"`);
      if (d.kind === 'changed') { if (flat(d.was)) out.push(`      was: ${flat(d.was)}`); if (flat(d.now)) out.push(`      now: ${flat(d.now)}`); }
    }
  }
  if (!v.groups.length) out.push('Nothing changed.');
  return out.join('\n');
}
