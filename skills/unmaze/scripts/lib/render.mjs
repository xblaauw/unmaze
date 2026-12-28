// Draws the overview, and adds the unmaze header to a page. Deliberately plain.
import { access, goalsOf } from './analyse.mjs';
import { points } from './findings.mjs';
import { drawIcon, wordOfLink, wordOfPage } from './icons.mjs';
import { clean, nonce, policy } from './safe.mjs';
import { clicks, esc, hint, views } from './views.mjs';
import { byWhom, relationsIn, unite, versionName } from './versions.mjs';
import { agreedWords } from './words.mjs';

/** Where everything is while `walk` serves it. In a shared zip it is elsewhere: see share.mjs. */
const SERVED = {
  shared: false,
  ui: (file) => `/_unmaze/${file}`,
  overview: (map) => `/?map=${encodeURIComponent(map)}`,
  page: (map, id) => `/m/${encodeURIComponent(map)}/${encodeURIComponent(id)}`,
};
const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
/** An agreed word, and a link to a page, each with its icon. */
const iconWord = (w) => drawIcon(w, { beside: w.word }) + esc(w.word);
const pageLink = (site, map, p, agreed, more = '') => `<a href="${esc(site.page(map.name, p.id))}"${more}>${drawIcon(wordOfPage(p, agreed), { beside: p.title })}${esc(p.title)}</a>`;

/** One whole document. `title` and `body` are HTML already. */
const shell = (site, title, body, state, { lang = 'en', kind = '' } = {}) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">${policy}<meta name="viewport" content="width=device-width"><title>${title}</title><link rel="icon" href="data:,"><link rel="stylesheet" href="${esc(site.ui('unmaze.css'))}" nonce="${nonce}"></head><body${kind && ` class="${kind}"`}>${body}<script nonce="${nonce}">window.UNMAZE=${json({ shared: site.shared, ...state })}</script><script src="${esc(site.ui('unmaze.js'))}" nonce="${nonce}"></script></body></html>`;
const OVERVIEW = { kind: 'unmaze-overview' };

const ROWS = [
  ['Pages', 'pages'], ['Links, without the global nav', 'links'], ['Furthest page, in clicks', 'deepest'],
  ['Goals with a working journey', 'goals'], ['Clicks over all journeys', 'clicks'], ['Choices per click', 'choices'],
  ['Links no journey uses', 'unintended'], ['Errors', 'errors'], ['Warnings', 'warnings'],
];

function compareTable(unmaze, results) {
  const { maps, brief } = unmaze;
  const tr = (label, cell) => `<tr><th scope="row">${esc(label)}</th>${maps.map((m) => `<td>${esc(cell(m))}</td>`).join('')}</tr>`;
  const goalCell = (g) => (m) => results.get(m.name).journeys.filter((j) => j.goal === g.id)
    .map((j) => (j.ok ? clicks(j.clicks) : 'broken')).join(', ') || 'none';
  return `<table><thead><tr><td></td>${maps.map((m) => `<th scope="col">${esc(m.title)}</th>`).join('')}</tr></thead><tbody>`
    + ROWS.map(([label, key]) => tr(label, (m) => results.get(m.name).stats[key])).join('')
    + (brief?.goals ?? []).map((g) => tr(`${g.id} ${g.text}`, goalCell(g))).join('')
    + '</tbody></table>';
}

function journeyItem(j, brief, name, shared, person) {
  const goal = brief?.goals.find((g) => g.id === j.goal);
  const user = j.users.map(person).join(', ');
  const others = j.others.slice(0, 5).map((r) => `<li><button type="button" class="plain" data-path="${esc(r.join('|'))}">${esc(r.map(name).join(' → '))}</button></li>`).join('');
  return `<li><p><strong>${esc(goal?.text ?? j.title)}</strong>${user ? ` (${user})` : ''}${shared ? `: ${esc(j.title)}` : ''}</p>
${goal?.start ? `<p>${esc(goal.start)}</p>` : ''}
<p><button type="button" data-walk="${j.index}"${j.ok ? '' : ' disabled'}>Walk it</button>
<button type="button" data-path="${esc(j.steps.join('|'))}" aria-pressed="false">Show intended path</button> ${j.ok ? clicks(j.clicks) : 'broken, see "To fix" under Details'}</p>
${j.otherCount ? `<details><summary>${j.otherCount}${j.capped ? '+' : ''} other ${j.otherCount === 1 ? 'way' : 'ways'} to get there</summary><p>Not wrong, only not what was intended. Look for one you would rather take.</p><ul>${others}</ul>${j.otherCount > 5 ? '<p>The five shortest are shown.</p>' : ''}</details>` : ''}</li>`;
}

