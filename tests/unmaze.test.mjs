// Runs the tool the way an agent does, on a small invented tool library.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.UNMAZE_BROWSER = 'none'; // no test may open the browser of who runs it
const skill = fileURLToPath(new URL('../skills/unmaze/', import.meta.url));
const tool = join(skill, 'scripts/unmaze.mjs');
const run = (dir, ...args) => spawnSync(process.execPath, [tool, ...args, '--dir', dir], { encoding: 'utf8' });
const fresh = () => join(mkdtempSync(join(tmpdir(), 'unmaze-')), 'unmaze');

/** A page without the script that is in it, which has words like undefined of its own. */
const unscripted = (html) => html.replace(/<script\b[\s\S]*?<\/script>/g, '');

const page = (title, body, head = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${head}</head><body>
<nav class="global"><a href="index.html">Home</a><a href="loans.html">Loans</a></nav><h1>${title}</h1>${body}</body></html>`;

function library() {
  const dir = fresh();
  mkdirSync(dir, { recursive: true }); // the layout of before: every command has to keep working there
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
  // The plugin files, for the directories of Claude, OpenAI and GitHub, say the same version.
  const [version] = head.match(/(?<=^  version: ")[^"]+/m);
  for (const f of ['plugin.json', '.claude-plugin/plugin.json']) {
    const plugin = JSON.parse(readFileSync(join(skill, '../..', f), 'utf8'));
    assert.deepEqual([plugin.name, plugin.version], ['unmaze', version], f);
  }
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
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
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
  const html = dashboard(unmaze, analyseAll(unmaze));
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
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { kindOf } = await import('../skills/unmaze/scripts/lib/views.mjs');
  const { dir, map } = library();
  const read = () => {
    const u = readUnmaze(dir);
    return { u, html: dashboard(u, new Map([['', { findings: analyseBrief(u.brief) }], ...u.maps.map((m) => [m.name, analyseMap(m, u.brief)])])) };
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
  assert.doesNotMatch(unscripted(read().html), /id="tab-words"|NaN|undefined/, 'a brief with nothing in it yet still draws');
});

test('a shared zip can be looked at without a server, and opened to go on with', async () => {
  const { readZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { dir, map } = library();
  const project = dirname(dir), zip = join(project, 'unmaze-tool-library-work.zip');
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
    assert.doesNotMatch(html, /(?:href|src)="\/|id="hand-back"/, `${file} needs a server`);
    assert.match(html, /id="unmaze-note"[\s\S]*id="unmaze-told"/, `${file} takes notes, to copy`);
    for (const [, to] of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) assert.ok(files.has(posix.join(posix.dirname(file), decodeURIComponent(to))), `${file} leads to ${to}`);
  }
  assert.match(files.get('README.txt'), /open-me\.html[\s\S]*\/unmaze unmaze-tool-library-work\.zip[\s\S]*approve the map/);
  assert.match(files.get('README.txt'), /not sent anywhere[\s\S]*choose Copy/);

  const there = fresh();
  const opened = run(there, 'open', zip);
  assert.equal(opened.status, 0, opened.stderr);
  assert.match(opened.stdout, /the notes and steps then come to you by themselves[\s\S]*offer to start it now[\s\S]*Step 5:/);
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs'), { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs'), { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const again = readUnmaze(join(there, 'tool-library', 'now'));
  assert.match(dashboard(again, analyseAll(again), 'desk'), /id="unmaze-note"/, 'and so does what is opened');
  const sources = (d) => readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(html|md)$/.test(f)).sort();
  const now = join(there, 'tool-library', 'now');
  assert.deepEqual(sources(now), sources(dir));
  for (const f of sources(dir)) assert.equal(readFileSync(join(now, f), 'utf8'), readFileSync(join(dir, f), 'utf8'), f);
  assert.match(run(there, 'versions').stdout, /^001 As shared on /);
  assert.match(files.get('open-me.html'), /img-src data:;[\s\S]*<link rel="icon" href="data:image\/svg\+xml,[^"]+">/, 'no browser asks for a favicon.ico');
  // Without ids nobody can say that it is the same app, so it never goes into a folder that is there.
  writeFileSync(join(now, 'log.md'), 'mine');
  const twice = run(there, 'open', zip);
  assert.match(twice.stdout, /in the folder tool-library, so this one is in tool-library-2\. This zip is of an older kind[\s\S]*--app tool-library-2 to every command/);
  assert.equal(readFileSync(join(now, 'log.md'), 'utf8'), 'mine');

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
  refused(writeZip([['unmaze.json', '{"format":3,"skill":"unmaze"}'], good[1]]), /newer Unmaze/);
  refused(writeZip([...good, ...Array.from({ length: 10001 }, (_, i) => [`unmaze/maps/a/p${i}.html`, ''])]), /too many files/);
  refused(writeZip([['report.docx', 'x'], ['run.sh', 'x']]), /not made with: unmaze share/);
  refused(Buffer.from('not a zip'), /not a zip/);

  // The last entry of the list, changed by hand.
  const change = (how) => { const zip = writeZip(good); how(zip, zip.lastIndexOf('PK\x01\x02', undefined, 'latin1')); return zip; };
  refused(change((zip, at) => zip.writeUInt32LE((0o120777 << 16) >>> 0, at + 38)), /link to another place/);
  refused(change((zip, at) => zip.writeUInt32LE(1, at + 16)), /damaged/);
  refused(change((zip, at) => zip.writeUInt32LE(500e6, at + 24)), /too large when unpacked/);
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

/** Runs the tool with a home of its own, so that no real conversation is ever read. */
const runAt = (home, dir, ...args) => spawnSync(process.execPath, [tool, ...args, '--dir', dir], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: home } });
const lines = (...rows) => rows.map((r) => `${JSON.stringify(r)}\n`).join('');

test('a zip of the kind result can be gone on with, and holds nothing that was said', async () => {
  const { readZip, writeZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { dir } = library(), project = dirname(dir);
  writeFileSync(join(dir, 'log.md'), 'We said: loan.');
  const out = run(dir, 'share', '--kind', 'result'), zip = join(project, 'unmaze-tool-library-result.zip');
  assert.equal(out.status, 0, out.stderr);
  assert.doesNotMatch(out.stdout, /Tell the user/);
  const files = readZip(readFileSync(zip));
  assert.deepEqual([...files.keys()].filter((f) => !/^(open-me\.html|README\.txt|unmaze\.json|unmaze\/brief\.html|unmaze\/maps\/desk\/[\w-]+\.html)$/.test(f)), []);
  for (const [f, text] of files) assert.doesNotMatch(text, /We said: loan|Tools go missing/, f);
  assert.match(files.get('README.txt'), /\/unmaze unmaze-tool-library-result\.zip/);
  assert.match(out.stdout, /Not inside: .*idea\.md, log\.md/);
  const there = fresh(), renamed = join(project, 'from Ann (1).zip');
  cpSync(zip, renamed);
  const opened = run(there, 'open', renamed), now = join(there, 'tool-library', 'now');
  assert.equal(opened.status, 0, opened.stderr);
  assert.match(opened.stdout, /offer to start it now/);
  assert.equal(readFileSync(join(now, 'maps', 'desk', 'loan.html'), 'utf8'), readFileSync(join(dir, 'maps', 'desk', 'loan.html'), 'utf8'));
  assert.ok(!existsSync(join(now, 'log.md')) && !existsSync(join(now, 'idea.md')));
  const before = join(project, 'before.zip');
  writeFileSync(before, writeZip([...files].filter(([f]) => !f.startsWith('unmaze/'))));
  assert.match(run(fresh(), 'open', before).stderr, /only to look at[\s\S]*ask who sent it/, 'a result of an older Unmaze');
  assert.equal(run(dir, 'share').status, 0);
  cpSync(join(project, 'unmaze-tool-library-work.zip'), join(project, 'unmaze-tool-library-result (1).zip'));
  assert.equal(run(there, 'open', join(project, 'unmaze-tool-library-result (1).zip')).status, 0, 'what is inside counts, not the name');
  assert.match(run(dir, 'share', '--kind', 'all').stderr, /--kind is result, work, everything/);
  assert.match(run(dir, 'share', '--kind', 'result', '--without', 'log').stderr, /only goes with/);
  assert.match(run(dir, 'share', '--talks', dir).stderr, /only goes with/);
});

test('a zip says who made it, when that was given', async () => {
  const { readZip, writeZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { dir } = library(), project = dirname(dir), name = 'Zoë <b>de\nWit</b>';
  assert.equal(run(dir, 'share', '--author', name).status, 0);
  const zip = join(project, 'unmaze-tool-library-work-zoe-b-de-wit-b.zip'), files = readZip(readFileSync(zip));
  assert.match(files.get('README.txt'), /Made by Zoë <b>de Wit<\/b>, \d{1,2} [A-Z][a-z]+ \d{4}\n/);
  assert.match(files.get('open-me.html'), /Made by Zoë &lt;b&gt;de Wit&lt;\/b&gt;, /);
  assert.equal(JSON.parse(files.get('unmaze.json')).author, 'Zoë <b>de Wit</b>');
  assert.match(run(fresh(), 'open', zip).stdout, /^From "Zoë <b>de Wit<\/b>", shared on/);
  const from = (author) => { writeFileSync(zip, writeZip([['unmaze.json', JSON.stringify({ format: 1, skill: 'unmaze', author })], ['unmaze/brief.html', '<h1>x</h1>']])); return run(fresh(), 'open', zip); };
  assert.match(from(`Kim\n\u001b[2J\u202e${'x'.repeat(500)}`).stdout, /^From "Kim \[2J x{52}": /);
  assert.match(from({ a: 1 }).stdout, /^From somebody who gave no name/);
  assert.equal(run(dir, 'share').status, 0);
  const bare = readZip(readFileSync(join(project, 'unmaze-tool-library-work.zip')));
  assert.doesNotMatch(bare.get('README.txt') + bare.get('open-me.html') + bare.get('unmaze.json'), /Made by|author/);
});

test('a zip of the kind everything holds the whole folder and the conversations, and opens again', async () => {
  const { readZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { dir } = library(), project = dirname(dir), home = join(project, 'home'), zip = join(project, 'all.zip');
  mkdirSync(join(dir, 'feedback', 'x'), { recursive: true });
  writeFileSync(join(dir, 'feedback', 'x', 'events.jsonl'), '');
  writeFileSync(join(dir, 'photo.png'), Buffer.from([137, 80, 0, 255, 254]));
  for (const f of ['CLAUDE.md', 'run.sh']) writeFileSync(join(dir, f), 'x');
  writeFileSync(join(dir, 'author.txt'), 'Ann');
  assert.equal(run(dir, 'quiz', 'desk').status, 0);
  assert.match(runAt(home, dir, 'share', join(project, 'none.zip'), '--kind', 'everything').stdout, /NO CONVERSATIONS were found, so this is not complete/);

  const kept = join(home, 'projects', project.replace(/[^A-Za-z0-9]/g, '-'));
  mkdirSync(join(kept, 'one', 'subagents'), { recursive: true });
  const say = (content, more) => ({ type: 'user', cwd: project, timestamp: '2026-01-02T03:04:05Z', message: { role: 'user', content }, ...more });
  const talk = lines(say('Draw unmaze/maps for the loans'), { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'I will.' }, { type: 'tool_use', name: 'Bash', input: { command: 'ls' } }] } }, say([{ type: 'tool_result', content: 'brief.html' }]), say('Agent 7 is done', { origin: { kind: 'task-notification' } }));
  writeFileSync(join(kept, 'one.jsonl'), `${talk}{"type":"user","mess`); // still being written
  writeFileSync(join(kept, 'one', 'subagents', 'agent-a.jsonl'), lines(say('Find the way')));
  writeFileSync(join(kept, 'two.jsonl'), lines(say('Something else')));
  writeFileSync(join(kept, 'three.jsonl'), lines(say('Also unmaze/maps', { cwd: join(project, 'elsewhere') })));
  const given = join(project, 'other agent');
  mkdirSync(given);
  writeFileSync(join(given, 'chat.json'), JSON.stringify([{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Good day' }]));
  writeFileSync(join(project, 'codex.jsonl'), lines({ type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'From Codex' }] } }));

  const out = runAt(home, dir, 'share', zip, '--kind', 'everything', '--talks', given, '--talks', join(project, 'codex.jsonl'));
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /Conversations: 3, and 1 with agents/);
  assert.match(out.stdout, /1 conversation of this project that did not touch/);
  assert.match(out.stdout, /because of its name or type: CLAUDE\.md, run\.sh/);
  assert.equal(out.stdout.match(/This holds everything we discussed about this unmaze\./g).length, 1);
  const files = readZip(readFileSync(zip));
  assert.match(files.get('README.txt'), /This holds everything we discussed about this unmaze\. Be careful who you share it with/);
  assert.match(files.get('open-me.html'), /href="talks\/index\.html"/);
  assert.equal(files.get('unmaze/talks/claude-code/one.jsonl'), talk, 'without the half line');
  const read = files.get('talks/claude-code/one.jsonl.html');
  assert.match(read, /User[\s\S]*Draw unmaze\/maps[\s\S]*Agent[\s\S]*I will\.[\s\S]*Bash[\s\S]*ls[\s\S]*Program[\s\S]*Agent 7 is done/);
  assert.match(files.get('talks/claude-code/one/subagents/agent-a.jsonl.html'), /The agent that gave the task/);
  assert.match(files.get('talks/given/codex.jsonl.html'), /From Codex/);
  for (const [file, html] of files) if (file.startsWith('talks/')) for (const [, to] of html.matchAll(/href="([^"]+)"/g)) assert.ok(files.has(posix.join(posix.dirname(file), decodeURIComponent(to))), `${file} leads to ${to}`);

  const there = fresh(), opened = run(there, 'open', zip);
  assert.equal(opened.status, 0, opened.stderr);
  assert.match(opened.stdout, /Do not read whole conversations/);
  const app = join(there, 'tool-library');
  for (const [f, was] of [['now/photo.png', 'photo.png'], ['walks/x/events.jsonl', 'feedback/x/events.jsonl']]) assert.deepEqual(readFileSync(join(app, f)), readFileSync(join(dir, was)), f);
  assert.equal(readdirSync(join(app, 'rehearsals')).length, 1);
  assert.equal(readFileSync(join(app, 'talks/claude-code/one.jsonl'), 'utf8'), talk);
  assert.equal(readFileSync(join(app, 'talks/claude-code/one.jsonl.html'), 'utf8'), read);
  assert.ok(!readdirSync(there, { recursive: true }).some((f) => /CLAUDE\.md$|author\.txt$/.test(f)));

  // Shared on by who received it, the conversations go along.
  assert.match(runAt(join(project, 'nobody'), there, 'share', join(project, 'on.zip'), '--kind', 'everything').stdout, /Conversations: 3, and 1 with/);
});

test('a hostile conversation runs nothing, and a hostile zip with everything is refused', async () => {
  const { readZip, writeZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { dir } = library(), project = dirname(dir), bad = '</p><script>alert(1)</script><img src=x onerror=alert(1)>"\'';
  const talks = join(project, 'talks'), zip = join(project, 'x.zip');
  mkdirSync(talks);
  writeFileSync(join(talks, 'a.jsonl'), `null\n7\nnot json\n${lines({ type: 'ai-title', aiTitle: bad }, { type: 'user', timestamp: bad, message: { role: 'user', content: bad } },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name: bad, input: { command: bad } }, { type: 'thinking', thinking: bad }, null, 5] } }, { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: [{ type: 'text', text: bad }] }] } })}`);
  writeFileSync(join(talks, 'b.jsonl'), lines({ type: 'user', message: { role: 'user', content: [{ type: 'tool_use', name: { toString: 1 } }] } }));
  writeFileSync(join(talks, 'c.md'), bad);
  assert.equal(runAt(project, dir, 'share', zip, '--kind', 'everything', '--talks', talks).status, 0);
  const pages = [...readZip(readFileSync(zip))].filter(([f]) => f.startsWith('talks/'));
  assert.equal(pages.length, 3);
  for (const [f, html] of pages) {
    assert.doesNotMatch(html, /<script|<img/i, f);
    assert.match(html, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src/);
  }
  const good = [['unmaze.json', '{"format":2,"skill":"unmaze","kind":"everything"}'], ['unmaze/brief.html', '<h1>Tool library</h1>'], ['talks/a.jsonl.html', '<script>alert(1)</script>'], ['unmaze/talks/a.jsonl', lines({ role: 'user', content: bad })]];
  const open = (more) => { const to = fresh(); writeFileSync(zip, writeZip([...good, ...more])); return [to, run(to, 'open', zip)]; };
  for (const [f, text] of [['CLAUDE.md', 'x'], ['feedback/x/AGENTS.md', 'x'], ['talks/skill.md', 'x'], ['a.js', 'x'], ['talks/a.jsonl.html', '<script>'], ['talks/a.jsonl.html/b.txt', 'x'], ['notes.md/a.md', 'x'], ['rehearsals/q1.json', 'null'], ['.claude/settings.json', '{}'], ['../a.md', 'x']]) {
    const [to, out] = open([[`unmaze/${f}`, text]]);
    assert.equal(out.status, 2, `${f}: ${out.stdout}`);
    assert.ok(!existsSync(to), 'nothing is written');
  }
  const [to, out] = open([]);
  assert.equal(out.status, 0, out.stderr);
  assert.doesNotMatch(readFileSync(join(to, 'tool-library', 'talks', 'a.jsonl.html'), 'utf8'), /<script/, 'the page is made here, not taken from the zip');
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

test('look shows a page as one person sees it, and keeps nothing', () => {
  const { dir, map } = library();
  edit(join(dir, 'brief.html'), ['<dt id="volunteer">Volunteer</dt><dd>Every Saturday.</dd>', '<dt id="volunteer">Volunteer</dt><dd>Every Saturday.</dd><dt id="member">Member</dt><dd>Borrows.</dd>']);
  edit(join(map, 'loan.html'), ['<li data-shows="who">Who has it</li>', '<li data-shows="who" data-users="volunteer">Who has it</li><li>When it is due</li>'], ['<a href="loan-back.html"', '<a data-users="volunteer" href="loan-back.html"']);
  edit(join(map, 'index.html'), ['<p>Loans that are out today.</p>', '<p data-users="volunteer">Loans that are out today.</p><p data-users="member">What you borrowed.</p>']);
  edit(join(map, 'loans.html'), ['<title>Loans</title>', '<title>Loans</title><meta name="unmaze:users" content="volunteer">']);
  const volunteer = run(dir, 'look', 'desk', 'loan', '--as', 'volunteer');
  assert.equal(volunteer.status, 0, volunteer.stderr);
  assert.match(volunteer.stdout, /Who has it[\s\S]*-> loan-back\.html/);
  const member = run(dir, 'look', 'desk', 'loan.html', '--as', 'member').stdout;
  assert.match(member, /When it is due/);
  assert.doesNotMatch(member, /Who has it|loan-back/, 'what is for somebody else is not shown');
  assert.match(run(dir, 'look', 'desk', '--as', 'volunteer').stdout, /=== Home ===\nLoans that are out today\./, 'it starts on Home');
  assert.match(run(dir, 'look', 'desk', '--as', 'member').stdout, /=== Home ===\nWhat you borrowed\./, 'each reads the sentence that is for them');
  assert.match(run(dir, 'look', 'desk', 'loans', '--as', 'member').stderr, /Member cannot open loans\.html/);
  assert.match(run(dir, 'look', 'desk', 'loan').stderr, /--as <user>. Users: volunteer, member/);
  assert.match(run(dir, 'look', 'desk', '../../brief', '--as', 'member').stderr, /there is no page/);
  assert.ok(!existsSync(join(dir, 'rehearsals')), 'nothing is kept');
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
  const diagram = html.split('id="views"')[1].match(/<svg[\s\S]*<\/svg>/)[0].split('<ul class="goals')[0];
  assert.match(diagram, />Take back loan<\/text>/);
  assert.doesNotMatch(diagram, /Red drill/, 'an example on a link stays out of the diagram');
  const old = await fetch(`${url}m/desk/loan.html`, { redirect: 'manual' });
  assert.deepEqual([old.status, old.headers.get('location')], [302, '/?map=desk#loan.html'], 'an address of before leads to the place in the one document');
  const loan = await fetch(`${url}m/desk/loan.html`);
  assert.equal(loan.status, 200);
  const text = await loan.text();
  assert.match(text, /"about":"One person borrowing one tool\."/, 'a page knows what its words mean');
  assert.match(text, /Content-Security-Policy" content="default-src 'none'; script-src 'nonce-/);
  assert.equal((await fetch(`${url}m/desk/${encodeURIComponent('../../brief.html')}`)).status, 404);
  const foreign = await fetch(`${url}_unmaze/event`, { method: 'POST', headers: { origin: 'https://example.com' }, body: '{"type":"note"}' });
  assert.equal(foreign.status, 403);
});

/** The library in the layout with versions, with one version for each of two decisions, and work that was not kept. */
function decided() {
  const old = library(), root = old.dir;
  writeFileSync(join(old.map, 'help.html'), page('Help', '<p>How it works.</p><a href="index.html">Home</a>'));
  const first = run(root, 'upgrade', 'Tool library', '--title', 'The brief', '--port', '47900');
  assert.equal(first.status, 0, first.stderr);
  const app = join(root, 'tool-library'), dir = join(app, 'now'), map = join(dir, 'maps', 'desk');
  const kept = (title) => { const out = run(root, 'keep', title); assert.equal(out.status, 0, out.stderr); return out.stdout; };
  const about = (folder) => JSON.parse(readFileSync(join(app, folder, 'unmaze.json'), 'utf8'));
  writeFileSync(join(root, 'author.txt'), 'Kim\n');
  edit(join(dir, 'brief.html'), ['</dd></dl>\n<ol', '</dd><dt id="reminder" data-of="loan">Reminder</dt><dd>Says that a loan is late.</dd></dl>\n<ol']);
  writeFileSync(join(map, 'reminder.html'), page('Reminder', '<p>One reminder.</p><a href="loan.html">Loan of this reminder</a>', '<meta name="unmaze:item" content="reminder">'));
  edit(join(map, 'loan.html'), ['</ul></body>', '<li><a href="reminder.html">Reminder of this loan</a></li></ul></body>']);
  kept('Reminder is an agreed word');
  edit(join(map, 'loan-back.html'), ['<h1>Loan returned', '<h1>Loan is over']);
  rmSync(join(map, 'help.html'));
  kept('Één einde: "Loan is over"?');
  edit(join(map, 'loan.html'), ['Who has it', 'Who has it, and since when']);
  return { root, app, dir, map, about, first: first.stdout };
}

test('a version is kept for each decision, complete, with ids that do not depend on names', () => {
  const { root, app, dir, about, first } = decided();
  assert.match(first, /no author[\s\S]*author\.txt/, 'it says so when it does not know who');
  const folders = readdirSync(app).filter((f) => /^\d/.test(f)).sort();
  assert.deepEqual(folders, ['001-the-brief', '002-reminder-is-an-agreed-word', '003-een-einde-loan-is-over']);
  const [a, b, c] = folders.map(about);
  assert.deepEqual([a.author, b.author, c.title], [null, 'Kim', 'Één einde: "Loan is over"?']);
  assert.equal(new Set([a.id, b.id, c.id]).size, 3);
  assert.deepEqual([a.from, b.from, c.from], [null, a.id, b.id]);
  assert.ok(a.app && a.app === b.app && a.app === c.app);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'goes-on-from.json'), 'utf8')), { app: a.app, from: c.id });
  for (const f of ['open-me.html', 'README.txt', 'unmaze/brief.html', 'unmaze/idea.md', 'unmaze/maps/desk/index.html']) assert.ok(existsSync(join(app, folders[1], f)), f);
  assert.ok(existsSync(join(app, folders[1], 'unmaze', 'maps', 'desk', 'help.html')), 'a version stays as it was');
  assert.match(run(root, 'next').stdout, /changed since version 003/);
  assert.match(run(root, 'keep', 'Since when').stdout, /Kept as 004 Since when, by Kim/);
  writeFileSync(join(dir, 'log.md'), 'We talked.');
  assert.match(run(root, 'keep', 'Nothing').stdout, /Nothing changed/);
  assert.equal(readdirSync(app).filter((f) => /^\d/.test(f)).length, 4);
});

test('what changed is told decision by decision, and only the same id is a rename', () => {
  const { root } = decided();
  const read = (...args) => { const r = run(root, 'changes', 'desk', '--json', ...args); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).groups.map((g) => [g.heading, g.title, g.parts.map((d) => `${d.kind} ${d.id}`).sort()]); };
  const all = read('--from', '1');
  assert.deepEqual(all, [
    [null, 'Reminder is an agreed word', ['new belongs reminder > loan', 'new link loan.html > reminder.html', 'new link reminder.html > loan.html', 'new page reminder.html', 'new word reminder']],
    [null, 'Één einde: "Loan is over"?', ['changed page loan-back.html', 'gone link help.html > index.html', 'gone page help.html']],
    ['Not kept as a decision yet', 'Only the text on a page', ['changed text loan.html']],
  ]);
  assert.deepEqual(read('--from', '1', '--to', '2'), all.slice(0, 1));
  assert.match(run(root, 'changes', 'desk', '--from', '1').stdout, /^002 Reminder is an agreed word, Kim, \d+ \w+ \(1 word, 1 relation, 1 page, 2 links\)$/m);
  assert.match(run(root, 'changes', 'desk', '--from', '3', '--to', '2').stderr, /older/);
  assert.match(run(root, 'changes', 'desk', '--from', '9').stderr, /no version "9"/);
});

