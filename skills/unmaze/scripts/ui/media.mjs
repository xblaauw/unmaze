// Runs in any browser: draws the story of a map on a canvas, as pictures for a phone and as pages for a PDF, and hands them back to the
// command that waits for them. A canvas and not an SVG picture, because only the browser knows how wide a text is in the letters it has.
export const W = 960, H = 1280; // no chat app makes this smaller, and across a phone the smallest text is still 12 pixels
export const MOST = 10; // one album
const M = 60, INNER = W - M * 2, TOP = 116, FOOT = 92;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const INK = '#1b212b', SOFT = '#566070', LINE = '#d9d6cd', PAPER = '#fbfaf6', CARD = '#ffffff';
/** A colour for each person, everywhere the same. White is readable on all of them. */
export const COLORS = ['#0b6b5d', '#4650b4', '#b0432c', '#8a3a78', '#7a5a00', '#33607d', '#3f6b1f', '#a3245a', '#5d4a3a', '#5a5f66'];
const colorOf = (i) => COLORS[(i ?? 0) % COLORS.length];
const fill = (text, { n, x } = {}) => { const [one, more] = text.split('|'); return (more != null && n !== 1 ? more : one).replace('{n}', n).replace('{x}', () => x); };

const font = (ctx, size, weight = 400) => { ctx.font = `${weight} ${size}px ${FONT}`; };

// In a language that is written from the right the whole sheet is drawn in a mirror, and each text and icon is turned back.
let mirrored = false;
const turn = (ctx) => { if (mirrored) ctx.scale(-1, 1); };
/** `of` is the whole text of which this is a line: that says in which direction it is read. */
function write(ctx, line, x, y, align = 'left', of = line) {
  ctx.direction = mirrored && /[\u0590-\u08ff\ufb1d-\ufefc]/.test(of) ? 'rtl' : 'ltr';
  ctx.textAlign = mirrored ? { left: 'right', right: 'left' }[align] ?? align : align;
  if (!mirrored) { ctx.fillText(line, x, y); return; }
  ctx.save(); ctx.translate(x, 0); turn(ctx); ctx.fillText(line, 0, y); ctx.restore();
}

/** Breaks a text into lines. A word that is wider than a line is broken as well. */
function wrap(ctx, text, width) {
  const lines = [];
  let line = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (line && ctx.measureText(`${line} ${word}`).width <= width) { line += ` ${word}`; continue; }
    if (line) lines.push(line);
    while (ctx.measureText(word).width > width) {
      const letters = [...word];
      let n = letters.length - 1;
      while (n > 1 && ctx.measureText(`${letters.slice(0, n).join('')}-`).width > width) n--;
      lines.push(`${letters.slice(0, n).join('')}${/[\p{L}\p{N}]/u.test(letters[n - 1]) && !/[\u3040-\u9fff]/.test(letters[n - 1]) ? '-' : ''}`);
      word = letters.slice(n).join('');
    }
    line = word;
  }
  return line ? [...lines, line] : lines;
}
/** At most so many lines: whole sentences when they fit, or else cut off where it is full. With `whole` nothing is cut: then rather no text. */
function within(ctx, text, width, most, whole = false) {
  const lines = wrap(ctx, text, width);
  if (lines.length <= most) return lines;
  const sentences = text.replace(/([.!?])\s+/g, '$1\n').split('\n'); // an older Safari does not know how to look behind
  for (let n = sentences.length - 1; n; n--) { const fewer = wrap(ctx, sentences.slice(0, n).join(' '), width); if (fewer.length <= most) return fewer; }
  if (whole) return [];
  const cut = lines.slice(0, most);
  let last = cut[most - 1];
  while (last && ctx.measureText(`${last}…`).width > width) last = [...last].slice(0, -1).join('');
  cut[most - 1] = `${last.replace(/[\s,;:.-]+$/, '')}…`;
  return cut;
}

