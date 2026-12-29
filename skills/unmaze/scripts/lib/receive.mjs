// Opens a zip that somebody shared. What it is, is told by the ids in unmaze.json, and never by a number or a name.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { IMAGE, sizeOf } from './images.mjs';
import { all, parseHtml, text } from './parse.mjs';
import { KEPT, appName, appsIn, findWork, oneLine, sameLines } from './place.mjs';
import { FORMAT, LOOK, SOURCE, START, extra, writeFolder } from './share.mjs';
import { addTalks, filesBelow, talkPages } from './talks.mjs';
import { appId, baseOf, contentOf, contentOfFiles, goesOn, isContent, notKept, placeVersion, versionsOf } from './versions.mjs';
import { MAX, isBinary, readZip } from './zip.mjs';

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const isId = (x) => typeof x === 'string' && ID.test(x);
const object = (source) => { try { const x = JSON.parse(source); return x?.constructor === Object ? x : null; } catch { return null; } };

/** What unmaze.json says of a version, as far as it can be trusted to be what it should be. Or null. */
function aboutIn(x) {
  if (!isId(x?.app) || !isId(x.id) || !(x.from == null || isId(x.from))) return null;
  const after = x.after ?? (x.from ? [x.from] : []);
  if (!Array.isArray(after) || !after.every(isId) || after.includes(x.id) || new Set(after).size < after.length) return null;
  return {
    app: x.app, id: x.id, from: x.from ?? null, after, title: oneLine(x.title, 200) || 'Without a name', author: oneLine(x.author) || null,
    number: Number.isInteger(x.number) && x.number > 0 && x.number < 100000 ? x.number : null,
    kept: typeof x.kept === 'string' && /^\d{4}-\d\d-\d\d(T[\d:.]+Z)?$/.test(x.kept) && !Number.isNaN(Date.parse(x.kept)) ? x.kept : null,
    step: Number.isInteger(x.step) && x.step >= 1 && x.step <= 8 ? x.step : null,
  };
}

