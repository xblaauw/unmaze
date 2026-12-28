// Draws the overview, and adds the unmaze header to a page. Deliberately plain.
import { access, goalsOf } from './analyse.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const url = (map, page) => `/m/${encodeURIComponent(map)}/${encodeURIComponent(page)}`;
const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

const clicks = (n) => `${n} ${n === 1 ? 'click' : 'clicks'}`;

const W = 172, H = 46, GAP_X = 96, GAP_Y = 22, PAD = 24, HEAD = 26;

// The least someone must know at this spot, out of the way until they ask.
let hints = 0;
const hint = (about, text) => {
  const id = `hint-${++hints}`;
  return `<span class="hint"><button type="button" aria-label="Explain: ${esc(about)}" aria-describedby="${id}">?</button><span role="tooltip" id="${id}">${esc(text)}</span></span>`;
};

function layout(map, a) {
  const columns = [];
  const lost = [];
  for (const p of map.pages) {
    const d = a.dist.get(p.id);
    if (d == null) lost.push(p); else (columns[d] ??= []).push(p);
  }
  if (lost.length) columns.push(lost);
  const row = new Map();
  columns.forEach((col, i) => {
    // Keep pages near the pages that lead to them, so lines cross less.
    const weight = (p) => {
      const parents = map.pages.filter((q) => row.has(q.id) && a.adj.get(q.id).includes(p.id));
      return parents.length ? parents.reduce((n, q) => n + row.get(q.id), 0) / parents.length : 0;
    };
    const w = new Map(col.map((p) => [p, i ? weight(p) : p.id === 'index.html' ? -1 : 0]));
    col.sort((p, q) => w.get(p) - w.get(q) || (p.area ?? '').localeCompare(q.area ?? '') || p.title.localeCompare(q.title));
    col.forEach((p, r) => row.set(p.id, r - (col.length - 1) / 2));
  });
  const tallest = Math.max(1, ...columns.map((c) => c.length));
  const pos = new Map();
  columns.forEach((col, i) => col.forEach((p) => pos.set(p.id, {
    x: PAD + i * (W + GAP_X), y: PAD + HEAD + (row.get(p.id) + (tallest - 1) / 2) * (H + GAP_Y), col: i,
  })));
  const heads = columns.map((col, i) => ({ x: PAD + i * (W + GAP_X), text: lost.length && col === lost ? 'Nothing leads here' : i ? `${clicks(i)} further` : 'People come in here' }));
  return { pos, heads, lost: new Set(lost.map((p) => p.id)), width: PAD * 2 + columns.length * (W + GAP_X), height: PAD * 2 + HEAD + tallest * (H + GAP_Y) - GAP_Y + 40 };
}