test('all versions are laid out as one drawing, and answers come back in the report', async () => {
  const { between } = await import('../skills/unmaze/scripts/lib/versions.mjs');
  const { changed } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { root, app, dir } = decided();
  const html = changed('desk', between(dir, 'desk', '1'));
  const network = html.split('id="view-network"')[1].split('role="tabpanel"')[0];
  for (const id of ['help.html', 'reminder.html']) assert.equal(network.split(`class="node" data-page="${id}"`).length, 2, `${id} has one place`);
  assert.match(network, /<g data-in="2 3">.*?Loan is over.*?<\/g><g data-in="0 1">.*?Loan returned/);
  assert.match(html, /002 Reminder is an agreed word<\/strong> <span>Kim, \d+ \w+<\/span>/);
  const { compare } = JSON.parse(html.match(/window\.UNMAZE=(.*?)<\/script>/)[1]);
  assert.deepEqual(compare.in.page, { 'reminder.html': [1, 2, 3], 'help.html': [0, 1] });
  assert.equal(compare.changes[0].view, 'words');
  const said = (verdict, text) => JSON.stringify({ t: '2026-05-04T10:00:00.000Z', type: 'judge', map: 'desk', version: '002-reminder-is-an-agreed-word', change: 'Reminder is an agreed word', verdict, text });
  const walk = join(app, 'walks', '2026-05-04T10-00-00-000Z');
  mkdirSync(walk, { recursive: true });
  writeFileSync(join(walk, 'walk.json'), JSON.stringify({ author: 'Kim', version: 2, folder: '002-reminder-is-an-agreed-word', now: false }));
  writeFileSync(join(walk, 'events.jsonl'), `${said('yes', '')}\n${said('no', 'Call it a nudge')}\n`);
  const report = run(root, 'report').stdout;
  assert.match(report, /Walked by Kim\.[\s\S]*- NO: Reminder is an agreed word .*\n  > Call it a nudge/);
  assert.doesNotMatch(report, /- YES/, 'the last answer counts');
  assert.equal(between(dir, 'desk').from.n, 2, 'it starts from the version last walked');
  const { markWalk } = await import('../skills/unmaze/scripts/lib/versions.mjs');
  const mark = (id) => { const to = join(app, 'walks', id); mkdirSync(to); markWalk(dir, to); return JSON.parse(readFileSync(join(to, 'walk.json'), 'utf8')); };
  const base = JSON.parse(readFileSync(join(app, '003-een-einde-loan-is-over', 'unmaze.json'), 'utf8'));
  assert.deepEqual(mark('a'), { author: 'Kim', version: 3, id: base.id, folder: '003-een-einde-loan-is-over', now: true });
});