function usersTable(a, brief, person) {
  return `<table><thead><tr><th scope="col">User</th><th scope="col">Can get to</th><th scope="col">Choices per page</th><th scope="col">Global nav</th><th scope="col">Goals</th></tr></thead><tbody>${a.users.map((u) => {
    const goals = brief.goals.filter((g) => g.users.includes(u.id));
    return `<tr><td>${person(u.id)}</td><td>${u.pages} pages</td><td>${u.choices}</td><td>${esc(u.nav.join(', ')) || 'none'}</td><td>${goals.map((g) => esc(`${g.id} ${g.text}`)).join('<br>') || 'none of their own'}</td></tr>`;
  }).join('')}</tbody></table>`;
}

function coverageTable(site, map, brief, agreed) {
  const none = '<strong>none</strong>';
  return `<table><thead><tr><th scope="col">Requirement</th><th scope="col">Capabilities</th><th scope="col">Pages in this map</th></tr></thead><tbody>${brief.requirements.map((r) => {
    const caps = brief.capabilities.filter((c) => c.for.includes(r.id));
    const pages = map.pages.filter((p) => p.capabilities.some((c) => caps.some((x) => x.id === c)));
    return `<tr><td>${esc(r.id)} ${esc(r.text)}</td><td>${caps.map((c) => `${esc(c.id)} ${esc(c.text)}`).join('<br>') || none}</td><td>${pages.map((p) => pageLink(site, map, p, agreed)).join(', ') || none}</td></tr>`;
  }).join('')}</tbody></table>`;
}

function wordsTable(brief, agreed) {
  const row = (w) => `<tr><th scope="row">${iconWord(w)}</th><td>${esc(w.meaning)}</td><td>${esc(w.of.join(', '))}</td><td>${esc(w.not.join(', '))}</td></tr>`;
  const inOrder = [...brief.words.map((x) => agreed.find((w) => w.word === x.word)), ...agreed.filter((w) => !brief.words.some((x) => x.word === w.word))].filter(Boolean);
  return `<table class="words"><thead><tr><th scope="col">Word</th><th scope="col">What it means</th><th scope="col">Belongs to</th><th scope="col">Not called</th></tr></thead><tbody>${inOrder.map(row).join('')}</tbody></table>`;
}

/** A user type by its name, with the icon of the agreed word for it. */
const personOf = (brief, agreed) => (id) => {
  const name = brief?.users.find((u) => u.id === id)?.name ?? id;
  const word = agreed.find((w) => w.id === id || w.word.toLowerCase() === name.toLowerCase());
  return drawIcon(word, { beside: name }) + esc(name);
};

