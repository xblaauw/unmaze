// The views on one map. Each answers another question; all are drawn from the same pages and links.
import { drawIcon, wordOfPage } from './icons.mjs';
import { apart, force, layered, route } from './layout.mjs';
import { fill, speak } from './speak.mjs';
import { says, wordOfId } from './words.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
/** About how wide a text is, in times its size. The browser knows it exactly, but the drawing is made without one. */
const wide = (s) => [...s].reduce((sum, c) => sum + (/[mwMW@%]/.test(c) ? 0.9 : /[\s.,:;'’|!iljtfrI()-]/.test(c) ? 0.32 : /\p{Lu}/u.test(c) ? 0.66 : 0.57), 0);
/** The inside of a <text> of 13.5 pixels that stays within its room: a little too wide is drawn closer together, more than that is cut. */
function within(s, room) {
  const max = room / 13.5;
  let to = s;
  for (let n = s.length; n > 3 && wide(to) > max * 1.1; n--) to = cut(s, n - 1);
  return `${wide(to) > max ? ` textLength="${Math.round(room)}" lengthAdjust="spacingAndGlyphs"` : ''}>${esc(to)}`;
}
const uniq = (list) => [...new Set(list)];

// The least someone must know at this spot, out of the way until they ask.
let hints = 0;
export const hint = (say, about, text) => {
  const id = `hint-${++hints}`;
  return `<span class="hint"><button type="button" aria-label="${esc(fill(say.explain, { x: about }))}" data-about="${esc(about)}" aria-describedby="${id}">?</button><span role="tooltip" id="${id}">${esc(text)}</span></span>`;
};

const ROUND = 2, PAD = 24, TILE = { w: 76, h: 36 };
/** Arrowheads are 9 pixels, but thick lines need larger ones. */
const HEAD = { groups: 13 };

/** What a page is for, as far as the map says so without words: it lists, shows one, adds or changes. */
export function kindOf(p, map, brief) {
  if (p.item) return 'one';
  if (p.id === 'index.html' || p.entry != null) return null;
  if (p.collections.length) return 'list';
  const itemOf = (l) => map.pages.find((q) => q.id === l.to)?.item;
  const acts = p.links.filter((l) => l.kind === 'action');
  const from = p.links.filter((l) => l.kind === 'back').map(itemOf).filter(Boolean);
  const does = acts.flatMap((l) => l.does);
  if (brief?.lives.some((x) => from.includes(x.thing) && x.states.some((s) => does.includes(s.id)))) return 'change';
  const begins = (brief?.lives ?? []).filter((x) => does.includes(x.states[0]?.id)).map((x) => x.thing);
  if (begins.some((t) => !from.includes(t))) return 'add';
  if (does.length) return 'change';
  if (acts.map(itemOf).some((t) => t && !from.includes(t))) return 'add';
  return acts.length && from.length ? 'change' : null;
}

const KINDS = { list: 'kindList', one: 'kindOne', add: 'kindAdd', change: 'kindChange' };
const MARKS = { list: 'M1 2h10M1 6h10M1 10h10', one: 'M2 1h8v10h-8z', add: 'M6 1v10M1 6h10', change: 'M1.5 10.5l.7-2.9 6-6 2.2 2.2-6 6z' };
const mark = (kind, x, y) => (kind ? `<svg class="mark"${x == null ? '' : ` x="${x}" y="${y}"`} width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${MARKS[kind]}"/></svg>` : '');

/** A name, and when versions are compared also the ones it had. The browser shows the one of the version it is on. */
const named = (name, names, draw) => (names ? names.map((n) => `<g data-in="${n.in.join(' ')}">${draw(n.text)}</g>`).join('') : draw(name));

/** Breaks a title over at most two lines. */
function twoLines(s, n) {
  if (s.length <= n) return [s];
  const at = s.lastIndexOf(' ', n);
  return at < 1 ? [cut(s, n)] : [s.slice(0, at), cut(s.slice(at + 1), n)];
}

const svg = (kind, name, { x = 0, y = 0, width, height }, body) => {
  // Every drawing has its own arrowheads: those of a hidden one may not be drawn.
  const tip = `tip-${name}-${kind}`, head = HEAD[name] ?? 9;
  return `<svg class="${kind}" data-view="${name}" width="${Math.ceil(width)}" height="${Math.ceil(height)}" viewBox="${x} ${y} ${Math.ceil(width)} ${Math.ceil(height)}" role="group">
<defs><marker id="${tip}" viewBox="0 0 8 8" refX="0" refY="4" markerWidth="${head}" markerHeight="${head}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z"/></marker></defs>
${body.replaceAll('#tip', `#${tip}`)}</svg>`;
};

/** Everything the views share: per page its icon, kind and people, and every link with the text to show. */
export function model({ map, a, brief, agreed, sees, site, say = speak('en') }) {
  const byId = new Map(map.pages.map((p) => [p.id, p]));
  const problems = new Set(a.findings.filter((f) => f.group === 'fix').flatMap((f) => f.pages));
  const inNav = new Set(map.pages.flatMap((p) => p.links.filter((l) => l.global).map((l) => l.to)));
  const pages = new Map(map.pages.map((p) => {
    const word = wordOfPage(p, agreed), kind = kindOf(p, map, brief);
    return [p.id, { id: p.id, p, title: p.title, names: p.names, word, kind, lost: !a.dist.has(p.id), problem: problems.has(p.id), inNav: inNav.has(p.id), for: sees([p.users]),
      tip: `${p.title}${word?.icon && kind ? ` (${say[KINDS[kind]]})` : ''}` }];
  }));
  // Without its title, a page with the same icon and mark as another one looks the same. Those keep a name.
  const drawn = [...pages.values()].filter((x) => x.word?.icon);
  for (const x of drawn) x.alike = drawn.some((y) => y !== x && y.word === x.word && y.kind === x.kind);
  const links = map.pages.flatMap((p) => p.links.filter((l) => !l.external && byId.has(l.to) && l.to !== p.id).map((l) => {
    // In an older map a link may be an example of a thing. The views show kinds, so they take the title of the page.
    const target = byId.get(l.to);
    const example = target.item && l.kind === 'go' && !l.global && !agreed.some((w) => w.id === target.item && says(l.label, w));
    const label = example ? target.title : l.label;
    return { from: p.id, to: l.to, label: l.when ? `${label} (${l.when})` : label, kind: l.kind, global: l.global, in: l.in, for: sees([p.users, l.users, target.users]) };
  }));
  return { map, site, say, pages, links, icon: (id, o) => drawIcon(pages.get(id).word, { beside: pages.get(id).title, ...o }) };
}

/** One page as a block, or as a tile with its icon. x and y are its top left corner. */
function block(m, page, { x, y, w, h, small, tags, lines }) {
  const icon = m.icon(page.id, small ? { beside: page.word?.word, x: x + (page.kind ? 14 : 26), y: y + 6, size: 24 } : { x: x + 9, y: y + (h - 28) / 2, size: 28 });
  const left = x + (icon ? 46 : 10);
  const tag = (s, at) => `<text class="tag" x="${x + w / 2}" y="${y + at}" text-anchor="middle">${esc(s)}</text>`;
  const text = named(page.title, page.names, (title) => { const rows = twoLines(title, small ? 12 : lines ?? 99); return small
    ? (icon ? mark(page.kind, x + 48, y + 12) + (page.alike ? tag(cut(title, 24), h + 12) : '') : rows.map((row, i) => tag(row, h / 2 + 4 - (rows.length - 1) * 6.5 + i * 13)).join(''))
    : rows.map((row, i) => `<text x="${left}" y="${y + (tags ? 20 : h / 2 + 5 - (rows.length - 1) * 8 + i * 16)}"${within(row, x + w - left - 8)}</text>`).join('') + (tags ? `<text class="tag" x="${left}" y="${y + 36}">${esc(cut(tags, 29))}</text>` : ''); });
  return `<a href="${esc(m.site.page(m.map.name, page.id))}" class="node${page.problem ? ' problem' : ''}${page.lost ? ' lost' : ''}" data-page="${esc(page.id)}" data-for="${esc(page.for.join(' '))}"${page.tape ?? ''}${small ? ` data-tip="${esc(page.tip)}" aria-label="${esc(page.tip)}">` : `><title>${esc(page.title)}: ${esc(page.p.summary)}</title>`}`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${ROUND}"/>${page.tape ? `<path class="tape" d="M${x + 3} ${y + 1}v${h - 2}"/>` : ''}${icon}${text}<text class="step" x="${x + w - 6}" y="${y - 5}" text-anchor="end"></text></a>`;
}

/** One page as a block in a line of text. */
const chip = (m, page) => {
  const icon = m.icon(page.id, { beside: page.word?.word, size: 24 });
  return `<a class="node chip${icon && !page.alike ? ' drawn' : ''}" href="${esc(m.site.page(m.map.name, page.id))}" data-page="${esc(page.id)}" data-for="${esc(page.for.join(' '))}"${page.tape ?? ''} data-tip="${esc(page.tip)}">${icon}${mark(page.kind)}<span class="name">${esc(page.title)}</span></a>`;
};

/** Links with the same start and end, as one line. */
function bundle(links, key) {
  const out = new Map();
  for (const l of links) {
    const k = key(l);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(l);
  }
  return [...out.values()];
}
const people = (links) => uniq(links.flatMap((l) => l.for));

// Clicks: a column for each click further from where people come in.
function layout(m, a, { W, H, GAP_X, GAP_Y }) {
  const HEAD = 26;
  const { map } = m;
  const columns = [];
  const lost = [];
  for (const p of map.pages) {
    const d = a.dist.get(p.id);
    if (d == null) lost.push(p); else (columns[d] ??= []).push(p);
  }
  if (lost.length) columns.push(lost);
  const row = new Map();
  columns.forEach((col, i) => {
    // Keep pages near the pages that lead to them, so lines cross less.
    const weight = (p) => {
      const parents = map.pages.filter((q) => row.has(q.id) && a.adj.get(q.id).includes(p.id));
      return parents.length ? parents.reduce((n, q) => n + row.get(q.id), 0) / parents.length : 0;
    };
    const w = new Map(col.map((p) => [p, i ? weight(p) : p.id === 'index.html' ? -1 : 0]));
    col.sort((p, q) => w.get(p) - w.get(q) || (p.area ?? '').localeCompare(q.area ?? '') || p.title.localeCompare(q.title));
    col.forEach((p, r) => row.set(p.id, r - (col.length - 1) / 2));
  });
  const tallest = Math.max(1, ...columns.map((c) => c.length));
  const pos = new Map();
  columns.forEach((col, i) => col.forEach((p) => pos.set(p.id, {
    x: PAD + i * (W + GAP_X), y: PAD + HEAD + (row.get(p.id) + (tallest - 1) / 2) * (H + GAP_Y), col: i,
  })));
  const heads = columns.map((col, i) => ({ x: PAD + i * (W + GAP_X), text: lost.length && col === lost ? m.say.nothingHere : i ? fill(m.say.further, { n: i }) : m.say.comeIn }));
  return { pos, heads, width: PAD * 2 + columns.length * (W + GAP_X), height: PAD * 2 + HEAD + tallest * (H + GAP_Y) - GAP_Y + 40 };
}

function clicksView(m, a, small, icons) {
  const [W, H] = small ? [TILE.w, TILE.h] : [icons ? 216 : 172, 46];
  const { pos, heads, width, height } = layout(m, a, { W, H, GAP_X: small ? 130 : 96, GAP_Y: small ? 30 : 22 });
  const lines = bundle(m.links, (l) => `${l.from}>${l.to}`).map((ls) => {
    const { from, to } = ls[0];
    const s = pos.get(from), t = pos.get(to);
    let d, lx, ly;
    if (t.col > s.col) {
      const [x1, y1, x2, y2] = [s.x + W, s.y + H / 2, t.x - 9, t.y + H / 2];
      const bend = Math.max(40, (x2 - x1) / 2);
      d = `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
      [lx, ly] = [(x1 + x2) / 2, (y1 + y2) / 2];
    } else if (t.col === s.col) {
      const [x, y1, y2] = [s.x + W, s.y + H / 2 + 6, t.y + H / 2 - 6];
      const bend = 30 + Math.abs(y2 - y1) / 8;
      d = `M${x} ${y1}C${x + bend} ${y1} ${x + bend} ${y2} ${x + 9} ${y2}`;
      [lx, ly] = [x + bend, (y1 + y2) / 2];
    } else if (t.col === s.col - 1) {
      // One column back: stay in the gutter between the columns.
      const [x1, y1, x2, y2] = [s.x, s.y + H / 2 + 12, t.x + W + 9, t.y + H / 2 + 12];
      const bend = (x1 - x2) / 2;
      d = `M${x1} ${y1}C${x1 - bend} ${y1} ${x2 + bend} ${y2} ${x2} ${y2}`;
      [lx, ly] = [(x1 + x2) / 2, (y1 + y2) / 2 + 12];
    } else {
      const [x1, y1, x2, y2] = [s.x + W / 2, s.y + H, t.x + W / 2, t.y + H + 9];
      const drop = Math.max(y1, y2) + 34;
      d = `M${x1} ${y1}C${x1} ${drop} ${x2} ${drop} ${x2} ${y2}`;
      [lx, ly] = [(x1 + x2) / 2, drop - 8];
    }
    const cls = `edge${t.col <= s.col ? ' back' : ''}${ls.every((l) => l.global) ? ' global' : ''}`;
    return `<g class="${cls}" data-from="${esc(from)}" data-to="${esc(to)}" data-for="${esc(people(ls).join(' '))}"><path d="${d}" marker-end="url(#tip)"/><text x="${lx}" y="${ly}" text-anchor="middle">${esc(uniq(ls.map((l) => l.label)).join(' / '))}</text></g>`;
  }).join('\n');
  const nodes = [...m.pages.values()].map((page) => {
    const { p } = page;
    const tags = [
      p.id === 'index.html' ? m.say.start : p.entry != null ? fill(m.say.arrivesBy, { x: p.entry || m.say.link }) : null,
      page.lost ? m.say.nothingHere : null,
      page.inNav ? m.say.inMenu : null,
      p.area,
    ].filter(Boolean).join(' · ');
    return block(m, page, { ...pos.get(p.id), w: W, h: H, small, tags });
  }).join('\n');
  return svg(small ? 'small' : 'full', 'clicks', { width, height }, `${heads.map((h) => `<text class="head" x="${h.x}" y="${PAD + 4}">${esc(h.text)}</text>`).join('')}\n${lines}\n${nodes}`);
}

/** One line between two blocks, with an arrowhead at each end that links go to. */
function between(ls, a, b, nodes, more = '', head = 9) {
  const there = ls.some((l) => l.forth), back = ls.some((l) => !l.forth);
  const { path, at, points } = route(a, b, nodes, { backA: back ? head : 0, backB: there ? head : 0 });
  return { at, points, path: `<path class="reach" d="${path}"/><path d="${path}"${more}${there ? ' marker-end="url(#tip)"' : ''}${back ? ' marker-start="url(#tip)"' : ''}/>` };
}
const pair = (a, b) => [a, b].sort().join('>');

// A layout is worked out once for as long as the map stays the same.
const known = new Map();
function placed(nodes, edges, options) {
  const key = JSON.stringify([nodes, edges, options]);
  if (!known.has(key)) {
    if (known.size > 20) known.clear();
    force(nodes, edges, options);
    known.set(key, nodes.map(({ x, y }) => ({ x, y })));
  }
  return nodes.map((n, i) => ({ ...n, ...known.get(key)[i] }));
}

/** The same arrangement for smaller blocks: everything stays where it was, only closer together. `under` is room for a name. */
function shrink(nodes, size, was, gapX, gapY) {
  const mean = (k) => nodes.reduce((t, n) => t + n[k], 0) / nodes.length;
  const [fx, fy] = [(size.w + gapX) / (mean('w') + was.gapX), (size.h + gapY) / (mean('h') + was.gapY)];
  const out = nodes.map((n) => ({ ...n, w: size.w, h: size.h + (n.under ?? 0), x: n.x * fx, y: n.y * fy }));
  apart(out, gapX * 0.7, gapY * 0.7);
  return out;
}

/** The part of the plane that holds all blocks and lines, with room around it. */
function frame(nodes, points) {
  const [xs, ys] = [['x', 'w'], ['y', 'h']].map(([k, size]) => [...nodes.flatMap((n) => [n[k] - n[size] / 2, n[k] + n[size] / 2]), ...points.map((p) => p[k])]);
  const [x, y] = [Math.floor(Math.min(...xs)) - PAD, Math.floor(Math.min(...ys)) - PAD];
  return { x, y, width: Math.max(...xs) + PAD - x, height: Math.max(...ys) + PAD - y };
}

function networkView(m, small, icons) {
  const bundles = bundle(m.links, (l) => `${pair(l.from, l.to)} ${l.global}`).map((ls) => ls.map((l) => ({ ...l, forth: l.from === ls[0].from })));
  const own = bundles.filter(([l]) => !l.global); // the menu is on every page, so it says nothing about where a page belongs
  const gaps = { gapX: 34, gapY: 38 };
  let nodes = placed([...m.pages.values()].map((p) => ({ id: p.id, w: icons ? 164 : 140, h: 44, under: p.alike ? 14 : 0, group: p.word?.word ?? p.p.area })), own.map(([l]) => ({ from: l.from, to: l.to })), { ...gaps, stretch: 1.6 });
  if (small) nodes = shrink(nodes, TILE, gaps, 66, 22);
  const at = new Map(nodes.map((n) => [n.id, n])), seen = [];
  const lines = bundles.map((ls) => {
    const { from, to, global: menu } = ls[0];
    const { path, points } = between(ls, at.get(from), at.get(to), menu ? [] : nodes);
    seen.push(...points);
    return `<g class="edge${menu ? ' global' : ''}" data-from="${esc(from)}" data-to="${esc(to)}" data-both data-for="${esc(people(ls).join(' '))}">${path}</g>`;
  }).join('\n');
  return svg(small ? 'small' : 'full', 'network', frame(nodes, seen), `${lines}\n${nodes.map((n) => block(m, m.pages.get(n.id), { x: n.x - n.w / 2, y: n.y - n.h / 2, w: n.w, h: small ? TILE.h : n.h, small, lines: 16 })).join('\n')}<g class="said"></g>`);
}

/** The pages of each thing. A page about nothing agreed goes with its area, and what is left alone goes together. */
export function groupsOf(m, agreed) {
  const out = new Map();
  const add = (key, name, word, page) => { if (!out.has(key)) out.set(key, { key, name, word, pages: [] }); out.get(key).pages.push(page); };
  const loose = [];
  for (const page of m.pages.values()) {
    const word = page.word ?? (page.p.area ? agreed.find((w) => says(page.p.area, w)) : null);
    if (word) add(`word ${word.word}`, word.word, word, page); else loose.push(page);
  }
  const alone = [];
  for (const page of loose) {
    const { area, id } = page.p;
    if (area && loose.filter((q) => q.p.area === area).length > 1) add(`area ${area}`, area, null, page);
    else if (id === 'index.html') add('start', page.title, null, page);
    else alone.push(page);
  }
  for (const page of alone) add('other', alone.length > 1 ? m.say.other : page.title, null, page);
  return [...out.values()];
}

function groupsView(m, groups, small) {
  const ROW = 18;
  const home = new Map(groups.flatMap((g) => g.pages.map((p) => [p.id, g.key])));
  const flows = bundle(m.links.map((l, i) => ({ ...l, i })).filter((l) => !l.global && home.get(l.from) !== home.get(l.to)), (l) => pair(home.get(l.from), home.get(l.to)))
    .map((ls) => ls.map((l) => ({ ...l, forth: home.get(l.from) === home.get(ls[0].from) })));
  const edges = flows.map((ls) => ({ from: home.get(ls[0].from), to: home.get(ls[0].to), weight: Math.sqrt(ls.length) }));
  const gaps = { gapX: 90, gapY: 56 };
  let nodes = placed(groups.map((g) => ({ id: g.key, w: 206, h: 44 + g.pages.length * ROW })), edges, gaps);
  if (small) nodes = shrink(nodes, { w: 84, h: 48 }, gaps, 90, 50);
  const at = new Map(nodes.map((n) => [n.id, n])), seen = [];
  const spots = [];
  const lines = [...flows].sort((a, b) => b.length - a.length).map((ls) => {
    const [a, b] = [at.get(home.get(ls[0].from)), at.get(home.get(ls[0].to))];
    const { at: along, points, path } = between(ls, a, b, nodes, ` stroke-width="${Math.min(9, 0.6 + ls.length * 0.7)}"`, HEAD.groups);
    seen.push(...points);
    // The number stands where no block and no other number is.
    const spot = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82].map(along)
      .map((s) => ({ ...s, near: Math.min(26, ...spots.map((o) => Math.hypot(o.x - s.x, o.y - s.y))) - (nodes.some((n) => Math.abs(n.x - s.x) < n.w / 2 + 11 && Math.abs(n.y - s.y) < n.h / 2 + 11) ? 40 : 0) }))
      .reduce((best, s) => (s.near > best.near ? s : best));
    spots.push(spot);
    const names = [ls[0].from, ls[0].to].map((id) => groups.find((g) => g.key === home.get(id)).name);
    const about = `data-links="${ls.map((l) => l.i).join(' ')}" data-ends="${esc(names.join('|'))}" data-for="${esc(people(ls).join(' '))}"`;
    return [`<g class="edge flow" role="button" tabindex="0" ${about} aria-label="${esc(fill(m.say.linksBetween, { x: names[0], y: names[1] }))}">${path}</g>`,
      `<g class="edge flow" ${about} aria-hidden="true"><circle cx="${spot.x}" cy="${spot.y}" r="10"/><text x="${spot.x}" y="${spot.y + 4}" text-anchor="middle">${ls.length}</text></g>`];
  });
  const boxes = nodes.map((n, i) => {
    const g = groups[i], x = n.x - n.w / 2, y = n.y - n.h / 2;
    const icon = drawIcon(g.word, { beside: g.name, x: x + 9, y: y + (small ? 11 : 6), size: 26 });
    const inside = small
      ? (icon ? `<text class="count" x="${x + 46}" y="${n.y + 5}">${g.pages.length}</text>` : `<text class="tag" x="${n.x}" y="${n.y + 4}" text-anchor="middle">${esc(cut(g.name, 13))}</text>`)
      : `<text class="title" x="${x + (icon ? 43 : 10)}" y="${y + 24}">${esc(cut(g.name, 20))}</text>` + g.pages.map((p, r) => `<g class="node row" data-page="${esc(p.id)}" data-for="${esc(p.for.join(' '))}"><title>${esc(p.title)}</title>${named(p.title, p.names, (t) => `<text x="${x + 24}" y="${y + 50 + r * ROW}">${esc(cut(t, 27))}</text>`)}<g>${mark(p.kind, x + 8, y + 40 + r * ROW)}</g><text class="step" x="${x + n.w - 6}" y="${y + 50 + r * ROW}" text-anchor="end"></text></g>`).join('');
    return `<g class="box" role="button" tabindex="0"${g.tape ?? ''} data-pages="${esc(g.pages.map((p) => p.id).join(' '))}" data-name="${esc(g.name)}" data-for="${esc(uniq(g.pages.flatMap((p) => p.for)).join(' '))}" aria-label="${esc(g.name)}, ${fill(m.say.pages, { n: g.pages.length })}"${small ? ` data-tip="${esc(g.name)}"` : ''}><rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="${ROUND}"/>${icon}${inside}</g>`;
  }).join('\n');
  return svg(small ? 'small' : 'full', 'groups', frame(nodes, seen), `${lines.map(([line]) => line).join('\n')}\n${lines.map(([, number]) => number).join('\n')}\n${boxes}`);
}

function wordsView(m, brief, agreed, small) {
  const ROW = 18;
  // The words, and the people that something belongs to.
  const wordOf = (w) => agreed.find((x) => x.word === w.word);
  const words = uniq([...brief.words.map(wordOf), ...brief.words.flatMap((w) => w.of.map((id) => wordOfId(id, brief, agreed)))]).filter(Boolean);
  const key = (w) => w && (w.id ?? w.word);
  const nodes = words.map((w) => {
    const states = brief.lives.filter((x) => w.id && x.thing === w.id).flatMap((x) => x.states);
    const pages = [...m.pages.values()].filter((p) => w.id && (p.p.item === w.id || p.p.collections.includes(w.id)));
    return { id: key(w), word: w, states, pages, ...(small ? TILE : { w: 262, h: 44 + (states.length + pages.length) * ROW + (states.length && pages.length ? 8 : 0) }) };
  });
  const edges = brief.words.flatMap((w) => w.of.map((to, i) => ({ from: key(wordOf(w)), to: key(wordOfId(to, brief, agreed)), name: w.ofAs[i] || m.say.belongs })));
  const drawn = edges.filter((e) => e.from !== e.to && nodes.some((n) => n.id === e.from) && nodes.some((n) => n.id === e.to));
  const size = layered(nodes, drawn, { gapX: small ? 120 : 92, gapY: small ? 26 : 22 });
  const out = nodes.map((n) => ({ n, lines: drawn.filter((e) => e.from === n.id).sort((a, b) => a.path[1].y - b.path[1].y) }));
  const into = nodes.map((n) => ({ n, lines: drawn.filter((e) => e.to === n.id).sort((a, b) => a.path.at(-2).y - b.path.at(-2).y) }));
  // Lines at one block start and end below each other, not all in one point.
  const port = (list, n, e) => { const { lines } = list.find((x) => x.n === n); return n.y + (lines.indexOf(e) - (lines.length - 1) / 2) * Math.min(20, (n.h - 12) / lines.length); };
  const lines = drawn.map((e) => {
    const [a, b] = [e.path[0], e.path.at(-1)], left = a.col > b.col ? -1 : 1;
    const stops = [{ x: a.x + left * a.w / 2, y: port(out, a, e) }, ...e.path.slice(1, -1).flatMap((d) => [{ x: d.x - left * d.room / 2, y: d.y }, { x: d.x + left * d.room / 2, y: d.y }]), { x: b.x - left * (b.w / 2 + 9), y: port(into, b, e) }];
    let d = `M${stops[0].x} ${stops[0].y}`;
    for (let i = 1; i < stops.length; i++) {
      const [p, q] = [stops[i - 1], stops[i]], half = (p.x + q.x) / 2;
      d += i % 2 ? `C${half} ${p.y} ${half} ${q.y} ${q.x} ${q.y}` : `L${q.x} ${q.y}`;
    }
    const [p, q] = stops;
    return `<g class="edge named" data-word="${esc(e.from)}" data-of="${esc(e.to)}"><path d="${d}" marker-end="url(#tip)"/><text x="${(p.x + q.x) / 2}" y="${(p.y + q.y) / 2 + 4}" text-anchor="middle">${esc(cut(e.name, small ? 18 : 14))}</text></g>`;
  }).join('\n');
  const boxes = nodes.map((n) => {
    const x = n.x - n.w / 2, y = n.y - n.h / 2;
    const icon = drawIcon(n.word, { beside: n.word.word, x: x + (small ? 26 : 9), y: y + 6, size: small ? 24 : 26 });
    const about = `${n.word.word}: ${n.word.meaning}`;
    const by = (s) => s.by.map((u) => (u === 'outside' ? m.say.outside : u === 'time' ? m.say.time : brief.users.find((v) => v.id === u)?.name ?? u)).join(', ');
    const states = n.states.map((s, i) => `<g class="state" data-state="${esc(`${n.id} > ${s.id ?? s.text}`)}"><title>${esc(s.text)}${s.by.length ? ` (${esc(fill(m.say.byWhom, { x: by(s) }))})` : ''}</title><circle cx="${x + 14}" cy="${y + 46 + i * ROW}" r="3"/>${named(s.text, s.names, (t) => `<text x="${x + 24}" y="${y + 50 + i * ROW}">${esc(cut(t, 36))}</text>`)}</g>`).join('');
    const top = y + 50 + n.states.length * ROW + (n.states.length ? 8 : 0);
    const pages = n.pages.map((p, i) => `<a class="node row" href="${esc(m.site.page(m.map.name, p.id))}" data-page="${esc(p.id)}" data-for="${esc(p.for.join(' '))}"><title>${esc(p.title)}: ${esc(p.p.summary)}</title>${mark(p.p.item === n.word.id ? 'one' : 'list', x + 8, top - 10 + i * ROW)}${named(p.title, p.names, (t) => `<text x="${x + 24}" y="${top + i * ROW}">${esc(cut(t, 34))}</text>`)}<text class="step" x="${x + n.w - 6}" y="${top + i * ROW}" text-anchor="end"></text></a>`).join('');
    const rule = n.states.length && n.pages.length ? `<path class="rule" d="M${x} ${top - 16}h${n.w}"/>` : '';
    return small
      ? `<g class="box" tabindex="0" role="img" data-word="${esc(n.id)}" data-tip="${esc(about)}" aria-label="${esc(about)}"><rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="${ROUND}"/>${icon || `<text class="tag" x="${n.x}" y="${n.y + 4}" text-anchor="middle">${esc(cut(n.word.word, 10))}</text>`}</g>`
      : `<g class="box" data-word="${esc(n.id)}"><rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="${ROUND}"/><g><title>${esc(about)}</title>${icon}${named(n.word.word, brief.words.find((w) => w.word === n.word.word)?.names, (t) => `<text class="title" x="${x + (icon ? 43 : 10)}" y="${y + 24}">${esc(cut(t, 26))}</text>`)}</g>${states}${rule}${pages}</g>`;
  }).join('\n');
  return svg(small ? 'small' : 'full', 'words', { width: size.width + PAD * 2, height: size.height + PAD * 2 }, `<g transform="translate(${PAD} ${PAD})">${lines}\n${boxes}</g>`);
}

function goalsView(m, a, brief, sees, person) {
  const { map } = m;
  const all = (brief?.goals ?? []).filter((g) => !map.slice?.length || map.slice.includes(g.id));
  for (const j of a.journeys) if (!all.some((g) => g.id === j.goal)) all.push({ id: j.goal, text: j.title, users: j.users });
  const order = (g) => Math.min(...g.users.map((u) => brief?.users.findIndex((x) => x.id === u) ?? 0), 99);
  const sets = bundle([...all].sort((g, h) => order(g) - order(h) || g.users.length - h.users.length), (g) => g.users.join(' '));
  const way = (j, several) => `<div class="way" data-way="${esc(j.steps.join('|'))}">${several ? `<p>${esc(j.title)}${j.users.length && j.users.length < all.find((g) => g.id === j.goal).users.length ? ` (${j.users.map((u) => person(u)).join(', ')})` : ''}</p>` : ''}${j.steps.map((id, i) => {
    const said = i ? uniq(m.links.filter((l) => l.from === j.steps[i - 1] && l.to === id).map((l) => l.label)).join(' / ') : '';
    return `${i ? `<span class="then" title="${esc(said)}">→</span>` : ''}${m.pages.has(id) ? chip(m, m.pages.get(id)) : `<strong>${esc(fill(m.say.noSuch, { x: id }))}</strong>`}`;
  }).join('')}${j.ok ? '' : ` <em>${m.say.broken}</em>`}</div>`;
  const passed = new Set(map.journeys.flatMap((j) => j.steps));
  const left = [...m.pages.values()].filter((p) => !passed.has(p.id));
  return `<div class="rows">${sets.map((gs) => `<h3>${gs[0].users.map((u) => person(u)).join(', ') || m.say.all}</h3>${gs.map((g) => {
    const own = a.journeys.filter((j) => j.goal === g.id);
    return `<div class="goal" data-for="${esc(sees([g.users]).join(' '))}"><p>${esc(g.id)} <strong>${esc(g.text)}</strong></p><div>${own.map((j) => way(j, own.length > 1)).join('') || `<p>${m.say.noJourney}</p>`}</div></div>`;
  }).join('')}`).join('')}
<h3>${m.say.notPassed}</h3><div class="way">${left.map((p) => chip(m, p)).join(' ') || `<p>${m.say.allPassed}</p>`}</div></div>`;
}

/** What each view is called, and the question it answers, are in speak.mjs. Those in GRAPHS are drawings, and are also made as pictures. */
const VIEWS = ['clicks', 'network', 'groups', 'focus', 'goals', 'words'];
export const GRAPHS = ['clicks', 'network', 'groups', 'words'];
/** The drawings that there are of a map: without words there is nothing to draw of them. */
export const graphsOf = (brief) => GRAPHS.filter((id) => id !== 'words' || brief?.words.length);

/** The row of views, and all of them drawn, or `only` some. The browser shows one at a time; Focus is made there. */
export function views({ map, a, brief, agreed, sees, person, controls, site, say = speak('en'), only = null }) {
  const m = model({ map, a, brief, agreed, sees, site, say });
  const icons = [...m.pages.values()].some((p) => p.word?.icon);
  const groups = groupsOf(m, agreed);
  // Each group has its tape: one colour, the same in every view. What belongs to nothing has none.
  groups.filter((g) => g.key !== 'other' && g.key !== 'start').forEach((g, i) => { g.tape = ` data-tape="${i % 12}"`; for (const page of g.pages) page.tape = g.tape; });
  const both = (draw) => draw(false) + (icons ? draw(true) : '');
  const drawn = {
    clicks: () => both((small) => clicksView(m, a, small, icons)),
    network: () => both((small) => networkView(m, small, icons)),
    groups: () => both((small) => groupsView(m, groups, small)),
    focus: () => '',
    goals: () => goalsView(m, a, brief, sees, person),
    words: () => both((small) => wordsView(m, brief, agreed, small)),
  };
  const shown = VIEWS.filter((id) => (!only || only.includes(id)) && (id !== 'words' || brief?.words.length)).map((id) => [id, say[`${id}Name`], say[`${id}Asks`], say[`${id}How`], say[`${id}More`]]);
  const legend = icons ? `<div class="legend" aria-label="${esc(say.iconsMean)}">${agreed.filter((w) => w.icon && [...m.pages.values()].some((p) => p.word === w)).map((w) => `<span>${drawIcon(w, { beside: w.word, size: 20 })}${esc(w.word)}</span>`).join('')}${uniq([...m.pages.values()].map((p) => p.kind)).filter(Boolean).sort((x, y) => Object.keys(KINDS).indexOf(x) - Object.keys(KINDS).indexOf(y)).map((k) => `<span>${mark(k)} ${esc(say[KINDS[k]])}</span>`).join('')}</div>` : '';
  const html = `<div id="views"><div class="tabs" role="tablist" aria-label="${esc(say.views)}">${shown.map(([id, name, asks], i) => `<button type="button" role="tab" id="tab-${id}" data-name="${speak('en')[`${id}Name`]}" aria-controls="view-${id}" aria-selected="${!i}"${i ? ' tabindex="-1"' : ''}><strong>${esc(name)}</strong> <span>${esc(asks)}</span></button>`).join('')}</div>
<p class="controls">${controls}${icons ? ` <label><input type="checkbox" id="icons-only"> ${esc(say.iconsOnly)}</label>` : ''} <span class="zoom" role="group" aria-label="${esc(say.size)}"><button type="button" data-zoom="-1" aria-label="${esc(say.smaller)}">−</button> <output>100%</output> <button type="button" data-zoom="1" aria-label="${esc(say.larger)}">+</button> <button type="button" data-zoom="fit" aria-pressed="true">${esc(say.fit)}</button></span></p>${legend}${only ? '' : `<button type="button" class="skip">${esc(say.skip)}</button>`}
${shown.map(([id, name, asks, how, more]) => `<div role="tabpanel" id="view-${id}" aria-labelledby="tab-${id}"><p><span class="asks">${esc(asks)}</span> ${esc(how)}${more ? ` ${hint(say, fill(say.theView, { x: name }), more)}` : ''}</p><div class="map">${drawn[id]()}</div></div>`).join('\n')}
<div id="behind" role="region" tabindex="-1" aria-label="${esc(say.selected)}" aria-live="polite" hidden></div></div>`;
  const state = {
    pages: Object.fromEntries([...m.pages.values()].map((p) => [p.id, { title: p.title, about: p.p.summary, for: p.for, chip: chip(m, p), nav: p.inNav }])),
    links: m.links.map(({ from, to, label, kind, global, in: where, for: f }) => ({ from, to, label, kind, global, in: where, for: f })),
  };
  return { html, state, groups };
}
