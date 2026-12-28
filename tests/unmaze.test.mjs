// Runs the tool the way an agent does, on a small invented tool library.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const skill = fileURLToPath(new URL('../skills/unmaze/', import.meta.url));
const tool = join(skill, 'scripts/unmaze.mjs');
const run = (dir, ...args) => spawnSync(process.execPath, [tool, ...args, '--dir', dir], { encoding: 'utf8' });
const fresh = () => join(mkdtempSync(join(tmpdir(), 'unmaze-')), 'unmaze');

const page = (title, body, head = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${head}</head><body>
<nav class="global"><a href="index.html">Home</a><a href="loans.html">Loans</a></nav><h1>${title}</h1>${body}</body></html>`;

function library() {
  const dir = fresh();
  assert.equal(run(dir, 'init').status, 0);
  writeFileSync(join(dir, 'idea.md'), 'Tools go missing.');
  writeFileSync(join(dir, 'brief.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Brief</title>
<meta name="unmaze:settled" content="why people things life jobs brief"></head><body><h1>Tool library</h1><p id="purpose">Tools stop going missing.</p>
<p id="system">Material Design.</p>
<dl id="users"><dt id="volunteer">Volunteer</dt><dd>Every Saturday.</dd></dl>
<dl id="words"><dt id="loan">Loan</dt><dd>One person borrowing one tool.</dd></dl>
<ol data-life="loan"><li id="returned" data-by="volunteer">Returned</li></ol>
<ul id="requirements"><li id="R1">Know where every tool is</li></ul>
<ul id="capabilities"><li id="C1" data-for="R1">Take a tool back</li></ul>
<ul id="goals"><li id="G1" data-users="volunteer" data-for="R1" data-start="Somebody stands in front of you with a drill." data-done="returned" data-needs="who">Take back what was borrowed</li></ul>
</body></html>`);
  const map = join(dir, 'maps', 'desk');
  mkdirSync(map, { recursive: true });
  writeFileSync(join(map, 'index.html'), page('Home', '<p>Loans that are out today.</p><ul><li><a href="loan.html">Open loan that is due today</a></li></ul>'));
  writeFileSync(join(map, 'loans.html'), page('Loans', '<p>Every loan.</p><ul><li><a href="loan.html">Open loan that is due today</a></li></ul>', '<meta name="unmaze:collection" content="loan">'));
  writeFileSync(join(map, 'loan.html'), page('Loan', '<p>One loan.</p><ul class="contains"><li data-shows="who">Who has it</li></ul><ul><li><a href="loan-back.html" data-kind="action" data-does="returned">Take back loan</a></li></ul>', '<meta name="unmaze:item" content="loan"><meta name="unmaze:capabilities" content="C1">'));
  writeFileSync(join(map, 'loan-back.html'), page('Loan returned', '<p>The loan is over. Nothing is left to do.</p><p data-confirms="returned">Message after taking back: the tool is on the shelf again.</p>'));
  writeFileSync(join(map, '_journeys.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Journeys</title><meta name="unmaze:goals" content="G1"></head><body><h1>Desk</h1><p>Bets on the counter.</p>
<section data-goal="G1"><h2>Take back</h2><ol><li><a href="index.html">Home</a></li><li><a href="loan.html">Loan</a></li><li><a href="loan-back.html">Loan returned</a></li></ol></section></body></html>`);
  return { dir, map };
}

test('SKILL.md follows the Agent Skills format', () => {
  const [, head] = readFileSync(join(skill, 'SKILL.md'), 'utf8').match(/^---\n([\s\S]*?)\n---\n/);
  const fields = Object.fromEntries([...head.matchAll(/^([a-z-]+):[ ]?(.*)$/gm)].map((m) => [m[1], m[2].replace(/^"|"$/g, '')]));
  const allowed = ['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools'];
  assert.deepEqual(Object.keys(fields).filter((f) => !allowed.includes(f)), []);
  assert.equal(fields.name, 'unmaze');
  assert.ok(fields.description.length > 0 && fields.description.length <= 1024);
  assert.ok(fields.compatibility.length <= 500);
});

test('every link between the files of the skill leads somewhere', () => {
  const files = readdirSync(skill, { recursive: true }).map(String).filter((f) => f.endsWith('.md'));
  for (const file of ['SKILL.md', ...files]) {
    for (const [, to] of readFileSync(join(skill, file), 'utf8').matchAll(/\]\(([^)#]+\.md)\)/g)) {
      assert.ok(existsSync(join(skill, dirname(file), to)), `${file} links to ${to}`);
    }
  }
});

test('it starts from nothing and names the first step', () => {
  const dir = fresh();
  assert.match(run(dir, 'next').stdout, /^Step 1:/);
  assert.equal(run(dir, 'init').status, 0);
  assert.notEqual(run(dir, 'init').status, 0, 'a second init must not overwrite the brief');
});

test('a sound map passes, and a broken link does not', () => {
  const { dir, map } = library();
  const good = run(dir, 'check');
  assert.equal(good.status, 0, good.stdout + good.stderr);
  for (const command of [['gaps', 'desk'], ['graph', 'desk'], ['improve', 'desk']]) assert.equal(run(dir, ...command).status, 0, command[0]);
  writeFileSync(join(map, 'loan.html'), page('Loan', '<p>One loan.</p><a href="gone.html">Take back loan</a>'));
  const bad = run(dir, 'check');
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /ERROR/);
});

test('a first map that leaves out part of the brief is told so, a deliberate part is not', () => {
  const { dir, map } = library();
  assert.doesNotMatch(run(dir, 'check').stdout, /no page of this map/);
  const brief = join(dir, 'brief.html');
  writeFileSync(brief, readFileSync(brief, 'utf8')
    .replace('</dl>\n<dl id="words">', '<dt id="coordinator">Coordinator</dt><dd>Weekly.</dd></dl>\n<dl id="words"><dt id="tool">Tool</dt><dd>Something to borrow.</dd>')
    .replace('<ul id="goals">', '<ul id="goals"><li id="G2" data-users="coordinator" data-for="R1">See what is missing</li>'));
  assert.doesNotMatch(run(dir, 'check').stdout, /no page of this map|"See what is missing" has no journey/);
  const journeys = join(map, '_journeys.html');
  writeFileSync(journeys, readFileSync(journeys, 'utf8').replace('<meta name="unmaze:goals" content="G1">', ''));
  const whole = run(dir, 'check').stdout;
  assert.match(whole, /no page of this map shows or lists: Tool/);
  assert.match(whole, /"See what is missing" has no journey/);
});

const edit = (file, ...pairs) => writeFileSync(file, pairs.reduce((s, [from, to]) => { assert.ok(s.includes(from), from); return s.replace(from, to); }, readFileSync(file, 'utf8')));

test('titles, links and buttons that leave out the agreed word are named', () => {
  const { dir, map } = library();
  assert.doesNotMatch(run(dir, 'check').stdout, /WARN/, 'a map in the agreed words gives no warning');
  edit(join(map, 'index.html'), ['Open loan that is due today', 'Red drill, Kim']);
  edit(join(map, 'loan.html'), ['<h1>Loan', '<h1>Details'], ['Take back loan', 'Take back']);
  const out = run(dir, 'check').stdout;
  assert.match(out, /Links to Details do not say "Loan": "Red drill, Kim" on Home/);
  assert.match(out, /Details is the page of a Loan, but its title/);
  assert.match(out, /"Take back" on Details: say on the button/);
});

test('the agreed words are hard: in the text, on every button, and not as part of another word', () => {
  const { dir, map } = library();
  edit(join(dir, 'brief.html'), ['<dt id="loan">', '<dt id="loan" data-not="rental" data-of="volunteer tol">']);
  edit(join(map, 'loans.html'), ['Every loan.', 'Every loan. One rental a day.']);
  edit(join(map, 'loan.html'), ['<h1>Loan', '<h1>Loaner'], ['Who has it', 'Who has loan 2041']);
  edit(join(map, 'loan-back.html'), ['</body>', '<a href="index.html" data-kind="action">Close</a></body>']);
  const out = run(dir, 'check').stdout;
  assert.match(out, /Loan belongs to "tol", which is not the id/);
  assert.doesNotMatch(out, /belongs to "volunteer"/);
  assert.match(out, /Loans says "rental", but the agreed word is "Loan"/);
  assert.match(out, /Loaner is the page of a Loan, but its title/);
  assert.match(out, /Loaner gives an example, "loan 2041"/);
  assert.match(out, /"Close" on Loan returned: say on the button/);
  assert.match(out, /info {2}No journey passes through Loans\. For each/);
});

test('every rule of the check has a group', async () => {
  const { GROUPS, RULES, withGroup } = await import('../skills/unmaze/scripts/lib/findings.mjs');
  const source = ['analyse', 'goals'].map((f) => readFileSync(join(skill, `scripts/lib/${f}.mjs`), 'utf8')).join('\n');
  const used = new Set([...source.matchAll(/'(?:error|warn|info)', (?:rule: )?'([a-z-]+)',/g)].map((m) => m[1]));
  assert.ok(used.size > 50);
  assert.deepEqual([...used].sort(), Object.keys(RULES).sort());
  for (const rule of used) for (const level of ['error', 'warn', 'info']) assert.ok(withGroup({ rule, level }).group in GROUPS, rule);
  assert.equal(withGroup({ rule: 'shortcut', level: 'info', much: true }).group, 'decide');
  assert.equal(withGroup({ rule: 'shortcut', level: 'info', much: false }).group, 'know');
});

test('the check and the overview show what to fix, what to decide and what is good to know', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { overview } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { dir, map } = library();
  edit(join(dir, 'brief.html'), ['</ul>\n<ul id="goals">', '<li id="C2" data-for="R1">Count the tools</li></ul>\n<ul id="goals">']);
  edit(join(map, '_journeys.html'), ['<meta name="unmaze:goals" content="G1">', '']);
  edit(join(map, 'loan.html'), ['Take back loan', 'Take back'], ['</body>', '<a href="index.html" data-kind="action">Close</a></body>']);
  edit(join(map, 'loan-back.html'), ['</body>', '<a href="index.html" data-kind="action">Finish</a></body>']);
  const { status, stdout } = run(dir, 'check');
  assert.equal(status, 0, 'warnings and questions do not fail');
  const desk = stdout.split('\ndesk: ')[1];
  assert.match(desk, /To fix \(1\)\n {4}WARN {2}Say on the button what it is done to, in an agreed word \(2 places\)\n +"Finish" on Loan returned\n +"Take back", "Close" on Loan\n {2}To decide \(\d+\)\n[\s\S]*C2 "Count the tools" is not on any page[\s\S]*Good to know \(\d+\)/);
  const found = JSON.parse(run(dir, 'check', '--json').stdout).maps.desk.findings;
  assert.ok(found.every((f) => f.level && f.rule && f.message && ['fix', 'decide', 'know'].includes(f.group)));

  const unmaze = readUnmaze(dir);
  const html = overview(unmaze, analyseAll(unmaze));
  assert.match(html, /<summary>To fix \(1\) · To decide \(\d+\)<\/summary><h3>To fix<\/h3>[\s\S]*<h3>To decide<\/h3>[\s\S]*<details class="fold"><summary>Good to know<\/summary>/);
  const thick = new Set([...html.matchAll(/class="node problem[^"]*" data-page="([^"]+)"|class="node problem[^>]*data-page="([^"]+)"/g)].map((m) => m[1] ?? m[2]));
  assert.deepEqual([...thick].sort(), ['loan-back.html', 'loan.html'], 'only a page with something to fix has a thick border');
});

test('one list seen from a related thing is not a second door', () => {
  const { dir, map } = library();
  edit(join(map, 'loan.html'), ['<ul><li><a', '<ul><li><a href="loans.html">Loans of this member</a></li><li><a']);
  edit(join(map, 'index.html'), ['<ul>', '<ul><li><a href="loan.html">Open loan that is overdue</a></li><li><a href="loans.html">Loans that are overdue</a></li>']);
  assert.doesNotMatch(run(dir, 'check').stdout, /lead to the same page/, 'nor is a part of a list, said in so many words');
  edit(join(map, 'index.html'), ['<ul>', '<ul><li><a href="loans.html">Everything that is out</a></li>']);
  assert.match(run(dir, 'check').stdout, /On Home, .*"Everything that is out" lead to the same page/);
});

test('a word that is wrong by itself is right inside a longer agreed word', () => {
  const { dir, map } = library();
  edit(join(dir, 'brief.html'), ['<dt id="loan">Loan</dt>', '<dt data-not="desk">Counter</dt><dd>Where tools are handed out.</dd><dt>Desk volunteer</dt><dd>Who stands there.</dd><dt id="loan">Loan</dt>']);
  edit(join(map, 'index.html'), ['</ul>', '<li><a href="loans.html">Loans of a desk volunteer</a></li></ul>']);
  assert.doesNotMatch(run(dir, 'check').stdout, /the agreed word is/);
  edit(join(map, 'index.html'), ['Loans of a desk volunteer', 'Loans at the desk']);
  assert.match(run(dir, 'check').stdout, /"Loans at the desk", but the agreed word is "Counter"/);
});

test('small words of another language do not give a goal away, telling ones do', () => {
  const { dir, map } = library();
  edit(join(dir, 'brief.html'), ['Somebody stands in front of you with a drill.', 'Er staat iemand voor je op de loan van een ander.']);
  edit(join(map, 'index.html'), ['Open loan that is due today', 'Loan van de ander']);
  edit(join(map, 'loans.html'), ['Open loan that is due today', 'De loan op je naam']);
  const out = run(dir, 'check').stdout;
  assert.match(out, /The situation of G1 uses the text of a link: "Loan van de ander"/);
  assert.doesNotMatch(out, /The situation[^\n]*op je naam/);
});

test('words are recognised for one and for several', async () => {
  const { agreedWords, wordsIn } = await import('../skills/unmaze/scripts/lib/words.mjs');
  const brief = { users: [{ id: 'person', name: 'Person', about: '' }], words: ['Order', 'Order line', 'Company', 'Taak', 'Hamer', 'Bak', 'Tool box'].map((word) => ({ id: word, word, meaning: '', of: [], not: [], many: word === 'Company' ? ['Firmen'] : [] })) };
  const found = (text) => wordsIn(text, agreedWords(brief)).map((w) => w.word);
  assert.deepEqual(found('Order lines of companies'), ['Order line', 'Company']);
  assert.deepEqual(found('taken met hamers in bakken en tool-boxes, firmen'), ['Taak', 'Hamer', 'Bak', 'Tool box', 'Company']);
  assert.deepEqual(found('A border, reordered by personnel'), []);
  assert.deepEqual(found('Persons'), ['Person']);
});

test('a page whose text has none of the agreed words is named, whatever its title and links say', () => {
  const { dir, map } = library();
  edit(join(map, 'loan-back.html'), ['The loan is over.', 'It is over.']);
  assert.match(run(dir, 'check').stdout, /WARN {2}The text of Loan returned has none of the agreed words/);
  edit(join(dir, 'brief.html'), ['<dt id="loan">', '<dt id="loan" data-many="lent">']);
  edit(join(map, 'loan-back.html'), ['It is over.', 'Nothing is lent.']);
  assert.doesNotMatch(run(dir, 'check').stdout, /none of the agreed words/, 'the brief can name an irregular form');
});

test('icons are found by English words, and checked in the brief', async () => {
  const dir = fresh();
  const found = run(dir, 'icons', 'invoice', 'hand tool', 'xyzzy').stdout.trim().split('\n');
  assert.match(found[0], /^invoice: .*file-invoice/);
  assert.match(found[1], /^hand tool: \w/);
  assert.match(found[2], /^xyzzy: nothing/);
  assert.notEqual(run(dir, 'icons').status, 0);

  const lib = library();
  const brief = join(lib.dir, 'brief.html');
  assert.match(run(lib.dir, 'check').stdout, /info {2}No icon yet for: Volunteer, Loan/);
  edit(brief, ['<dt id="loan"', '<dt id="loan" data-icon="arrows-exchange"'], ['<dt id="volunteer"', '<dt id="volunteer" data-icon="arrows-exchange"']);
  assert.match(run(lib.dir, 'check').stdout, /WARN {2}Volunteer and Loan have the same icon/);
  edit(brief, ['id="volunteer" data-icon="arrows-exchange"', 'id="volunteer" data-icon="users-man"']);
  const wrong = run(lib.dir, 'check');
  assert.equal(wrong.status, 1);
  assert.match(wrong.stdout, /ERROR The icon "users-man" of Volunteer is not in the set\. Close to it: .*users/);
});

test('an icon says its word only where the word is not beside it', async () => {
  const { drawIcon, wordOfLink, wordOfPage } = await import('../skills/unmaze/scripts/lib/icons.mjs');
  const { agreedWords } = await import('../skills/unmaze/scripts/lib/words.mjs');
  const word = (id, name, icon) => ({ id, word: name, meaning: '', of: [], not: [], many: [], icon });
  const agreed = agreedWords({ users: [{ id: 'member', name: 'Member', about: '', icon: 'user' }], words: [word('loan', 'Loan', 'arrows-exchange'), word('tool', 'Tool', null)] });
  const loan = agreed.find((w) => w.id === 'loan');
  const page = (id, title, item = null, collections = []) => ({ id, title, item, collections });
  const map = { pages: [page('index.html', 'Home', null, ['loan']), page('loan.html', 'Details', 'loan'), page('member-new.html', 'Add member')] };
  assert.deepEqual(map.pages.map((p) => wordOfPage(p, agreed)?.word), [undefined, 'Loan', 'Member']);
  assert.equal(wordOfLink({ kind: 'go', to: 'loan.html', label: 'What is out' }, map, agreed), loan);
  assert.equal(wordOfLink({ kind: 'back', to: 'loan.html', label: 'Cancel' }, map, agreed), null);
  assert.match(drawIcon(loan, { beside: 'Open loans' }), /^<svg [^>]*stroke="currentColor"[^>]*aria-hidden="true"><path d="M/);
  assert.match(drawIcon(loan, { beside: 'What is out' }), /^<span role="img" aria-label="Loan" title="Loan"><svg/);
  assert.match(drawIcon(loan, { x: 4, y: 8 }), /^<svg [^>]*x="4" y="8"[^>]*role="img" aria-label="Loan"><title>Loan<\/title>/);
  assert.equal(drawIcon(agreed.find((w) => w.id === 'tool')), '', 'a word without an icon draws nothing');
});

test('a graph is the same every time, and no block covers another', async () => {
  const { force, route, through } = await import('../skills/unmaze/scripts/lib/layout.mjs');
  const draw = () => {
    const nodes = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, w: 160, h: 44, group: `g${i % 7}` }));
    force(nodes, Array.from({ length: 110 }, (_, i) => ({ from: `p${(i * 7) % 40}`, to: `p${(i * 13 + (i * i) % 11) % 40}` })), { gapX: 34, gapY: 38 });
    return nodes;
  };
  const nodes = draw();
  assert.deepEqual(draw(), nodes);
  nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= 160 || Math.abs(a.y - b.y) >= 44, `${a.id} covers ${b.id}`)));
  const [a, b, wall] = [{ x: 0, y: 0, w: 40, h: 20 }, { x: 300, y: 0, w: 40, h: 20 }, { x: 150, y: 0, w: 40, h: 40 }];
  assert.ok(through(a, b, wall));
  assert.match(route(a, b, [a, b, wall]).path, /C/, 'a line bends around a block in its way');
  assert.match(route(a, b, [a, b]).path, /^M20 0L280 0$/, 'and otherwise goes straight from edge to edge');
});

test('all views show the same map, with icons only when the brief has them', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseBrief, analyseMap } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { overview } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { kindOf } = await import('../skills/unmaze/scripts/lib/views.mjs');
  const { dir, map } = library();
  const read = () => {
    const u = readUnmaze(dir);
    return { u, html: overview(u, new Map([['', { findings: analyseBrief(u.brief) }], ...u.maps.map((m) => [m.name, analyseMap(m, u.brief)])])) };
  };
  const view = (html, id) => html.split(`id="view-${id}"`)[1].split('role="tabpanel"')[0];
  const plain = read();
  assert.deepEqual([...plain.html.matchAll(/role="tab" id="tab-(\w+)"/g)].map((m) => m[1]), ['clicks', 'network', 'groups', 'focus', 'goals', 'words']);
  assert.doesNotMatch(plain.html, /id="icons-only"|<svg class="small"/);
  for (const id of ['clicks', 'network', 'groups']) for (const p of plain.u.maps[0].pages) assert.ok(view(plain.html, id).includes(`data-page="${p.id}"`), `${p.id} in ${id}`);
  for (const name of ['Smaller', 'Larger']) assert.match(plain.html, new RegExp(`<button type="button" data-zoom="-?1" aria-label="${name}">`));
  for (const id of ['clicks', 'network', 'groups', 'words']) {
    const [, width, height, box] = view(plain.html, id).match(/<div class="map"><svg class="full"[^>]* width="(\d+)" height="(\d+)" viewBox="\S+ \S+ (\d+ \d+)"/) ?? [];
    assert.equal(box, `${width} ${height}`, `${id} can be scaled to the width of the window`);
  }
  assert.match(view(plain.html, 'goals').split('no goal passes')[1], /data-page="loans\.html"/);
  assert.match(view(plain.html, 'words'), /Returned<\/text>/);
  assert.deepEqual(plain.u.maps[0].pages.map((p) => kindOf(p, plain.u.maps[0], plain.u.brief)), [null, null, 'one', 'list']);

  edit(join(dir, 'brief.html'), ['<dt id="loan"', '<dt id="tool">Tool</dt><dd>Something to borrow.</dd><dt id="loan" data-icon="arrows-exchange" data-of="tool volunteer" data-of-as="takes out"']);
  edit(join(map, 'index.html'), ['</ul>', '<li><a href="loan-new.html">Add loan</a></li></ul>']);
  writeFileSync(join(map, 'loan-new.html'), page('Add loan', '<p>A new loan.</p><a href="loan.html" data-kind="action">Save loan</a><a href="index.html" data-kind="back">Cancel</a>'));
  const drawn = read();
  assert.match(drawn.html, /id="icons-only"/);
  assert.match(view(drawn.html, 'network'), /<svg class="small"[\s\S]*data-tip="Add loan \(adds one\)"/);
  assert.match(view(drawn.html, 'words'), />takes out<\/text>/);
  assert.match(view(drawn.html, 'words'), /data-word="loan" data-of="volunteer"/, 'a thing can belong to a person');
  // The menu leads from Loans to Home, and nothing else does.
  const line = (global) => view(drawn.html, 'network').match(new RegExp(`<g class="edge${global}" data-from="(?:index|loan)\\.html" data-to="(?:index|loan)\\.html".*?</g>`))[0];
  assert.doesNotMatch(line(''), /marker-start/, 'a line has no arrowhead for the menu');
  assert.match(line(' global'), /marker-/, 'the menu has a line of its own');
  writeFileSync(join(map, 'loan-add.html'), readFileSync(join(map, 'loan-new.html'), 'utf8').replaceAll('Add loan', 'Start loan'));
  edit(join(map, 'loans.html'), ['name="unmaze:collection"', 'name="unmaze:item" content="tool"><meta name="unmaze:collection"']);
  const alike = read().html;
  for (const title of ['Add loan', 'Start loan']) assert.match(view(alike, 'network').split('class="small"')[1], new RegExp(`<text class="tag"[^>]*>${title}</text>`), 'tiles that look the same keep a name');
  const marks = (word) => view(alike, 'words').split(`<g class="box" data-word="${word}"`)[1].match(/data-page="loans\.html".*?<path d="([^"]+)"/)[1];
  assert.notEqual(marks('loan'), marks('tool'), 'one page can list one thing and show another');
  writeFileSync(join(dir, 'brief.html'), '<h1>Bare</h1>');
  assert.doesNotMatch(read().html, /id="tab-words"|NaN|undefined/, 'a brief with nothing in it yet still draws');
});

test('a shared zip can be looked at without a server, and opened to go on with', async () => {
  const { readZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { dir, map } = library();
  const project = dirname(dir), zip = join(project, 'unmaze-tool-library.zip');
  writeFileSync(join(dir, 'log.md'), 'We said: loan.');
  cpSync(map, join(dir, 'maps', 'second one'), { recursive: true });
  assert.equal(run(dir, 'quiz', 'desk').status, 0);
  mkdirSync(join(dir, 'feedback', 'x'), { recursive: true });
  writeFileSync(join(dir, 'feedback', 'x', 'events.jsonl'), '');
  const out = run(dir, 'share');
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /8 pages in 2 maps[\s\S]*idea\.md \(3 words\), log\.md \(3 words\)[\s\S]*their own words/);
  assert.match(run(dir, 'share').stderr, /exists already/);
  assert.match(run(dir, 'share', '--replace').stdout, /^Wrote over/);

  const files = readZip(readFileSync(zip));
  assert.deepEqual([...files.keys()].filter((f) => /rehearsals|feedback|jsonl/.test(f)), []);
  for (const [file, html] of files) {
    if (!file.endsWith('.html') || file.startsWith('unmaze/')) continue;
    assert.doesNotMatch(html, /(?:href|src)="\/|id="hand-back"|id="unmaze-note"/, `${file} needs a server`);
    for (const [, to] of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) assert.ok(files.has(posix.join(posix.dirname(file), decodeURIComponent(to))), `${file} leads to ${to}`);
  }
  assert.match(files.get('README.txt'), /open-me\.html[\s\S]*\/unmaze unmaze-tool-library\.zip/);

  const there = fresh();
  const opened = run(there, 'open', zip);
  assert.equal(opened.status, 0, opened.stderr);
  assert.match(opened.stdout, /Step 5:/);
  const sources = (d) => readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(html|md)$/.test(f)).sort();
  assert.deepEqual(sources(there), sources(dir));
  for (const f of sources(dir)) assert.equal(readFileSync(join(there, f), 'utf8'), readFileSync(join(dir, f), 'utf8'), f);
  writeFileSync(join(there, 'log.md'), 'mine');
  assert.match(run(there, 'open', zip).stderr, /already holds work/);
  assert.equal(readFileSync(join(there, 'log.md'), 'utf8'), 'mine');

  assert.equal(run(dir, 'share', join(project, 'bare.zip'), '--without', 'idea,log').status, 0);
  assert.deepEqual([...readZip(readFileSync(join(project, 'bare.zip'))).keys()].filter((f) => f.endsWith('.md')), []);
});

test('a zip with anything strange in it is refused, and nothing is written', async () => {
  const { readZip, writeZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const good = [['unmaze.json', '{"format":1,"skill":"unmaze"}'], ['unmaze/brief.html', '<h1>Tool library</h1>']];
  const refused = (bytes, why) => {
    const dir = fresh(), file = join(dirname(dir), 'x.zip');
    writeFileSync(file, bytes);
    const out = run(dir, 'open', file);
    assert.equal(out.status, 2, out.stdout);
    assert.match(out.stderr, why);
    assert.ok(!existsSync(dir), 'nothing is written');
  };
  for (const path of ['../evil.html', 'unmaze/../../evil.html', '/evil.html', 'C:/evil.html', 'c:evil.html', '..\\evil.html', 'unmaze\\evil.html']) refused(writeZip([...good, [path, 'x']]), /outside its folder|does not work on every computer/);
  for (const path of ['unmaze/maps/$(id)/index.html', 'unmaze/maps/a/con.html', 'unmaze/maps/a/com¹.html', 'unmaze/maps/a./index.html', 'unmaze/maps/.a/index.html']) refused(writeZip([...good, [path, 'x']]), /does not work on every computer/);
  refused(writeZip([...good, ['unmaze/run.sh', 'x']]), /type of file/);
  refused(writeZip([...good, ['unmaze/CLAUDE.md', 'x']]), /does not belong/);
  refused(writeZip([...good, ['unmaze/BRIEF.html', 'x']]), /twice/);
  refused(writeZip([['unmaze/brief.html', 'x']]), /not made with/);
  refused(writeZip([['unmaze.json', '{"format":2,"skill":"unmaze"}'], good[1]]), /newer Unmaze/);
  refused(writeZip([...good, ...Array.from({ length: 5001 }, (_, i) => [`unmaze/maps/a/p${i}.html`, ''])]), /too many files/);
  refused(Buffer.from('not a zip'), /not a zip/);

  // The last entry of the list, changed by hand.
  const change = (how) => { const zip = writeZip(good); how(zip, zip.lastIndexOf('PK\x01\x02', undefined, 'latin1')); return zip; };
  refused(change((zip, at) => zip.writeUInt32LE((0o120777 << 16) >>> 0, at + 38)), /link to another place/);
  refused(change((zip, at) => zip.writeUInt32LE(1, at + 16)), /damaged/);
  refused(change((zip, at) => zip.writeUInt32LE(200e6, at + 24)), /too large when unpacked/);
  refused(change((zip, at) => zip.writeUInt32LE(3, at + 24)), /damaged/); // unpacks to more than it says
  refused(change((zip, at) => zip.writeUInt16LE(1, at + 8)), /password/);
  refused(writeZip(good).subarray(0, -30), /not a zip/);

  const deep = fresh();
  writeFileSync(join(dirname(deep), 'deep.zip'), writeZip([...good, ['unmaze/maps/a/index.html', '<div>'.repeat(200000)]]));
  assert.equal(run(deep, 'open', join(dirname(deep), 'deep.zip')).status, 0, 'a page of nothing but levels does not stop it halfway');
  assert.doesNotMatch(run(deep, 'check').stderr, /call stack/);

  const again = writeZip([...good.map(([f, x]) => [`unmaze-x/${f}`, x]), ['__MACOSX/unmaze-x/._unmaze.json', 'x'], ['unmaze-x/.DS_Store', 'x']]);
  assert.equal(readZip(again).size, 2, 'zipped again on a Mac');
  const dir = fresh();
  writeFileSync(join(dirname(dir), 'again.zip'), again);
  assert.equal(run(dir, 'open', join(dirname(dir), 'again.zip')).status, 0);
});

test('a map cannot run anything in the browser of who looks at it', async () => {
  const { clean } = await import('../skills/unmaze/scripts/lib/safe.mjs');
  const { parsePage } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const bad = `<html lang="nl"><head><title>A &lt;b&gt;</title><body onload="x()"><h1 onclick="x()" class="global unmaze-bar" style="color:red">Loan</h1>
<script>x()</script><script src="//evil.example/x.js"><\/script><img src=x onerror=x()><svg onload=x()><a href="loan.html" data-users="member">Loan</a></svg><iframe src="https://evil.example"></iframe>
<a href="java&#10;script:x()">one</a><a href=" JAVASCRIPT:x()">two</a><a href="data:text/html,x">three</a><a href="\\\\evil\\share">four</a><a href="https://example.com">five</a>
<form action="https://evil.example"><input name="a" value="&quot;><script>x()</script>"></form><meta http-equiv="refresh" content="0;url=https://evil.example"><p>1 &lt; 2 &amp; "3"`;
  const { lang, title, html } = clean(bad);
  assert.deepEqual([lang, title], ['nl', 'A &lt;b&gt;']);
  assert.doesNotMatch(html, /<(script|img|svg|iframe|form|meta|style)|\son\w+=|\sstyle=|script:|data:text|src=|unmaze-bar/i);
  assert.match(html, /<h1 class="global">Loan<\/h1>/);
  assert.match(html, /<a href="loan.html" data-users="member">Loan<\/a>/);
  assert.match(html, /href="https:\/\/evil\/share"[\s\S]*href="https:\/\/example\.com"/);
  assert.match(html, /<p>1 &lt; 2 &amp; "3"|<p>1 &lt; 2 &amp; &quot;3&quot;/);
  assert.equal(html.match(/<a /g).length, parsePage('x.html', bad).links.length, 'links keep their number');
});

test('a link test and a rehearsal can be started', () => {
  const { dir } = library();
  const quiz = run(dir, 'quiz', 'desk');
  assert.equal(quiz.status, 0, quiz.stderr);
  const walk = run(dir, 'rehearse', 'desk', 'G1');
  assert.equal(walk.status, 0, walk.stderr);
});

test('walk serves the map to this computer only', async (t) => {
  const { dir, map } = library();
  edit(join(dir, 'brief.html'), ['<dt id="loan"', '<dt id="loan" data-icon="arrows-exchange"']);
  writeFileSync(join(map, 'index.html'), page('Home', '<p>What is out today.</p><ul><li><a href="loan.html">Red drill, Kim, due today</a></li></ul>')); // an older map
  const child = spawn(process.execPath, [tool, 'walk', '--no-open', '--port', '0', '--dir', dir]);
  t.after(() => child.kill());
  const url = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', (d) => { out += d; const m = out.match(/http:\/\/localhost:\d+\//); if (m) resolve(m[0].replace('localhost', '127.0.0.1')); }); // Node 18 only tries ::1 for localhost
    child.on('exit', () => reject(new Error(out)));
  });
  const overview = await fetch(url);
  assert.equal(overview.status, 200);
  const html = await overview.text();
  assert.match(html, /<th scope="row"><svg class="icon"[^>]*>.*?<\/svg>Loan<\/th><td>One person borrowing one tool\.<\/td>/, 'the agreed words are in the overview');
  const diagram = html.match(/<svg[\s\S]*<\/svg>/)[0];
  assert.match(diagram, />Take back loan<\/text>/);
  assert.doesNotMatch(diagram, /Red drill/, 'an example on a link stays out of the diagram');
  const loan = await fetch(`${url}m/desk/loan.html`);
  assert.equal(loan.status, 200);
  const text = await loan.text();
  assert.match(text, /"about":"One person borrowing one tool\."/, 'a page knows what its words mean');
  assert.match(text, /Content-Security-Policy" content="default-src 'none'; script-src 'nonce-/);
  assert.equal((await fetch(`${url}m/desk/${encodeURIComponent('../../brief.html')}`)).status, 404);
  const foreign = await fetch(`${url}_unmaze/event`, { method: 'POST', headers: { origin: 'https://example.com' }, body: '{"type":"note"}' });
  assert.equal(foreign.status, 403);
});
