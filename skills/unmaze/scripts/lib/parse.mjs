// Reads an unmaze folder: brief.html plus maps/<name>/*.html. No dependencies.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { blockOf, blockText } from './blocks.mjs';

const VOID = new Set(['meta', 'link', 'br', 'hr', 'img', 'input', 'area', 'base', 'col', 'embed', 'source', 'track', 'wbr']);
const DEEP = 500; // no page needs more levels, and what reads the tree must not run out of room
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rarr: '→', larr: '←', mdash: '—', ndash: '–', hellip: '…' };

const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
  if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? all;
  const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

/** Small tree parser for the plain HTML unmaze files use. */
export function parseHtml(source) {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const src = source.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '');
  const token = /<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|<![^>]*>|([^<]+|<)/gi;
  for (let m; (m = token.exec(src));) {
    const top = stack[stack.length - 1];
    if (m[4]) { top.children.push(decode(m[4])); continue; }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const at = stack.map((n) => n.tag).lastIndexOf(tag);
      if (at > 0) stack.length = at;
      continue;
    }
    // Optional end tags: a new item closes an open one of the same kind.
    const closes = { li: ['li'], dt: ['dt', 'dd'], dd: ['dt', 'dd'], p: ['p'] }[tag];
    if (closes?.includes(top.tag)) stack.pop();
    const attrs = {};
    for (const a of m[3].matchAll(/([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g)) {
      attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
    }
    const node = { tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!VOID.has(tag) && !m[3].trimEnd().endsWith('/') && stack.length < DEEP) stack.push(node);
  }
  return root;
}

/** What a page says in plain text: not its title, links, buttons and menus. */
const BESIDE = new Set(['title', 'h1', 'a', 'button', 'nav']);
const plain = (n) => (typeof n === 'string' ? n : BESIDE.has(n.tag) ? ' ' : n.children.map(plain).join(' '));

const raw = (n) => (typeof n === 'string' ? n : n.children.map(raw).join(''));
export const text = (n) => (n == null ? '' : raw(n).replace(/\s+/g, ' ').trim());
export function all(n, test, out = []) {
  for (const c of n.children ?? []) {
    if (typeof c === 'string') continue;
    if (test(c)) out.push(c);
    all(c, test, out);
  }
  return out;
}
const first = (n, test) => all(n, test)[0];
const byTag = (tag) => (n) => n.tag === tag;
const byId = (id) => (n) => n.attrs.id === id;
const hasClass = (n, c) => (n.attrs.class ?? '').split(/\s+/).includes(c);
const words = (s) => (s ?? '').split(/[\s,]+/).filter(Boolean);
const commas = (s) => (s ?? '').split(',').map((w) => w.trim()).filter(Boolean);
const meta = (tree, name) => first(tree, (n) => n.tag === 'meta' && n.attrs.name === `unmaze:${name}`)?.attrs.content;
const items = (tree, id) => {
  const list = first(tree, byId(id));
  return list ? list.children.filter((c) => c.tag === 'li') : [];
};

export function readBrief(dir) {
  const file = join(dir, 'brief.html');
  if (!existsSync(file)) return null;
  const t = parseHtml(readFileSync(file, 'utf8'));
  const users = [];
  for (const n of first(t, byId('users'))?.children ?? []) {
    if (n.tag === 'dt') users.push({ id: n.attrs.id ?? text(n).toLowerCase().replace(/\W+/g, '-'), name: text(n), about: '', is: n.attrs['data-is'] || null, icon: n.attrs['data-icon']?.trim() || null });
    if (n.tag === 'dd' && users.length) users[users.length - 1].about = text(n);
  }
  const terms = [];
  for (const n of first(t, byId('words'))?.children ?? []) {
    if (n.tag === 'dt') terms.push({ id: n.attrs['data-thing'] || n.attrs.id || null, word: text(n), meaning: '', of: words(n.attrs['data-of']), ofAs: commas(n.attrs['data-of-as']), not: commas(n.attrs['data-not']), many: commas(n.attrs['data-many']), icon: n.attrs['data-icon']?.trim() || null });
    if (n.tag === 'dd' && terms.length) terms[terms.length - 1].meaning = text(n);
  }
  return {
    lang: first(t, byTag('html'))?.attrs.lang?.match(/^\s*([a-z]{2,3}(-[a-z0-9]+)*)\s*$/i)?.[1] ?? 'en',
    dir: first(t, byTag('html'))?.attrs.dir?.trim().toLowerCase() ?? null,
    name: text(first(t, byTag('h1'))) || text(first(t, byTag('title'))),
    purpose: text(first(t, byId('purpose'))),
    system: text(first(t, byId('system'))),
    accepted: meta(t, 'accepted') || null,
    parked: items(t, 'parked').map(text),
    lives: all(t, (n) => n.attrs['data-life']).map((n) => ({ thing: n.attrs['data-life'], states: n.children.filter((c) => c.tag === 'li').map((c) => ({ id: c.attrs.id ?? null, text: text(c), by: words(c.attrs['data-by']), from: c.attrs['data-from'] == null ? null : words(c.attrs['data-from']), end: c.attrs['data-end'] != null })) })),
    settled: words(meta(t, 'settled')),
    users,
    requirements: items(t, 'requirements').map((n) => ({ id: n.attrs.id, text: text(n) })),
    capabilities: items(t, 'capabilities').map((n) => ({ id: n.attrs.id, text: text(n), for: words(n.attrs['data-for']), users: words(n.attrs['data-users']) })),
    goals: items(t, 'goals').map((n) => ({ id: n.attrs.id, text: text(n), users: words(n.attrs['data-users']), for: words(n.attrs['data-for']), start: n.attrs['data-start']?.trim() || null, done: words(n.attrs['data-done']), needs: words(n.attrs['data-needs']) })),
    questions: items(t, 'questions').map(text),
    words: terms,
  };
}