/** A block has a height, and draws itself with its top at y. */
function textBlock(ctx, text, { size, weight = 400, color = INK, x = M, width = INNER, most = 99, lead = 1.32, whole = false }) {
  font(ctx, size, weight);
  const lines = within(ctx, text ?? '', width, most, whole), step = Math.round(size * lead);
  return { h: lines.length * step, draw(y) { font(ctx, size, weight); ctx.fillStyle = color; lines.forEach((line, i) => write(ctx, line, x, y + i * step + size * 0.98, 'left', text)); } };
}
const gap = (h) => ({ h, gap: true, draw() {} });
const stack = (blocks) => ({ h: blocks.reduce((n, b) => n + b.h, 0), draw(y) { for (const b of blocks) { b.draw(y); y += b.h; } } });

function box(ctx, x, y, w, h, r, color, line) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  if (color) { ctx.fillStyle = color; ctx.fill(); }
  if (line) { ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke(); }
}
function circle(ctx, x, y, r, color, line, width = 4) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (color) { ctx.fillStyle = color; ctx.fill(); }
  if (line) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.stroke(); }
}
/** The icon around its middle, or without one a letter, or nothing. */
function icon(ctx, drawing, x, y, size, color, letter) {
  if (drawing) {
    ctx.save();
    ctx.translate(x, y); turn(ctx); ctx.translate(-size / 2, -size / 2); ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 1.8; ctx.lineCap = ctx.lineJoin = 'round';
    if (drawing.lines) ctx.stroke(new Path2D(drawing.lines));
    if (drawing.filled) ctx.fill(new Path2D(drawing.filled));
    ctx.restore();
  } else if (letter) {
    font(ctx, Math.round(size * 0.8), 700); ctx.fillStyle = color; write(ctx, letter, x, y + size * 0.29, 'center');
  }
}
const letterOf = (text) => ([...text][0] ?? '').toUpperCase();
/** The same colour, nearly white. */
const tint = (color, part = 0.9) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * (1 - part) + 255 * part)).join(',')})`;

/** People as coloured labels next to each other. */
function peopleRow(ctx, story, list, size = 30, widest = INNER) {
  const h = size + 26, rows = [[]];
  let x = 0;
  for (const i of list) {
    const p = story.people[i];
    font(ctx, size, 600);
    const name = within(ctx, p.name, widest - h - 24, 1)[0] ?? '', w = ctx.measureText(name).width + 40 + (p.icon ? size + 12 : 0);
    if (x && x + w > INNER) { rows.push([]); x = 0; }
    rows.at(-1).push({ p, i, name, w, x }); x += w + 14;
  }
  return { h: rows.length * (h + 12) - 12, draw(y) {
    rows.forEach((row, r) => { for (const { p, i, name, w, x: at } of row) {
      const top = y + r * (h + 12);
      box(ctx, M + at, top, w, h, h / 2, colorOf(i));
      if (p.icon) icon(ctx, p.icon, M + at + 20 + size / 2, top + h / 2, size, '#fff');
      font(ctx, size, 600); ctx.fillStyle = '#fff'; write(ctx, name, M + at + 20 + (p.icon ? size + 12 : 0), top + h / 2 + size * 0.35);
    } });
  } };
}

/** An icon in a circle with a name and what it is beside it. */
function entry(ctx, { icon: drawing, name, about, more }, { size, most, color = '#33607d', named = 99 }) {
  const r = Math.round(size * 0.95), left = M + r * 2 + 26, width = W - M - left;
  const blocks = [textBlock(ctx, name, { size, weight: 700, x: left, width, most: named })];
  if (about && most) blocks.push(textBlock(ctx, about, { size: Math.round(size * 0.84), color: SOFT, x: left, width, most }));
  if (more) blocks.push(textBlock(ctx, more, { size: 30, color, x: left, width, most: 2 }));
  const inside = stack(blocks), h = Math.max(inside.h, r * 2);
  return { h, draw(y) { circle(ctx, M + r, y + r + 2, r, tint(color, 0.86)); icon(ctx, drawing, M + r, y + r + 2, r * 1.1, color, letterOf(name)); inside.draw(y + (blocks.length === 1 ? (h - inside.h) / 2 : 0)); } };
}

const ROOM = H - TOP - FOOT;
/** Notes at the bottom, each on at most two lines. There is room for one line, `more` is what they take from the rest. */
function notesOf(ctx, notes) {
  font(ctx, 28);
  const lines = notes.filter(Boolean).flatMap((note) => within(ctx, note, INNER, 2).map((line) => [line, note]));
  return { lines, more: lines.length > 1 ? (lines.length - 2) * 36 + 24 : 0 };
}
/** A page with a heading and blocks below each other. What is left of the height goes in the gaps, as far as that looks good. */
function sheet(ctx, story, blocks, { notes = [], color = SOFT } = {}) {
  const below = notesOf(ctx, notes), used = blocks.reduce((n, b) => n + b.h, 0) + below.more, gaps = blocks.filter((b) => b.gap), wide = gaps.reduce((n, b) => n + b.h, 0);
  const more = wide ? 1 + Math.min(0.9, Math.max(0, ROOM - used) / wide) : 1;
  return { used, draw(place) {
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = color; ctx.fillRect(0, 0, W, 12);
    font(ctx, 28, 600); ctx.fillStyle = SOFT; write(ctx, within(ctx, story.app, INNER - 130, 1)[0] ?? '', M, 72);
    write(ctx, place, W - M, 72, 'right');
    let y = TOP;
    for (const b of blocks) { b.draw(y); y += b.gap ? b.h * more : b.h; }
    font(ctx, 28); ctx.fillStyle = SOFT; below.lines.forEach(([line, note], i) => write(ctx, line, M, H - 32 - (below.lines.length - 1 - i) * 36, 'left', note));
  } };
}
/** The first of these that fits, or else the last. */
const fitting = (tries, make) => { let made; for (const t of tries) { made = make(t); if (made.used <= ROOM) return made; } return made; };
const title = (ctx, text, size = 60, most = 4) => textBlock(ctx, text, { size, weight: 750, lead: 1.16, most });

const introHead = (ctx, story, big, middle, most) => [textBlock(ctx, story.say.sketch, { size: 32, weight: 600, color: COLORS[0] }), gap(8), title(ctx, story.app, big, 2), gap(22),
  textBlock(ctx, story.purpose, { size: middle, most }), gap(40), ...(story.people.length ? [textBlock(ctx, story.say.whom, { size: 32, weight: 700, color: SOFT }), gap(16)] : [])];
/** The people who do not fit on the picture are named. */
function intro(ctx, story) {
  for (let n = story.people.length; ; n--) {
    const left = story.people.slice(n), made = fitting([[84, 46, 44, 4], [76, 42, 42, 3], [70, 38, 40, 2], [64, 36, 38, 1], [60, 34, 36, 0], [54, 34, 32, 0]], ([big, middle, size, most]) => sheet(ctx, story, [
      ...introHead(ctx, story, big, middle, most ? 9 : 6), ...story.people.slice(0, n).flatMap((p, i) => [entry(ctx, p, { size, most, color: colorOf(i), named: 2 }), gap(24)]),
    ], { notes: [left.length && fill(story.say.notHere, { x: left.map((p) => p.name).join(', ') }), story.say.note], color: COLORS[0] }));
    if (made.used <= ROOM || n <= 1) return made;
  }
}
/** In the PDF everything about them is there, on the next page when it has to. */
const introPages = (ctx, story) => fitPages([[76, 42, 40], [60, 34, 34]], ([big, middle, size]) => pages(ctx, story, (more) => (more ? [title(ctx, `${story.say.whom}${more}`), gap(30)] : introHead(ctx, story, big, middle, 20)),
  story.people.map((p, i) => entry(ctx, p, { size, most: 99, color: colorOf(i) })), { notes: [story.say.note], color: COLORS[0] }));
/** The first of these that is one page, or else the last. */
const fitPages = (tries, make) => { let made; for (const t of tries) { made = make(t); if (made.length === 1 && made[0].used <= ROOM) return made; } return made; };

const wordEntry = (ctx, w, size, most, full) => entry(ctx, { icon: w.icon, name: w.word, about: w.meaning, more: full && w.of.length ? w.of.map((o) => `${o.as} ${o.word}`).join(' · ') : '' }, { size, most });
const heading = (ctx, story, more = '') => [title(ctx, `${story.say.words}${more}`), gap(6), textBlock(ctx, story.say.one, { size: 34, color: SOFT }), gap(34)];

/** The words on one picture, or on two. People were on the first picture already. What does not fit is named. */
function wordsPictures(ctx, story) {
  const list = story.words.filter((w) => !w.person);
  const make = ([size, most], some, left = [], more = '') => sheet(ctx, story, [...heading(ctx, story, more), ...some.flatMap((w) => [wordEntry(ctx, w, size, most), gap(24)])], { notes: [left.length && fill(story.say.notHere, { x: left.map((w) => w.word).join(', ') })] });
  const best = (some, left, more) => fitting([[48, 4], [44, 3], [40, 2], [38, 2]], (t) => make(t, some, left, more));
  if (!list.length) return [];
  const whole = best(list);
  if (whole.used <= ROOM) return [whole];
  for (let n = Math.ceil(list.length / 2); ; n--) {
    const one = best(list.slice(0, n), [], ' (1/2)'), two = best(list.slice(n, n * 2), list.slice(n * 2), ' (2/2)');
    if (n === 1 || (one.used <= ROOM && two.used <= ROOM)) return [one, two];
  }
}

/** Blocks over as many pages as they need. */
function pages(ctx, story, head, blocks, look) {
  const out = [];
  let own = [...head('')], first = true;
  for (const b of blocks) {
    if (!first && own.reduce((n, x) => n + x.h, 0) + b.h > ROOM) { out.push(sheet(ctx, story, own, look)); own = [...head(` (${story.say.goesOn})`)]; }
    own.push(b, gap(26)); first = false;
  }
  return [...out, sheet(ctx, story, own, look)];
}

const count = (story, n) => fill(story.say.pages, { n });
/** The parts of the app as tiles, with a dot for each kind of person who comes there. */
function partsPicture(ctx, story, notes = []) {
  for (let many = Math.min(16, story.parts.length); ; many--) { const made = partsSheet(ctx, story, many, notes); if (made.tile >= LEAST || many <= 1) return made; }
}
const LEAST = 86; // lower, and the two lines of a tile touch its edges
function partsSheet(ctx, story, many, more) {
  const { say } = story, list = story.parts.slice(0, many), notes = [list.length < story.parts.length && fill(say.notHere, { x: story.parts.slice(many).map((p) => p.name).join(', ') }), ...more];
  const head = [title(ctx, say.parts), gap(6), textBlock(ctx, count(story, story.pages), { size: 34, color: SOFT }), gap(28)];
  const several = story.people.length > 1, legend = several ? peopleRow(ctx, story, story.people.map((_, i) => i), 28, story.people.length > 6 ? (INNER - 14) / 2 : INNER) : { h: 0, draw() {} };
  const columns = list.length > 4 ? 2 : 1, rows = Math.ceil(list.length / columns), between = 20, w = (INNER - between * (columns - 1)) / columns;
  const left = ROOM - head.reduce((n, b) => n + b.h, 0) - legend.h - 40 - notesOf(ctx, notes).more, h = Math.min(84 + 40 * Math.max(...list.map((p) => p.pages.length)), (left - between * (rows - 1)) / rows);
  const lines = Math.max(1, Math.floor((h - 78) / 40));
  const tiles = { h: rows * (h + between) - between, draw(top) {
    list.forEach((part, i) => {
      const x = M + (i % columns) * (w + between), y = top + Math.floor(i / columns) * (h + between), at = x + 84, wide = w - 98;
      box(ctx, x, y, w, h, 20, CARD, LINE);
      const body = lines > 1 && part.pages.length > 1 ? [...part.pages.slice(0, part.pages.length > lines ? lines - 1 : lines).map((p) => p.title), ...(part.pages.length > lines ? [fill(say.more, { n: part.pages.length - lines + 1 })] : [])] : [count(story, part.pages.length)];
      const flat = lines === 1, y0 = y + (flat ? (h - 80) / 2 : 14), dots = several ? part.people.length * 24 + 8 : 0;
      icon(ctx, part.icon, x + 46, flat ? y + h / 2 : y0 + 26, 46, COLORS[5], letterOf(part.name));
      font(ctx, 34, 700); ctx.fillStyle = INK; write(ctx, within(ctx, part.name, wide, 1)[0] ?? '', at, y0 + 34);
      font(ctx, 29); ctx.fillStyle = SOFT; body.forEach((line, k) => write(ctx, within(ctx, line, wide - (k === body.length - 1 ? dots : 0), 1)[0] ?? '', at, y0 + (flat ? 70 : 76) + k * 40));
      if (several) part.people.forEach((p, k) => circle(ctx, x + w - 24 - (part.people.length - 1 - k) * 24, flat ? y0 + 61 : y + h - 24, 8, colorOf(p)));
    });
  } };
  return { ...sheet(ctx, story, [...head, tiles, gap(34), legend], { notes }), tile: h };
}

/** Every part with the names of all its pages. */
const partEntry = (ctx, story, part) => entry(ctx, { icon: part.icon, name: part.name, about: part.pages.map((p) => p.title).join(' · '), more: story.people.length > 1 ? part.people.map((i) => story.people[i].name).join(', ') : '' }, { size: 40, most: 99, color: COLORS[5] });

/** What was tapped, on one line. A label that is too long is cut inside its quotes, but not in the PDF. */
function tapped(ctx, story, label, look, full) {
  if (full) return textBlock(ctx, fill(story.say.tap, { x: label }), look);
  font(ctx, look.size, look.weight);
  return textBlock(ctx, fill(story.say.tap, { x: within(ctx, label, look.width - ctx.measureText(fill(story.say.tap, { x: ' ' })).width, 1)[0] ?? '' }), look);
}

/** The path of one goal. `size` says how much there is room for: lines about each page, and what was tapped to get there. */
function path(ctx, story, steps, color, { size, lines, inside: most = 0, taps, space, full }, from = 0) {
  const r = Math.round(size * 0.82), x = M + r, left = M + r * 2 + 28, width = W - M - left, rows = [];
  steps.forEach((s, i) => {
    if (taps && s.by) rows.push({ ...tapped(ctx, story, s.by, { size: 32, weight: 600, color, x: left, width }, full), via: true });
    if (s.skip) { rows.push({ ...textBlock(ctx, fill(story.say.between, { n: s.skip }), { size: 32, color: SOFT, x: left, width }), via: true, dots: true }); return; }
    const blocks = [textBlock(ctx, s.title, { size, weight: 700, x: left, width, most: full ? 99 : lines ? 2 : 1 })];
    if (lines && s.about) blocks.push(textBlock(ctx, s.about, { size: 34, color: SOFT, x: left, width, most: lines, whole: lines < 3 }));
    if (most && s.holds?.length) blocks.push(gap(8), ...s.holds.slice(0, most).map((t) => { const b = textBlock(ctx, t, { size: 32, color: INK, x: left + 30, width: width - 30, most: 2 }); return { h: b.h + 4, draw(y) { circle(ctx, left + 10, y + 24, 5, tint(color, 0.35)); b.draw(y); } }; }));
    if (taps && s.then) blocks.push(gap(8), tapped(ctx, story, s.then, { size: 32, weight: 600, color, x: left, width }, full));
    const inside = stack(blocks);
    rows.push({ h: Math.max(inside.h, r * 2), middle: blocks.length === 1, inside, step: s, last: i === steps.length - 1 && !s.goesOn, n: from + i });
  });
  const h = rows.reduce((n, b, i) => n + b.h + (i ? space : 0), 0);
  return { h, draw(y) {
    const spots = []; let at = y;
    for (const row of rows) { spots.push(at); at += row.h + space; }
    const ends = rows.map((row, i) => [row, spots[i]]).filter(([row]) => row.step);
    ctx.strokeStyle = tint(color, 0.6); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, ends[0][1] + r); ctx.lineTo(x, ends.at(-1)[1] + r); ctx.stroke();
    rows.forEach((row, i) => {
      if (row.via) { row.draw(spots[i]); if (row.dots) for (const k of [-14, 0, 14]) circle(ctx, x, spots[i] + row.h / 2 + k, 5, color, PAPER, 3); return; }
      circle(ctx, x, spots[i] + r, r, row.last ? color : PAPER, color, 5);
      icon(ctx, row.step.icon, x, spots[i] + r, r * 1.1, row.last ? '#fff' : color, letterOf(row.step.title));
      row.inside.draw(spots[i] + (row.middle ? (row.h - row.inside.h) / 2 : 0));
    });
  } };
}
const SIZES = [{ size: 46, lines: 3, inside: 4, taps: true, space: 24 }, { size: 44, lines: 3, inside: 2, taps: true, space: 22 }, { size: 44, lines: 3, taps: true, space: 22 }, { size: 42, lines: 2, taps: true, space: 16 }, { size: 40, lines: 1, taps: true, space: 14 }, { size: 38, lines: 0, taps: true, space: 14 }, { size: 38, lines: 0, taps: false, space: 18 }];

function goalSheet(ctx, story, goal, sizes, { steps = goal.steps, notes = [], more = '', from = 0 } = {}) {
  const color = colorOf(goal.people[0]);
  const make = (size) => sheet(ctx, story, [
    ...(goal.people.length ? [peopleRow(ctx, story, goal.people), gap(20)] : []), title(ctx, `${goal.text}${more}`, size.lines ? 56 : 50, size.full ? 99 : 4), gap(16),
    ...(goal.start && !from ? [textBlock(ctx, goal.start, { size: 36, color: SOFT, most: size.full ? 99 : size.lines ? 4 : 2 })] : []), gap(34),
    path(ctx, story, steps, color, size, from),
  ], { notes, color });
  let used;
  const made = fitting(sizes, (size) => { used = size; return make(size); }), room = (ROOM - made.used - 34) / (steps.length * 2);
  return room > 2 ? make({ ...used, space: used.space + Math.min(18, room) }) : made;
}
const otherWays = (story, ways) => ways.length > 1 && fill(story.say.ways, { n: ways.length - 1 });
/** One picture. A path that is too long loses its middle, and the picture says so. */
function goalPicture(ctx, story, goal, notes) {
  let made = goalSheet(ctx, story, goal, SIZES, { notes });
  for (let keep = goal.steps.length - 2; made.used > ROOM && keep > 1; keep--) {
    const head = Math.ceil(keep / 2), end = goal.steps.slice(goal.steps.length - (keep - head));
    made = goalSheet(ctx, story, goal, SIZES.slice(-1), { notes, steps: [...goal.steps.slice(0, head), { skip: goal.steps.length - keep }, ...end] });
  }
  return made;
}
/** In the PDF no step is left out: a path that is too long goes on, on the next page. */
function goalPages(ctx, story, goal) {
  const notes = [otherWays(story, goal.ways)], sizes = SIZES.filter((s) => s.taps).map((s) => ({ ...s, full: true })), all = goal.steps.length;
  for (let n = 1; ; n++) {
    const each = Math.ceil(all / n), out = [];
    for (let from = 0; from < all; from += each) {
      const last = from + each >= all, steps = goal.steps.slice(from, from + each).map((s, i, some) => (!last && i === some.length - 1 ? { ...s, goesOn: true } : s));
      out.push(goalSheet(ctx, story, goal, sizes, { steps, from, notes: last ? notes : [], more: from ? ` (${story.say.goesOn})` : '' }));
    }
    if (each === 1 || out.every((s) => s.used <= ROOM)) return out;
  }
}

/** The first goals of the brief, as many as there is room for, with at least one for each kind of person when that can be. The way of a second person comes after the other goals. */
export function chosen(goals, room, people) {
  const again = (g) => goals.find((x) => x.id === g.id) !== g, list = [...goals.filter((g) => !again(g)), ...goals.filter(again)].slice(0, room);
  for (let p = 0; p < people; p++) {
    if (list.some((g) => g.people.includes(p))) continue;
    const own = goals.find((g) => g.people.includes(p)), spare = list.findLastIndex?.((g) => g.people.every((x) => list.some((o) => o !== g && o.people.includes(x)))) ?? -1;
    if (own && spare >= 0) list[spare] = own;
  }
  return goals.filter((g) => list.includes(g));
}

/** Everything there is to draw: at most ten pictures, and the pages of the PDF. Each has draw(place). */
export function compose(ctx, story) {
  mirrored = !!story.rtl;
  const first = [intro(ctx, story), ...wordsPictures(ctx, story)], undrawn = story.undrawn.length && `${story.say.undrawn}: ${story.undrawn.join(', ')}`;
  const some = chosen(story.goals, MOST - 1 - first.length, story.people.length), left = new Set(story.goals.map((g) => g.id)).size - new Set(some.map((g) => g.id)).size;
  // Who has another way and is not in the pictures: that counts as another way.
  const waysOf = (goal) => [...new Set([goal, ...story.goals.filter((g) => g.id === goal.id && !some.includes(g))].flatMap((g) => g.ways))];
  const last = (g) => (g === some.at(-1) ? [left && fill(story.say.moreGoals, { n: left }), undrawn] : []);
  const parts = pages(ctx, story, (more) => [title(ctx, `${story.say.allPages}${more}`), gap(30)], story.parts.map((p) => partEntry(ctx, story, p)));
  return {
    pictures: [...first, partsPicture(ctx, story, some.length ? [] : [undrawn]), ...some.map((g) => goalPicture(ctx, story, g, [otherWays(story, waysOf(g)), ...last(g)]))],
    pages: [...introPages(ctx, story), ...(story.words.length ? pages(ctx, story, (more) => heading(ctx, story, more), story.words.map((w) => wordEntry(ctx, w, 40, 99, true))) : []), partsPicture(ctx, story), ...story.goals.flatMap((g) => goalPages(ctx, story, g)),
      ...(story.undrawn.length ? pages(ctx, story, (more) => [title(ctx, `${story.say.undrawn}${more}`), gap(30)], story.undrawn.map((t) => textBlock(ctx, t, { size: 40 }))) : []), ...parts],
  };
}

async function run() {
  const { story, tab } = window.UNMAZE, said = document.querySelector('p'), bar = document.querySelector('progress'), canvas = document.createElement('canvas');
  const post = async (path, body) => {
    const r = await fetch(`${tab}/${path}`, { method: 'POST', body }).catch(() => { throw new Error(story.say.ended); }); // the command has stopped: another tab was first, or somebody ended it
    if (!r.ok) throw new Error(await r.text());
  };
  try {
    const ctx = canvas.getContext('2d', { alpha: false });
    canvas.width = canvas.height = 8;
    ctx.fillStyle = '#28a046'; ctx.fillRect(0, 0, 8, 8);
    const seen = ctx.getImageData(2, 2, 4, 4).data;
    if (![40, 160, 70].every((c, i) => [0, 5, 10, 15].every((p) => Math.abs(seen[p * 4 + i] - c) < 9))) throw new Error('this browser does not give back what is drawn in it, which is a protection against being followed');
    const { pictures, pages: sheets } = compose(ctx, story), all = [...pictures.map((s, i) => [`picture/${i + 1}`, s, 1, `${i + 1}/${pictures.length}`]), ...sheets.map((s, i) => [`page/${i + 1}`, s, 1.25, `${i + 1}/${sheets.length}`])];
    for (const [i, [to, s, scale, place]] of all.entries()) {
      canvas.width = W * scale; canvas.height = H * scale;
      ctx.setTransform(mirrored ? -scale : scale, 0, 0, scale, mirrored ? canvas.width : 0, 0);
      s.draw(place);
      const blob = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', scale > 1 ? 0.8 : 0.9); });
      if (blob?.type !== 'image/jpeg') throw new Error('this browser cannot make a JPEG');
      await post(to, blob);
      bar.value = (i + 1) / all.length;
    }
    await post('done', JSON.stringify({ pictures: pictures.length, pages: sheets.length }));
    said.textContent = story.say.close; bar.hidden = true;
  } catch (err) {
    said.textContent = err.message; bar.hidden = true;
    await post('failed', err.message).catch(() => {});
  }
}
if (globalThis.document) run();
