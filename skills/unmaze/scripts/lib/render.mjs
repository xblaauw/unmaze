// Draws the dashboard: one document for each map, with the overview, the graphs and every page in it, and nothing from outside.
// `walk` serves it, `share` writes it to a file, and the pictures are drawn from it. There is no other view of a map.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { access, goalsOf } from './analyse.mjs';
import { blockOf, drawBlock, madeUp } from './blocks.mjs';
import { points } from './findings.mjs';
import { drawIcon, wordOfLink, wordOfPage } from './icons.mjs';
import { clean, nonce, policy } from './safe.mjs';
import { fill, inBrowser, speak } from './speak.mjs';
import { esc, graphsOf, hint, views } from './views.mjs';
import { byWhom, relationsIn, unite, versionName } from './versions.mjs';
import { agreedWords } from './words.mjs';

/** Where the dashboard of each map is while `walk` serves it. In a shared zip it is elsewhere: see share.mjs. */
const SERVED = { shared: false, map: (name) => `/?map=${encodeURIComponent(name)}` };
/** A page is a place in the document of its map. */
const place = (id) => `#${encodeURIComponent(id)}`;
const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
const ui = (name) => readFileSync(new URL(`../ui/${name}`, import.meta.url), 'utf8');
/** The code that tells what a walk was, for a page that no agent listens to. */
const telling = () => `const TELLING=(()=>{${readFileSync(new URL('./telling.mjs', import.meta.url), 'utf8').replace(/^export /gm, '')}\nreturn{message,ofThisWalk,tell,timeline}})();`;
const list = (s) => (s ?? '').split(/[\s,]+/).filter(Boolean);
const textOf = (n) => (typeof n === 'string' ? n : n.children.map(textOf).join(''));

// The tidy half of the logo, for the browser tab. It is in the page, since nothing may come from outside.
const ICON = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath fill='%2317191b' d='M0 0h32v32H0z'/%3E%3Cpath fill='none' stroke='%23ffd400' stroke-width='4' d='M8 16L24 8M8 16l16 8'/%3E%3Cpath fill='%23fff' d='M3 11h10v10H3zM19 3h10v10H19zM19 19h10v10H19z'/%3E%3C/svg%3E`;

/** One whole document, with its style, script and data inside. `title` and `body` are HTML already. */
const shell = (title, body, state, { lang = 'en', kind = '', light = false, script = 'unmaze.js' } = {}) => `<!doctype html><html lang="${lang}"${light ? ' class="light"' : ''}><head><meta charset="utf-8">${state.shared ? policy.replace("connect-src 'self'; ", '') : policy}<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="icon" href="${ICON}"><style nonce="${nonce}">${ui('unmaze.css')}</style></head><body${kind && ` class="${kind}"`}>${body}<script nonce="${nonce}">window.UNMAZE=${json(state)}</script><script nonce="${nonce}">${script === 'unmaze.js' ? telling() : ''}${ui(script)}</script></body></html>`;

const fold = (title, body) => `<details class="fold"><summary>${title}</summary>${body}</details>`;
const scroll = (table) => `<div class="scroll">${table}</div>`;
const heads = (text) => text.split('; ').map((h) => `<th scope="col">${esc(h)}</th>`).join('');

/** Everything the parts of one dashboard share. */
function context(unmaze, map, a, site) {
  const { brief } = unmaze, people = brief?.users ?? [], say = speak(brief?.lang), agreed = agreedWords(brief), open = access(brief);
  const nameOf = (id) => people.find((u) => u.id === id)?.name ?? id;
  /** A user type by its name, with the icon of the agreed word for it. */
  const person = (id, size) => {
    const name = nameOf(id), word = agreed.find((w) => w.id === id || w.word.toLowerCase() === name.toLowerCase());
    return drawIcon(word, { beside: name, size }) + esc(name);
  };
  /** Who may see this, or null when it is for everyone. */
  const who = (users) => { const ids = people.filter((u) => open(users, u.id)).map((u) => u.id); return ids.length < people.length ? ids : null; };
  const names = (ids) => ids.map(nameOf).join(', ');
  const forWhom = (ids) => (ids ? ` data-for="${esc(ids.join(' '))}"` : '');
  /** People as labels. They have an icon and no colour: that is for the groups of pages. */
  const labels = (ids) => ids.map((id) => `<span class="who">${person(id)}</span>`).join('');
  const link = (p, more = '') => `<a href="${place(p.id)}"${more}>${drawIcon(wordOfPage(p, agreed), { beside: p.title, size: 20 })}<span>${esc(p.title)}</span></a>`;
  return { unmaze, map, a, site, brief, people, say, agreed, open, person, who, names, forWhom, labels, link, several: people.length > 1 };
}

const STATS = ['pages', 'links', 'deepest', 'goals', 'clicks', 'choices', 'unintended', 'errors', 'warnings'];
function compareTable({ unmaze, say }, results) {
  const { maps, brief } = unmaze;
  const tr = (label, cell) => `<tr><th scope="row">${esc(label)}</th>${maps.map((m) => `<td>${esc(cell(m))}</td>`).join('')}</tr>`;
  const goalCell = (g) => (m) => results.get(m.name).journeys.filter((j) => j.goal === g.id)
    .map((j) => (j.ok ? fill(say.clicks, { n: j.clicks }) : say.broken)).join(', ') || say.none;
  return `<table><thead><tr><td></td>${maps.map((m) => `<th scope="col">${esc(m.title)}</th>`).join('')}</tr></thead><tbody>`
    + say.rows.split('; ').map((label, i) => tr(label, (m) => String(results.get(m.name).stats[STATS[i]]).replace(' of ', ' / '))).join('')
    + (brief?.goals ?? []).map((g) => tr(`${g.id} ${g.text}`, goalCell(g))).join('')
    + '</tbody></table>';
}

/** The steps of a journey the way one person takes them: each page, and what to click on the page before it to get there. */
export function wayOf({ map, open }, steps, user) {
  return steps.map((to, i) => {
    const links = i ? (map.pages.find((p) => p.id === steps[i - 1])?.links ?? []).filter((l) => l.to === to && (!user || open(l.users, user))) : [];
    // When something is done here that is what counts, then a link of the page itself, then the menu.
    return { to, by: (links.find((l) => l.kind === 'action') ?? links.find((l) => !l.global) ?? links[0])?.label ?? null };
  });
}
/** For each person who can go this way, how. Without a brief it is the same for everybody, under ''. */
function waysOf(d, j) {
  if (!j.ok) return {};
  const can = d.people.filter((u) => j.works[u.id]).map((u) => u.id);
  return Object.fromEntries((can.length ? can : [''] ).map((u) => [u, wayOf(d, j.steps, u)]));
}

function journeyItem(d, j, ways, alone) {
  const { brief, say, map } = d, goal = brief?.goals.find((g) => g.id === j.goal), way = Object.values(ways)[0];
  const title = (id) => map.pages.find((p) => p.id === id)?.title ?? id;
  const others = j.others.slice(0, 5).map((r) => `<li><button type="button" class="plain" data-path="${esc(r.join('|'))}">${esc(r.map(title).join(' → '))}</button></li>`).join('');
  return `<li class="card"${d.forWhom(j.users.length ? d.who(j.users) : null)}>${d.several ? `<p class="labels">${d.labels(j.users)}</p>` : ''}<h3 tabindex="-1">${esc(goal?.text ?? j.title)}${alone ? '' : `: ${esc(j.title)}`}</h3>
