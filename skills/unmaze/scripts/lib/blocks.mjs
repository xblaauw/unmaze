// The blocks a line of a page can be drawn as: a table is always the same table. The map says what kind it is and what is in it, and what is in the cells is made up here.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ROWS = [1, 2, 3], MOST = 8, BARS = [48, 72, 38, 86, 60, 78];
const LINE = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';

const DRAW = {
  table: (has) => `<div class="scroll"><table><thead><tr>${has.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody class="made">${ROWS.map((n) => `<tr>${has.map((h) => `<td>${esc(h)} ${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  list: (has) => `<ul class="made">${ROWS.map((n) => `<li>${has.map((h) => `<span>${esc(h)} ${n}</span>`).join(' ')}</li>`).join('')}</ul>`,
  form: (has) => has.map((h) => `<label>${esc(h)}<input autocomplete="off"></label>`).join(''),
  // What is counted stands at the top, and for each what at the bottom.
  graph: ([up, along]) => `${up ? `<p class="axis">${esc(up)}</p>` : ''}<svg viewBox="0 0 500 100" aria-hidden="true"><g fill="currentColor">${BARS.map((h, i) => `<rect x="${10 + i * 84}" y="${98 - h}" width="60" height="${h}"/>`).join('')}</g><path d="M0 99H500" ${LINE} stroke-width="2"/></svg>${along ? `<p class="axis along">${esc(along)}</p>` : ''}`,
  picture: () => `<svg viewBox="0 0 500 130" aria-hidden="true"><path d="M170 105l50-58 34 38 24-24 52 44z" fill="currentColor"/><circle cx="300" cy="34" r="11" fill="currentColor"/></svg>`,
  text: () => `<svg viewBox="0 0 500 62" aria-hidden="true"><path d="M4 8H480M4 30H496M4 52H310" ${LINE} stroke-width="9"/></svg>`,
  message: () => '',
};
/** Those that are nothing without the names of what is in them. */
const NAMED = new Set(['table', 'list', 'form']);
export const BLOCKS = Object.keys(DRAW);

const names = (s) => (s ?? '').split(',').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);

/** What a line says it is, or null when it is only a line. */
export function blockOf(attrs) {
  const as = attrs['data-as']?.trim().toLowerCase();
  return as ? { as, has: names(attrs['data-has']), known: Object.hasOwn(DRAW, as) } : null;
}

/** What is wrong with it, in words that finish "a line on this page ...", or null. */
export function wrongWith({ as, has, known }) {
  if (!known) return `is drawn as "${as}", which does not exist. There are: ${BLOCKS.join(', ')} (data-as)`;
  if (NAMED.has(as) && !has.length) return `is a ${as}, and does not say what is in it (data-has)`;
  if (has.length > MOST) return `is a ${as} with ${has.length} things in it. ${MOST} is the most that is drawn (data-has)`;
  return null;
}

/** For who reads the map as text: a rehearsal, the list of changes, the comparing of versions. */
export const blockText = (b) => (b?.known ? ` (${b.as}${b.has.length ? `: ${b.has.join(', ')}` : ''})` : '');

/** The inside of the line, with its block. `inside` is HTML that is clean already. A block that cannot be drawn stays a line. */
export function drawBlock(b, inside) {
  if (!b?.known || (NAMED.has(b.as) && !b.has.length)) return null;
  return `<div class="block ${b.as}"><div class="says">${inside}</div>${DRAW[b.as](b.has.slice(0, MOST))}</div>`;
}
/** Does this drawing hold something made up, that has to be said? */
export const madeUp = (html) => /class="block (table|list|graph)"/.test(html);