export function parsePage(id, source) {
  const t = parseHtml(source);
  const body = first(t, byTag('body')) ?? t;
  const links = [];
  const visit = (n, global) => {
    for (const c of n.children) {
      if (typeof c === 'string') continue;
      const g = global || (c.tag === 'nav' && hasClass(c, 'global'));
      if (c.tag === 'a' && c.attrs.href != null) {
        const href = c.attrs.href.trim();
        const external = /^([a-z][\w+.-]*:|\/\/)/i.test(href);
        links.push({
          to: external ? href : href.replace(/[?#].*$/, '').replace(/^\.\//, '') || id,
          label: text(c), external, global: g,
          kind: c.attrs['data-kind'] || 'go',
          when: c.attrs['data-when'] || null,
          users: words(c.attrs['data-users']),
          does: words(c.attrs['data-does']),
        });
      }
      visit(c, g);
    }
  };
  visit(body, false);
  // A page can say what it is in one sentence for each user type. Those come first, and one for everybody closes them.
  const paragraphs = all(body, (n) => n.tag === 'p' && !n.attrs['data-confirms']), open = paragraphs.findIndex((n) => !n.attrs['data-users']);
  const intros = paragraphs.slice(0, open < 0 ? undefined : open + 1).map((n) => ({ text: text(n), users: words(n.attrs['data-users']) }));
  const contains = first(body, (n) => hasClass(n, 'contains'));
  const lines = contains ? all(contains, byTag('li')) : [], lineText = (n) => text(n) + blockText(blockOf(n.attrs));
  const blocks = all(body, (n) => n.attrs['data-as'] != null);
  const marked = (name) => all(body, (n) => n.attrs[name]).map((n) => ({ ids: words(n.attrs[name]), users: words(n.attrs['data-users']) }));
  return {
    id,
    title: text(first(body, byTag('h1'))) || text(first(t, byTag('title'))) || id,
    docTitle: text(first(t, byTag('title'))),
    summary: text(first(body, byTag('p'))),
    intros: intros.length > 1 ? intros : undefined,
    plain: [plain(body), ...blocks.map((n) => n.attrs['data-has'])].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(),
    contains: lines.map(lineText),
    lines: lines.map((n) => ({ text: lineText(n), users: words(n.attrs['data-users']) })),
    blocks: blocks.map((n) => ({ ...(blockOf(n.attrs) ?? { as: '', has: [], known: false }), text: text(n), placed: lines.includes(n) })),
    shows: marked('data-shows'),
    confirms: marked('data-confirms'),
    area: meta(t, 'area') || null,
    users: words(meta(t, 'users')),
    capabilities: words(meta(t, 'capabilities')),
    entry: meta(t, 'entry') ?? null,
    end: meta(t, 'end') ?? null,
    item: meta(t, 'item')?.trim() || null,
    collections: words(meta(t, 'collection')),
    source: meta(t, 'source') || null,
    unsure: meta(t, 'unsure') || null,
    links,
  };
}

export function readMap(dir, name) {
  const base = join(dir, 'maps', name);
  const pages = readdirSync(base).filter((f) => f.endsWith('.html') && !f.startsWith('_')).sort()
    .map((f) => parsePage(f, readFileSync(join(base, f), 'utf8')));
  const jfile = join(base, '_journeys.html');
  let title = name, idea = '', journeys = [], slice = [];
  if (existsSync(jfile)) {
    const t = parseHtml(readFileSync(jfile, 'utf8'));
    title = text(first(t, byTag('h1'))) || name;
    idea = text(first(t, byTag('p')));
    slice = words(meta(t, 'goals'));
    journeys = all(t, (n) => n.attrs['data-goal'] != null).map((s, i) => ({
      index: i,
      goal: s.attrs['data-goal'],
      users: words(s.attrs['data-users']),
      title: text(first(s, byTag('h2'))) || s.attrs['data-goal'],
      steps: all(s, (n) => n.tag === 'a' && n.attrs.href != null).map((a) => a.attrs.href.replace(/^\.\//, '')),
    }));
  }
  return { name, title, idea, slice, pages, journeys };
}

export function readUnmaze(dir) {
  const mapsDir = join(dir, 'maps');
  const names = existsSync(mapsDir)
    ? readdirSync(mapsDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort()
    : [];
  return { dir, brief: readBrief(dir), maps: names.map((n) => readMap(dir, n)) };
}
