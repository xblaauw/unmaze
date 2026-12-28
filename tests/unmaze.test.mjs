// Runs the tool the way an agent does, on a small invented tool library.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
  writeFileSync(join(map, 'index.html'), page('Home', '<p>What is out today.</p><ul><li><a href="loan.html">Red drill, Kim, due today</a></li></ul>'));
  writeFileSync(join(map, 'loans.html'), page('Loans', '<p>Every loan.</p><ul><li><a href="loan.html">Red drill, Kim, due today</a></li></ul>', '<meta name="unmaze:collection" content="loan">'));
  writeFileSync(join(map, 'loan.html'), page('Loan', '<p>One loan.</p><ul class="contains"><li data-shows="who">Who has it</li></ul><ul><li><a href="loan-back.html" data-kind="action" data-does="returned">Take it back</a></li></ul>', '<meta name="unmaze:item" content="loan"><meta name="unmaze:capabilities" content="C1">'));
  writeFileSync(join(map, 'loan-back.html'), page('Loan returned', '<p data-confirms="returned">The drill is back on the shelf.</p>'));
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
  writeFileSync(join(map, 'loan.html'), page('Loan', '<p>One loan.</p><a href="gone.html">Take it back</a>'));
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

test('a link test and a rehearsal can be started', () => {
  const { dir } = library();
  const quiz = run(dir, 'quiz', 'desk');
  assert.equal(quiz.status, 0, quiz.stderr);
  const walk = run(dir, 'rehearse', 'desk', 'G1');
  assert.equal(walk.status, 0, walk.stderr);
});

test('walk serves the map to this computer only', async (t) => {
  const { dir } = library();
  const child = spawn(process.execPath, [tool, 'walk', '--no-open', '--port', '0', '--dir', dir]);
  t.after(() => child.kill());
  const url = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', (d) => { out += d; const m = out.match(/http:\/\/localhost:\d+\//); if (m) resolve(m[0].replace('localhost', '127.0.0.1')); }); // Node 18 only tries ::1 for localhost
    child.on('exit', () => reject(new Error(out)));
  });
  const overview = await fetch(url);
  assert.equal(overview.status, 200);
  const diagram = (await overview.text()).match(/<svg[\s\S]*<\/svg>/)[0];
  assert.match(diagram, />Take it back<\/text>/);
  assert.doesNotMatch(diagram, /Red drill/, 'an example on a link stays out of the diagram');
  assert.equal((await fetch(`${url}m/desk/loan.html`)).status, 200);
  assert.equal((await fetch(`${url}m/desk/${encodeURIComponent('../../brief.html')}`)).status, 404);
  const foreign = await fetch(`${url}_unmaze/event`, { method: 'POST', headers: { origin: 'https://example.com' }, body: '{"type":"note"}' });
  assert.equal(foreign.status, 403);
});