/** The tool, walking a folder until it is told to stop. */
async function walking(t, root) {
  const child = spawn(process.execPath, [tool, 'walk', '--no-open', '--port', '0', '--dir', root]), ended = new Promise((r) => child.on('exit', r));
  t.after(() => child.kill());
  await new Promise((resolve, reject) => { child.stdout.on('data', (d) => /http:/.test(d) && resolve()); child.on('exit', reject); });
  return () => { child.kill(); return ended; };
}
const files = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath ?? f.path, f.name)).sort().map((f) => [f, readFileSync(f, 'utf8')]);
const upgrade = (root, ...args) => run(root, 'upgrade', ...args, '--port', '47900');

test('a folder of before is moved whole into one version, and several apps are told apart', async (t) => {
  const { dir: root, map } = library();
  assert.match(run(root, 'next').stdout, /unmaze upgrade --title/);
  for (const args of [['keep', 'x'], ['versions'], ['changes', 'desk']]) assert.match(run(root, ...args).stderr, /unmaze upgrade/);
  const walk = join(root, 'feedback', '2026-05-05T09-00-00-000Z');
  mkdirSync(walk, { recursive: true });
  for (const part of ['brief.html', 'maps']) cpSync(join(root, part), join(walk, part), { recursive: true });
  writeFileSync(join(walk, 'events.jsonl'), '{"t":"2026-05-05T09:30:00.000Z","type":"hand-back","map":"desk"}\n');
  assert.equal(run(root, 'quiz', 'desk').status, 0);
  edit(join(map, 'loan-back.html'), ['<h1>Loan returned', '<h1>Loan is over']);
  writeFileSync(join(root, 'notes.txt'), 'mine');
  writeFileSync(join(root, 'author.txt'), 'Kim');
  const before = files(root);

  const stop = await walking(t, root);
  assert.match(upgrade(root).stderr, /walk of this folder is running/);
  assert.deepEqual(files(root), before, 'nothing was moved');
  await stop();

  // A name that a version cannot hold is said before anything is moved.
  writeFileSync(join(map, "what's-new.html"), page('New', ''));
  assert.match(upgrade(root).stderr, /what's-new\.html" has a name that does not work on every computer.*Nothing was moved/);
  renameSync(join(map, "what's-new.html"), join(dirname(root), 'new.html'));
  assert.deepEqual(files(root), before);

  const out = upgrade(root);
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /Kept as 001 Everything so far/);
  const app = join(root, 'tool-library'), after = files(root).map(([, x]) => x);
  for (const [f, content] of before) { const at = after.indexOf(content); assert.ok(at >= 0, `${f} is still there`); after.splice(at, 1); }
  assert.deepEqual(readdirSync(app).sort(), ['001-everything-so-far', 'now', 'rehearsals', 'walks']);
  assert.deepEqual(readdirSync(join(app, 'walks', '2026-05-05T09-00-00-000Z')).sort(), ['brief.html', 'events.jsonl', 'maps'], 'a walk stays the record it was');
  assert.deepEqual(readdirSync(join(app, 'now')).sort(), ['brief.html', 'goes-on-from.json', 'idea.md', 'maps', 'notes.txt']);
  assert.match(run(root, 'versions').stdout, /^001 Everything so far, Kim, [^\n]*\n$/);
  assert.equal(run(root, 'check').status, 0, 'with one app no name is needed');
  assert.match(run(root, 'report').stdout, /Handed back/);
  assert.match(upgrade(root).stderr, /layout with versions already/);

  assert.equal(run(root, 'init', 'Other').status, 0);
  assert.match(run(root, 'check').stderr, /several apps here.*--app other, or --app tool-library/);
  assert.equal(run(root, 'check', '--app', 'tool-library').status, 0);
  assert.match(run(root, 'check', '--app', 'nope').stderr, /no app "nope"/);
});

test('an upgrade that is stopped halfway goes on, and one that fails can be tried again', () => {
  const { dir: root } = library(), app = join(root, 'tool-library'), moving = join(app, 'now-is-being-moved'), away = join(dirname(root), 'away');
  mkdirSync(join(root, 'feedback', 'x'), { recursive: true });
  writeFileSync(join(root, 'feedback', 'x', 'events.jsonl'), '');
  // Something is in the way of the last thing to move.
  mkdirSync(moving, { recursive: true });
  mkdirSync(join(app, 'walks'));
  const before = files(root);
  assert.match(upgrade(root).stderr, /walks exists already\. Everything is back where it was/);
  assert.deepEqual(files(root), before);
  assert.equal(run(root, 'check').status, 0, 'the old folder goes on working');
  renameSync(join(app, 'walks'), away);
  // Stopped after the first things were moved.
  for (const f of ['brief.html', 'idea.md']) renameSync(join(root, f), join(moving, f));
  assert.match(run(root, 'next').stderr, /stopped halfway[\s\S]*unmaze upgrade/);
  const out = upgrade(root, 'Another name', '--title', 'The desk');
  assert.equal(out.status, 0, out.stderr);
  assert.deepEqual(readdirSync(root), ['tool-library']);
  assert.deepEqual(readdirSync(app).sort(), ['001-the-desk', 'now', 'walks']);
  assert.match(run(root, 'keep', 'x').stdout, /Nothing changed/);
  // Stopped while the version was written: that folder does not count, and the work can still be kept.
  renameSync(join(app, '001-the-desk', 'unmaze.json'), join(dirname(root), 'unmaze.json'));
  assert.match(run(root, 'next').stdout, /No version has been kept yet/);
  assert.match(run(root, 'keep', 'The desk').stdout, /Kept as 002 The desk/);
});

/** Kim has four versions of the library, and nothing that was not kept. Sam has nothing yet. */
function twoPeople() {
  const kim = decided(), sam = { root: fresh() };
  assert.equal(run(kim.root, 'keep', 'Since when').status, 0);
  mkdirSync(sam.root, { recursive: true });
  writeFileSync(join(sam.root, 'author.txt'), 'Sam');
  Object.assign(sam, { app: join(sam.root, 'tool-library'), dir: join(sam.root, 'tool-library', 'now'), map: join(sam.root, 'tool-library', 'now', 'maps', 'desk') });
  let n = 0;
  const share = (who, ...args) => { const file = join(dirname(who.root), `zip ${++n}.zip`), out = run(who.root, 'share', file, ...args); assert.equal(out.status, 0, out.stderr); return file; };
  const open = (who, file) => { const out = run(who.root, 'open', file, '--port', '47900'); assert.equal(out.status, 0, out.stderr); return out.stdout; };
  const versions = (who) => readdirSync(who.app).filter((f) => /^\d/.test(f)).sort();
  const about = (who, folder) => JSON.parse(readFileSync(join(who.app, folder, 'unmaze.json'), 'utf8'));
  const from = (who) => JSON.parse(readFileSync(join(who.dir, 'goes-on-from.json'), 'utf8')).from;
  const all = files;
  const decide = (who, text, title) => { edit(join(who.map, 'loan.html'), ['<p>', `<p>${text} `]); const out = run(who.root, 'keep', title); assert.equal(out.status, 0, out.stderr); return out.stdout; };
  return { kim, sam, share, open, versions, about, from, all, decide };
}

test('opening 1 and 2: a new app gets its own folder, and the same version changes nothing', () => {
  const { kim, sam, share, open, versions, about, from, all } = twoPeople();
  const zip = share(kim, '--version', '3'), out = open(sam, zip);
  assert.match(out, /^From "Kim", shared on [\d-]+: version 003 Één einde: "Loan is over"\?\.\nThis app was not here yet/);
  assert.deepEqual(versions(sam), ['003-een-einde-loan-is-over']);
  const [theirs, mine] = [about(kim, versions(kim)[2]), about(sam, versions(sam)[0])];
  for (const k of ['app', 'id', 'from', 'after', 'title', 'author', 'kept', 'number']) assert.deepEqual(mine[k], theirs[k], k);
  assert.equal(from(sam), theirs.id);
  assert.equal(readFileSync(join(sam.map, 'loan-back.html'), 'utf8'), readFileSync(join(kim.app, versions(kim)[2], 'unmaze', 'maps', 'desk', 'loan-back.html'), 'utf8'));
  assert.doesNotMatch(run(sam.root, 'next').stdout, /changed since/);
  const before = all(sam.root);
  assert.match(open(sam, zip), /is here already[\s\S]*Nothing was changed/);
  writeFileSync(join(sam.dir, 'log.md'), 'mine');
  open(sam, zip);
  assert.deepEqual(all(sam.root).filter(([f]) => !f.endsWith('log.md')), before);
});

