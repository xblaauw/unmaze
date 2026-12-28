// Conversations with an agent about the map: finds them, and writes each as a page that anybody can read.
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { esc } from './views.mjs';
import { MAX } from './zip.mjs';

const TALK = /\.(jsonl|json|md|txt)$/;
const ABOUT = /unmaze\.mjs|\bunmaze(?:\\\\|\/)+(?:idea|brief|log|maps|feedback|rehearsals)\b|<command-name>\/?unmaze\b/;

/** Whether a conversation is about one app. With more than one here, only what names this one counts: the others are nobody else's business. */
export const aboutApp = (name, alone) => new RegExp(`\\bunmaze(?:\\\\\\\\|\\/)+${name}(?![a-z0-9-])|--app[ =]\\W{0,3}${name}(?![a-z0-9-])${alone ? `|${ABOUT.source}` : ''}`);

/** Every file below a folder, as paths with /. Links to other places are not followed, but named. */
export function filesBelow(root) {
  const files = [], links = [];
  const visit = (at) => {
    for (const e of readdirSync(join(root, at), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = at ? `${at}/${e.name}` : e.name;
      if (e.isDirectory()) visit(path);
      else (e.isFile() ? files : links).push(path);
      if (files.length > MAX.entries) throw new Error(`${root} holds more than ${MAX.entries} files, too many for one zip`);
    }
  };
  visit('');
  return { files, links };
}

/** One read, so a conversation that is still going on is taken as it is now. A last line that is only half there is left out. */
export function readTalk(file) {
  const s = readFileSync(file, 'utf8');
  if (!file.endsWith('.jsonl')) return s;
  const cut = s.lastIndexOf('\n') + 1;
  if (cut === s.length) return s;
  try { JSON.parse(s.slice(cut)); return s; } catch { return s.slice(0, cut); }
}

/** The conversations that Claude Code kept for the project of this unmaze folder, or null when that is not certain. */
function claudeCode(dir, about) {
  const home = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects');
  // The project is the folder that holds this one. It may start higher, but never above its repository.
  const up = [dirname(resolve(dir))];
  while (!existsSync(join(up[0], '.git')) && dirname(up[0]) !== up[0]) up.unshift(dirname(up[0]));
  const places = existsSync(join(up[0], '.git')) ? up.reverse() : up.slice(-1);
  const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
  for (const at of new Set(places.flatMap((p) => [p, realpathSync(p)]))) {
    const folder = join(home, at.replace(/[^A-Za-z0-9]/g, '-'));
    if (!existsSync(folder) || !statSync(folder).isDirectory()) continue;
    const { files } = filesBelow(folder), take = [];
    let others = 0;
    for (const f of files.filter((x) => /^[^/]+\.jsonl$/.test(x))) {
      const text = readTalk(join(folder, f));
      // Two projects can share a folder name here, so the conversation itself has to say where it was.
      let where = null;
      try { where = resolve(JSON.parse(text.match(/"cwd":("(?:[^"\\]|\\.)*")/)[1])); } catch { /* then it is not certain */ }
      if (!where || !same(where, at)) continue;
      if (!about.test(text)) { others++; continue; }
      take.push(f, ...files.filter((x) => x.startsWith(`${f.slice(0, -'.jsonl'.length)}/`)));
    }
    if (take.length || others) return { folder, take, others };
  }
  return null;
}

/** A name that works on every computer. */
const plainName = (s) => s.replace(/[^\p{L}\p{M}\p{N} ._+,()-]/gu, '_').replace(/^[^\p{L}\p{N}_]+/u, '').replace(/[. ]+$/, '') || 'talk';

/** Adds a folder of conversations. The same one, further on, takes the place of the older copy. Another one with the same name gets a folder of its own. */
export function addTalks(talks, name, files) {
  const find = (at, f) => talks.findIndex((t) => t.path.toLowerCase() === `${at}/${f.path}`.toLowerCase());
  const goesWith = (f, t) => f.text.startsWith(t.text) || t.text.startsWith(f.text);
  let at = name;
  for (let n = 2; files.some((f) => { const i = find(at, f); return i >= 0 && !goesWith(f, talks[i]); }); n++) at = `${name}-${n}`;
  for (const f of files) {
    const i = find(at, f);
    if (i >= 0 && talks[i].text.length >= f.text.length) continue;
    if (i >= 0) talks.splice(i, 1);
    talks.push({ ...f, path: `${at}/${f.path}` });
  }
}

/** The conversations to share, as { path (below talks/), text }[], and what was left out. `old` came with an earlier zip. */
export function collectTalks(dir, given = [], old = [], about = ABOUT) {
  const talks = [...old], left = [], seen = new Set(), sources = [];
  const add = (name, root, paths) => {
    const files = [];
    for (const p of paths) {
      const real = realpathSync(join(root, p));
      if (seen.has(real)) continue;
      seen.add(real);
      if (TALK.test(p)) files.push({ path: p.split('/').map(plainName).join('/'), text: readTalk(join(root, p)) });
      else left.push(join(root, p));
    }
    addTalks(talks, name, files);
    if (files.length) sources.push(root);
  };
  for (const g of given) {
    const at = resolve(g);
    if (!existsSync(at)) throw new Error(`--talks: ${at} does not exist`);
    if (!statSync(at).isDirectory()) {
      if (!TALK.test(at)) throw new Error(`--talks: ${at} is not a .jsonl, .json, .md or .txt file`);
      add('given', dirname(at), [basename(at)]);
      continue;
    }
    const outside = (from, to) => { const r = relative(from, to); return isAbsolute(r) || r.split(sep)[0] === '..'; };
    if (!outside(resolve(dir), at) || !outside(at, resolve(dir))) throw new Error('--talks: name the folder with the conversations, not the unmaze folder or a folder around it');
    const { files, links } = filesBelow(at);
    left.push(...links.map((l) => join(at, l)));
    add(plainName(plainName(basename(at)).slice(-40)), at, files);
  }
  const own = claudeCode(dir, about);
  if (own) add('claude-code', own.folder, own.take);
  return { talks, left, sources, others: own?.others ?? 0 };
}

const short = (s, n) => { const t = String(s ?? '').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
const partText = (b) => (typeof b === 'string' ? b : typeof b?.text === 'string' ? b.text : /image/.test(b?.type) ? '[a picture]' : '');
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map(partText).filter(Boolean).join('\n') : c == null ? '' : JSON.stringify(c));
/** A command as it was typed, without the marks a program puts around it. */
function typed(text) {
  const part = (name) => text.match(new RegExp(`<command-${name}>([\\s\\S]*?)</command-${name}>`))?.[1].trim() ?? '';
  return /^\s*<command-(name|message)>/.test(text) ? `${part('name')} ${part('args')}`.trim() : text;
}
function callOf(name, input) {
  let i = input;
  if (typeof i === 'string') try { i = JSON.parse(i); } catch { /* then as it is */ }
  const say = i && typeof i === 'object' ? i.description ?? i.command ?? i.cmd ?? i.file_path ?? i.path ?? i.pattern ?? i.query ?? i.url ?? i : i;
  return { who: 'agent', call: String(name ?? 'tool'), text: short(typeof say === 'string' ? say : JSON.stringify(say), 200) };
}

/** What was said in one file, in order. Knows Claude Code, Codex, and plain lists of role and content. */
function turnsOf(path, source) {
  if (/\.(md|txt)$/.test(path)) return { turns: source.trim() ? [{ who: 'text', text: source }] : [] };
  let rows;
  if (path.endsWith('.jsonl')) rows = source.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  else { rows = JSON.parse(source); rows = Array.isArray(rows) ? rows : rows?.messages; }
  const turns = [], sub = /(^|\/)subagents\//.test(path);
  let title = null;
  for (const o of Array.isArray(rows) ? rows : []) {
    if (!o || typeof o !== 'object') continue;
    if (o.type === 'ai-title' && o.aiTitle) title = String(o.aiTitle);
    const put = (t) => turns.push({ when: o.timestamp, ...t });
    // How a message came in says who it is from: not everything under "user" was typed by a person.
    const said = (text, { origin, isMeta, isCompactSummary, forwardedIntent }) => {
      if (isCompactSummary) put({ who: 'added', aside: 'Summary of what came before', text });
      else if (forwardedIntent) put({ who: 'added', aside: 'Copied in from the conversation that started this one', text });
      else if (origin?.kind === 'peer' || text.startsWith('Another Claude session sent a message')) put({ who: 'other', aside: 'Message', text });
      else if (isMeta || (origin?.kind && origin.kind !== 'human') || /^\s*<(task-notification|system-reminder)>/.test(text)) put({ who: 'added', aside: 'Added by the program', text });
      else put({ who: sub ? 'main' : 'user', text: typed(text) });
    };
    if (o.type === 'attachment' && o.attachment?.type === 'queued_command') { said(textOf(o.attachment.prompt), o.attachment); continue; }
    const p = o.type === 'response_item' && o.payload ? o.payload : o;
    if (/^(function|custom_tool)_call$/.test(p.type)) { put(callOf(p.name, p.arguments ?? p.input)); continue; }
    if (/^(function|custom_tool)_call_output$/.test(p.type)) { put({ who: 'tool', text: textOf(p.output) }); continue; }
    if (o.type && !['user', 'assistant', 'system', 'message', 'response_item'].includes(o.type)) continue;
    const m = p.message && typeof p.message === 'object' ? p.message : p;
    const who = { user: 'user', assistant: 'agent', tool: 'tool', system: 'added', developer: 'added' }[m.role];
    if (!who) continue;
    for (const b of Array.isArray(m.content) ? m.content : [textOf(m.content)]) {
      if (b?.type === 'tool_use') { put(callOf(b.name, b.input)); continue; }
      if (b?.type === 'tool_result') { put({ who: 'tool', text: textOf(b.content) }); continue; }
      if (b?.type === 'thinking') { if (b.thinking) put({ who: 'agent', aside: 'Thinking', text: String(b.thinking) }); continue; }
      const text = partText(b);
      if (!text.trim()) continue;
      if (who === 'added') put({ who, aside: 'Instructions', text });
      else if (who !== 'user') put({ who, text });
      else said(text, o);
    }
  }
  return { turns, title };
}

const WHO = { user: 'User', agent: 'Agent', main: 'The agent that gave the task', other: 'Another agent', added: 'Program', text: 'Text' };
const STYLE = `body{font:16px/1.5 system-ui,sans-serif;max-width:52rem;margin:0 auto;padding:1.5rem;color:#1c1c1c;background:#fff}h1{font-size:1.4rem}h2{font-size:.85rem;margin:1.6rem 0 .3rem;color:#555}time{font-weight:400}
.t{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}.user .t{background:#e8f0fb;padding:.7rem 1rem;border-radius:.5rem}.small,details{font-size:.85rem;color:#555;margin:.25rem 0;overflow-wrap:anywhere}details .t{border-left:3px solid #ddd;padding-left:.8rem;margin:.4rem 0}li{margin:.3rem 0}
@media (prefers-color-scheme:dark){body{background:#1b1b1b;color:#e6e6e6}h2,.small,details{color:#aaa}.user .t{background:#24364d}details .t{border-color:#444}a{color:#8ab8ff}}`;
// Everything is escaped. Should something slip through: the browser runs and loads nothing here.
const shell = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>\n`;
const time = (s) => (typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(s) ? s.slice(0, 16).replace('T', ' ') : '');

function pageOf(path, turns, title) {
  const out = [];
  let last = null;
  for (const t of turns) {
    const side = t.who === 'tool' ? 'agent' : t.who; // what a tool gives back is part of what the agent does
    if (side !== last) out.push(`<h2>${WHO[side]} <time>${time(t.when)}</time></h2>`);
    last = side;
    const fold = (name, text) => `<details><summary>${name}, ${t.text.length} characters</summary><p class="t">${esc(text)}</p></details>`;
    if (t.call) out.push(`<p class="small">→ <strong>${esc(t.call)}</strong> ${esc(t.text)}</p>`);
    else if (t.who === 'tool') out.push(t.text.trim() ? fold('Result', short(t.text, 1000)) : '');
    else if (t.aside) out.push(fold(t.aside, t.text));
    else out.push(`<div class="${t.who}"><p class="t">${esc(t.text)}</p></div>`);
  }
  return shell(title, `<p><a href="${'../'.repeat(path.split('/').length - 1)}index.html">All conversations</a></p><h1>${esc(title)}</h1><p class="small">Long results are cut short here. The whole text is in the folder unmaze, in talks/${esc(path)}. Times are in UTC.</p>${out.join('\n')}`);
}

/** The readable pages, as [path below talks/, html], with an index. What cannot be read stays as the file it is. */
export function talkPages(talks) {
  const pages = [], list = [], unread = [], texts = new Map(talks.map((t) => [t.path, t.text]));
  for (const { path, text } of talks) {
    if (/\.meta\.json$|(^|\/)(tool-results|memory)\//.test(path)) continue; // belongs to a conversation, and is not one
    try {
      const read = turnsOf(path, text);
      if (!read.turns.length) { unread.push(path); continue; }
      let title = read.title;
      try { title ??= JSON.parse(texts.get(path.replace(/\.jsonl$/, '.meta.json'))).description; } catch { /* then without */ }
      title = short(title || read.turns.find((x) => x.who === 'user' || x.who === 'main')?.text.replace(/\s+/g, ' ') || basename(path), 90);
      pages.push([`${path}.html`, pageOf(path, read.turns, title)]);
      list.push({ path, title, when: time(read.turns.find((x) => time(x.when))?.when), sub: path.match(/^(.*?)\/subagents\//)?.[1] });
    } catch { unread.push(path); }
  }
  list.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
  const known = new Set(list.map((t) => t.path)), isTop = (t) => !t.sub || !known.has(`${t.sub}.jsonl`);
  const link = (t) => `<a href="${esc(t.path.split('/').map(encodeURIComponent).join('/'))}.html">${esc(t.title)}</a> <span class="small">${t.when}</span>`;
  const top = list.filter(isTop);
  const item = (t) => {
    const subs = list.filter((s) => !isTop(s) && `${s.sub}.jsonl` === t.path);
    return `<li>${link(t)}${subs.length ? `<details><summary>${subs.length} with agents it started</summary><ul>${subs.map((s) => `<li>${link(s)}</li>`).join('')}</ul></details>` : ''}</li>`;
  };
  pages.push(['index.html', shell('Conversations', `<h1>Conversations</h1><p>What was said with the agent, in order of time.</p><ul>${top.map(item).join('\n')}</ul>`)]);
  return { pages, unread, main: top.length, subs: list.length - top.length };
}
