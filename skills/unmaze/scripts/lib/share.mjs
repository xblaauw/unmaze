// Packs an unmaze folder in one zip: to look at without any tool, and to go on with. And opens such a zip.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { analyseAll } from './analyse.mjs';
import { nextStep } from './next.mjs';
import { readUnmaze } from './parse.mjs';
import { firstMap, overview, page } from './render.mjs';
import { readZip, writeZip } from './zip.mjs';

const FORMAT = 1;
const HOME = 'https://github.com/xblaauw/unmaze';
const START = 'open-me.html';
const OWN_WORDS = ['idea.md', 'log.md'];
const SOURCE = /^(idea\.md|brief\.html|log\.md|maps\/[^/]+\/[^/]+\.html)$/;
const version = () => readFileSync(new URL('../../SKILL.md', import.meta.url), 'utf8').match(/^\s+version: "?([\w.-]+)/m)?.[1] ?? 'unknown';

/** Where things are in the zip, seen from a file that lies `up` from its top. */
const from = (up, first) => ({
  shared: true,
  ui: (file) => `${up}files/${file}`,
  overview: (map) => (map === first ? `${up}${START}` : `${up}files/maps/${encodeURIComponent(map)}/_overview.html`),
  page: (map, id) => `${up}files/maps/${encodeURIComponent(map)}/${encodeURIComponent(id)}`,
});

const readme = (name, file, date, own) => `${name}
${'='.repeat(name.length)}

This is a map of an app that has not been built yet, or is going to change: its pages, how they link, and the words for the things in it. It is a sketch to talk about. It says nothing about how the app will look.


LOOK AT IT

1. Unzip the whole file.
2. Open ${START} with a double-click.

It opens in your browser. Nothing to install, no internet needed. What you click is not sent or saved anywhere, so tell the person who gave you this what you think.


GO ON WITH IT

In a coding agent that has the skill Unmaze, from the folder of your project:

    /unmaze ${file}

or ask in your own words: "Use unmaze to go on with ${file}." Give it the zip as it is. The agent reads where the work stands and goes on from there.

The skill is free, and installs with

    npx skills add xblaauw/unmaze

or by hand: ${HOME}


WHAT IS IN IT

${START}, files/   to look at
unmaze/                to go on with: the brief${own.length ? `, ${own.map((f) => ({ 'idea.md': 'the idea', 'log.md': 'the log of the conversation' })[f]).join(', ')}` : ''} and the maps
unmaze.json            which version made it, and when
${own.length ? `\n${own.join(' and ')} ${own.length > 1 ? 'hold' : 'holds'} what people said, in their own words. Think of that before you pass this on.\n` : ''}
Made on ${date} with Unmaze ${version()}.
`;

export function shareName(dir) {
  const name = (readUnmaze(dir).brief?.name ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '');
  return `unmaze-${name || 'map'}.zip`;
}

/** Everything that goes in the zip, and what to tell the user about it. */
export function pack(dir, file, without = []) {
  const unmaze = readUnmaze(dir), { brief, maps } = unmaze;
  if (!brief) throw new Error('there is no brief yet, so there is nothing to share');
  const own = OWN_WORDS.filter((f) => existsSync(join(dir, f)) && !without.includes(f.replace('.md', '')));
  const date = new Date().toISOString().slice(0, 10);
  const first = firstMap(unmaze)?.name, results = analyseAll(unmaze);
  const read = (...path) => readFileSync(join(dir, ...path), 'utf8');
  const ui = (name) => readFileSync(new URL(`../ui/${name}`, import.meta.url), 'utf8');
  const files = [
    [START, overview(unmaze, results, first, from('', first))],
    ['README.txt', readme(brief.name || 'Unmaze', file, date, own)],
    ['unmaze.json', `${JSON.stringify({ format: FORMAT, skill: 'unmaze', version: version(), made: date, step: nextStep(dir).step }, null, 2)}\n`],
    ['files/unmaze.css', ui('unmaze.css')], ['files/unmaze.js', ui('unmaze.js')],
    ...['brief.html', ...own].map((f) => [`unmaze/${f}`, read(f)]),
  ];
  for (const map of maps) {
    const at = `files/maps/${map.name}`, site = from('../../../', first);
    if (map.name !== first) files.push([`${at}/_overview.html`, overview(unmaze, results, map.name, site)]);
    for (const p of map.pages) files.push([`${at}/${p.id}`, page(unmaze, map, p, read('maps', map.name, p.id), site)]);
    for (const f of readdirSync(join(dir, 'maps', map.name)).filter((x) => x.endsWith('.html')).sort()) files.push([`unmaze/maps/${map.name}/${f}`, read('maps', map.name, f)]);
  }
  const zip = writeZip(files);
  readZip(zip); // what cannot be opened again is not sent to anybody
  const words = (f) => read(f).split(/\s+/).filter(Boolean).length;
  return { zip, pages: maps.reduce((n, m) => n + m.pages.length, 0), maps: maps.map((m) => m.name), own: own.map((f) => `${f} (${words(f)} words)`), left: OWN_WORDS.filter((f) => existsSync(join(dir, f)) && !own.includes(f)) };
}

/** Puts the sources of a shared zip in a new unmaze folder. Everything is checked before the first file is written. */
export function unpack(file, dir) {
  if (!existsSync(file) || !statSync(file).isFile()) throw new Error(`${file} does not exist`);
  if (statSync(file).size > 50e6) throw new Error('this zip is too large for a shared map');
  if (existsSync(dir) && (!statSync(dir).isDirectory() || readdirSync(dir).length)) throw new Error(`${dir} already holds work, and nothing is written over it. Open this one beside it, with another folder: --dir <path>`);
  const files = readZip(readFileSync(file));
  // Zipped again, everything may lie one folder deeper.
  const manifest = [...files.keys()].find((f) => /^([^/]+\/)?unmaze\.json$/.test(f));
  if (!manifest) throw new Error('this zip was not made with: unmaze share');
  let made;
  try { made = JSON.parse(files.get(manifest)); } catch { made = null; }
  if (made?.skill !== 'unmaze' || !Number.isInteger(made.format)) throw new Error('unmaze.json in this zip cannot be read');
  if (made.format > FORMAT) throw new Error('this zip was made with a newer Unmaze. Update the skill first: npx skills add xblaauw/unmaze');
  const top = `${manifest.slice(0, -'unmaze.json'.length)}unmaze/`;
  const sources = [...files].filter(([f]) => f.startsWith(top)).map(([f, content]) => [f.slice(top.length), content]);
  const strange = sources.find(([f]) => !SOURCE.test(f));
  if (strange) throw new Error(`"${strange[0]}" does not belong in an unmaze folder`);
  if (!sources.some(([f]) => f === 'brief.html')) throw new Error('there is no brief in this zip');
  for (const [f, content] of sources) {
    const to = join(dir, ...f.split('/'));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, content, { flag: 'wx' });
  }
  return {
    files: sources.map(([f]) => f),
    maps: readUnmaze(dir).maps.map((m) => m.name),
    made: /^\d{4}-\d\d-\d\d$/.test(made.made) ? made.made : null,
    step: Number.isInteger(made.step) && made.step >= 1 && made.step <= 8 ? made.step : null,
  };
}