test('opening 3: 003 and then 004, when nothing was done in between, goes on by itself', () => {
  const { kim, sam, share, open, versions, about, from, decide } = twoPeople();
  open(sam, share(kim, '--version', '1'));
  assert.ok(existsSync(join(sam.map, 'help.html')));
  writeFileSync(join(sam.dir, 'log.md'), 'I looked at it.');
  writeFileSync(join(kim.dir, 'log.md'), 'We talked.');
  decide(kim, 'Always.', 'Always');
  const out = open(sam, share(kim, '--version', '3'));
  assert.match(out, /goes on from version 001 The brief, which is here, and nothing was changed here since/);
  assert.match(out, /1 version in between is not in this zip/);
  assert.match(out, /desk: 003 Één einde.*, and the versions before it that are not here: New words \(1 word/);
  assert.deepEqual(versions(sam), ['001-the-brief', '003-een-einde-loan-is-over']);
  assert.equal(from(sam), about(kim, versions(kim)[2]).id);
  assert.ok(!existsSync(join(sam.map, 'help.html')), 'a page that is gone is gone here too');
  assert.ok(existsSync(join(sam.dir, 'gone', '001-the-brief', 'maps', 'desk', 'help.html')), 'and nothing is deleted');
  assert.match(open(sam, share(kim)), /log\.md in now\/ holds own notes[\s\S]*desk: 005 Always, and the versions before it that are not here: Only the text on a page \(text on 1 page\)/);
  assert.equal(readFileSync(join(sam.dir, 'log.md'), 'utf8'), 'I looked at it.', 'own notes stay');
  assert.equal(run(sam.root, 'keep', 'Nothing').stdout.slice(0, 15), 'Nothing changed');
  // A whole map that comes and goes.
  const second = join(kim.dir, 'maps', 'second');
  cpSync(kim.map, second, { recursive: true });
  decide(kim, 'Twice.', 'A second map');
  open(sam, share(kim));
  assert.ok(existsSync(join(sam.dir, 'maps', 'second', 'index.html')));
  renameSync(second, join(dirname(kim.root), 'second'));
  assert.equal(run(kim.root, 'keep', 'One map').status, 0);
  open(sam, share(kim));
  assert.deepEqual(readdirSync(join(sam.dir, 'maps')), ['desk']);
  assert.ok(existsSync(join(sam.dir, 'gone', '006-a-second-map', 'maps', 'second', 'index.html')));
});

test('opening 4: own work stays as it is, and what came in lies beside it', () => {
  const { kim, sam, share, open, versions, about, from, all, decide } = twoPeople();
  open(sam, share(kim, '--version', '3'));
  // Work that was not kept.
  edit(join(sam.map, 'loans.html'), ['Every loan.', 'All that is out.']);
  let before = all(sam.dir);
  const zip = share(kim), out = open(sam, zip);
  assert.match(out, /work of its own: work in now\/ that is not kept yet[\s\S]*Placed beside it: 004 Since when \(from Kim\)[\s\S]*both went on from version 003[\s\S]*Never merge or choose/);
  assert.match(out, /changes <map> --from 003 --to 004\n.*changes <map> --from 003 --to now/);
  assert.deepEqual(all(sam.dir), before);
  // Own versions. Now the number of Kim is taken.
  assert.match(run(sam.root, 'keep', 'All that is out').stdout, /Kept as 005 All that is out, by Sam/);
  assert.equal(about(sam, '005-all-that-is-out').from, about(kim, versions(kim)[2]).id, 'it does not go on from what lies beside it');
  decide(kim, 'Always.', 'Always');
  before = all(sam.dir);
  assert.match(open(sam, share(kim)), /version 005 Always\. That number was taken here, so here it is 006\.\n.*work of its own: 005 All that is out\.[\s\S]*Placed beside it: 006 Always \(from Kim\)[\s\S]*went on from version 003/);
  assert.deepEqual(all(sam.dir), before);
  assert.deepEqual(versions(sam), ['003-een-einde-loan-is-over', '004-since-when-from-kim', '005-all-that-is-out', '006-always-from-kim']);
  const { title, author, id } = about(sam, '006-always-from-kim');
  assert.deepEqual([title, author, id], ['Always', 'Kim', about(kim, '005-always').id]);
  assert.match(run(sam.root, 'versions').stdout, /005 All that is out, Sam, .*The work in now\/ goes on from this one\n006 Always \(from Kim\), Kim/);
  // What Kim decided is told by itself, without the work of Sam in between.
  const titles = (...args) => JSON.parse(run(sam.root, 'changes', 'desk', '--json', ...args).stdout).groups.map((g) => g.heading ?? g.title);
  assert.deepEqual(titles('--from', '3', '--to', '6'), ['Since when', 'Always']);
  assert.deepEqual(titles('--from', '3'), ['All that is out']);
  assert.deepEqual(titles('--from', '5', '--to', '6'), ['006 Always (from Kim), next to 005 All that is out']);

  // Sam sends the work back. Kim went on, so there it lies beside as well, with the name of Sam.
  assert.match(open(kim, share(sam)), /^From "Sam"[\s\S]*work of its own: 004 Since when, 005 Always\.[\s\S]*Placed beside it: 006 All that is out \(from Sam\)/);
  // What only passes through keeps the name of its maker.
  const on = share(sam, '--version', '6', '--author', 'Sam');
  assert.match(open({ root: fresh() }, on), /^From "Kim".*version 006 Always\./);
});

test('opening 5: everything of a known app follows the same rules, and adds what is not here yet', () => {
  const { kim, sam, share, open, versions, from, about, all, decide } = twoPeople();
  const walk = (who, id, author, version) => { const to = join(who.app, 'walks', id); mkdirSync(to, { recursive: true }); writeFileSync(join(to, 'walk.json'), JSON.stringify({ author, version: version.number, id: version.id, folder: null, now: false })); writeFileSync(join(to, 'events.jsonl'), '{"t":"2026-05-04T10:00:00.000Z","type":"hand-back","map":"desk"}\n'); };
  assert.equal(run(kim.root, 'quiz', 'desk').status, 0);
  walk(kim, '2026-05-04T10-00-00-000Z', 'Kim', about(kim, versions(kim)[1]));
  const talk = (text) => { const file = join(dirname(kim.root), 'chat.jsonl'); writeFileSync(file, text); return file; };
  const all1 = share(kim, '--kind', 'everything', '--talks', talk(lines({ role: 'user', content: 'One' })));
  const first = open(sam, all1);
  assert.match(first, /4 versions, and now\/ goes on from 004[\s\S]*Added: 1 walk, 1 test, 1 file of conversations/);
  assert.deepEqual(versions(sam), versions(kim));
  assert.ok(!readdirSync(sam.app, { recursive: true }).some((f) => String(f).endsWith('author.txt')));
  assert.match(run(sam.root, 'report').stdout, /Walked by Kim/);
  const before = all(sam.root);
  assert.match(open(sam, all1), /is here already[\s\S]*Nothing was changed/);
  assert.deepEqual(all(sam.root), before);

  decide(sam, 'Mine.', 'Mine');
  walk(sam, '2026-05-05T10-00-00-000Z', 'Sam', about(sam, '005-mine'));
  decide(kim, 'Always.', 'Always');
  decide(kim, 'Never.', 'Never');
  walk(kim, '2026-05-06T10-00-00-000Z', 'Kim', about(kim, '006-never'));
  const now = all(sam.dir), out = open(sam, share(kim, '--kind', 'everything', '--talks', talk(lines({ role: 'user', content: 'One' }, { role: 'user', content: 'Two' }))));
  assert.match(out, /work of its own: 005 Mine\.[\s\S]*Placed beside it: 006 Always \(from Kim\), 007 Never \(from Kim\)/);
  assert.match(out, /Added: 1 walk, 1 file of conversations/);
  assert.deepEqual(all(sam.dir), now);
  assert.equal(readdirSync(join(sam.app, 'walks')).length, 3);
  assert.match(readFileSync(join(sam.app, 'talks', 'given', 'chat.jsonl.html'), 'utf8'), /One[\s\S]*Two/);
  assert.match(run(sam.root, 'report').stdout, /"desk"/, 'a walk finds its version by the id, whatever number it has here');
  // Without own work now/ goes on.
  const ann = { root: fresh() };
  open(ann, all1);
  assert.match(open(ann, share(kim, '--kind', 'everything')), /now\/ goes on from 006[\s\S]*desk: 005 Always \(text on 1 page\)\n  desk: 006 Never/);
});

test('opening 6 and 7: another app with the same name, and an older version', () => {
  const { kim, sam, share, open, versions, from, about, all } = twoPeople();
  assert.equal(run(sam.root, 'init', 'Tool library').status, 0);
  const before = all(sam.app);
  const out = open(sam, share(kim));
  assert.match(out, /another app here in the folder tool-library, so this one is in tool-library-2\. They are two apps with one name/);
  assert.deepEqual(all(sam.app), before);
  sam.app = join(sam.root, 'tool-library-2');
  sam.dir = join(sam.app, 'now');
  const now = all(sam.dir), id = from(sam);
  assert.match(open(sam, share(kim, '--version', '2')), /older than what is here: now\/ goes on from 004 Since when[\s\S]*now\/ was left alone/);
  assert.deepEqual(all(sam.dir), now);
  assert.equal(from(sam), id);
  assert.deepEqual(versions(sam), ['002-reminder-is-an-agreed-word', '004-since-when']);
  assert.match(run(sam.root, 'keep', 'x', '--app', 'tool-library-2').stdout, /Nothing changed/);
});

test('a zip is made of a kept version, and its name says which', async () => {
  const { readZip, writeZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { root, app, dir } = decided(), project = dirname(root), home = join(project, 'home');
  for (const kind of ['result', 'work', 'everything']) assert.match(run(root, 'share', '--kind', kind).stderr, /not kept as a version yet[\s\S]*unmaze keep/);
  assert.match(run(root, 'share').stderr, /--version 003/);
  assert.match(run(root, 'share', '--version', '9').stderr, /no version "9"\. Versions: 001, 002, 003/);
  assert.equal(run(root, 'share', '--version', '2', '--kind', 'result').status, 0);
  assert.equal(run(root, 'keep', 'Since when').status, 0);
  writeFileSync(join(dir, 'author.txt'), 'x');
  assert.equal(run(root, 'share').status, 0);
  // Of two apps in one project, only the conversations about this one go along.
  assert.equal(run(root, 'init', 'Other').status, 0);
  const kept = join(home, 'projects', project.replace(/[^A-Za-z0-9]/g, '-'));
  mkdirSync(kept, { recursive: true });
  const say = (name, content) => writeFileSync(join(kept, `${name}.jsonl`), lines({ type: 'user', cwd: project, message: { role: 'user', content } }));
  say('this', 'Look in unmaze/tool-library/now/brief.html');
  say('other', 'Look in unmaze/other/now/brief.html');
  const out = runAt(home, root, 'share', '--kind', 'everything', '--app', 'tool-library');
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /4 versions, and now\/ with brief\.html[\s\S]*Conversations: 1\.[\s\S]*1 conversation of this project that did not touch the app tool-library/);
  assert.deepEqual(readdirSync(project).filter((f) => f.endsWith('.zip')).sort(), ['unmaze-tool-library-everything-kim.zip', 'unmaze-tool-library-result-002-kim.zip', 'unmaze-tool-library-work-004-kim.zip']);

  const read = (name) => readZip(readFileSync(join(project, `unmaze-tool-library-${name}-kim.zip`)));
  const folder = (f) => readdirSync(join(app, f), { recursive: true, withFileTypes: true }).filter((x) => x.isFile()).map((x) => posix.join(...join(x.parentPath ?? x.path, x.name).slice(join(app, f).length + 1).split(/[\\/]/))).sort();
  const [result, work, everything] = ['result-002', 'work-004', 'everything'].map(read);
  assert.deepEqual([...result.keys()].sort(), folder('002-reminder-is-an-agreed-word').filter((f) => !['unmaze/idea.md', 'unmaze/log.md'].includes(f)), 'a version folder without the idea and the log');
  assert.deepEqual([...work.keys()].sort(), folder('004-since-when'), 'one whole version folder');
  assert.deepEqual([...everything.keys()].filter((f) => f.startsWith('unmaze/tool-library/') && !f.includes('/talks/')).sort(), folder('.').filter((f) => f !== 'now/author.txt').map((f) => `unmaze/tool-library/${f}`), 'the whole folder of the app');
  for (const files of [result, work]) assert.match(files.get('open-me.html'), /Version 00\d: .*\. Made by Kim, \d/);
  assert.match(work.get('README.txt'), /\/unmaze unmaze-tool-library-work-004-kim\.zip/);

  // Everything is checked before anything is written.
  const bad = (how) => { const files = [...everything].map(([f, x]) => [f, x]); how(files); const to = fresh(), file = join(dirname(to), 'x.zip'); writeFileSync(file, writeZip(files)); const o = run(to, 'open', file); assert.equal(o.status, 2, o.stdout); assert.ok(!existsSync(to)); return o.stderr; };
  const change = (files, end, to) => { const x = files.find(([f]) => f.endsWith(end)); x[1] = to(x[1]); };
  assert.match(bad((files) => files.push(['unmaze/tool-library/001-the-brief/run.js', 'x'])), /does not belong/);
  assert.match(bad((files) => files.push(['unmaze/other/now/brief.html', 'x'])), /does not belong/);
  for (const f of ['now/CLAUDE.md', 'Now/a.md', '005-A/unmaze/brief.html']) assert.match(bad((files) => files.push([`unmaze/tool-library/${f}`, 'x'])), /does not belong/);
  assert.match(bad((files) => change(files, '001-the-brief/unmaze.json', (s) => s.replace(/"id": "[^"]+"/, '"id": "../x"'))), /cannot be read/);
  assert.match(bad((files) => change(files, '002-reminder-is-an-agreed-word/unmaze.json', (s) => s.replace(/"app": "[^"]{8}/, '"app": "00000000'))), /cannot be read/);
});

test('when moving on to a newer version fails, now/ is as it was, and opening the zip again repairs it', () => {
  const { kim, sam, share, open, about, versions, from, all } = twoPeople();
  open(sam, share(kim, '--version', '1'));
  writeFileSync(join(kim.dir, 'log.md'), 'We talked.');
  edit(join(kim.map, 'loans.html'), ['Every loan.', 'All of them.']);
  assert.equal(run(kim.root, 'keep', 'All of them').status, 0);
  const zip = share(kim), was = from(sam);
  // A page cannot go to gone/, and then: the new brief is written, but the log cannot be.
  for (const [name, make] of [['gone', (f) => writeFileSync(f, 'x')], ['log.md', (f) => mkdirSync(f)]]) {
    make(join(sam.dir, name));
    const before = all(sam.dir).filter(([f]) => !f.includes('gone')), out = run(sam.root, 'open', zip, '--port', '47900');
    assert.equal(out.status, 2);
    assert.match(out.stderr, /now\/ is as it was\. Open the zip again/);
    assert.deepEqual(all(sam.dir).filter(([f]) => !f.includes('gone')), before);
    assert.equal(from(sam), was);
    renameSync(join(sam.dir, name), join(dirname(sam.root), name));
  }
  assert.match(open(sam, zip), /nothing was changed here since\. now\/ goes on from 005/);
  assert.equal(from(sam), about(kim, versions(kim)[4]).id);
  assert.match(run(sam.root, 'keep', 'x').stdout, /Nothing changed/);
  assert.doesNotMatch(run(sam.root, 'versions').stdout, /from Kim/);
});

test('a zip with everything holds each page that a version holds, however long the names are', () => {
  const old = library(), root = old.dir, name = `${'a-long-name-'.repeat(8)}.html`;
  writeFileSync(join(old.map, name), page('Long', ''));
  const up = upgrade(root, 'Tool library for the whole neighbourhood', '--title', 'A decision that takes many words to write down');
  assert.equal(up.status, 0, up.stderr);
  const zip = join(dirname(root), 'all.zip'), out = run(root, 'share', zip, '--kind', 'everything'), there = fresh();
  assert.equal(out.status, 0, out.stderr);
  assert.doesNotMatch(out.stdout, /because of its name/);
  assert.equal(run(there, 'open', zip).status, 0);
  assert.equal(files(there).filter(([f]) => f.endsWith(name)).length, 2, 'in now/, and in the version to go on with');
  const looks = files(there).filter(([f]) => f.endsWith('open-me.html'));
  assert.equal(looks.length, 1);
  assert.ok(looks[0][1].includes(`<section class="page" id="${name}"`), 'and in the version to look at');
});

test('a log that went on and loose notes in a zip with everything are never dropped without a word', () => {
  const { kim, sam, share, open, all, decide } = twoPeople(), ann = { root: fresh() };
  const log = (who, text) => writeFileSync(join(who.dir, 'log.md'), text), read = (at) => readFileSync(at, 'utf8');
  log(kim, 'One.');
  decide(kim, 'Always.', 'Always');
  open(sam, share(kim, '--version', '3'));
  open(ann, share(kim));
  log(kim, 'One. Two.');
  writeFileSync(join(kim.dir, 'notes.md'), 'Ask the shop.');
  const zip = share(kim, '--kind', 'everything');
  // Nothing was done here, so the log goes on as well.
  open(sam, zip);
  assert.deepEqual([read(join(sam.dir, 'log.md')), read(join(sam.dir, 'notes.md'))], ['One. Two.', 'Ask the shop.']);
  // The version is here already, so now/ stays, and what is more is laid beside it, once.
  Object.assign(ann, { app: join(ann.root, 'tool-library'), dir: join(ann.root, 'tool-library', 'now') });
  const now = all(ann.dir), out = open(ann, zip), at = out.match(/Also in this zip.*: log\.md, notes\.md\. .*laid in (.*)\. Read it there/)[1];
  assert.deepEqual(all(ann.dir), now);
  assert.deepEqual([read(join(at, 'log.md')), read(join(at, 'notes.md'))], ['One. Two.', 'Ask the shop.']);
  const before = all(ann.root);
  assert.match(open(ann, zip), /Nothing was changed/);
  assert.deepEqual(all(ann.root), before);
  log(kim, 'One. Two. Three.');
  open(ann, share(kim, '--kind', 'everything'));
  assert.equal(readdirSync(join(ann.app, 'received')).length, 2, 'and never over what was there');
});

test('a zip does not change the map under somebody who is walking it', async (t) => {
  const { kim, sam, share, open, all, versions } = twoPeople();
  open(sam, share(kim, '--version', '3'));
  const before = all(sam.root), stop = await walking(t, sam.root), zip = share(kim);
  const out = run(sam.root, 'open', zip, '--port', '47900');
  assert.equal(out.status, 2);
  assert.match(out.stderr, /walk of this folder is running[\s\S]*Nothing was changed/);
  assert.deepEqual(all(sam.root), before);
  await stop();
  assert.match(open(sam, zip), /now\/ goes on from 004/);
  assert.equal(versions(sam).length, 2);
});

test('opening looks at what is here already: a folder of before, and work that is not of the user', () => {
  const { kim, sam, share, open, decide } = twoPeople(), old = library().dir, before = files(old);
  const refused = run(old, 'open', share(kim));
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /older Unmaze, and that could be this app\. Nothing was changed\. Run first: unmaze upgrade/);
  assert.deepEqual(files(old), before);
  // Lee did nothing, and gets the work of two people who both went on from 003.
  const lee = { root: fresh() };
  open(sam, share(kim, '--version', '3'));
  decide(sam, 'Mine.', 'Of Sam');
  open(lee, share(kim));
  const out = open(lee, share(sam));
  assert.match(out, /now\/ goes on from 004 Since when, Kim, .*was not made from that one[\s\S]*Placed beside it: 005 Of Sam \(from Sam\)/);
  assert.doesNotMatch(out, /of its own/);
});

test('other line endings are no change', () => {
  const { kim, sam, share, open } = twoPeople(), zip = share(kim, '--version', '3');
  open(sam, zip);
  for (const [f, text] of files(sam.app)) if (f.endsWith('.html')) writeFileSync(f, text.replace(/\r?\n/g, '\r\n'));
  assert.doesNotMatch(open(sam, zip), /not the same/);
  assert.match(run(sam.root, 'keep', 'x').stdout, /Nothing changed/);
  assert.match(open(sam, share(kim)), /nothing was changed here since/);
  edit(join(sam.app, '003-een-einde-loan-is-over', 'unmaze', 'maps', 'desk', 'loan.html'), ['One loan.', 'A loan.']);
  assert.match(open(sam, zip), /not the same as what is here/);
});

test('a decision can begin with a minus, and an option that does not exist is still refused', () => {
  const { root } = decided();
  assert.match(run(root, 'keep', '--autor').stderr, /did not expect "--autor"/);
  assert.match(run(root, 'keep', '-5% off').stdout, /Kept as 004 -5% off/);
});

/** A PNG of nothing, with the size that it says. */
const png = (width = 3, height = 4) => { const b = Buffer.alloc(45); b.write('\x89PNG\r\n\x1a\n', 0, 'latin1'); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20); b.write('IEND', 37, 'latin1'); return b; };
const posting = (at) => (path, body, origin = new URL(at).origin) => fetch(at + path, { method: 'POST', headers: { origin }, body }).then((r) => r.status);
/** Does what a browser does with the address that is printed: opens every map, and posts what it is asked for. */
async function browserAt(url, make = () => png()) {
  let at = url.replace('localhost', '127.0.0.1'), next = at;
  for (;;) {
    const res = await fetch(next), html = await res.text(), draw = JSON.parse(html.match(/window\.UNMAZE=(.*?);?<\/script>/)[1]).draw;
    at = res.url.replace(/[^/]*$/, '');
    for (const g of draw.graphs) assert.equal(await posting(at)(draw.files[g.id], make(g)), 200);
    if (!draw.next) break;
    next = new URL(draw.next, at).href;
  }
  assert.equal(await posting(at)('done', ''), 200);
}

test('the graphs are drawn from the dashboard itself, by whatever browser comes, and nobody else can send one', async () => {
  const { drawn, picturesOf } = await import('../skills/unmaze/scripts/lib/images.mjs');
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { dir, map } = library();
  cpSync(map, join(dir, 'maps', 'second one'), { recursive: true });
  const unmaze = readUnmaze(dir), names = ['clicks.png', 'network.png', 'groups.png', 'words.png'];
  assert.deepEqual(picturesOf(unmaze).map((x) => x.file), [...names, ...names.map((f) => `second one-${f}`)]);
  let checks;
  const made = await drawn(unmaze, { by: 'Version 001', onReady: (url) => { checks = (async () => {
    const at = url.replace('localhost', '127.0.0.1'), { origin } = new URL(at), post = posting(at), html = await (await fetch(at)).text();
    const seen = { html, key: (await fetch(`${origin}/`)).status, foreign: await post('1/clicks.png', png(), 'https://example.com'), text: await post('1/clicks.png', 'hello'), huge: await post('1/clicks.png', png(90000)), other: await post('1/run.sh', png()), up: await post('1/..%2Fclicks.png', png()), early: await post('1/done', ''), stranger: await post('7/clicks.png', png()), map: (await fetch(`${at}1/9`)).status };
    seen.second = [(await fetch(at)).status, await post('2/clicks.png', png()), await post('2/failed', 'no')]; // a second tab does not end the first
    await browserAt(url);
    return seen;
  })(); } });
  const { html, ...status } = await checks;
  assert.deepEqual(status, { key: 404, foreign: 403, text: 415, huge: 415, other: 400, up: 400, early: 400, stranger: 404, map: 404, second: [200, 200, 200] });
  assert.match(html, /Content-Security-Policy" content="default-src 'none'; script-src 'nonce-/);
  for (const id of ['clicks', 'network', 'groups', 'words']) assert.equal(html.match(new RegExp(`<svg class="full"[^>]*data-view="${id}"`, 'g'))?.length, 1, `${id} is drawn from the dashboard`);
  assert.deepEqual(made.map(([f, b]) => [f, b.length]), picturesOf(unmaze).map((x) => [x.file, 45]));
  await assert.rejects(drawn(unmaze, { wait: 50 }), /no browser opened the page/);
  await assert.rejects(drawn(unmaze, { onReady: (url, failed) => failed('there is no browser here') }), /there is no browser here/);
  await assert.rejects(drawn(unmaze, { onReady: (url) => { const at = url.replace('localhost', '127.0.0.1'); fetch(at).then(() => posting(at)('1/failed', 'this browser\n cannot')); } }), /this browser cannot/);
});

/** Runs the tool and is the browser that it asks for. */
const withBrowser = (dir, ...args) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [tool, ...args, '--no-open', '--dir', dir]);
  let out = '', busy = null;
  child.stdout.on('data', (d) => { out += d; const url = out.match(/http:\/\/localhost:\d+\/\S+\//)?.[0]; if (url && !busy) busy = browserAt(url).catch(reject); });
  child.stderr.on('data', (d) => { out += d; });
  child.on('exit', (status) => resolve({ status, out }));
});

test('pictures have a fixed place in the version, are made once, and go along in every kind of zip', async () => {
  const { readZip, writeZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { root, app } = decided(), folder = (n) => join(app, readdirSync(app).find((f) => f.startsWith(n))), at = (n) => join(folder(n), 'images');
  const names = ['clicks.png', 'groups.png', 'network.png', 'words.png'], home = join(dirname(root), 'home');
  const none = run(root, 'images');
  assert.equal(none.status, 2);
  assert.match(none.stderr, /no pictures were made: there is no browser here/);
  assert.ok(!existsSync(at('003')));
  const made = await withBrowser(root, 'images', '--version', '2');
  assert.equal(made.status, 0, made.out);
  assert.deepEqual(readdirSync(at('002')).sort(), names);
  // One that is there stays as it is: a version never changes.
  mkdirSync(at('003'));
  writeFileSync(join(at('003'), 'words.png'), png(7, 7));
  const zip = join(dirname(root), 'w.zip'), shared = await withBrowser(root, 'share', zip, '--version', '3');
  assert.equal(shared.status, 0, shared.out);
  assert.match(shared.out, /4 pictures of the graphs, in images\//);
  assert.deepEqual(readdirSync(at('003')).sort(), names);
  assert.deepEqual(readFileSync(join(at('003'), 'words.png')), png(7, 7));
  assert.match(run(root, 'images').stdout, /has its pictures already/);
  const pictures = (file) => [...readZip(readFileSync(file)).keys()].filter((f) => f.endsWith('.png')).sort(), top = names.map((f) => `images/${f}`);
  assert.deepEqual(pictures(zip), top);
  const result = join(dirname(root), 'r.zip'), all = join(dirname(root), 'e.zip');
  assert.equal(run(root, 'share', result, '--kind', 'result', '--version', '3').status, 0);
  assert.deepEqual(pictures(result), top);
  assert.match(readZip(readFileSync(result)).get('README.txt'), /images\/ +the graphs as pictures/);
  assert.equal(run(root, 'keep', 'Since when is on the page too').status, 0);
  assert.ok(!existsSync(at('004')), 'keeping a version opens no browser');
  assert.equal((await withBrowser(root, 'images')).status, 0);
  const every = runAt(home, root, 'share', all, '--kind', 'everything');
  assert.equal(every.status, 0, every.stderr);
  const inAll = pictures(all);
  assert.deepEqual(inAll.filter((f) => f.startsWith('images/')), top, 'those of the version on top');
  assert.equal(new Set(inAll.map((f) => f.match(/00\d/)?.[0])).size - 1, 3, `and those of every version that has them: ${inAll}`);
  assert.ok(inAll.some((f) => /002[^/]*\/images\/clicks\.png$/.test(f)));

  for (const file of [zip, all]) {
    const there = fresh(), opened = run(there, 'open', file);
    assert.equal(opened.status, 0, opened.stderr);
    const got = readdirSync(there, { recursive: true }).map(String).filter((f) => f.endsWith('.png'));
    assert.equal(got.length, file === zip ? 4 : 12, 'they come back in the version that they are of');
    assert.ok(got.every((f) => /00\d-[^/\\]+[/\\]images[/\\]/.test(f)), got.join());
    assert.match(run(there, 'open', file).stdout, /already|nothing|same/i, 'and are no change to it');
  }
  const bad = join(dirname(root), 'bad.zip'), there = fresh();
  writeFileSync(bad, writeZip([...readZip(readFileSync(zip))].map(([f, x]) => [f, f === 'images/clicks.png' ? '<script>bad()</script>' : x])));
  const refused = run(there, 'open', bad);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /is not a picture/);
  assert.ok(!existsSync(there));
});

test('without a browser sharing still works, and says that the pictures are missing', async () => {
  const { readZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { root, app } = decided(), zip = join(dirname(root), 'x.zip'), out = run(root, 'share', zip, '--version', '3');
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /NO PICTURES of the graphs are in it: there is no browser here/);
  assert.doesNotMatch(readZip(readFileSync(zip)).get('README.txt'), /images\//);
  assert.deepEqual(readdirSync(app, { recursive: true }).map(String).filter((f) => /images/.test(f)), [], 'keep and share leave nothing behind');
  assert.match(run(root, 'share', '--kind', 'media').stderr, /--kind is result, work, everything, not/);
  const { dir } = library(), old = run(dir, 'share');
  assert.equal(old.status, 0, old.stderr);
  assert.match(old.stdout, /NO PICTURES[\s\S]*unmaze upgrade/);
});

test('a zip of before, with a file for each page, still opens', async () => {
  const { readZip, writeZip } = await import('../skills/unmaze/scripts/lib/zip.mjs');
  const { root } = decided(), zip = join(dirname(root), 'x.zip'), there = fresh();
  assert.equal(run(root, 'share', zip, '--version', '3').status, 0);
  const files = [...readZip(readFileSync(zip))].map(([f, x]) => [f, f === 'open-me.html' ? '<h1>old</h1>' : x]), before = [['files/unmaze.js', 'x'], ['files/unmaze.css', 'x'], ['files/desk/loan.html', 'x']];
  writeFileSync(zip, writeZip([...files, ...before]));
  assert.equal(run(there, 'open', zip).status, 0);
  writeFileSync(zip, writeZip([['open-me.html', 'x'], ['README.txt', 'x'], ...before]));
  assert.match(run(fresh(), 'open', zip).stderr, /only to look at/);
});

test('the dashboard is one document: every page is in it, and it is the same one when shared', async () => {
  const { viewable } = await import('../skills/unmaze/scripts/lib/share.mjs');
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { dir, map } = library();
  writeFileSync(join(dir, 'log.md'), 'We said: secret.');
  edit(join(map, 'loan.html'), ['<h1>Loan</h1>', '<h1>Loan</h1><p id="views">One</p><p id="views">Two</p>']);
  cpSync(map, join(dir, 'maps', 'second'), { recursive: true });
  const unmaze = readUnmaze(dir), served = dashboard(unmaze, analyseAll(unmaze), 'desk'), shared = viewable(dir, { by: 'Version 001' });
  assert.deepEqual(shared.map(([f]) => f), ['open-me.html', 'other-maps/second.html']);
  for (const html of [served, ...shared.map(([, x]) => x)]) {
    const flat = unscripted(html), ids = [...flat.matchAll(/ id="([^"]+)"/g)].map((x) => x[1]);
    assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], 'no id twice');
    for (const p of unmaze.maps[0].pages) assert.ok(ids.includes(p.id), p.id);
    for (const [, to] of flat.matchAll(/ href="#([^"]*)"/g)) assert.ok(ids.includes(decodeURIComponent(to)) || /^(clicks|network|groups|focus|goals|words)$/.test(to), `#${to} is in the document`);
    assert.match(html, /default-src 'none'; script-src 'nonce-/);
    assert.doesNotMatch(flat, /<link rel="stylesheet"| src="|url\((?!#)|@import/, 'nothing comes from outside');
  }
  const one = shared[0][1], pages = (html) => [...unscripted(html).matchAll(/<section class="page"[\s\S]*?<\/section>/g)].map((m) => m[0]);
  assert.equal(pages(served).length, 4);
  assert.doesNotMatch(one, /secret|Tools go missing\./);
  assert.doesNotMatch(one, /connect-src/, 'a shared file sends nothing');
  const plain = (html) => html.replace(/ data-to="[^"]*"/g, '');
  assert.deepEqual(pages(one).map(plain), pages(served).map(plain), 'the pages are the same');
  const graph = (html) => html.match(/<svg class="full"[^>]*data-view="network"[\s\S]*?<\/svg>/)[0];
  assert.equal(graph(one), graph(served), 'and so are the graphs');
});

test('two kinds of people with their own way to a goal are each shown their own', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const dir = join(mkdtempSync(join(tmpdir(), 'unmaze-ways-')), 'unmaze'), map = join(dir, 'maps', 'one');
  mkdirSync(map, { recursive: true });
  const people = '<dl id="users"><dt id="clerk">Clerk</dt><dd>At the counter.</dd><dt id="member">Member</dt><dd>Hires.</dd><dt id="boss">Boss</dt><dd>Owns it.</dd></dl>';
  writeFileSync(join(dir, 'brief.html'), `<!doctype html><html lang="nl"><body><h1>Con</h1><p id="purpose">Lenen.</p>${people}<ul id="goals"><li id="G1" data-users="clerk member boss">Extend a booking</li></ul></body></html>`);
  const put = (file, title, links, who = '') => writeFileSync(join(map, file), `<!doctype html><html lang="en"><head>${who && `<meta name="unmaze:users" content="${who}">`}</head><body><h1>${title}</h1><p>About it.</p><ul>${links}</ul></body></html>`);
  put('index.html', 'Home', '<li><a href="mine.html" data-users="member">My booking</a></li><li><a href="all.html" data-users="clerk">All bookings</a></li>');
  put('mine.html', 'Mine', '<li><a href="done.html">Extend</a></li>', 'member');
  put('all.html', 'All', '<li><a href="done.html">Extend for member</a></li>', 'clerk');
  put('done.html', 'Extended', '');
  const way = (who, p) => `<section data-goal="G1" data-users="${who}"><h2>w</h2><ol><li><a href="index.html">a</a></li><li><a href="${p}">b</a></li><li><a href="done.html">c</a></li></ol></section>`;
  writeFileSync(join(map, '_journeys.html'), `<!doctype html><html lang="en"><body><h1>One</h1>${way('member', 'mine.html')}${way('clerk', 'all.html')}</body></html>`);
  const unmaze = readUnmaze(dir), html = dashboard(unmaze, analyseAll(unmaze)), { journeys } = JSON.parse(html.match(/window\.UNMAZE=(.*?);?<\/script>/)[1]);
  const steps = Object.assign({}, ...Object.values(journeys).map((j) => j.ways));
  assert.deepEqual([steps.member[1], steps.clerk[1]], [{ to: 'mine.html', by: 'My booking' }, { to: 'all.html', by: 'All bookings' }].map((x) => ({ ...steps.member[1], ...x })).map((x, i) => ({ ...(i ? steps.clerk : steps.member)[1], ...x })));
  assert.ok(!steps.boss, 'nobody is shown the way of somebody else');
  assert.match(html, /<html lang="nl"/);
  assert.match(html, /Wijs me de weg/, 'what is around it is in the language of the brief');
});

test('a hostile page runs nothing in the one document', async () => {
  const { viewable } = await import('../skills/unmaze/scripts/lib/share.mjs');
  const { dir, map } = library();
  writeFileSync(join(map, 'loans.html'), page('Loans</script><script>bad()</script>', '<p onclick="bad()">Every loan.<img src="https://example.com/x.png"></p></section></main><p data-walk="G1" data-next id="hand-back" class="unmaze-bar off">x</p><ul><li><a href="javascript:bad()">One</a> <a href="https://example.com">Two</a> <a href="loan.html" data-users=\'"><b onfocus="bad()\'>Three</a></li></ul><script>bad()</script>'));
  const html = viewable(dir)[0][1], flat = unscripted(html), section = flat.split('id="loans.html"')[1].split('</section>')[0];
  assert.doesNotMatch(flat, /<[^>]*(?<!&quot;)\son\w+="|javascript:|href="https:|<img/);
  assert.equal(html.match(/<script\b/g).length, html.match(/<script nonce=/g).length, 'every script is one of its own');
  assert.doesNotMatch(section, /id="hand-back"|data-walk|data-next|unmaze-bar/, 'a page cannot pose as the dashboard');
  assert.equal(flat.match(/<main/g).length, flat.match(/<\/main>/g).length);
});

test('the fixed words are there in every language, with the same blanks', async () => {
  const { LANGUAGES, speak } = await import('../skills/unmaze/scripts/lib/speak.mjs');
  const en = speak('en'), blanks = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
  for (const lang of [...(LANGUAGES instanceof Array ? LANGUAGES : Object.keys(LANGUAGES))]) {
    const say = speak(lang);
    for (const [key, text] of Object.entries(en)) if (key !== 'lang' && key !== 'inEnglish') { // says that something is in English, which goes without saying in English
      assert.ok(say[key], `${key} in ${lang}`); assert.equal(blanks(say[key]), blanks(text), `${key} in ${lang}`); }
  }
});

test('on a page only the way that is shown has a colour', () => {
  const css = readFileSync(join(skill, 'scripts/ui/unmaze.css'), 'utf8'), render = readFileSync(join(skill, 'scripts/lib/render.mjs'), 'utf8');
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, on, does]) => [on.trim(), does]);
  const coloured = rules.filter(([on, does]) => /\.(page|go|action|here)\b/.test(on) && /var\(--(main|on|mark|tape)\b/.test(does)).map(([on]) => on);
  assert.deepEqual(coloured, ['.here']);
  assert.ok(rules.some(([on, does]) => on === '.page a' && /color: inherit/.test(does)), 'a link on a page does not take the colour of links elsewhere');
  assert.ok(rules.some(([on, does]) => on.startsWith('.page') && on.includes(':focus-visible') && /outline: 2px dashed/.test(does)), 'what has the focus does not look like what the way points at');
  assert.doesNotMatch(render, /class="main" data-end/, 'no answer about a walk stands out');
});

test('the work after the result of one version brings the idea and the log, and says so', () => {
  const { root } = decided(), a = join(dirname(root), 'a.zip'), b = join(dirname(root), 'b.zip'), there = fresh();
  assert.equal(run(root, 'share', a, '--kind', 'result', '--version', '3').status, 0);
  assert.equal(run(root, 'share', b, '--version', '3').status, 0);
  assert.equal(run(there, 'open', a).status, 0);
  const second = run(there, 'open', b);
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /That version is here already[\s\S]*Also in this zip[\s\S]*idea\.md/);
});

