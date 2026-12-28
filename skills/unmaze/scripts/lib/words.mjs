// The agreed words, and how to recognise them in a text. No word lists per language: only how the brief spells them.

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** How a word is written for one and for several. Covers -s, -es, -ies, -en and what those do to the end; `many` says the rest. */
function forms(word, many = []) {
  const w = word.trim().toLowerCase();
  const out = [w, `${w}s`, `${w}'s`, `${w}’s`, `${w}es`, `${w}en`, `${w}n`, ...many.map((m) => m.toLowerCase())];
  if (/[^aeiou]y$/.test(w)) out.push(w.replace(/y$/, 'ies'));
  if (/[aeiou][bcdfgklmnprst]$/.test(w)) out.push(`${w}${w.at(-1)}en`);
  if (/([aeou])\1[bcdfgklmnprst]$/.test(w)) out.push(`${w.replace(/(.)\1(.)$/, '$1$2')}en`);
  if (/[fs]$/.test(w)) out.push(`${w.slice(0, -1).replace(/([aeou])\1$/, '$1')}${w.endsWith('f') ? 'v' : 'z'}en`);
  return out;
}

/** The source of a pattern that finds a word as a word of its own. A space and a hyphen count as the same. */
export const pattern = (word, many) => `(?<![\\p{L}\\p{N}])(?:${[...new Set(forms(word, many))].sort((a, b) => b.length - a.length).map((f) => escape(f).replace(/[\s-]+/g, '[\\s-]+')).join('|')})(?![\\p{L}\\p{N}])`;

/** Everything with an agreed name: the words of the brief, and the people who are not among them. Longest first. */
export function agreedWords(brief) {
  const words = brief?.words ?? [];
  const same = (w, u) => w.id === u.id || w.word.toLowerCase() === u.name.toLowerCase();
  const has = (u) => words.some((w) => same(w, u));
  const name = (id) => words.find((w) => w.id === id)?.word ?? brief.users.find((u) => u.id === id)?.name ?? id;
  return [
    ...words.map((w) => ({ id: w.id, word: w.word, meaning: w.meaning, of: w.of.map(name), not: w.not, many: w.many, icon: w.icon ?? brief.users.find((u) => same(w, u))?.icon ?? null })),
    ...(brief?.users ?? []).filter((u) => !has(u)).map((u) => ({ id: u.id, word: u.name, meaning: u.about, of: [], not: [], many: [], icon: u.icon ?? null })),
  ].filter((w) => w.word).map((w) => ({ ...w, pattern: pattern(w.word, w.many) })).sort((a, b) => b.word.length - a.word.length);
}

/** The agreed word that an id in the brief stands for. A user type can be among the words under its name alone. */
export function wordOfId(id, brief, agreed) {
  const user = brief.users.find((u) => u.id === id)?.name.toLowerCase();
  return agreed.find((w) => w.id === id) ?? agreed.find((w) => user && w.word.toLowerCase() === user);
}

/** The agreed words in a text, in the order they appear. "Order line" is not also an "order". */
export function wordsIn(text, words) {
  const found = [];
  let rest = text;
  for (const w of words) {
    rest = rest.replace(new RegExp(w.pattern, 'giu'), (m, at) => { found.push({ w, at }); return '\0'.repeat(m.length); });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.w);
}

/** Does this text say this word? Only as a word of its own: a toolbar is not a tool. The brief can add forms with data-many. */
export const says = (text, word) => new RegExp(word.pattern, 'iu').test(text);

/** The text without the agreed words that contain this one, so "order" can be wrong while "order line" is right. */
export function withoutLonger(text, bad, words) {
  const longer = words.filter((w) => w.word.length > bad.length && new RegExp(pattern(bad), 'iu').test(w.word));
  return longer.reduce((s, w) => s.replace(new RegExp(w.pattern, 'giu'), ' '), text);
}

export const tokens = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Words that say little by themselves: very short, or found all over these texts. Works in any language. */
export function smallWords(texts) {
  const count = new Map();
  for (const t of texts) for (const w of new Set(tokens(t))) count.set(w, (count.get(w) ?? 0) + 1);
  const often = Math.max(4, texts.length * 0.04);
  return (w) => w.length <= 3 || (count.get(w) ?? 0) >= often;
}