<p class="walked" hidden></p>${goal?.start ? `<p class="soft">${esc(goal.start)}</p>` : ''}
<p class="does"><button type="button" class="main" data-walk="${j.index}"${j.ok ? '' : ' disabled'}>${esc(say.walkIt)}</button>
<button type="button" data-guide="${j.index}"${way ? '' : ' disabled'}>${esc(say.showWay)}</button>
<button type="button" data-path="${esc(j.steps.join('|'))}" aria-pressed="false">${esc(say.showPath)}</button></p>
${way ? `<details><summary>${esc(say.path)} · ${fill(say.clicks, { n: j.clicks })}</summary><ol class="path">${way.map((s) => `<li>${s.by ? `<small>${esc(fill(say.tap, { x: s.by }))}</small>` : ''}<a href="${place(s.to)}">${esc(title(s.to))}</a></li>`).join('')}</ol></details>` : `<p>${esc(say.path)}: ${esc(say.broken)}</p>`}
${j.otherCount ? `<details><summary>${esc(fill(say.otherWays, { n: j.otherCount }).replace(String(j.otherCount), (n) => (j.capped ? `${n}+` : n)))}</summary><p>${esc(say.otherAbout)}</p><ul>${others}</ul>${j.otherCount > 5 ? `<p>${esc(say.five)}</p>` : ''}</details>` : ''}</li>`;
}

/** The goals that this map has no way to, also when it is only missing for one kind of person. */
function undrawnOf({ map, a, brief, people }) {
  return goalsOf(map, brief).flatMap((g) => {
    const own = a.journeys.filter((j) => j.goal === g.id && j.ok);
    if (!own.length) return [g.text];
    return people.filter((u) => g.users.includes(u.id) && !own.some((j) => j.works[u.id])).map((u) => `${g.text} (${u.name})`);
  });
}

function usersTable({ a, brief, person, say }) {
  return `<table><thead><tr>${heads(say.userHeads)}</tr></thead><tbody>${a.users.map((u) => {
    const goals = brief.goals.filter((g) => g.users.includes(u.id));
    return `<tr><td>${person(u.id)}</td><td>${fill(say.pages, { n: u.pages })}</td><td>${u.choices}</td><td>${esc(u.nav.join(', ')) || say.none}</td><td>${goals.map((g) => esc(`${g.id} ${g.text}`)).join('<br>') || say.none}</td></tr>`;
  }).join('')}</tbody></table>`;
}

function coverageTable({ map, brief, link, say }) {
  const none = `<strong>${say.none}</strong>`;
  return `<table><thead><tr>${heads(say.coverHeads)}</tr></thead><tbody>${brief.requirements.map((r) => {
    const caps = brief.capabilities.filter((c) => c.for.includes(r.id));
    const pages = map.pages.filter((p) => p.capabilities.some((c) => caps.some((x) => x.id === c)));
    return `<tr><td>${esc(r.id)} ${esc(r.text)}</td><td>${caps.map((c) => `${esc(c.id)} ${esc(c.text)}`).join('<br>') || none}</td><td>${pages.map((p) => link(p)).join(', ') || none}</td></tr>`;
  }).join('')}</tbody></table>`;
}

function wordsTable({ brief, agreed, say }) {
  const row = (w) => `<tr><th scope="row">${drawIcon(w, { beside: w.word, size: 20 })}${esc(w.word)}</th><td>${esc(w.meaning)}</td><td${w.of.length ? ` data-head="${esc(say.belongsTo)}"` : ''}>${esc(w.of.join(', '))}</td><td${w.not.length ? ` data-head="${esc(say.notCalled)}"` : ''}>${esc(w.not.join(', '))}</td></tr>`;
  const inOrder = [...brief.words.map((x) => agreed.find((w) => w.word === x.word)), ...agreed.filter((w) => !brief.words.some((x) => x.word === w.word))].filter(Boolean);
  return `<table class="words"><thead><tr>${heads([say.word, say.meaning, say.belongsTo, say.notCalled].join('; '))}</tr></thead><tbody>${inOrder.map(row).join('')}</tbody></table>`;
}

/** What the check found: what counts is open, what is only good to know is folded. The check itself speaks English. */
function findingsFold(findings, say) {
  const level = { error: 'Error', warn: 'Warning' };
  const items = (g) => `<ul class="findings" lang="en">${g.points.map((p) => `<li>${g.id === 'fix' ? `<strong>${level[p.level]}</strong> ` : ''}${esc(p.line)}${p.places.length ? ` (${p.places.length} places)<ul>${p.places.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>`;
  const [fix, decide, know] = points(findings);
  return fold([fix, decide].map((g) => `${esc(say[g.id])} (${g.points.length})`).join(' · '),
    (say.inEnglish && `<p>${esc(say.inEnglish)}</p>`) + [fix, decide].filter((g) => g.points.length).map((g) => `<h3>${esc(say[g.id])}</h3>${items(g)}`).join('')
    + (know.points.length ? fold(esc(say.know), items(know)) : ''));
}

/** The map the overview starts with: the approved one, or else the first. */
export const firstMap = ({ brief, maps }) => maps.find((m) => m.name === brief?.accepted) ?? maps[0];

const REFERS = /^(for|aria-(labelledby|describedby|controls|owns|details|flowto|activedescendant|errormessage))$/;
/** What a page holds, written again so that all pages fit in one document. The file on disk stays as it is. */
function bodyOf(d, p, number) {
  const { map, agreed, site, who, names, forWhom } = d, own = (ids) => list(ids).map((id) => `p${number}-${id}`).join(' ');
  const taken = new Set(); // a page can hold an id twice, a document cannot
  let titled = false;
  return clean(readFileSync(join(d.unmaze.dir, 'maps', map.name, p.id), 'utf8'), (n, inside) => {
    const { attrs } = n, block = n.tag === 'li' ? blockOf(attrs) : null, ids = who(list(attrs['data-users'])), href = attrs.href?.trim(), when = attrs['data-when'], kind = attrs['data-kind'] || 'go';
    for (const name of Object.keys(attrs)) {
      if (name.startsWith('data-')) delete attrs[name]; // these are the tool's own here
      else if (name === 'id') { const id = own(attrs.id).replace(/\s+/g, '-'); if (!id || taken.has(id)) delete attrs.id; else taken.add(attrs.id = id); } else if (REFERS.test(name)) attrs[name] = own(attrs[name]);
    }
    if (n.tag === 'h1') { const first = !titled; titled = true; return first ? (/<(a|button)\b/.test(inside) ? `<p>${inside}</p>` : '') : `<h2>${inside}</h2>`; }
    if (n.tag !== 'a') {
      if (ids) { attrs['data-for'] = ids.join(' '); attrs['data-who'] = names(ids); }
      const drawn = drawBlock(block, inside);
      return drawn && `<li class="drawn"${ids ? ` data-for="${esc(attrs['data-for'])}" data-who="${esc(attrs['data-who'])}"` : ''}>${drawn}</li>`;
    }
    if (href == null) return inside;
    const external = /^([a-z][\w+.-]*:|\/\/)/i.test(href), to = external ? href : href.replace(/[?#].*$/, '').replace(/^\.\//, '') || p.id, label = textOf(n).replace(/\s+/g, ' ').trim();
    const text = `${drawIcon(wordOfLink({ to, label, kind, external }, map, agreed), { beside: label, size: 20 })}<span>${ids ? `<i class="for">${esc(names(ids))}</i>` : ''}${esc(label)}${when ? ` <small>(${esc(when)})</small>` : ''}</span>`;
    const about = `class="${kind === 'action' ? 'action' : 'go'}" data-label="${esc(label)}"${forWhom(ids)}`;
    // Where there is nothing to show it stays a button, that says so. Where it wanted to go is only told to who can write it down.
    if (external || !map.pages.some((x) => x.id === to)) return `<button type="button" ${about} data-nowhere="${external ? 'leaves' : 'noPage'}"${site.shared ? '' : ` data-to="${esc(to)}"`}>${text}</button>`;
    return `<a href="${place(to)}" ${about}>${text}</a>`;
  });
}

function pageSection(d, p, number) {
  const { map, brief, agreed, say, who, names, forWhom, link } = d, ids = who(p.users);
  const from = map.pages.flatMap((q) => q.links.filter((l) => !l.global && l.to === p.id && q.id !== p.id).map((l) => ({ q, l })));
  const inNav = map.pages.some((q) => q.links.some((l) => l.global && l.to === p.id));
  const caps = p.capabilities.map((id) => brief?.capabilities.find((c) => c.id === id)).filter(Boolean);
  const nothing = p.id === 'index.html' ? say.isStart : p.entry != null ? fill(say.arrive, { x: p.entry || say.link }) : `${say.nothingHere}.`;
  const { lang, html } = bodyOf(d, p, number);
  return `<section class="page" id="${esc(p.id)}"${forWhom(ids)}><h1 tabindex="-1">${drawIcon(wordOfPage(p, agreed), { beside: p.title, size: 26 })}<span>${esc(p.title)}</span></h1>${ids?.length ? `<p class="soft">${esc(fill(say.only, { x: names(ids) }))}</p>` : ''}
<div class="body" lang="${lang}" dir="auto">${html}</div>${madeUp(html) ? `<p class="soft made-up">${esc(say.madeUp)}</p>` : ''}
<div class="foot">${p.unsure ? `<p><strong>${esc(say.notSure)}</strong> ${esc(p.unsure)}</p>` : ''}<h2>${esc(say.comesFrom)}</h2>${from.length || inNav ? `<ul>${from.map(({ q, l }) => `<li>${link(q)} ${esc(fill(say.byLink, { x: l.label }))}${l.when ? ` (${esc(l.when)})` : ''}</li>`).join('')}${inNav ? `<li>${esc(say.menu)}</li>` : ''}</ul>` : `<p>${esc(nothing)}</p>`}${caps.length ? `<h2>${esc(say.canDo)}</h2><ul>${caps.map((c) => `<li>${esc(c.id)} ${esc(c.text)}</li>`).join('')}</ul>` : ''}</div></section>`;
}

/** As much of the brief and this map as it takes to tell what a walk was. What the page does not show anywhere is not in it. */
const forTelling = (brief, map) => ({
  brief: brief && { users: brief.users.map(({ id, name, is }) => ({ id, name, is })), goals: brief.goals.map(({ id, text, done, needs, users }) => ({ id, text, done, needs, users })) },
  maps: [{
    name: map.name, slice: map.slice, journeys: map.journeys.map(({ goal, title, steps, users }) => ({ goal, title, steps, users })),
    pages: map.pages.map(({ id, title, users, shows, links }) => ({ id, title, users, shows: shows.map((s) => ({ ids: s.ids, users: s.users })), links: links.filter((l) => !l.external && map.pages.some((p) => p.id === l.to)).map(({ to, label, kind, does, users: who }) => ({ to, label, kind, does, users: who })) })),
  }],
});

/** At the right of the bar, on every screen that an agent listens to: whether it still does, and the way to stop. A shared file has no agent. */
const session = (say, site) => (site.shared ? '' : `<span id="unmaze-line" role="img" aria-label="${esc(say.connected)}" title="${esc(say.connected)}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/><path class="cut" d="M3 3l18 18"/></svg></span><button type="button" id="unmaze-end">${esc(say.endSession)}</button>`);
/** Ending asks why, with the same answers as at the bottom of the overview. `approve` is the name and the hint of approving, where a map can be approved. */
const ending = (say, site, approve = null) => {
  if (site.shared) return '';
  const why = (id, name, hint) => `<button type="button" data-why="${id}"><strong>${esc(name)}</strong> <span>${esc(hint)}</span></button>`;
  return `<dialog id="unmaze-why" aria-labelledby="unmaze-why-name"><h2 id="unmaze-why-name" tabindex="-1" autofocus>${esc(say.whyEnd)}</h2>
<label for="unmaze-why-note">${esc(say.endNote)}</label><textarea id="unmaze-why-note" rows="3"></textarea>
${why('back', say.handBack, say.backHint)}${approve ? why('approve', approve.name, approve.hint) : ''}${why('stop', say.justStop, say.stopHint)}
<p><button type="button" class="plain" data-stay>${esc(say.goOnHere)}</button></p></dialog>`;
};
const lost = (site) => (site.shared ? '' : '<p id="unmaze-lost" role="status"></p>');

/** What is kept at the bottom of the screen: a goal that somebody walks alone, the way that is shown, and what just happened. */
const docks = ({ say, site }) => `<form id="unmaze-note" class="card" hidden><label for="unmaze-text">${esc(say.noteOn)}</label> ${hint(say, say.notes, say.notesHint)}<input id="unmaze-text" autocomplete="off"><p class="does"><button name="kind" value="note">${esc(say.addNote)}</button> <button name="kind" value="missing">${esc(say.missing)}</button></p></form></main>
<aside id="unmaze-told" aria-labelledby="unmaze-told-name" hidden><div class="told-top"><h2 id="unmaze-told-name">${esc(say.told)}</h2><button type="button" class="shut-it" aria-label="${esc(say.close)}">×</button></div>
<p>${esc(site.shared ? say.toldHere : say.toldAgent)}</p><p class="soft" data-walking hidden>${esc(say.toldWalking)}</p>
<p class="does"><button type="button" data-copy>${esc(say.copyIt)}</button>${site.shared ? ` <button type="button" data-clear>${esc(say.startOver)}</button>` : ''} <output></output></p>
<pre tabindex="0"></pre>
<p class="soft">github.com/xblaauw/unmaze</p></aside>
<div class="dock" id="unmaze-walk" hidden><div><p><strong></strong> <span id="unmaze-situation"></span></p><p class="does"><button type="button" data-end="done">${esc(say.done)}</button> <button type="button" data-end="gave-up">${esc(say.stuck)}</button> ${hint(say, say.thisGoal, say.goalHint)}</p></div></div>
<div class="dock" id="unmaze-guide" hidden><div><p aria-live="polite"></p><p class="does"><button type="button" data-stop>${esc(say.stop)}</button> <button type="button" class="main" data-next>${esc(say.next)}</button></p></div></div>
<output class="toast" role="status"></output>`;

/**
 * The dashboard of one map. `since` is what changed since the last walk. `draw` makes it the page from which the pictures are drawn:
 * the same document in light colours, with another script.
 */
export function dashboard(unmaze, results, current, { site = SERVED, since = null, draw = null, about = null } = {}) {
  const { brief } = unmaze, spoken = speak(brief?.lang);
  if (!unmaze.maps.length) return shell(esc(brief?.name || 'Unmaze'), `<main><section id="overview"><h1>${esc(brief?.name || 'Unmaze')}</h1><p>${esc(spoken.noMaps)}</p></section></main>`, { shared: site.shared }, { lang: spoken.lang });
  const map = unmaze.maps.find((m) => m.name === current) ?? firstMap(unmaze), a = results.get(map.name), d = context(unmaze, map, a, site);
  const { say, people, agreed, open, person, several } = d, many = unmaze.maps.length > 1, app = brief?.name || map.title;
  const covered = goalsOf(map, brief).length, isPart = covered < (brief?.goals.length ?? 0);
  const sees = (lists) => people.filter((u) => lists.every((l) => open(l, u.id))).map((u) => u.id);
  const hasNav = map.pages.some((p) => p.links.some((l) => l.global)), orphans = brief?.capabilities.filter((c) => !c.for.length) ?? [];
  const findings = [...results.get('').findings, ...a.findings], undrawn = brief ? undrawnOf(d) : [];
  const look = views({ map, a, brief, agreed, sees, person, say, site: { page: (name, id) => place(id) }, controls: hasNav ? `<label class="nav-lines"><input type="checkbox" id="show-global"> ${esc(say.menuLines)}</label>` : '' });
  const ways = a.journeys.map((j) => waysOf(d, j)), alone = (j) => a.journeys.filter((x) => x.goal === j.goal).length < 2;
  const parts = [...look.groups].sort((g, h) => (g.key === 'other') - (h.key === 'other') || h.pages.some((p) => p.id === 'index.html') - g.pages.some((p) => p.id === 'index.html'));

  const body = `<header class="unmaze-bar"><a class="home" href="#overview">${esc(say.overview)}</a>${several ? `<div class="people" role="group" aria-label="${esc(say.seeAs)}">${[{ id: '', name: say.all }, ...people].map((u) => `<button type="button" data-as="${esc(u.id)}" aria-pressed="${!u.id}">${u.id ? person(u.id, 18) : esc(u.name)}</button>`).join('')}</div>` : ''}<div class="session"><button type="button" id="unmaze-told-open" aria-controls="unmaze-told" aria-expanded="false">${esc(say.kept)}</button>${session(say, site)}</div>${lost(site)}</header>
<main><section id="overview">
<p class="soft">${esc([say.sketch, site.by].filter(Boolean).join(' · '))}</p>
<h1>${esc(app)}</h1><p class="purpose" dir="auto">${esc(brief?.purpose)}</p>
<p class="soft">${esc(say.note)}${site.shared ? ` ${esc(say.copy)}` : ''}</p>
${many ? `<nav class="maps" aria-label="${esc(say.alternatives)}"><span>${esc(say.alternatives)}</span> ${unmaze.maps.map((m) => `<a href="${esc(site.map(m.name))}"${m === map ? ' aria-current="page"' : ''}>${esc(m.title)}${brief?.accepted === m.name ? ` (${esc(say.approved)})` : ''}</a>`).join(' ')}</nav>` : ''}
<div id="unmaze-pending" class="card" data-asks="${esc(say.trying)}" hidden><p tabindex="-1"></p><p class="does"><button type="button" data-end="done">${esc(say.yes)}</button> <button type="button" data-end="gave-up">${esc(say.gotStuck)}</button> <button type="button" data-end="looked">${esc(say.onlyLooking)}</button></p></div>
<div id="unmaze-start" class="card" hidden><p></p><p class="does"><button type="button" class="main">${esc(say.walkIt)}</button> <button type="button" data-goals>${esc(say.seeGoals)}</button></p></div>
${since?.groups.length ? `<p><a href="/compare?map=${encodeURIComponent(map.name)}">${esc(fill(say.changed, { x: versionName(since.from) }))}</a></p>` : ''}
${agreed.length ? `<h2>${esc(say.words)}</h2><p>${esc(say.wordsAbout)}</p>${scroll(wordsTable(d))}` : ''}
<h2>${esc(say.map)}: ${esc(map.title)}</h2>${map.idea ? `<p>${esc(map.idea)}</p>` : ''}
${look.html}
<h2 id="unmaze-goals" tabindex="-1">${esc(say.goals)}</h2><p>${esc(say.goalsAbout)} ${hint(say, say.walkingGoal, say.walkHint)}</p>
<ul class="goals cards">${a.journeys.map((j) => journeyItem(d, j, ways[j.index], alone(j))).join('') || `<li>${esc(say.noJourney)}</li>`}</ul><p id="more-goals" hidden><span></span> <button type="button" data-as="">${esc(say.all)}</button></p>
${undrawn.length ? `<h3>${esc(say.undrawn)}</h3><ul>${undrawn.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
${people.length ? `<h2>${esc(say.whom)}</h2><div class="cards">${people.map((u) => `<div class="card"><p class="labels">${d.labels([u.id])}</p><p>${esc(u.about)}</p></div>`).join('')}</div>` : ''}
<h2>${esc(say.allPages)}</h2><div class="parts-list">${parts.map((g) => `<details${g.tape ?? ''}><summary>${drawIcon(g.word, { beside: g.name, size: 20 })}${esc(g.name)} <small>${fill(say.pages, { n: g.pages.length })}</small></summary>${g.pages.map(({ p }) => d.link(p, ` class="go"${d.forWhom(d.who(p.users))}`)).join('')}</details>`).join('')}</div>
<h2>${esc(say.details)}</h2><p>${esc(say.detailsAbout)}</p>
${many ? fold(esc(say.compared), scroll(compareTable(d, results))) : ''}
${people.length ? fold(esc(say.users), scroll(usersTable(d))) : ''}
${brief ? fold(esc(say.requirements), `${scroll(coverageTable(d))}${orphans.length ? `<p>${esc(fill(say.noRequirement, { x: orphans.map((c) => `${c.id} ${c.text}`).join(', ') }))}</p>` : ''}`) : ''}
${findings.length ? findingsFold(findings, say) : ''}
${brief?.questions.length ? fold(`${esc(say.questions)} (${brief.questions.length})`, `<ul>${brief.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>`) : ''}
${site.talks ? `<h2>${esc(say.cameAbout)}</h2><p><a href="${esc(site.talks)}">${esc(say.talks)}</a></p>` : ''}
${site.shared ? (site.goOn ? `<h2>${esc(say.goOn)}</h2><p>${esc(say.goOnHow)}</p>` : '') : `<h2>${esc(say.whenDone)}</h2><div class="card closing">
<label for="closing">${esc(say.addMore)}</label><textarea id="closing" rows="3"></textarea>
${many ? `<p><label><input type="checkbox" id="prefer"> ${esc(fill(say.prefer, { x: map.title }))}</label></p>` : ''}
<p class="does"><button type="button" id="hand-back">${esc(say.handBack)}</button> <button type="button" class="main" id="approve">${esc(isPart ? say.partRight : fill(say.approve, { x: map.title }))}</button> ${hint(say, say.twoButtons, `${say.backHint} ${isPart ? say.partHint : say.approveHint} ${say.notBuilt}`)}</p>${isPart ? `<p>${esc(fill(say.covers, { n: covered, x: brief.goals.length }))}</p>` : ''}</div>`}
</section>
${map.pages.map((p, i) => pageSection(d, p, i + 1)).join('\n')}
${docks(d)}${ending(say, site, { name: isPart ? say.partRight : fill(say.approve, { x: map.title }), hint: `${isPart ? say.partHint : say.approveHint} ${say.notBuilt}` })}`;

  const goalText = (j) => brief?.goals.find((g) => g.id === j.goal)?.text;
  return shell(esc(app), draw ? `${body}<div class="unmaze-over" role="status"><div><h1>${esc(app)}</h1><p>${esc(say.making)}</p><progress value="0"></progress></div></div>` : body, {
    shared: site.shared, app, map: map.name, about, say: inBrowser(say), ...look.state,
    ...(site.shared && { unmaze: forTelling(brief, map) }),
    people: Object.fromEntries(people.map((u) => [u.id, u.name])), first: several ? people[0].id : null,
    journeys: map.journeys.map((j, i) => ({ id: `${j.goal} ${j.title}`, goal: j.goal, title: goalText(j) ?? j.title, // the name of the path can give it away
       situation: brief?.goals.find((g) => g.id === j.goal)?.start, start: j.steps[0], users: a.journeys[i].users, ways: ways[i] })),
    words: agreed.filter((w) => w.meaning).map(({ word, meaning, of, pattern, icon }) => ({ word, pattern, icon: drawIcon({ word, pattern, icon }, { beside: word }), about: `${meaning}${of.length ? `${/[.!?]$/.test(meaning) ? '' : '.'} ${say.belongsTo}: ${of.join(', ')}.` : ''}` })),
    ...(draw && { draw: { ...draw, app, graphs: graphsOf(brief).map((id) => ({ id, name: say[`${id}Name`], asks: say[`${id}Asks`] })), under: [many && map.title, site.by].filter(Boolean).join(' · ') } }),
  }, { lang: say.lang, light: !!draw, script: draw ? 'images.js' : 'unmaze.js' });
}

const ABOUT = { word: 'Word', meaning: 'What it means:', not: 'Not called:', belongs: 'Belongs to:', state: 'What can happen to', page: 'Page', access: 'Who can open', about: 'What it is about:', text: 'Text on', nav: 'In the menu:', link: 'Link', goal: 'Goal', way: 'Path of', person: 'User type', icons: 'Another icon for' };
const KIND = { new: ['+', 'New'], gone: ['−', 'Gone'], changed: ['~', 'Changed'] };
const badge = (kind) => `<b class="kind ${kind}" role="img" aria-label="${KIND[kind][1]}">${KIND[kind][0]}</b>`;

/** One difference in words: what it was, and what it is now. */
function partText(d, i) {
  const list = (x) => (Array.isArray(x) ? (x.length ? `<ul>${x.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : 'nothing') : esc(x));
  const label = d.what === 'page' && d.kind === 'changed' ? 'Page with another title:' : d.what === 'word' && d.kind === 'changed' ? 'Another word:' : ABOUT[d.what];
  const both = `<dl><dt>Was</dt><dd>${list(d.was)}</dd><dt>Now</dt><dd>${list(d.now)}</dd></dl>`;
  const more = d.what === 'text' ? `<details><summary>${[d.now.length && `${d.now.length} new`, d.was.length && `${d.was.length} gone`].filter(Boolean).join(', ')}</summary>${both}</details>`
    : d.kind === 'changed' ? (d.was == null ? '' : both) : d.was ?? d.now ? `<p>${esc(d.was ?? d.now)}</p>` : '';
  return `<li>${badge(d.kind)}<div><button type="button" class="plain" data-part="${i}">${label} <strong>${esc(d.name)}</strong></button>${more}</div></li>`;
}

/** What changed between two versions: a list of decisions, and one drawing of all versions in which one of them lights up. */
export function changed(name, v, site = SERVED) {
  const say = speak('en'); // this screen is only for who works on the map, and is in English as a whole
  const { map, brief } = unite(v.read);
  const agreed = agreedWords(brief), everyone = brief?.users ?? [];
  // Nothing is judged here, so no page gets the thick or broken border it has in the overview.
  const a = { findings: [], dist: new Map(map.pages.map((p) => [p.id, 0])), journeys: [] };
  const look = views({ map, a, brief, agreed, say, site: { page: (map2, id) => `${site.map(map2)}${place(id)}` }, person: esc, sees: () => everyone.map((u) => u.id), only: ['network', 'groups', 'words'],
    controls: '<span class="switch" role="group" aria-label="Which version"><button type="button" data-side="was" aria-pressed="false">Before</button><button type="button" data-side="now" aria-pressed="true">After</button></span> '
      + `<span class="kinds">${Object.entries({ new: 'New', gone: 'Gone', changed: 'Changed' }).map(([k, t]) => `<span>${badge(k)} ${t}</span>`).join(' ')}</span>` });
  // A change of the words opens in Words. A meaning or a state that changed along with pages is easier to see at those pages.
  const opens = (parts) => (parts.some((d) => ['word', 'belongs'].includes(d.what) && !d.with.length) ? 'words' : parts.some((d) => d.on.page || d.on.from) ? 'network' : parts.some((d) => d.on.word || d.on.state) ? 'words' : null);
  const FEW = 6;
  const line = (g, i) => {
    const all = g.parts.map((d, j) => [d, partText(d, j)]);
    const text = (list) => `<ul>${list.map(([, t]) => t).join('')}</ul>`;
    // What only came along with a new page or word is folded, and so are many links.
    const ids = new Set(g.parts.map((d) => d.id)), many = g.parts.filter((d) => d.what === 'link').length > FEW && g.parts.some((d) => d.what !== 'link');
    const along = ([d]) => d.with.some((id) => ids.has(id)) || (many && d.what === 'link'), folded = all.filter(along);
    const who = g.heading ? '' : byWhom(g.version);
    return `<li data-change="${i}"><button type="button" class="pick" aria-expanded="false"><strong>${esc(g.heading ? g.title : versionName(g.version))}</strong>${who ? ` <span>${esc(who)}</span>` : ''} <span>${esc(g.counts) || 'Nothing in this map or its words'}</span><i class="said-so"></i></button><div class="parts" hidden>
<p class="judge"><button type="button" data-verdict="yes" aria-pressed="false">Yes</button> <button type="button" data-verdict="no" aria-pressed="false">No</button> <input aria-label="Note on this change" placeholder="Note" autocomplete="off"> <output></output></p>
${text(all.filter((x) => !along(x)))}${folded.length ? `<details><summary>And ${folded.length} more that ${folded.length === 1 ? 'goes' : 'go'} with it</summary>${text(folded)}</details>` : ''}</div></li>`;
  };
  // Neighbours with the same heading stand under it together; a decision needs none.
  const lists = [];
  v.groups.forEach((g, i) => { if (lists.at(-1)?.heading !== g.heading) lists.push({ heading: g.heading, items: [] }); lists.at(-1).items.push(line(g, i)); });
  const choose = (which, list) => `<select id="${which}" aria-label="${which === 'from' ? 'From version' : 'To version'}">${list.map((x) => `<option value="${esc(x.id)}"${x === v[which] ? ' selected' : ''}>${esc([versionName(x), byWhom(x)].filter(Boolean).join(', '))}</option>`).join('')}</select>`;
  const [first, last] = [v.all.indexOf(v.from), v.all.indexOf(v.to)];
  const where = (list, key) => Object.fromEntries(list.filter((x) => x.in).map((x) => [key(x), x.in]));
  const body = `<header class="unmaze-bar"><a href="${esc(site.map(name))}">← Overview</a> <strong>What changed</strong> <span class="range">from ${choose('from', v.all.slice(0, last))} to ${choose('to', v.all.slice(first + 1))}</span><div class="session">${session(say, site)}</div>${lost(site)}</header>
<main><section class="changes" aria-label="What changed">
${v.groups.length ? '<p class="steps"><button type="button" data-go="-1">← Previous</button> <button type="button" data-go="1">Next →</button> <span></span></p>' : '<p>Nothing changed between these two.</p>'}
${lists.map((l) => `${l.heading ? `<h2>${esc(l.heading)}</h2>` : ''}<ol>${l.items.join('')}</ol>`).join('')}
</section>${look.html}</main>${ending(say, site)}`;
  return shell(esc(`What changed · ${map.title}`), body, {
    shared: false, map: name, say: inBrowser(say), ...look.state, people: {}, first: null, journeys: [],
    compare: {
      last: v.list.length - 1,
      changes: v.groups.map((g) => ({ title: g.title, version: g.version.id, from: g.from, to: g.to, view: opens(g.parts), parts: g.parts.map(({ kind, on }) => ({ kind, on })) })),
      in: { page: where(map.pages, (p) => p.id), word: where(brief?.words ?? [], (w) => w.id ?? w.word), state: Object.assign({}, ...(brief?.lives ?? []).map((x) => where(x.states, (s) => `${x.thing} > ${s.id ?? s.text}`))), relation: relationsIn(v.read) },
    },
  }, { kind: 'compare' });
}