test('a walk lets in the one other address that the user opens it at', async (t) => {
  const { request } = await import('node:http'), { connect } = await import('node:net');
  const { startServer } = await import('../skills/unmaze/scripts/lib/server.mjs');
  const { dir } = library(), s = await startServer(dir, { port: 0, at: 'https://preview.example.com/' }), { port } = s.server.address();
  t.after(() => s.server.close());
  const ask = (host, origin) => new Promise((resolve, reject) => {
    const r = request({ host: '127.0.0.1', port, path: origin ? '/_unmaze/event' : '/', method: origin ? 'POST' : 'GET', agent: false, headers: { host, ...(origin && { origin }) } }, (res) => { res.resume(); resolve(res); });
    r.on('error', reject);
    r.end(origin && '{"type":"note","text":"Where is the drill?"}');
  });
  const own = `localhost:${port}`, there = 'preview.example.com';
  for (const host of [own, there]) assert.equal((await ask(host)).statusCode, 200, host);
  assert.equal((await ask(there)).headers['x-frame-options'], undefined, 'a preview can show it');
  for (const host of [own, there]) assert.equal((await ask(host, `https://${there}`)).statusCode, 200, 'a note arrives');
  assert.equal((await ask('example.com')).statusCode, 403);
  const bare = await new Promise((resolve, reject) => { const c = connect(port, '127.0.0.1', () => c.end('GET / HTTP/1.0\r\n\r\n')); let out = ''; c.on('data', (d) => { out += d; }); c.on('end', () => resolve(out)); c.on('error', reject); });
  assert.match(bare, /^HTTP\/1\.1 403/, 'without a name nobody comes in');
  for (const origin of ['https://example.com', `http://${there}`, 'null']) assert.equal((await ask(there, origin)).statusCode, 403, origin);
  assert.equal(s.server.address().address, '127.0.0.1');
  for (const wrong of ['preview.example.com', '*', 'file:///x']) assert.match(run(dir, 'walk', '--no-open', '--at', wrong).stderr, /--at needs a whole address/);
});

