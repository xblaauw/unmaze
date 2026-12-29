// Packs work in one zip: the result, the work with what was said, or everything there is. Opening one is in receive.mjs.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { analyseAll } from './analyse.mjs';
import { nextStep } from './next.mjs';
import { readUnmaze } from './parse.mjs';
import { KEPT, appOf, appsIn, outerOf, safeName } from './place.mjs';
import { imagesIn } from './images.mjs';
import { dashboard, firstMap } from './render.mjs';
import { dayIn, fill, speak } from './speak.mjs';
import { aboutApp, collectTalks, filesBelow, talkPages } from './talks.mjs';
import { aboutLine, baseOf, notKept, versionName, versionsOf } from './versions.mjs';
import { TYPES, isBinary, readZip, writeZip, wrong } from './zip.mjs';

export const FORMAT = 2; // 2 can hold everything; what is made to go on with is still 1
export const KINDS = ['result', 'work', 'everything'];
export const DISCLAIMER = 'This holds everything we discussed about this unmaze. Be careful who you share it with: it can hold sensitive or secret information.';
const HOME = 'https://github.com/xblaauw/unmaze';
export const START = 'open-me.html';
const OWN_WORDS = ['idea.md', 'log.md'];
export const SOURCE = /^(idea\.md|brief\.html|log\.md|maps\/[^/]+\/[^/]+\.html)$/;
/** What the folder of a version holds besides those. Until 0.5 every page was a file of its own, in files/. */
export const LOOK = /^(open-me\.html|README\.txt|other-maps\/[^/]+\.html|images\/[^/]+\.png|files\/unmaze\.(css|js)|files\/maps\/[^/]+\/[^/]+\.html)$/;
// In a zip with everything any file may be in the folder, but not what an agent takes as its instructions, or what runs.
const INSTRUCTS = /(^|\/)(claude|agents?|gemini|skill|copilot-instructions)(\.(local|override))?\.md$/i;
export const extra = (f) => TYPES.test(f) && !/\.(css|js)$/.test(f) && !INSTRUCTS.test(f) && !/\.[a-z]+\//i.test(f) && !(/^talks\//i.test(f) && !/\.(jsonl|json|md|txt)$/.test(f));
const version = () => readFileSync(new URL('../../SKILL.md', import.meta.url), 'utf8').match(/^\s+version: "?([\w.-]+)/m)?.[1] ?? 'unknown';

const goOn = (file) => `

GO ON WITH IT

In a coding agent that has the skill Unmaze, from the folder of your project:

    /unmaze ${file}

or ask in your own words: "Use unmaze to go on with ${file}." Give it the zip as it is. The agent reads where the work stands and goes on from there.

There you can also approve the map or hand it back, and the agent reads your notes by itself.

The skill is free, and installs with

    npx skills add xblaauw/unmaze

or by hand: ${HOME}
`;

const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const madeBy = (author, date) => { const [y, m, d] = date.split('-').map(Number); return author ? `Made by ${author}, ${d} ${MONTHS[m - 1]} ${y}` : ''; };
const number = (n) => String(n).padStart(3, '0');

const readme = (name, file, date, kind, own, by, app, others, pictures) => `${name}
${'='.repeat(name.length)}
${by ? `\n${by}\n` : ''}
This is a map of an app that has not been built yet, or is going to change: its pages, how they link, and the words for the things in it. It is a sketch to talk about. It says nothing about how the app will look.
${kind === 'everything' ? `\n${DISCLAIMER}\n` : ''}

LOOK AT IT

1. Unzip the whole file.
2. Open ${START} with a double-click.

It opens in your browser. Nothing to install, no internet needed. Walk a goal, and leave a note on any page. What you do stays in your browser, and is not sent anywhere. To give it to the person who gave you this: open "Kept" at the top, choose Copy, and paste it in a message.
${goOn(file)}

WHAT IS IN IT

${START}           to look at: the whole map, with the graphs and every page
${others ? 'other-maps/            the other maps of the same app\n' : ''}${pictures ? 'images/                the graphs as pictures, to zoom in on\n' : ''}${kind === 'everything' ? `talks/                 the conversations about it, to read: open talks/index.html
unmaze/                to go on with: ${app ? 'the folder of the app, with every version to open by itself,' : 'the whole folder, with'} the walks, the tests and the conversations as they were kept` : `unmaze/                to go on with: the brief${own.length ? `, ${own.map((f) => ({ 'idea.md': 'the idea', 'log.md': 'the log of the conversation' })[f]).join(', ')}` : ''} and the maps`}
unmaze.json            which version it is, and when it was made
${kind === 'work' && own.length ? `\n${own.join(' and ')} ${own.length > 1 ? 'hold' : 'holds'} what people said, in their own words. Think of that before you pass this on.\n` : ''}
Made on ${date} with Unmaze ${version()}.
`;

/** The name says to people what it is. `open` never looks at it, only at what is inside. */
export function shareName(dir, { kind = 'work', author = '', version = null } = {}) {
  const app = appOf(dir) ? basename(appOf(dir)) : safeName(readUnmaze(dir).brief?.name ?? '', 'map');
  return `${['unmaze', app, kind, version && kind !== 'everything' && number(version.n), author && safeName(author, '').slice(0, 30).replace(/-$/, '')].filter(Boolean).join('-')}.zip`;
}

/** Which version it is and who made it, in the language of the brief. `about` is what unmaze.json says of the version. */
export function byLine(brief, about, author, when) {
  const say = speak(brief?.lang);
  return [about && `${fill(say.version, { x: number(about.number) })}: ${about.title}`, author && fill(say.madeBy, { x: author, y: dayIn(say, when) })].filter(Boolean).join('. ');
}

/** The copy to look at, of any unmaze folder: [path, text] pairs. It is the dashboard as `walk` serves it, one file for each map, with open-me.html on top. */
export function viewable(dir, { kind = 'result', by = '', goOn = false, about = null } = {}) {
  const unmaze = readUnmaze(dir), first = firstMap(unmaze)?.name, results = analyseAll(unmaze);
  const file = (map, up = '') => {
    const at = (name) => (name === first ? `${up}${START}` : `${up}other-maps/${encodeURIComponent(name)}.html`);
    return dashboard(unmaze, results, map, { about: about?.id ? aboutLine(about) : null, site: { shared: true, by, goOn, talks: kind === 'everything' ? `${up}talks/index.html` : null, map: at } });
  };
  return [[START, file(first)], ...unmaze.maps.filter((m) => m.name !== first).map((m) => [`other-maps/${m.name}.html`, file(m.name, '../')])];
}

/** The files of any unmaze folder to go on with: [path in that folder, text] pairs. */
export function sourcesOf(dir, without = []) {
  const files = ['brief.html', ...OWN_WORDS.filter((f) => !without.includes(f.replace('.md', '')))].filter((f) => existsSync(join(dir, f)));
  for (const map of readUnmaze(dir).maps) for (const f of readdirSync(join(dir, 'maps', map.name)).filter((x) => x.endsWith('.html')).sort()) files.push(`maps/${map.name}/${f}`);
  return files.map((f) => [f, readFileSync(join(dir, f), 'utf8')]);
}

/** What else is in that folder, in the same pairs: walks, tests, conversations of an earlier zip and any other file. What cannot be shared is named in `left`. */
export function restOf(dir) {
  const has = new Set(sourcesOf(dir).map(([f]) => f)), apps = appsIn(dir), below = filesBelow(dir);
  return pick(dir, below, (f) => has.has(f) || f === 'author.txt' || apps.includes(f.split('/')[0]), extra, 'unmaze');
}

/** The whole folder of an app. A version goes along as it was kept. */
function appFiles(app) {
  const versions = new Set(versionsOf(join(app, 'now')).map((v) => v.id));
  const fits = (f) => {
    const [top, ...rest] = f.split('/'), inside = rest.join('/');
    if (versions.has(top)) return LOOK.test(inside) || inside === 'unmaze.json' || SOURCE.test(inside.replace(/^unmaze\//, ''));
    return !KEPT.test(top) && (top === 'now' && SOURCE.test(inside) || extra(f));
  };
  return pick(app, filesBelow(app), (f) => /^(now\/)?author\.txt$|^now\/gone\//.test(f), fits, `unmaze/${basename(app)}`);
}

function pick(dir, below, skip, fits, at) {
  const left = below.links, files = [];
  for (const f of below.files) {
    if (skip(f) || TALK_PAGE.test(f)) continue;
    if (!fits(f) || wrong(`${at}/${f}`)) left.push(f);
    else files.push([f, readFileSync(join(dir, f), isBinary(f) ? null : 'utf8')]);
  }
  return { files, left };
}
/** The pages of an earlier zip, which are made again. */
const TALK_PAGE = /^talks\/(.*\.(jsonl|json|md|txt)|index)\.html$/;

/** Writes [path, content] pairs below a folder on disk, and never over a file that is there. */
export function writeFolder(files, dir) {
  for (const [f, content] of files) {
    const to = join(dir, ...f.split('/'));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, content, { flag: 'wx' });
  }
}

/** Which version a zip is made of: the one with this number or folder, or else the one that now/ goes on from, when nothing was changed since. */
export function versionToShare(dir, wanted = null, whole = false) {
  const list = versionsOf(dir);
  if (wanted != null) {
    const v = list.find((x) => x.id === wanted || x.n === Number(wanted));
    if (!v) throw new Error(`there is no version "${wanted}". Versions: ${list.map((x) => number(x.n)).join(', ') || 'none'}`);
    return v;
  }
  const base = baseOf(dir);
  if (!base) throw new Error('no version has been kept yet, and a zip is made of a version. Keep it first, named after the decision: unmaze keep "<the decision>"');
  if (notKept(dir, base)) throw new Error(`now/ holds work that is not kept as a version yet. Keep it first, named after the decision: unmaze keep "<the decision>"${whole ? '' : `. Or share a version as it is: --version ${number(base.n)}`}`);
  return base;
}

/** What unmaze.json says of a version when it goes to somebody else. What was only true here stays here. */
export const aboutOf = (v, app) => ({ folder: basename(app), app: v.app, id: v.uid, from: v.from, after: v.after, number: v.n, title: v.title, author: v.author, kept: v.kept, step: v.step });

/** Everything that goes in the zip, and what to tell the user about it. `dir` holds the brief and maps; `about` is what is known of them as a version. */
export function pack(dir, file, { kind = 'work', without = [], talks: given = [], author = '', about = null } = {}) {
  const { brief, maps } = readUnmaze(dir);
  if (!brief) throw new Error('there is no brief yet, so there is nothing to share');
  const date = new Date().toISOString().slice(0, 10), app = kind === 'everything' && about ? about.whole : null;
  const when = (about?.kept ?? date).slice(0, 10), by = [about && `Version ${number(about.number)}: ${about.title}`, madeBy(author, when)].filter(Boolean).join('. ');
  // The pictures lie beside the version they are of. Making them is up to the command: here they only go along.
  const pictures = about ? imagesIn(dirname(dir), { brief, maps }) : { files: [], missing: [] };
  const sources = app ? [] : sourcesOf(dir, kind === 'result' ? ['idea', 'log'] : without);
  const own = (app ? sourcesOf(join(app, 'now')) : sources).filter(([f]) => OWN_WORDS.includes(f));
  const all = kind === 'everything' ? addAll(app ? join(app, 'now') : dir, given) : null;
  const [start, ...look] = viewable(dir, { kind, goOn: true, about, by: byLine(brief, about, author, when) });
  const files = [start, ['README.txt', readme(brief.name || 'Unmaze', file, date, kind, own.map(([f]) => f), by, app, maps.length > 1, pictures.files.length)], ...look, ...pictures.files];
  const { whole, ...ids } = about ?? {};
  files.push(['unmaze.json', `${JSON.stringify({ format: all ? 2 : 1, skill: 'unmaze', kind, ...(author && { author }), version: version(), made: date, step: nextStep(dir).step, ...ids, ...(author && { author }) }, null, 2)}\n`]);
  const at = app ? `unmaze/${basename(app)}` : 'unmaze';
  files.push(...[...sources, ...(all?.files ?? [])].map(([f, x]) => [`${at}/${f}`, x]), ...(all?.pages ?? []).map(([f, x]) => [`talks/${f}`, x]));
  const zip = writeZip(files);
  readZip(zip); // what cannot be opened again is not sent to anybody
  const size = (list) => list.reduce((n, [, x]) => n + Buffer.byteLength(x), 0);
  const below = (...folders) => size((all?.files ?? []).filter(([f]) => folders.some((x) => f.startsWith(x))));
  const sizes = { look: size([start, ...look]), walks: below('feedback/', 'walks/'), rehearsals: below('rehearsals/'), talks: below('talks/'), read: size(all?.pages ?? []) };
  sizes.sources = size([...sources, ...(all?.files ?? [])]) - sizes.walks - sizes.rehearsals - sizes.talks;
  return {
    zip, files, all, sizes, pictures: { count: pictures.files.length, bytes: size(pictures.files), missing: pictures.missing },
    pages: maps.reduce((n, m) => n + m.pages.length, 0), maps: maps.map((m) => m.name),
    own: own.map(([f, x]) => `${f} (${x.split(/\s+/).filter(Boolean).length} words)`),
    left: OWN_WORDS.filter((f) => existsSync(join(dir, f)) && !own.some(([o]) => o === f)),
  };
}

/** The rest of the folder with the conversations, for a zip with everything, and what to say about it. */
function addAll(dir, given) {
  const app = appOf(dir), outer = outerOf(dir), rest = app ? appFiles(app) : restOf(dir), isTalk = ([f]) => f.startsWith('talks/');
  const alone = app && appsIn(outer).length === 1 && !existsSync(join(outer, 'brief.html'));
  const found = collectTalks(outer, given, rest.files.filter(isTalk).map(([f, text]) => ({ path: f.slice('talks/'.length), text })), app ? aboutApp(basename(app), alone) : undefined);
  const fits = (t) => extra(`talks/${t.path}`) && !wrong(`unmaze/${app ? `${basename(app)}/` : ''}talks/${t.path}.html`);
  const talks = found.talks.filter(fits), files = rest.files.filter((x) => !isTalk(x)), paths = files.map(([f]) => f);
  const { pages, unread, main, subs } = talkPages(talks);
  return {
    files: [...files, ...talks.map((t) => [`talks/${t.path}`, t.text])], pages, unread, main, subs,
    versions: app ? versionsOf(dir).map(versionName) : null,
    walks: new Set(paths.filter((f) => /^(feedback|walks)\//.test(f)).map((f) => f.split('/')[1])).size,
    rehearsals: paths.filter((f) => f.startsWith('rehearsals/')).length,
    other: paths.filter((f) => (app ? !/^(walks|rehearsals|\d{3,}-[a-z0-9-]+)\//.test(f) && !SOURCE.test(f.replace(/^now\//, '')) && f !== 'now/goes-on-from.json' : !/^(feedback|rehearsals)\//.test(f))),
    talks: talks.length, sources: found.sources, others: found.others,
    left: [...rest.left, ...found.left, ...found.talks.filter((t) => !fits(t)).map((t) => `talks/${t.path}`)],
  };
}