/** What the check found: what counts is open, what is only good to know is folded. */
function findingsFold(findings) {
  const level = { error: 'Error', warn: 'Warning' };
  const list = (g) => `<ul class="findings">${g.points.map((p) => `<li>${g.id === 'fix' ? `<strong>${level[p.level]}</strong> ` : ''}${esc(p.line)}${p.places.length ? ` (${p.places.length} places)<ul>${p.places.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>`;
  const [fix, decide, know] = points(findings);
  return fold([fix, decide].map((g) => `${g.title} (${g.points.length})`).join(' · '),
    [fix, decide].filter((g) => g.points.length).map((g) => `<h3>${g.title}</h3>${list(g)}`).join('')
    + (know.points.length ? fold(know.title, list(know)) : ''));
}

const fold = (title, body) => `<details class="fold"><summary>${title}</summary>${body}</details>`;

/** The map the overview starts with: the approved one, or else the first. */
export const firstMap = ({ brief, maps }) => maps.find((m) => m.name === brief?.accepted) ?? maps[0];

export function overview(unmaze, results, current, site = SERVED, since = null) {
  const { brief } = unmaze;
  if (!unmaze.maps.length) return shell(site, 'Unmaze', `<main><h1>${esc(brief?.name ?? 'Unmaze')}</h1><p>There are no maps yet.</p></main>`, {}, OVERVIEW);
  const map = unmaze.maps.find((m) => m.name === current) ?? firstMap(unmaze);
  const a = results.get(map.name);
  const name = (id) => map.pages.find((p) => p.id === id)?.title ?? id;
  const several = unmaze.maps.length > 1;
  const isPart = goalsOf(map, brief).length < (brief?.goals.length ?? 0);
  const people = brief?.users ?? [];
  const agreed = agreedWords(brief);
  const person = personOf(brief, agreed);
  const open = access(brief);
  const sees = (lists) => people.filter((u) => lists.every((l) => open(l, u.id))).map((u) => u.id);
  const hasNav = map.pages.some((p) => p.links.some((l) => l.global));
  const orphans = brief?.capabilities.filter((c) => !c.for.length) ?? [];
  const findings = [...results.get('').findings, ...a.findings];

  const look = views({ map, a, brief, agreed, sees, person, site, controls: `${people.length > 1 ? `<label>See it as <select id="as"><option value="">Everyone</option>${people.map((u) => `<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('')}</select></label> ${hint('choosing a person', 'Fades the pages and links this person cannot use, and hides text that is not for them.')}` : ''}${hasNav ? ' <label class="nav-lines"><input type="checkbox" id="show-global"> Draw global nav links</label>' : ''}` });

  const body = `<header class="unmaze-bar"><strong>${esc(brief?.name ?? 'Unmaze')}</strong>
${several ? '<span>Alternatives for the same app:</span> ' : ''}<nav aria-label="Alternatives">${unmaze.maps.map((m) => `<a href="${esc(site.overview(m.name))}"${m === map ? ' aria-current="page"' : ''}>${esc(m.title)}${brief?.accepted === m.name ? ' (approved)' : ''}</a>`).join(' ')}</nav></header>
<main>
${site.shared ? `<p class="unzip-first"><strong>Unzip the whole file first, and then open this one.</strong> It needs the files beside it.</p>
${site.by ? `<p><strong>${esc(site.by)}</strong></p>` : ''}<p>This is a copy to look at. What you click or walk here is not sent or saved anywhere, so tell the person who gave it to you what you think.</p>` : ''}
<p id="unmaze-pending" hidden>You were trying: <strong></strong>. Did you get there? <button type="button" data-end="done">Yes</button> <button type="button" data-end="gave-up">No, I got stuck</button> <button type="button" data-end="looked">I was only looking</button></p>
<p class="purpose">${esc(brief?.purpose)}</p>
<h1>${esc(map.title)}</h1><p>${esc(map.idea)}</p>
${since?.groups.length ? `<p><a href="/compare?map=${encodeURIComponent(map.name)}">What changed</a> since ${esc(versionName(since.from))}, one decision at a time.</p>` : ''}
${agreed.length ? `<section><h2>The agreed words</h2><p>One word for each thing, on every page and in every conversation. If a word is wrong, say so first: everything below is built from them.${agreed.some((w) => w.icon) ? ' Any icon can be changed too.' : ''}</p><div class="scroll">${wordsTable(brief, agreed)}</div></section>
<h2>The map</h2>` : ''}
${look.html}
<section><h2>Walk a goal</h2><p>Try it without seeing the intended path. ${hint('walking a goal', 'You play the person named, in the situation described. Click as they would, and say "I\'m done" as soon as you think it has worked. These are sketches: nothing is really sent or saved. Getting lost is useful, because it shows what to fix.')}</p>
<ul class="goals">${a.journeys.map((j) => journeyItem(j, brief, name, a.journeys.filter((x) => x.goal === j.goal).length > 1, person)).join('') || '<li>No journeys yet.</li>'}</ul></section>
<section><h2>Details</h2><p>For checking. You do not need these to judge the flow.</p>
${several ? fold('Alternatives compared', `<div class="scroll">${compareTable(unmaze, results)}</div>`) : ''}
${people.length ? fold('Users', `<div class="scroll">${usersTable(a, brief, person)}</div>`) : ''}
${brief ? fold('Requirements', `<div class="scroll">${coverageTable(site, map, brief, agreed)}</div>${orphans.length ? `<p>Serving no requirement: ${orphans.map((c) => `${esc(c.id)} ${esc(c.text)}`).join(', ')}.</p>` : ''}`) : ''}
${findings.length ? findingsFold(findings) : ''}
${brief?.questions.length ? fold(`Open questions (${brief.questions.length})`, `<ul>${brief.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>`) : ''}</section>
${site.talks ? `<section><h2>How it came about</h2><p><a href="${esc(site.talks)}">The conversations about this map</a>, from beginning to end.</p></section>` : ''}
${site.shared ? (site.goOn ? '<section><h2>Going on with it</h2><p>This can be continued in a coding agent, from the same zip. README.txt says how.</p></section>' : '') : `<section><h2>When you are done</h2>
<label for="closing">Anything to add?</label><textarea id="closing" rows="3"></textarea>
${several ? `<p><label><input type="checkbox" id="prefer"> I prefer this map, ${esc(map.title)}</label></p>` : ''}
<p><button type="button" id="hand-back">Hand back for changes</button> <button type="button" id="approve">${isPart ? 'This part is right, go on' : `Approve ${esc(map.title)}`}</button> ${hint('the two buttons', `Hand back: your agent reads your notes and proposes changes, then you walk again. ${isPart ? 'This part is right: your agent goes on to the next part.' : 'Approve: this becomes the structure to build.'} Nothing is built the moment you press it.`)}</p>${isPart ? `<p>This map covers ${goalsOf(map, brief).length} of the ${brief.goals.length} goals. The others come after it.</p>` : ''}</section>`}
</main>`;
  return shell(site, esc(`${map.title} · Unmaze`), body, {
    map: map.name,
    page: null,
    at: { overview: site.overview(map.name), pages: site.page(map.name, '') },
    ...look.state,
    first: people.length > 1 ? people[0].id : null,
    journeys: map.journeys.map((j) => ({ goal: j.goal, title: [brief?.goals.find((g) => g.id === j.goal)?.text, map.journeys.filter((x) => x.goal === j.goal).length > 1 && j.title].filter(Boolean).join(': ') || j.title, situation: brief?.goals.find((g) => g.id === j.goal)?.start, start: j.steps[0], users: a.journeys[j.index].users })),
  }, OVERVIEW);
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
  const { map, brief } = unite(v.read);
  const agreed = agreedWords(brief), everyone = brief?.users ?? [];
  // Nothing is judged here, so no page gets the thick or broken border it has in the overview.
  const a = { findings: [], dist: new Map(map.pages.map((p) => [p.id, 0])), journeys: [] };
  const look = views({ map, a, brief, agreed, site, person: esc, sees: () => everyone.map((u) => u.id), only: ['network', 'groups', 'words'],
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
  const body = `<header class="unmaze-bar"><a href="${esc(site.overview(name))}">← Overview</a> <strong>What changed</strong> <span class="range">from ${choose('from', v.all.slice(0, last))} to ${choose('to', v.all.slice(first + 1))}</span></header>
<main><section class="changes" aria-label="What changed">
${v.groups.length ? '<p class="steps"><button type="button" data-go="-1">← Previous</button> <button type="button" data-go="1">Next →</button> <span></span></p>' : '<p>Nothing changed between these two.</p>'}
${lists.map((l) => `${l.heading ? `<h2>${esc(l.heading)}</h2>` : ''}<ol>${l.items.join('')}</ol>`).join('')}
</section>${look.html}</main>`;
  return shell(site, esc(`What changed · ${map.title}`), body, {
    map: name, page: null, at: { overview: site.overview(name), pages: site.page(name, '') }, ...look.state, first: null, journeys: [],
    compare: {
      last: v.list.length - 1,
      changes: v.groups.map((g) => ({ title: g.title, version: g.version.id, from: g.from, to: g.to, view: opens(g.parts), parts: g.parts.map(({ kind, on }) => ({ kind, on })) })),
      in: { page: where(map.pages, (p) => p.id), word: where(brief?.words ?? [], (w) => w.id ?? w.word), state: Object.assign({}, ...(brief?.lives ?? []).map((x) => where(x.states, (s) => `${x.thing} > ${s.id ?? s.text}`))), relation: relationsIn(v.read) },
    },
  }, { kind: 'unmaze-overview compare' });
}

/** The page file stays untouched on disk: the header and "comes from" list exist only while serving, or in a shared zip. */
export function page(unmaze, map, p, source, site = SERVED) {
  const people = unmaze.brief?.users ?? [];
  const agreed = agreedWords(unmaze.brief);
  const person = personOf(unmaze.brief, agreed);
  const open = access(unmaze.brief);
  const from = map.pages.flatMap((q) => q.links.filter((l) => !l.global && l.to === p.id && q.id !== p.id).map((l) => ({ q, l })));
  const inNav = map.pages.some((q) => q.links.some((l) => l.global && l.to === p.id));
  const caps = p.capabilities.map((id) => unmaze.brief?.capabilities.find((c) => c.id === id)).filter(Boolean);
  const nothing = p.id === 'index.html' ? 'This is the start.' : p.entry != null ? `People arrive here by ${esc(p.entry || 'link')}.` : 'Nothing leads here.';
  const bar = `<header class="unmaze-bar"><a href="${esc(site.overview(map.name))}">← Overview</a> <span>${esc(map.title)}</span>
<span id="unmaze-walk" hidden><strong></strong> <button type="button" data-end="done">I'm done</button> <button type="button" data-end="gave-up">I'm stuck</button> ${hint('this goal', 'Say "I\'m done" as soon as you think it has worked, even if the page looks the same: this is a sketch, so nothing really changes. Say "I\'m stuck" when you would give up.')}<span id="unmaze-situation"></span></span>
<span id="unmaze-as"></span>
${site.shared ? '' : `<form id="unmaze-note"><label for="unmaze-text">Note on this page</label> <input id="unmaze-text" autocomplete="off"> <button name="kind" value="note">Add note</button> <button name="kind" value="missing">I expected this here</button> ${hint('notes', 'Type first, then choose. "I expected this here" is for something you looked for on this page and did not find. "Add note" is for anything else.')}</form>`} <output></output></header>`;
  const sources = from.map(({ q, l }) => `<li>${pageLink(site, map, q, agreed, ' data-unmaze')}, by "${esc(l.label)}"${l.when ? ` (${esc(l.when)})` : ''}</li>`).join('');
  const foot = `<footer class="unmaze-foot">${p.unsure ? `<p><strong>Not confirmed:</strong> ${esc(p.unsure)}</p>` : ''}<h2>Comes from</h2>${from.length || inNav ? `<ul>${sources}${inNav ? '<li>The global nav</li>' : ''}</ul>` : `<p>${nothing}</p>`}`
    + `${caps.length ? `<h2>Capabilities</h2><ul>${caps.map((c) => `<li>${esc(c.id)} ${esc(c.text)}</li>`).join('')}</ul>` : ''}</footer>`;
  const { lang, title, html } = clean(source);
  return shell(site, title, bar + html + foot, { map: map.name, page: p.id, at: { overview: site.overview(map.name), pages: site.page(map.name, '') }, pages: Object.fromEntries(map.pages.map((q) => [q.id, people.filter((u) => open(q.users, u.id)).map((u) => u.id)])),
    icons: { title: drawIcon(wordOfPage(p, agreed), { beside: p.title, size: 22 }), links: p.links.map((l) => drawIcon(wordOfLink(l, map, agreed), { beside: l.label })) },
    words: agreed.filter((w) => w.meaning).map(({ word, meaning, of, pattern, icon }) => ({ word, pattern, icon: drawIcon({ word, pattern, icon }, { beside: word }), about: `${meaning}${of.length ? `${/[.!?]$/.test(meaning) ? '' : '.'} Belongs to: ${of.join(', ')}.` : ''}` })),
    people: Object.fromEntries(people.map((u) => [u.id, u.name])),
    named: Object.fromEntries(people.map((u) => [u.id, person(u.id)])),
    kinds: Object.fromEntries(people.map((u) => [u.id, people.filter((v) => open([v.id], u.id)).map((v) => v.id)])),
    hidden: Object.fromEntries(people.map((u) => [u.id, p.links.flatMap((l, i) => (open(l.users, u.id) ? [] : [i]))])),
  }, { lang });
}