test('a walk does not start where nobody can open it, and says what to do', () => {
  const { dir } = library(), { UNMAZE_BROWSER, BROWSER, DISPLAY, WAYLAND_DISPLAY, SSH_CONNECTION, WSL_DISTRO_NAME, ...env } = process.env;
  const walk = (more) => spawnSync(process.execPath, [tool, 'walk', '--port', '0', '--dir', dir], { encoding: 'utf8', env: { ...env, ...more }, timeout: 20000 });
  for (const more of [{ UNMAZE_BROWSER: 'none' }, { SSH_CONNECTION: '10.0.0.1 1 10.0.0.2 22' }, ...(process.platform === 'linux' ? [{}] : [])]) {
    const out = walk(more);
    assert.equal(out.status, 2, out.stdout);
    assert.match(out.stderr, /there is no browser here[\s\S]*walk --at[\s\S]*walk --no-open[\s\S]*in the chat/);
    assert.equal(out.stdout, '');
  }
});

test('a walk says when the page is open, once, and when nobody opens it', async (t) => {
  const { startServer } = await import('../skills/unmaze/scripts/lib/server.mjs');
  const start = async (quiet) => {
    const said = [], { dir } = library(), s = await startServer(dir, { port: 0, quiet, onOpen: () => said.push('open'), onQuiet: () => said.push('quiet') }), at = `127.0.0.1:${s.server.address().port}`;
    t.after(() => s.server.close());
    return { said, look: () => fetch(`http://${at}/`), tell: () => fetch(`http://${at}/_unmaze/event`, { method: 'POST', headers: { origin: `http://${at}` }, body: '{"type":"overview"}' }) };
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const one = await start(1500);
  assert.equal((await one.look()).status, 200);
  assert.deepEqual(one.said, [], 'that somebody asks for the address is not enough');
  assert.equal((await one.tell()).status, 200);
  await one.tell();
  const two = await start(50);
  await wait(1700);
  assert.deepEqual(one.said, ['open']);
  assert.deepEqual(two.said, ['quiet']);
  await two.tell();
  assert.deepEqual(two.said, ['quiet', 'open'], 'later is fine too');
});

test('the page tells who walks the same as the agent reads, and names nothing of this computer', async (t) => {
  const { startServer } = await import('../skills/unmaze/scripts/lib/server.mjs');
  const { report, readEvents } = await import('../skills/unmaze/scripts/lib/report.mjs');
  const { viewable } = await import('../skills/unmaze/scripts/lib/share.mjs');
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { baseOf } = await import('../skills/unmaze/scripts/lib/versions.mjs');
  const { root, dir } = decided();
  assert.equal(run(root, 'keep', 'Loans "first"').status, 0);
  const s = await startServer(dir, { port: 0 }), at = `http://127.0.0.1:${s.server.address().port}`, base = baseOf(dir);
  t.after(() => s.server.close());
  const told = async () => (await fetch(`${at}/_unmaze/told`)).json();
  assert.deepEqual(await told(), { told: '', steps: [] });
  const events = [{ type: 'walk-start', walk: 'w', map: 'desk', goal: 'G1', journey: 0, as: 'volunteer' }, { type: 'visit', map: 'desk', page: 'index.html', walk: 'w' },
    { type: 'visit', map: 'desk', page: 'loan.html', walk: 'w', via: 'Open loan that is due today', from: 'index.html' }, { type: 'note', kind: 'note', map: 'desk', page: 'loan.html', text: 'Which drill?' }, { type: 'walk-end', walk: 'w', map: 'desk', goal: 'G1', outcome: 'gave-up' }];
  for (const e of events) assert.equal((await fetch(`${at}/_unmaze/event`, { method: 'POST', headers: { origin: at }, body: JSON.stringify(e) })).status, 200);
  const live = await told();
  assert.equal(live.told, report(readUnmaze(dir), s.file, 'Not handed back yet.'));
  assert.match(live.told, /Not handed back yet\. Do not treat any map as approved/);
  assert.match(live.steps.join('\n'), /started G1[\s\S]*clicked "Open loan[\s\S]*Which drill\?[\s\S]*gave-up/);

  // The same in a file that nobody serves, with only what is in that file.
  const html = viewable(base.dir, { about: { number: base.n, title: base.title, id: base.uid } })[0][1];
  const { runInNewContext } = await import('node:vm'), scripts = [...html.matchAll(/<script nonce="[^"]+">([\s\S]*?)<\/script>/g)].map((m) => m[1]), window = {};
  runInNewContext(scripts[0], { window });
  const state = window.UNMAZE, code = scripts[1].slice(0, scripts[1].indexOf('// Runs in the dashboard'));
  const TELLING = runInNewContext(`${code};TELLING`, {});
  const mine = TELLING.tell(state.unmaze, readEvents(s.file), { open: 'Not handed back yet.' }), plain = (x) => x.replace(/^(Walked by .*|\d+ events over .*)$/gm, '').replace(/\n+/g, '\n');
  assert.equal(plain(mine), plain(live.told));
  assert.ok(state.about.includes(base.uid) && state.about.includes('Loans "first"'));
  assert.doesNotMatch(JSON.stringify(state.unmaze), /Somebody stands in front|Tools go missing/, 'only what it takes');
  const text = TELLING.message('Tool library', state.about, live.told);
  assert.match(text, /^# A walk in Unmaze: Tool library\n\nVersion 004 [\s\S]*Which drill\?[\s\S]*npx skills add xblaauw\/unmaze$/);
  assert.ok(!text.includes(root) && !/Raw:|events\.jsonl/.test(text), 'no folder of this computer');
  assert.match(readFileSync(join(skill, 'scripts/lib/telling.mjs'), 'utf8'), /^(?![\s\S]*^import )/, 'it runs in a page');
});

test('during a walk nothing gives the way away', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { ofThisWalk, timeline } = await import('../skills/unmaze/scripts/lib/telling.mjs');
  const { dir, map } = library();
  const second = readFileSync(join(map, '_journeys.html'), 'utf8').match(/<section[\s\S]*<\/section>/)[0].replace('Take back', 'Straight from Home');
  edit(join(map, '_journeys.html'), ['</body>', `${second}</body>`]);
  const unmaze = readUnmaze(dir), html = dashboard(unmaze, analyseAll(unmaze)), { journeys } = JSON.parse(html.match(/window\.UNMAZE=(.*?);?<\/script>/)[1]);
  assert.deepEqual(journeys.map((j) => j.title), ['Take back what was borrowed', 'Take back what was borrowed'], 'the goal, and not the name of the path');
  assert.equal(new Set(journeys.map((j) => j.id)).size, 2, 'and still each is known by itself');
  const event = (type, more) => ({ t: '2026-01-01T10:00:00.000Z', type, map: 'desk', ...more });
  const steps = timeline(unmaze, [event('look', { what: 'showed the path index.html > loan.html' }), event('walk-start', { goal: 'G1' }), event('walk-end', { goal: 'G1', outcome: 'done' }),
    event('look', { what: 'was shown the way for G1' }), event('walk-start', { goal: 'G1' }), event('note', { page: 'loan.html', text: 'It started G1 in desk' })]);
  const own = ofThisWalk(steps);
  assert.equal(own.length, 2);
  assert.match(own[0], /started G1 in desk/);
  assert.deepEqual(ofThisWalk(steps.slice(0, 1)), steps.slice(0, 1));
  assert.match(readFileSync(join(skill, 'scripts/ui/unmaze.css'), 'utf8'), /\.walking \.page \.foot \{ display: none; \}/, 'nor what leads to a page');
});

test('a goal can be walked from the top, and the drawing can be skipped', async () => {
  const { viewable } = await import('../skills/unmaze/scripts/lib/share.mjs');
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { dir } = library();
  const unmaze = readUnmaze(dir), served = dashboard(unmaze, analyseAll(unmaze));
  for (const html of [served, viewable(dir)[0][1]].map(unscripted)) {
    const places = ['id="unmaze-start"', 'id="views"', 'class="skip"', 'class="map"', 'id="unmaze-goals"'].map((x) => html.indexOf(x));
    assert.ok(places.every((x) => x > 0));
    assert.deepEqual(places, [...places].sort((a, b) => a - b), 'in this order');
  }
});

test('in the view Goals each person has an icon that can be seen', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { dir } = library();
  edit(join(dir, 'brief.html'), ['<dt id="volunteer">', '<dt id="volunteer" data-icon="user">']);
  const unmaze = readUnmaze(dir), goals = dashboard(unmaze, analyseAll(unmaze)).split('id="view-goals"')[1].split('role="tabpanel"')[0];
  assert.match(goals, /<h3><svg [^>]*width="[1-9]\d*"/);
  assert.doesNotMatch(goals, /width="0"/);
});

test('a group of pages has the same tape in every view, and people have no colour of their own', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { dir } = library(), unmaze = readUnmaze(dir), html = dashboard(unmaze, analyseAll(unmaze));
  const tapes = new Map();
  for (const [tag, page] of html.matchAll(/<a [^>]*class="node(?! row)[^"]*"[^>]*data-page="([^"]+)"[^>]*>/g)) tapes.set(page, (tapes.get(page) ?? new Set()).add(tag.match(/data-tape="(\d+)"/)?.[1]));
  assert.ok(tapes.size > 1 && [...tapes.values()].some((t) => !t.has(undefined)), 'some pages have tape');
  for (const [page, t] of tapes) assert.equal(t.size, 1, `${page} has one tape`);
  for (const [, tape, pages] of html.matchAll(/<g class="box"[^>]*data-tape="(\d+)" data-pages="([^"]+)"/g)) for (const page of pages.split(' ')) if (tapes.has(page)) assert.ok(tapes.get(page).has(tape), `${page} has the tape of its group`);
  assert.doesNotMatch(html, /who-\d/);
});

test('the agreed words come before the map that is built from them', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { dir } = library(), unmaze = readUnmaze(dir), html = dashboard(unmaze, analyseAll(unmaze));
  const [start, words, map] = ['id="unmaze-start"', '<table class="words">', 'id="views"'].map((x) => html.indexOf(x));
  assert.ok(start > 0 && start < words && words < map, `${start} ${words} ${map}`);
});

test('ending the session tells the agent that nothing was approved or asked for', async () => {
  const { startServer } = await import('../skills/unmaze/scripts/lib/server.mjs');
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { readEvents } = await import('../skills/unmaze/scripts/lib/report.mjs');
  const { tell } = await import('../skills/unmaze/scripts/lib/telling.mjs');
  const { dir } = library();
  let ended;
  const over = new Promise((r) => { ended = r; }), s = await startServer(dir, { port: 0, onHandBack: ended });
  try {
    const url = s.url.replace('localhost', '127.0.0.1'), html = await (await fetch(url)).text();
    for (const id of ['unmaze-line', 'unmaze-end', 'unmaze-lost']) assert.match(html, new RegExp(`id="${id}"`));
    // The class that hides things is called off: a line that is cut has to be seen.
    assert.match(readFileSync(join(skill, 'scripts/ui/unmaze.js'), 'utf8'), /line\.classList\.toggle\('broken', !on\)/);
    const post = (event) => fetch(`${url}_unmaze/event`, { method: 'POST', headers: { origin: url.slice(0, -1) }, body: JSON.stringify(event) });
    assert.equal((await post({ type: 'end-session', map: 'desk', text: 'Tomorrow more' })).status, 200);
    const said = tell(readUnmaze(dir), readEvents(await over));
    assert.match(said, /The user ended the session\. No map is approved, and no changes are asked for\./);
    assert.match(said, /> Tomorrow more/);
    assert.doesNotMatch(said, /Handed back|APPROVED/);
  } finally { s.server.close(); s.server.closeAllConnections?.(); }
});

test('a shared file has no agent, so it has no line to one and no session to end', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { dir } = library(), unmaze = readUnmaze(dir), html = dashboard(unmaze, analyseAll(unmaze), undefined, { site: { shared: true, map: (x) => `${x}.html` } });
  assert.match(html, /id="unmaze-told-open"/);
  assert.doesNotMatch(html, /id="unmaze-(line|end|lost|why)"/);
});

