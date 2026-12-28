// The icons of the agreed words. The set is Tabler Icons, packed in one file that is only read when it is needed.
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { says, tokens, wordsIn } from './words.mjs';

let set;
const icons = () => (set ??= new Map(brotliDecompressSync(readFileSync(new URL('../icons/tabler-outline.br', import.meta.url))).toString('utf8').split('\n').map((line) => {
  const [name, tags, lines, filled] = line.split('\t');
  return [name, { parts: name.split('-'), tags: tags.split(' '), lines, filled }];
})));

export const hasIcon = (name) => icons().has(name);

/** The lines of the icon of an agreed word, for what is not drawn as SVG. Null when it has none. */
export const iconOf = (word) => { const { lines, filled } = (word?.icon && icons().get(word.icon)) || {}; return lines || filled ? { lines, filled } : null; };

/** Names of icons for some English words, the best first. */
export function findIcons(query, limit = 12) {
  const wanted = tokens(query);
  const score = (name, { parts, tags }, w) => {
    const one = w.replace(/s$/, '');
    const is = (x) => x === w || x === one;
    return is(name) ? 8 : is(parts[0]) ? 5 : parts.some(is) ? 4 : tags.some(is) ? 3 : one.length > 3 && [...parts, ...tags].some((x) => x.startsWith(one)) ? 1 : 0;
  };
  const family = new Map(); // "building-up" and "building-cog" say little new after "building"
  return [...icons()].filter(([, i]) => !i.parts.includes('off') || wanted.includes('off'))
    .map(([name, i]) => ({ name, scores: wanted.map((w) => score(name, i, w)) }))
    .map(({ name, scores }) => ({ name, hits: scores.filter(Boolean).length, score: scores.reduce((a, b) => a + b, 0) }))
    .filter((x) => x.hits)
    .sort((a, b) => b.hits - a.hits || b.score - a.score || a.name.length - b.name.length || a.name.localeCompare(b.name))
    .map((x) => x.name)
    .filter((n) => { const f = n.split('-')[0]; family.set(f, (family.get(f) ?? 0) + 1); return family.get(f) <= 4; })
    .slice(0, limit);
}

/** The agreed word a page is about: the thing it shows or lists, or else the first agreed word in its title. */
export function wordOfPage(page, agreed) {
  const id = page.item ?? (page.collections.length === 1 && page.id !== 'index.html' ? page.collections[0] : null);
  return agreed.find((w) => w.id && w.id === id) ?? wordsIn(page.title, agreed)[0] ?? null;
}

/** The agreed word a link gets its icon from: that of the page it goes to. A button does something, so only what it says counts. */
export function wordOfLink(link, map, agreed) {
  const target = link.kind === 'go' && map.pages.find((p) => p.id === link.to);
  return (target && wordOfPage(target, agreed)) || (link.external ? null : wordsIn(link.label, agreed)[0]) || null;
}

/**
 * Draws the icon of an agreed word, or nothing when it has none. `beside` is the text it stands next to: when that
 * does not say the word, the icon does, on hover and to a screen reader. Give x and y to place it inside another SVG.
 */
export function drawIcon(word, { beside = '', size = 16, x, y } = {}) {
  const icon = word?.icon && icons().get(word.icon);
  if (!icon) return '';
  const name = says(beside, word) ? '' : word.word.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const inside = x != null;
  const svg = `<svg class="icon"${inside ? ` x="${x}" y="${y}"` : ''} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${name && inside ? ` role="img" aria-label="${name}"><title>${name}</title>` : ' aria-hidden="true">'}`
    + `${icon.lines ? `<path d="${icon.lines}"/>` : ''}${icon.filled ? `<path fill="currentColor" d="${icon.filled}"/>` : ''}</svg>`;
  // In a page the name is not text, so that the text of a link stays what the map says.
  return name && !inside ? `<span role="img" aria-label="${name}" title="${name}">${svg}</span>` : svg;
}