/** Reads and checks a whole zip before anything is written: the versions in it, what was in now/, and what lay beside them. */
function readShared(file) {
  if (!existsSync(file) || !statSync(file).isFile()) throw new Error(`${file} does not exist`);
  if (statSync(file).size > MAX.file) throw new Error('this zip is too large for a shared map');
  const bytes = readFileSync(file), foreign = 'this zip was not made with: unmaze share. There is no shared map in it';
  const broken = 'unmaze.json in this zip cannot be read';
  // Names are never packed, so this is known before a word is said about any file in somebody's own zip.
  if (bytes.includes('PK\x05\x06', 0, 'latin1') && !bytes.includes('unmaze.json') && !bytes.includes(START)) throw new Error(foreign);
  const files = readZip(bytes), names = [...files.keys()];
  // Zipped again, everything may lie one folder deeper.
  const manifest = names.find((f) => /^([^/]+\/)?unmaze\.json$/.test(f)), made = object(files.get(manifest) ?? '');
  const look = names.some((f) => /^([^/]+\/)?files\/unmaze\.js$/.test(f) || (/^([^/]+\/)?open-me\.html$/.test(f) && files.get(f).includes('window.UNMAZE=')));
  // Until 0.6 a result had no brief and maps to go on with.
  if (look && (!manifest || (made?.skill === 'unmaze' && made.kind === 'result' && !names.some((f) => /^([^/]+\/)?unmaze\/brief\.html$/.test(f))))) {
    throw new Error(`this zip is only to look at: unzip it and open ${START} in a browser. To go on with the work, ask who sent it to share it again with the newest Unmaze`);
  }
  if (!manifest) throw new Error(foreign);
  if (made?.skill !== 'unmaze' || !Number.isInteger(made.format)) throw new Error(broken);
  if (made.format > FORMAT) throw new Error('this zip was made with a newer Unmaze. Update the skill first: npx skills add xblaauw/unmaze');
  const top = `${manifest.slice(0, -'unmaze.json'.length)}unmaze/`, everything = made.kind === 'everything';
  const pairs = [...files].filter(([f]) => f.startsWith(top)).map(([f, content]) => [f.slice(top.length), content]);
  const known = made.app != null, common = { everything, known, author: oneLine(made.author), made: /^\d{4}-\d\d-\d\d$/.test(made.made) ? made.made : null, folder: null };
  const strange = (f) => { throw new Error(`"${f}" does not belong in an unmaze folder`); };
  const picture = (f, content) => { if (!sizeOf(content)) throw new Error(`"${f}" is not a picture`); return [f, content]; };
  const inBrief = (list) => { if (!list.some(([f]) => f === 'brief.html')) throw new Error('there is no brief in this zip'); return list; };
  const checkTests = (list) => { for (const [f, content] of list) if (/^rehearsals\/.*\.json$/.test(f) && !object(content)) throw new Error(`"${f}" cannot be read`); return list; };

  if (known && everything) {
    const about = aboutIn(made), folder = pairs[0]?.[0].split('/')[0], versions = new Map(), now = [], rest = [];
    if (!about || !folder) throw new Error(broken);
    for (const [path, content] of pairs) {
      const [first, part, ...more] = path.split('/'), inside = more.join('/');
      if (first !== folder || !part || (part !== 'now' && /^now$/i.test(part)) || (/^\d{3,}-/.test(part) && !KEPT.test(part))) strange(path); // on Windows Now/ is now/
      if (KEPT.test(part)) {
        const v = versions.get(part) ?? { sources: [], images: [], about: null };
        versions.set(part, v);
        if (inside === 'unmaze.json') v.about = aboutIn(object(content));
        else if (inside.startsWith('unmaze/') && SOURCE.test(inside.slice(7))) v.sources.push([inside.slice(7), content]);
        else if (IMAGE.test(inside)) v.images.push(picture(inside, content));
        else if (!LOOK.test(inside)) strange(path); // the pages to look at are made here again
      } else if (part === 'now') { if (inside !== 'goes-on-from.json') (SOURCE.test(inside) || extra(inside) ? now : strange(path)).push([inside, content]); }
      else { const f = path.slice(folder.length + 1); (extra(f) ? rest : strange(path)).push([f, content]); }
    }
    const list = [...versions.values()];
    for (const v of list) if (v.about?.app !== about.app) throw new Error(broken);
    list.forEach((v) => inBrief(v.sources));
    const head = list.find((v) => v.about.id === about.id);
    if (!head || new Set(list.map((v) => v.about.id)).size < list.length) throw new Error(broken);
    return { ...common, folder, app: about.app, versions: list.sort((a, b) => (a.about.number ?? 0) - (b.about.number ?? 0)), head, now: inBrief(now), rest: checkTests(rest) };
  }

  for (const [f] of pairs) if (!(SOURCE.test(f) || (everything && extra(f) && f !== 'author.txt'))) strange(f);
  inBrief(pairs);
  if (known) {
    const about = aboutIn(made);
    if (!about) throw new Error(broken);
    const beside = manifest.slice(0, -'unmaze.json'.length), images = [...files].filter(([f]) => f.startsWith(beside) && IMAGE.test(f.slice(beside.length))).map(([f, content]) => picture(f.slice(beside.length), content));
    const head = { about, sources: pairs, images };
    return { ...common, folder: oneLine(made.folder) || null, app: about.app, versions: [head], head, now: pairs, rest: [] };
  }
  // A zip of before has no ids, so it is an app of its own.
  const sources = pairs.filter(([f]) => SOURCE.test(f)), beside = /^(feedback|rehearsals|talks)\//;
  const about = { app: randomUUID(), id: randomUUID(), from: null, after: [], number: 1, title: common.made ? `As shared on ${common.made}` : 'As shared', author: common.author || null, kept: common.made, step: Number.isInteger(made.step) ? made.step : null };
  const head = { about, sources }, rest = checkTests(pairs.filter(([f]) => beside.test(f))).map(([f, x]) => [f.replace(/^feedback\//, 'walks/'), x]);
  return { ...common, app: about.app, versions: [head], head, now: pairs.filter(([f]) => !beside.test(f)), rest };
}

/** Writes what lies beside the versions, as far as it is not here yet. Says what was added, and what is here with another content. */
function addRest(app, rest) {
  const isTalk = ([f]) => f.startsWith('talks/'), walkOf = (f) => f.match(/^walks\/[^/]+(?=\/)/)?.[0];
  const here = new Set(rest.map(([f]) => walkOf(f)).filter((w) => w && existsSync(join(app, w)))), fresh = [], other = [];
  for (const [f, content] of rest.filter((x) => !isTalk(x))) {
    if (here.has(walkOf(f))) continue; // one walk is one whole
    if (!existsSync(join(app, f))) fresh.push([f, content]);
    else if (!(isBinary(f) ? readFileSync(join(app, f)).equals(content) : sameLines(readFileSync(join(app, f), 'utf8')) === sameLines(content))) other.push(f);
  }
  writeFolder(fresh, app);
  const added = { walks: new Set(fresh.map(([f]) => walkOf(f)).filter(Boolean)).size, tests: fresh.filter(([f]) => f.startsWith('rehearsals/')).length, talks: 0, main: 0, subs: 0, other };

  const incoming = rest.filter(isTalk).map(([f, content]) => ({ path: f.slice('talks/'.length), text: content }));
  if (!incoming.length) return added;
  const at = join(app, 'talks'), had = existsSync(at) ? filesBelow(at).files.filter((f) => /\.(jsonl|json|md|txt)$/.test(f)).map((f) => ({ path: f, text: readFileSync(join(at, f), 'utf8') })) : [];
  const talks = [...had], groups = new Map();
  for (const t of incoming) { const [first, ...more] = t.path.split('/'), name = more.length ? first : '.'; groups.set(name, [...(groups.get(name) ?? []), { path: more.length ? more.join('/') : first, text: t.text }]); }
  for (const [name, list] of groups) {
    if (name !== '.') addTalks(talks, name, list);
    else for (const t of list) if (!talks.some((x) => x.path === t.path)) talks.push(t);
  }
  const write = (f, content) => { const to = join(at, ...f.split('/')); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, content); };
  const news = talks.filter((t) => !had.includes(t));
  for (const t of news) write(t.path, t.text);
  // The pages to read are made here again, from the conversations: those in the zip could be anything.
  const read = talkPages(talks);
  for (const [f, html] of read.pages) write(f, html);
  return { ...added, talks: news.length, main: read.main, subs: read.subs };
}

/** now/ goes on from a newer version. Only called when a kept version holds the same brief and maps, so nothing is lost. Own notes stay. When it fails, everything is put back. */
function moveOn(dir, base, head, more) {
  // The idea and the log can have gone on after the version was kept, so those are taken as they were in now/.
  const sources = [...head.sources.filter(([f]) => isContent(f)), ...more.filter(([f]) => SOURCE.test(f) && !isContent(f))];
  const stays = new Set(sources.flatMap(([f]) => [f, dirname(f)])), own = [], undo = [], gone = (f) => join(dir, 'gone', base.id, f);
  const move = (from, to) => { mkdirSync(dirname(to), { recursive: true }); renameSync(from, to); };
  // What the newer version no longer has goes to gone/, a whole map at once. Nothing is deleted.
  const was = filesBelow(dir).files.filter((f) => isContent(f) && !stays.has(f));
  try {
    for (const f of new Set(was.map((x) => (stays.has(dirname(x)) ? x : dirname(x))))) {
      move(join(dir, f), gone(f));
      undo.push(() => renameSync(gone(f), join(dir, f)));
    }
    for (const [f, content] of sources) {
      const to = join(dir, ...f.split('/')), before = join(base.dir, f), raw = existsSync(to) ? readFileSync(to) : null, mine = raw && String(raw);
      if (!isContent(f) && mine != null && !sameLines(content).startsWith(sameLines(mine)) && !(existsSync(before) && sameLines(readFileSync(before, 'utf8')) === sameLines(mine))) { own.push(f); continue; }
      mkdirSync(dirname(to), { recursive: true });
      undo.push(() => (raw ? writeFileSync(to, raw) : existsSync(to) && move(to, gone(f))));
      writeFileSync(to, content);
    }
    writeFolder(more.filter(([f]) => !SOURCE.test(f) && !existsSync(join(dir, f))), dir);
    goesOn(dir, { app: head.about.app, from: head.about.id });
  } catch (err) {
    for (const back of undo.reverse()) back();
    throw new Error(`${err.message}. The new version was placed, and now/ is as it was. Open the zip again when nothing else uses the folder`);
  }
  return own;
}

/** What else was in now/ of the sender, and is not in now/ here or in the version: a log that went on, notes. It is laid beside the work, once. */
function addLoose(app, head, now) {
  const has = (dir, [f, content]) => { const at = join(dir, f); return existsSync(at) && (isBinary(f) ? readFileSync(at).equals(content) : sameLines(readFileSync(at, 'utf8')).startsWith(sameLines(content))); };
  // The version that is here can have come without the idea and the log, so look at what it holds here.
  const kept = versionsOf(join(app, 'now')).find((v) => v.uid === head.about.id);
  const files = now.filter((x) => !isContent(x[0]) && !has(join(app, 'now'), x) && !(kept && has(kept.dir, x)));
  if (!files.length) return null;
  let at = join(app, 'received', head.about.id);
  for (let n = 2; existsSync(at) && !files.every((x) => has(at, x)); n++) at = join(app, 'received', `${head.about.id}-${n}`);
  if (existsSync(at)) return null;
  writeFolder(files, at);
  return { at, files: files.map(([f]) => f) };
}

/**
 * Opens a zip in the folder unmaze/ (`root`). `how` says what it was:
 * new (an app that is not here), same (this version is here), newer (now/ goes on from it), older, or beside (there is other work here, which stays as it is).
 * `running` says of a working folder whether somebody walks it now.
 */
export async function open(file, root, running = async () => null) {
  const zip = readShared(file), { head } = zip;
  if (existsSync(root) && !statSync(root).isDirectory()) throw new Error(`${root} is not a folder`);
  if (findWork(root).old) throw new Error(`${root} holds work in the layout of an older Unmaze, and that could be this app. Nothing was changed. Run first: unmaze upgrade. Then open the zip again`);
  const name = appsIn(root).find((a) => zip.known && appId(join(root, a, 'now')) === zip.app);
  const received = new Date().toISOString();
  const place = (app, list, line) => { for (const { sources, about, images } of list) placeVersion(app, sources, { ...about, received }, !line.includes(about.id), images); };
  const ids = zip.versions.map((v) => v.about.id);
  const said = { how: 'new', everything: zip.everything, known: zip.known, author: zip.author, made: zip.made, wanted: null, own: [], missing: 0, number: head.about.number, step: head.about.step };

  if (!name) {
    const h1 = all(parseHtml(head.sources.find(([f]) => f === 'brief.html')[1]), (n) => n.tag === 'h1')[0];
    const wanted = appName(zip.folder ?? (h1 ? text(h1) : ''));
    let free = wanted;
    for (let n = 2; existsSync(join(root, free)); n++) free = `${wanted}-${n}`;
    const app = join(root, free), dir = join(app, 'now');
    mkdirSync(app, { recursive: true });
    place(app, zip.versions, [...head.about.after, head.about.id]);
    const added = addRest(app, zip.rest);
    writeFolder(zip.now, dir); // last: from here on it is an app
    goesOn(dir, { app: zip.app, from: head.about.id });
    const placed = versionsOf(dir);
    return { ...said, dir, app: free, wanted: free === wanted ? null : wanted, placed, added, head: placed.find((v) => v.uid === head.about.id) };
  }

  const app = join(root, name), dir = join(app, 'now'), mine = versionsOf(dir), base = baseOf(dir);
  const line = base ? [...base.after, base.uid] : [], here = (id) => mine.find((v) => v.uid === id), { id, after } = head.about;
  const changed = notKept(dir, base), ahead = mine.filter((v) => !v.aside && base && v.after.includes(base.uid) && v.uid !== id && !after.includes(v.uid));
  // Also when it is here already: moving on to it can have failed the time before.
  const how = !changed && !ahead.length && after.includes(base.uid) ? 'newer' : here(id) ? 'same' : line.includes(id) ? 'older' : 'beside';
  const busy = how === 'newer' && await running(dir);
  if (busy) throw new Error(`${busy}. This zip changes now/, and the user would go on in another version than they began in. Nothing was changed. Wait until it is handed back, and open the zip again`);
  place(app, zip.versions.filter((v) => !here(v.about.id)), how === 'newer' ? [...after, id] : line);
  const own = how === 'newer' ? moveOn(dir, base, head, zip.now) : [], added = addRest(app, zip.rest), loose = addLoose(app, head, zip.now);
  const list = versionsOf(dir), placed = list.filter((v) => ids.includes(v.uid) && !here(v.uid)), find = (uid) => list.find((v) => v.uid === uid), common = after.findLast((x) => line.includes(x));
  return {
    ...said, how, dir, app: name, placed, added, own, loose, base, head: find(id), changed,
    differs: how === 'same' && contentOf(find(id).dir) !== contentOfFiles(head.sources),
    missing: how === 'newer' ? after.slice(after.indexOf(base.uid) + 1).filter((x) => !find(x)).length : 0,
    common: common ? find(common) ?? null : null, mine: mine.filter((v) => !v.aside && line.includes(v.uid) && !after.includes(v.uid)),
  };
}