test('ending the session asks why, with the same answers as at the bottom, and a note that may stay empty', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { dir } = library(), unmaze = readUnmaze(dir), html = dashboard(unmaze, analyseAll(unmaze));
  const why = html.split('<dialog id="unmaze-why"')[1].split('</dialog>')[0];
  assert.deepEqual([...why.matchAll(/data-why="(\w+)"/g)].map((m) => m[1]), ['back', 'approve', 'stop']);
  for (const id of ['hand-back', 'approve']) {
    const name = html.match(new RegExp(`id="${id}">([^<]+)<`))[1];
    assert.ok(why.includes(`<strong>${name}</strong>`), `${id} is called the same in both places`);
  }
  assert.match(why, /<label for="unmaze-why-note">[^<]*You can leave this empty/);
  assert.doesNotMatch(why, /class="main"/, 'no answer stands out');
});

test('a line can be drawn as one of the blocks, and says the same to who reads it as text', async () => {
  const { BLOCKS } = await import('../skills/unmaze/scripts/lib/blocks.mjs');
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { dir, map } = library();
  const show = () => { const unmaze = readUnmaze(dir); return dashboard(unmaze, analyseAll(unmaze)).split('id="loan.html"')[1].split('</section>')[0]; };
  assert.doesNotMatch(show(), /class="block|made-up/, 'a line of before stays a line');
  edit(join(map, 'loan.html'), ['<li data-shows="who">Who has it</li>', `<li data-shows="who">Who has it</li>${BLOCKS.map((b) => `<li data-as="${b}" data-has="Tool, Due back" data-users="volunteer">A ${b} of it</li>`).join('')}`]);
  const html = show();
  for (const b of BLOCKS) assert.match(html, new RegExp(`<div class="block ${b}"><div class="says">A ${b} of it</div>`));
  assert.match(html, /<th scope="col">Due back<\/th>[\s\S]*<td>Tool 1<\/td><td>Due back 1<\/td>/);
  assert.match(html, /<label>Due back<input autocomplete="off"><\/label>/);
  assert.match(html, /What is in the tables, lists and graphs is made up\./);
  assert.doesNotMatch(html, /<button[^>]*>(Send|Save|OK)/i, 'a form has no button: that would hint at the way');
  assert.equal(run(dir, 'check').status, 0);
  assert.doesNotMatch(run(dir, 'check').stdout, /data-as|data-has/);
  assert.match(run(dir, 'graph', 'desk', '--json').stdout, /./);
  assert.ok(readUnmaze(dir).maps[0].pages.find((p) => p.id === 'loan.html').lines.some((l) => l.text === 'A table of it (table: Tool, Due back)'), 'a rehearsal and the changes read it too');
});

test('the check finds a block that cannot be drawn, and the page then shows the line', async () => {
  const { dir, map } = library();
  edit(join(map, 'loan.html'), ['<li data-shows="who">Who has it</li>', '<li data-shows="who">Who has it</li><li data-as="chart">How often</li><li data-as="table">Earlier loans</li>'], ['<p>One loan.</p>', '<p data-as="text">One loan.</p>']);
  const { stdout } = run(dir, 'check');
  assert.match(stdout, /"How often" on Loan is drawn as "chart", which does not exist/);
  assert.match(stdout, /"Earlier loans" on Loan is a table, and does not say what is in it/);
  assert.match(stdout, /"One loan\." on Loan has a data-as, but only a line/);
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const unmaze = readUnmaze(dir), html = dashboard(unmaze, analyseAll(unmaze));
  assert.match(html, /<li>How often<\/li><li>Earlier loans<\/li>/);
});

test('a block of a stranger cannot bring HTML along', async () => {
  const { readUnmaze } = await import('../skills/unmaze/scripts/lib/parse.mjs');
  const { analyseAll } = await import('../skills/unmaze/scripts/lib/analyse.mjs');
  const { dashboard } = await import('../skills/unmaze/scripts/lib/render.mjs');
  const { BLOCKS } = await import('../skills/unmaze/scripts/lib/blocks.mjs');
  const { dir, map } = library(), bad = '&lt;img src=x onerror=bad()&gt;, &quot; onfocus=&quot;bad()';
  edit(join(map, 'loan.html'), ['<li data-shows="who">Who has it</li>', [...BLOCKS, 'constructor', '&quot;&gt;&lt;script&gt;'].map((b) => `<li data-as="${b}" data-has="${bad}">It<script>bad()</script></li>`).join('')]);
  const unmaze = readUnmaze(dir), html = unscripted(dashboard(unmaze, analyseAll(unmaze))).split('id="loan.html"')[1].split('</section>')[0];
  assert.doesNotMatch(html, /<img|<script|<[^>]*\son(error|focus)=/);
  assert.match(html, /&lt;img src=x onerror=bad\(\)&gt;/);
});

/** The library with a tool that has a life of its own, and a page where the volunteer writes tools off. */
function lending({ writeOff = 'free lent', back = 'returned free' } = {}) {
  const { dir, map } = library(), brief = join(dir, 'brief.html');
  edit(brief, ['<dt id="loan">', '<dt id="loan" data-of="tool">'], ['<dl id="words">', '<dl id="words"><dt id="tool">Tool</dt><dd>Something to borrow.</dd>'],
    ['<ol data-life="loan"><li id="returned" data-by="volunteer">Returned</li></ol>', `<ol data-life="loan"><li id="handed-out" data-by="volunteer">Handed out</li><li id="overdue" data-by="time" data-from="handed-out">Overdue</li><li id="returned" data-by="volunteer" data-from="handed-out overdue" data-end>Returned</li></ol>
<ol data-life="tool"><li id="free" data-by="volunteer" data-from="lent">Free</li><li id="lent" data-by="volunteer" data-from="free">Lent</li><li id="written-off" data-by="volunteer" data-from="${writeOff}" data-end>Written off</li></ol>`]);
  edit(join(map, 'loan.html'), ['data-does="returned"', `data-does="${back}"`]);
  edit(join(map, 'loans.html'), ['</ul></body>', '</ul><a href="loan.html" data-kind="action" data-does="handed-out lent">Hand out loan</a><a href="loans.html" data-kind="action" data-does="free">Add tool</a><a href="loans.html" data-kind="action" data-does="written-off">Write off tool</a></body>']);
  return { dir, map, brief };
}
const proved = (dir, ...args) => { const r = run(dir, 'prove', ...args, '--json'); assert.equal(r.stderr, ''); return { ...JSON.parse(r.stdout), status: r.status }; };

test('prove finds a button that does what cannot be, with the shortest story that leads there', () => {
  const { dir } = lending();
  const r = proved(dir, 'desk'), clash = r.findings.filter((f) => f.rule === 'clash' && /Take back loan/.test(f.message));
  assert.equal(r.status, 1);
  assert.equal(clash.length, 1);
  assert.match(clash[0].message, /makes Tool "Free", but it is "Written off" by then.*Nobody can do anything else with Loan/);
  assert.equal(clash[0].story.length, 3);
  assert.match(clash[0].story[1], /^Volunteer: "Hand out loan" on Loans -> Loan is "Handed out", Tool is "Lent"$/);
  assert.match(run(dir, 'prove', 'desk').stdout, /To fix[\s\S]*3\. Volunteer: "Write off tool"/);
});

test('prove finds nothing when the brief rules it out, and says what that does not mean', () => {
  const { dir, map } = lending({ writeOff: 'free' });
  edit(join(map, 'loans.html'), ['handed-out lent', 'handed-out']);
  edit(join(map, 'loan.html'), ['returned free', 'returned']);
  edit(join(dir, 'brief.html'), ['<li id="lent" data-by="volunteer" data-from="free">Lent</li>', ''], ['data-from="lent">Free', '>Free']);
  const r = run(dir, 'prove', 'desk');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Nothing goes wrong in any of them/);
  assert.match(r.stdout, /It does not say that the brief is right/);
});

