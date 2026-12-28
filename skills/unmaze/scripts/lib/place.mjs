// Where everything is. A folder per app: what is being worked on in now/, a folder for each kept version, and beside them walks and rehearsals.
// The layout of before, with brief.html directly in unmaze/, keeps working. A working folder called "now" is what tells the two apart.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const isDir = (path) => existsSync(path) && statSync(path).isDirectory();
const has = (dir) => isDir(join(dir, 'now'));

/** What now/ is called while a folder of before is being moved, and the app in which that was stopped halfway. */
export const MOVING = 'now-is-being-moved';
export const halfway = (root) => (isDir(root) ? readdirSync(root).find((f) => isDir(join(root, f, MOVING)) && readdirSync(join(root, f, MOVING)).length) : null) ?? null;

/** The name of the folder of a kept version. */
export const KEPT = /^(\d{3,})-[a-z0-9-]+$/;

/** The folder of the app around a working folder, or null in the layout of before. */
export const appOf = (dir) => (basename(dir) === 'now' ? dirname(dir) : null);
export const walksIn = (dir) => (appOf(dir) ? join(appOf(dir), 'walks') : join(dir, 'feedback'));
export const testsIn = (dir) => join(appOf(dir) ?? dir, 'rehearsals');

/** The folder unmaze/ itself: from a working folder, and from what was given as --dir. */
export const outerOf = (dir) => (appOf(dir) ? dirname(appOf(dir)) : dir);
export const outerOfRoot = (root) => (basename(root) === 'now' && isDir(root) ? dirname(dirname(resolve(root))) : has(root) ? dirname(resolve(root)) : root);
/** The apps in it. */
export const appsIn = (root) => (isDir(root) ? readdirSync(root).filter((f) => has(join(root, f))).sort() : []);

/** A title or a name as one short line. It can come from somebody else's zip, so nothing in it can hide or run on. */
export const oneLine = (s, max = 60) => (typeof s === 'string' ? [...s.replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, max).join('').trim() : '');

/** Who works here, for the versions and walks made here. Beside the apps, so that it never travels with one of them. */
export const authorFile = (dir) => join(outerOf(dir), 'author.txt');
export const authorOf = (dir) => (existsSync(authorFile(dir)) ? oneLine(readFileSync(authorFile(dir), 'utf8')) : '') || null;

/** A text whatever way its lines end. */
export const sameLines = (s) => s.replace(/\r\n?/g, '\n');

export const readJson = (file) => { try { const x = JSON.parse(readFileSync(file, 'utf8')); return x?.constructor === Object ? x : {}; } catch { return {}; } };

/** A name that works as a folder on every computer. */
export const safeName = (text, otherwise) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || otherwise;

/** The same for the folder of an app: "now" would hide the others, and some names do not work on Windows. */
export const appName = (text) => safeName(text, 'app').replace(/^(now|con|prn|aux|nul|com\d|lpt\d)$/, '$1-app');

/** Finds the working folder below `root`. `problem` says why there is none to choose. */
export function findWork(root, wanted = null) {
  if (basename(root) === 'now' && isDir(root)) return { dir: root, apps: [], old: false };
  if (has(root)) return { dir: join(root, 'now'), apps: [basename(root)], old: false };
  const apps = appsIn(root);
  const old = ['brief.html', 'idea.md', 'maps'].some((f) => existsSync(join(root, f)));
  const at = (app) => ({ dir: join(root, app, 'now'), apps, old: false });
  if (wanted != null) return apps.includes(wanted) ? at(wanted) : { dir: root, apps, old, problem: `there is no app "${wanted}" in ${root}. Apps: ${apps.join(', ') || 'none'}` };
  const half = halfway(root);
  if (half) return { dir: root, apps, old: true, problem: `moving this folder into ${half}/ was stopped halfway. Run it again, and it goes on: unmaze upgrade` };
  if (old) return { dir: root, apps, old };
  if (apps.length > 1) return { dir: root, apps, old, problem: `there are several apps here. Say which one: ${apps.map((a) => `--app ${a}`).join(', or ')}` };
  return apps.length ? at(apps[0]) : { dir: root, apps, old };
}

/** The brief and maps as they were in a walk: its own copy, or else the kept version that was walked. */
export function asWalked(walk) {
  if (existsSync(join(walk, 'maps'))) return walk;
  const { id, folder } = readJson(join(walk, 'walk.json')), app = dirname(dirname(walk));
  // The id says which one it was. Its number and folder can be others here, when the walk came with a zip.
  const name = typeof id === 'string' ? readdirSync(app).find((f) => KEPT.test(f) && readJson(join(app, f, 'unmaze.json')).id === id) : KEPT.test(folder) ? folder : null;
  const kept = name ? join(app, name, 'unmaze') : null;
  return kept && existsSync(kept) ? kept : null;
}