function diagram(map, a, sees) {
  const { pos, heads, lost, width, height } = layout(map, a);
  const global = new Set(map.pages.flatMap((p) => p.links.filter((l) => l.global).map((l) => l.to)));
  const problems = new Set(a.findings.filter((f) => f.level !== 'info').flatMap((f) => f.pages));
  const edges = new Map();
  for (const p of map.pages) {
    for (const l of p.links) {
      if (l.external || !pos.has(l.to) || l.to === p.id) continue;
      const key = `${p.id}>${l.to}`;
      if (!edges.has(key)) edges.set(key, { from: p.id, to: l.to, labels: [], users: new Set(), global: true });
      const e = edges.get(key);
      if (!l.global) e.global = false;
      for (const u of sees([p.users, l.users, map.pages.find((q) => q.id === l.to).users])) e.users.add(u);
      // A link to one item may name an example. The diagram shows kinds, so it takes the title of the page.
      const target = map.pages.find((q) => q.id === l.to);
      const label = target.item && l.kind === 'go' && !l.global ? target.title : l.label;
      const line = l.when ? `${label} (${l.when})` : label;
      if (!e.labels.includes(line)) e.labels.push(line);
    }
  }
  const lines = [...edges.values()].map((e) => {
    const s = pos.get(e.from), t = pos.get(e.to);
    let d, lx, ly;
    if (t.col > s.col) {
      const [x1, y1, x2, y2] = [s.x + W, s.y + H / 2, t.x - 4, t.y + H / 2];
      const bend = Math.max(40, (x2 - x1) / 2);
      d = `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
      [lx, ly] = [(x1 + x2) / 2, (y1 + y2) / 2];
    } else if (t.col === s.col) {
      const [x, y1, y2] = [s.x + W, s.y + H / 2 + 6, t.y + H / 2 - 6];
      const bend = 30 + Math.abs(y2 - y1) / 8;
      d = `M${x} ${y1}C${x + bend} ${y1} ${x + bend} ${y2} ${x + 4} ${y2}`;
      [lx, ly] = [x + bend, (y1 + y2) / 2];
    } else if (t.col === s.col - 1) {
      // One column back: stay in the gutter between the columns.
      const [x1, y1, x2, y2] = [s.x, s.y + H / 2 + 12, t.x + W + 4, t.y + H / 2 + 12];
      const bend = (x1 - x2) / 2;
      d = `M${x1} ${y1}C${x1 - bend} ${y1} ${x2 + bend} ${y2} ${x2} ${y2}`;
      [lx, ly] = [(x1 + x2) / 2, (y1 + y2) / 2 + 12];
    } else {
      const [x1, y1, x2, y2] = [s.x + W / 2, s.y + H, t.x + W / 2, t.y + H + 4];
      const drop = Math.max(y1, y2) + 34;
      d = `M${x1} ${y1}C${x1} ${drop} ${x2} ${drop} ${x2} ${y2}`;
      [lx, ly] = [(x1 + x2) / 2, drop - 8];
    }
    const cls = `edge${t.col <= s.col ? ' back' : ''}${e.global ? ' global' : ''}`;
    return `<g class="${cls}" data-from="${esc(e.from)}" data-to="${esc(e.to)}" data-for="${esc([...e.users].join(' '))}"><path d="${d}" marker-end="url(#tip)"/><text x="${lx}" y="${ly}" text-anchor="middle">${esc(e.labels.join(' / '))}</text></g>`;
  }).join('\n');
  const nodes = map.pages.map((p) => {
    const { x, y } = pos.get(p.id);
    const tags = [
      p.id === 'index.html' ? 'start' : p.entry != null ? `arrives by ${p.entry || 'link'}` : null,
      lost.has(p.id) ? 'nothing leads here' : null,
      global.has(p.id) ? 'in nav' : null,
      p.area,
    ].filter(Boolean).join(' · ');
    const cls = `node${problems.has(p.id) ? ' problem' : ''}${lost.has(p.id) ? ' lost' : ''}`;
    return `<a href="${esc(url(map.name, p.id))}" class="${cls}" data-page="${esc(p.id)}" data-for="${esc(sees([p.users]).join(' '))}"><title>${esc(p.title)}: ${esc(p.summary)}</title>`
      + `<rect x="${x}" y="${y}" width="${W}" height="${H}"/><text x="${x + 10}" y="${y + (tags ? 20 : 28)}">${esc(cut(p.title, 23))}</text>`
      + (tags ? `<text class="tag" x="${x + 10}" y="${y + 36}">${esc(cut(tags, 29))}</text>` : '')
      + `<text class="step" x="${x + W - 6}" y="${y - 5}" text-anchor="end"></text></a>`;
  }).join('\n');
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="group" aria-label="Flow map of ${esc(map.title)}">
<defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8z"/></marker></defs>
${heads.map((h) => `<text class="head" x="${h.x}" y="${PAD + 4}">${h.text}</text>`).join('')}
${lines}
${nodes}</svg>`;
}

const shell = (title, body, state) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><link rel="stylesheet" href="/_unmaze/unmaze.css"></head><body class="unmaze-overview">${body}<script>window.UNMAZE=${json(state)}</script><script src="/_unmaze/unmaze.js"></script></body></html>`;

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

function journeyItem(j, brief, name, shared) {
  const goal = brief?.goals.find((g) => g.id === j.goal);
  const user = j.users.map((id) => brief?.users.find((u) => u.id === id)?.name ?? id).join(', ');
  const others = j.others.slice(0, 5).map((r) => `<li><button type="button" class="plain" data-path="${esc(r.join('|'))}">${esc(r.map(name).join(' → '))}</button></li>`).join('');
  return `<li><p><strong>${esc(goal?.text ?? j.title)}</strong>${user ? ` (${esc(user)})` : ''}${shared ? `: ${esc(j.title)}` : ''}</p>
${goal?.start ? `<p>${esc(goal.start)}</p>` : ''}
<p><button type="button" data-walk="${j.index}"${j.ok ? '' : ' disabled'}>Walk it</button>
<button type="button" data-path="${esc(j.steps.join('|'))}" aria-pressed="false">Show intended path</button> ${j.ok ? clicks(j.clicks) : 'broken, see findings'}</p>
${j.otherCount ? `<details><summary>${j.otherCount}${j.capped ? '+' : ''} other ${j.otherCount === 1 ? 'way' : 'ways'} to get there</summary><p>Not wrong, only not what was intended. Look for one you would rather take.</p><ul>${others}</ul>${j.otherCount > 5 ? '<p>The five shortest are shown.</p>' : ''}</details>` : ''}</li>`;
}

function usersTable(a, brief) {
  return `<table><thead><tr><th scope="col">User</th><th scope="col">Can get to</th><th scope="col">Choices per page</th><th scope="col">Global nav</th><th scope="col">Goals</th></tr></thead><tbody>${a.users.map((u) => {
    const goals = brief.goals.filter((g) => g.users.includes(u.id));
    return `<tr><td>${esc(u.name)}</td><td>${u.pages} pages</td><td>${u.choices}</td><td>${esc(u.nav.join(', ')) || 'none'}</td><td>${goals.map((g) => esc(`${g.id} ${g.text}`)).join('<br>') || 'none of their own'}</td></tr>`;
  }).join('')}</tbody></table>`;
}

function coverageTable(map, brief) {
  const none = '<strong>none</strong>';
  return `<table><thead><tr><th scope="col">Requirement</th><th scope="col">Capabilities</th><th scope="col">Pages in this map</th></tr></thead><tbody>${brief.requirements.map((r) => {
    const caps = brief.capabilities.filter((c) => c.for.includes(r.id));
    const pages = map.pages.filter((p) => p.capabilities.some((c) => caps.some((x) => x.id === c)));
    return `<tr><td>${esc(r.id)} ${esc(r.text)}</td><td>${caps.map((c) => `${esc(c.id)} ${esc(c.text)}`).join('<br>') || none}</td><td>${pages.map((p) => `<a href="${esc(url(map.name, p.id))}">${esc(p.title)}</a>`).join(', ') || none}</td></tr>`;
  }).join('')}</tbody></table>`;
}

const fold = (title, body) => `<details class="fold"><summary>${title}</summary>${body}</details>`;

export function overview(unmaze, results, current) {
  const { brief } = unmaze;
  if (!unmaze.maps.length) return shell('Unmaze', `<main><h1>${esc(brief?.name ?? 'Unmaze')}</h1><p>There are no maps yet.</p></main>`, {});
  const map = unmaze.maps.find((m) => m.name === current) ?? unmaze.maps.find((m) => m.name === brief?.accepted) ?? unmaze.maps[0];
  const a = results.get(map.name);
  const name = (id) => map.pages.find((p) => p.id === id)?.title ?? id;
  const several = unmaze.maps.length > 1;
  const isPart = goalsOf(map, brief).length < (brief?.goals.length ?? 0);
  const people = brief?.users ?? [];
  const open = access(brief);
  const sees = (lists) => people.filter((u) => lists.every((l) => open(l, u.id))).map((u) => u.id);
  const hasNav = map.pages.some((p) => p.links.some((l) => l.global));
  const orphans = brief?.capabilities.filter((c) => !c.for.length) ?? [];
  const level = { error: 'Error', warn: 'Warning', info: 'Note' };
  const findings = [...results.get('').findings, ...a.findings];

  const body = `<header class="unmaze-bar"><strong>${esc(brief?.name ?? 'Unmaze')}</strong>
${several ? '<span>Alternatives for the same app:</span> ' : ''}<nav aria-label="Alternatives">${unmaze.maps.map((m) => `<a href="/?map=${encodeURIComponent(m.name)}"${m === map ? ' aria-current="page"' : ''}>${esc(m.title)}${brief?.accepted === m.name ? ' (approved)' : ''}</a>`).join(' ')}</nav></header>
<main>
<p id="unmaze-pending" hidden>You were trying: <strong></strong>. Did you get there? <button type="button" data-end="done">Yes</button> <button type="button" data-end="gave-up">No, I got stuck</button> <button type="button" data-end="looked">I was only looking</button></p>
<p class="purpose">${esc(brief?.purpose)}</p>
<h1>${esc(map.title)}</h1><p>${esc(map.idea)}</p>
<p>Click a page to open it. Hover to see where it leads. ${hint('the diagram', 'Each column is one click further from the nearest place where people come in. It does not show the order in which things happen, and there is no right number of columns. A solid line goes further in, a dashed line goes back or sideways. A thick border means the check has a warning about that page: see Findings.')}${hasNav ? ' <label><input type="checkbox" id="show-global"> Draw global nav links</label>' : ''}${people.length > 1 ? ` <label>See it as <select id="as"><option value="">Everyone</option>${people.map((u) => `<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('')}</select></label> ${hint('choosing a person', 'Fades the pages and links this person cannot use, and hides text that is not for them.')}` : ''}</p>
<div class="map">${diagram(map, a, sees)}</div>
<section><h2>Goals</h2><p>Walk a goal to try it without seeing the intended path. ${hint('walking a goal', 'You play the person named, in the situation described. Click as they would, and say "I\'m done" as soon as you think it has worked. These are sketches: nothing is really sent or saved. Getting lost is useful, because it shows what to fix.')}</p>
<ul class="goals">${a.journeys.map((j) => journeyItem(j, brief, name, a.journeys.filter((x) => x.goal === j.goal).length > 1)).join('') || '<li>No journeys yet.</li>'}</ul></section>
<section><h2>Details</h2><p>For checking. You do not need these to judge the flow.</p>
${several ? fold('Alternatives compared', `<div class="scroll">${compareTable(unmaze, results)}</div>`) : ''}
${people.length ? fold('Users', `<div class="scroll">${usersTable(a, brief)}</div>`) : ''}
${brief ? fold('Requirements', `<div class="scroll">${coverageTable(map, brief)}</div>${orphans.length ? `<p>Serving no requirement: ${orphans.map((c) => `${esc(c.id)} ${esc(c.text)}`).join(', ')}.</p>` : ''}`) : ''}
${findings.length ? fold(`Findings (${findings.length})`, `<ul class="findings">${findings.map((f) => `<li><strong>${level[f.level]}</strong> ${esc(f.message)}</li>`).join('')}</ul>`) : ''}
${brief?.questions.length ? fold(`Open questions (${brief.questions.length})`, `<ul>${brief.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>`) : ''}</section>
<section><h2>When you are done</h2>
<label for="closing">Anything to add?</label><textarea id="closing" rows="3"></textarea>
${several ? `<p><label><input type="checkbox" id="prefer"> I prefer this map, ${esc(map.title)}</label></p>` : ''}
<p><button type="button" id="hand-back">Hand back for changes</button> <button type="button" id="approve">${isPart ? 'This part is right, go on' : `Approve ${esc(map.title)}`}</button> ${hint('the two buttons', `Hand back: your agent reads your notes and proposes changes, then you walk again. ${isPart ? 'This part is right: your agent goes on to the next part.' : 'Approve: this becomes the structure to build.'} Nothing is built the moment you press it.`)}</p>${isPart ? `<p>This map covers ${goalsOf(map, brief).length} of the ${brief.goals.length} goals. The others come after it.</p>` : ''}</section>
</main>`;
  return shell(`${map.title} · Unmaze`, body, {
    map: map.name,
    page: null,
    journeys: map.journeys.map((j) => ({ goal: j.goal, title: [brief?.goals.find((g) => g.id === j.goal)?.text, map.journeys.filter((x) => x.goal === j.goal).length > 1 && j.title].filter(Boolean).join(': ') || j.title, situation: brief?.goals.find((g) => g.id === j.goal)?.start, start: j.steps[0], users: a.journeys[j.index].users })),
  });
}

/** The page file stays untouched on disk: the header and "comes from" list exist only while serving. */
export function page(unmaze, map, p, source) {
  const people = unmaze.brief?.users ?? [];
  const open = access(unmaze.brief);
  const from = map.pages.flatMap((q) => q.links.filter((l) => !l.global && l.to === p.id && q.id !== p.id).map((l) => ({ q, l })));
  const inNav = map.pages.some((q) => q.links.some((l) => l.global && l.to === p.id));
  const caps = p.capabilities.map((id) => unmaze.brief?.capabilities.find((c) => c.id === id)).filter(Boolean);
  const nothing = p.id === 'index.html' ? 'This is the start.' : p.entry != null ? `People arrive here by ${esc(p.entry || 'link')}.` : 'Nothing leads here.';
  const bar = `<header class="unmaze-bar"><a href="/?map=${encodeURIComponent(map.name)}">← Overview</a> <span>${esc(map.title)}</span>
<span id="unmaze-walk" hidden><strong></strong> <button type="button" data-end="done">I'm done</button> <button type="button" data-end="gave-up">I'm stuck</button> ${hint('this goal', 'Say "I\'m done" as soon as you think it has worked, even if the page looks the same: this is a sketch, so nothing really changes. Say "I\'m stuck" when you would give up.')}<span id="unmaze-situation"></span></span>
<span id="unmaze-as"></span>
<form id="unmaze-note"><label for="unmaze-text">Note on this page</label> <input id="unmaze-text" autocomplete="off"> <button name="kind" value="note">Add note</button> <button name="kind" value="missing">I expected this here</button> ${hint('notes', 'Type first, then choose. "I expected this here" is for something you looked for on this page and did not find. "Add note" is for anything else.')} <output></output></form></header>`;
  const sources = from.map(({ q, l }) => `<li><a href="${esc(url(map.name, q.id))}" data-unmaze>${esc(q.title)}</a>, by "${esc(l.label)}"${l.when ? ` (${esc(l.when)})` : ''}</li>`).join('');
  const foot = `<footer class="unmaze-foot">${p.unsure ? `<p><strong>Not confirmed:</strong> ${esc(p.unsure)}</p>` : ''}<h2>Comes from</h2>${from.length || inNav ? `<ul>${sources}${inNav ? '<li>The global nav</li>' : ''}</ul>` : `<p>${nothing}</p>`}`
    + `${caps.length ? `<h2>Capabilities</h2><ul>${caps.map((c) => `<li>${esc(c.id)} ${esc(c.text)}</li>`).join('')}</ul>` : ''}</footer>`;
  const head = '<link rel="stylesheet" href="/_unmaze/unmaze.css">';
  const script = `<script>window.UNMAZE=${json({ map: map.name, page: p.id, pages: Object.fromEntries(map.pages.map((q) => [q.id, people.filter((u) => open(q.users, u.id)).map((u) => u.id)])),
    people: Object.fromEntries(people.map((u) => [u.id, u.name])),
    kinds: Object.fromEntries(people.map((u) => [u.id, people.filter((v) => open([v.id], u.id)).map((v) => v.id)])),
    hidden: Object.fromEntries(people.map((u) => [u.id, p.links.flatMap((l, i) => (open(l.users, u.id) ? [] : [i]))])),
  })}</script><script src="/_unmaze/unmaze.js"></script>`;
  // Function replacements: page text may contain "$&" and the like.
  let html = /<\/head\s*>/i.test(source) ? source.replace(/<\/head\s*>/i, (m) => head + m) : source;
  html = /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (m) => m + bar) : html + bar;
  if (!html.includes(head)) html = html.replace(bar, () => head + bar);
  return /<\/body\s*>/i.test(html) ? html.replace(/<\/body\s*>/i, (m) => foot + script + m) : html + foot + script;
}