test('prove finds what stays stuck, what goes round forever and what never happens', () => {
  const life = (states) => {
    const { dir } = library();
    edit(join(dir, 'brief.html'), ['<li id="returned" data-by="volunteer">Returned</li>', states]);
    return proved(dir).findings.map((f) => f.rule).filter((r) => r !== 'same-moment'); // that one has its own test
  };
  const out = '<li id="out" data-by="volunteer">Out</li>', end = '<li id="returned" data-by="volunteer" data-from="out" data-end>Returned</li>';
  assert.deepEqual(life(out + end), []);
  assert.deepEqual(life(`${out}<li id="lost" data-by="time" data-from="out">Lost</li>${end}`), ['stuck']);
  assert.deepEqual(life(`${out}<li id="lost" data-by="time" data-from="out found">Lost</li><li id="found" data-by="time" data-from="lost">Found</li>${end}`), ['no-end']);
  assert.deepEqual(life(`${out}<li id="lost" data-by="time">Lost</li>${end}`), ['never']);
});

test('prove tells a state without a button, a button of the wrong person, and who comes too late', () => {
  const { dir, map, brief } = lending();
  edit(brief, ['</dl>\n<dl id="words">', '<dt id="member">Member</dt><dd>Now and then.</dd></dl>\n<dl id="words">'],
    ['data-from="handed-out overdue" data-end>Returned</li>', 'data-from="handed-out overdue" data-end>Returned</li><li id="lost" data-by="member" data-from="handed-out" data-end>Lost</li>']);
  assert.ok(!proved(dir, 'desk').findings.some((f) => f.rule === 'never'), 'a map of a part may leave it out');
  edit(join(map, '_journeys.html'), ['<meta name="unmaze:goals" content="G1">', '']);
  assert.match(proved(dir, 'desk').findings.find((f) => f.rule === 'never').message, /Loan can never be "Lost": no button that Member can get to does it/);
  assert.ok(proved(dir, 'desk').findings.some((f) => f.rule === 'wrong-person' && /"Write off tool" on Loans lets Member/.test(f.message)));
  assert.ok(proved(dir).findings.some((f) => f.rule === 'same-moment' && /Member is about to make it "Lost", but Volunteer just made it "Returned"/.test(f.message)));
});

test('without an order there is nothing to prove, and a wrong one is named by the check', () => {
  const { dir } = library();
  const r = run(dir, 'prove', 'desk');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Nothing to prove yet/);
  edit(join(dir, 'brief.html'), ['data-by="volunteer">Returned', 'data-by="volunteer" data-from="new lended">Returned']);
  const check = run(dir, 'check');
  assert.equal(check.status, 1);
  assert.match(check.stdout, /comes after "lended", which is not in that life/);
  assert.doesNotMatch(check.stdout, /comes after "new"/);
});

test('what is too large to try is never called proven', async () => {
  const { prove, proveText } = await import('../skills/unmaze/scripts/lib/prove.mjs');
  const many = Array.from({ length: 12 }, (_, i) => `t${i}`), state = (id, from, end) => ({ id, text: id, by: ['time'], from, end });
  const brief = { users: [{ id: 'a', name: 'A' }], words: [], lives: many.map((t) => ({ thing: t, states: [state(`${t}-1`, null, false), state(`${t}-2`, [`${t}-1`], false), state(`${t}-3`, [`${t}-2`], true)] })) };
  const link = { to: 'index.html', label: 'Start all', external: false, kind: 'action', when: null, users: [], does: many.map((t) => `${t}-1`) };
  const text = proveText(prove(brief, { name: 'm', slice: [], pages: [{ id: 'index.html', title: 'Home', users: [], entry: null, links: [link] }] }));
  assert.match(text, /NOT PROVEN, too many situations/);
  assert.doesNotMatch(text, /Nothing goes wrong/);
});
