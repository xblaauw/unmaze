// Where a map is weakest, and whether a changed version is better. No overall score: it would hide what is wrong.
import { analyseMap, goalsOf } from './analyse.mjs';
import { changeList } from './changes.mjs';
import { wayTo, core } from './goals.mjs';
import { quizResults, audiences, startOf } from './quiz.mjs';
import { walkResults, pageText } from './rehearse.mjs';

const ENOUGH = 3;

const REPAIR = {
  'goal-undoable': 'Add the action, or correct data-done.',
  'goal-blocked': 'Add the missing link where they are when they need it, or open the page to them.',
  'never-shown': 'Show it on the page where they decide.',
  'blind-decision': 'Put what they need next to the button, not behind a link.',
  'no-confirmation': 'Say on that page what happened and what comes next.',
  'look-alike': 'Name the thing or page each one goes to, and the relation if that is the difference. Or drop one of them.',
  'two-doors': 'One is enough, unless they show different ones: then name the relation.',
  'vague-label': 'Name what is behind it.',
  'title-word': 'Call the page by the agreed word, or settle with the user that another word is better.',
  'link-word': 'Name the thing it goes to, and the relation where needed. An example belongs in the brief or the log.',
  'button-word': 'Name the thing: "Approve invoice", not "Approve".',
  'text-word': 'Say in its text which thing it is about, or for whom. If the word is there in a form the tool does not know, add that form to data-many.',
  unreachable: 'Link to it from where it is needed, or drop the page.',
  'dead-end': 'Give the next step, or a way back.',
  'label-drift': 'One label, one destination.',
};

const count = (n, total) => `${n} of ${total}`;
const names = (unmaze, map) => ({
  page: (id) => map.pages.find((p) => p.id === id)?.title ?? id,
  user: (ids) => [ids].flat().map((id) => unmaze.brief?.users.find((u) => u.id === id)?.name).filter(Boolean).join(' or '),
  goal: (id) => `${id} "${unmaze.brief?.goals.find((g) => g.id === id)?.text ?? ''}"`,
});

function tally(answers) {
  const n = (test) => answers.filter(test).length;
  return { total: answers.length, right: n((a) => a.result === 'right'), detour: n((a) => a.result === 'detour'), lost: n((a) => a.result === 'wrong' || a.result === 'none'), unclear: n((a) => a.clear !== 'yes') };
}

export function weakSpots(unmaze, map) {
  const say = names(unmaze, map);
  const { findings } = analyseMap(map, unmaze.brief);
  const spots = [];
  for (const f of findings.filter((x) => x.level !== 'info')) spots.push({ weight: f.level === 'error' ? 100 : 20, text: [f.message, ...(REPAIR[f.rule] ? [`Try: ${REPAIR[f.rule]}`] : [])] });

  const points = quizResults(unmaze, map);
  for (const p of points.filter((x) => x.answers.length)) {
    const t = tally(p.answers);
    if (t.right === t.total && !t.unclear) continue;
    const goal = unmaze.brief.goals.find((g) => g.id === p.goal);
    const right = wayTo(map, unmaze.brief, goal, p.users[0], p.page)?.links[0]?.label;
    const others = new Map();
    for (const a of p.answers.filter((x) => x.result !== 'right')) others.set(a.label, (others.get(a.label) ?? 0) + 1);
    const taken = [...others].sort((a, b) => b[1] - a[1]).map(([l, n]) => `${l ? `"${l}"` : 'gave up'} ${n}×`).join(', ');
    const doubts = p.answers.filter((a) => a.result !== 'right' || a.clear !== 'yes').slice(0, 3);
    spots.push({
      weight: 60 * (t.lost / t.total) + 30 * (t.detour / t.total) + 25 * (t.unclear / t.total),
      text: [
        `${say.page(p.page)}, for ${say.goal(p.goal)}${say.user(p.users) ? ` as ${say.user(p.users)}` : ''}: ${count(t.right, t.total)} took the shortest way ("${right}")${taken ? `; others: ${taken}` : ''}. Unclear to ${count(t.unclear, t.total)}`,
        ...doubts.map((a) => `> ${a.label ? `"${a.label}"` : 'gave up'}, clear: ${a.clear}. ${a.why}`),
        t.lost ? 'Try: name on the right link the thing or page it goes to, and the relation if there is one. Or let the link they chose lead there.'
          : t.detour ? 'They still get there. Only worth changing if it costs nothing.' : 'They chose right but were not sure. Read why.',
      ],
    });
  }
  const walks = walkResults(unmaze, map);
  for (const w of walks.filter((x) => !x.reached || x.missing.length || x.outcome !== 'said done')) {
    spots.push({
      weight: w.reached ? 30 : 70,
      text: [`A walker for ${say.goal(w.goal)}${w.user ? ` as ${say.user(w.user)}` : ''} ${!w.reached ? 'did not get there' : w.missing.length ? `finished without having seen ${w.missing.join(', ')}` : 'got there without noticing'}: ${w.path.map(say.page).join(' → ')}`, ...(w.last ? [`> ${w.last}`] : [])],
    });
  }
  spots.sort((a, b) => b.weight - a.weight);
  return { spots, untested: points.filter((p) => p.answers.length < ENOUGH), walks };
}

export function weakText(unmaze, map) {
  const say = names(unmaze, map);
  const { spots, untested, walks } = weakSpots(unmaze, map);
  const out = [`# Weakest places in "${map.name}"`, ''];
  if (!spots.length) out.push('Nothing found by the checks or the agents. That is not proof that it is right.');
  spots.slice(0, 8).forEach((s, i) => out.push(`${i + 1}. ${s.text[0]}`, ...s.text.slice(1).map((l) => `   ${l}`)));
  if (spots.length > 8) out.push('', `And ${spots.length - 8} more. Fix these first.`);
  if (untested.length) out.push('', `Fewer than ${ENOUGH} answers in the link test: ${untested.map((p) => `${say.page(p.page)} for ${p.goal}${say.user(p.users) ? ` as ${say.user(p.users)}` : ''}`).join(', ')}`);
  if (!walks.length) out.push('', 'No agent has walked a whole goal in this version yet.');
  return out.join('\n');
}

/** Fisher's exact test, one-sided: how likely is a difference at least this large by chance alone? */
export function byChance(a, n, b, m) {
  const logs = [0];
  for (let i = 1; i <= n + m; i++) logs[i] = logs[i - 1] + Math.log(i);
  const choose = (x, y) => logs[x] - logs[y] - logs[x - y];
  const total = a + b;
  let p = 0;
  for (let k = b; k <= Math.min(m, total); k++) if (total - k <= n) p += Math.exp(choose(m, k) + choose(n, total - k) - choose(n + m, total));
  return Math.min(1, p);
}

function judgeCounts(before, after) {
  if (before.total < ENOUGH || after.total < ENOUGH) return 'too little to say';
  const gain = after.good / after.total - before.good / before.total;
  if (gain > 0) return byChance(before.good, before.total, after.good, after.total) <= 0.1 ? 'better' : 'maybe better';
  if (gain < 0) return byChance(after.good, after.total, before.good, before.total) <= 0.1 ? 'WORSE' : gain < -0.2 && before.good - after.good > 1 ? 'probably worse' : 'maybe worse';
  return 'same';
}

export function versus(unmaze, before, after) {
  const { brief } = unmaze;
  const sides = [before, after].map((map) => ({ map, points: quizResults(unmaze, map), walks: walkResults(unmaze, map), found: analyseMap(map, brief).findings.filter((f) => f.level !== 'info') }));
  const rows = [];
  const scope = goalsOf(before, brief).filter((g) => goalsOf(after, brief).includes(g));
  for (const goal of scope) {
    for (const users of audiences([before, after], brief, goal)) {
      // On a page that looks the same in both, any difference is chance. So only what changed is compared.
      const look = (map, id) => (map.pages.some((p) => p.id === id) ? pageText(unmaze, map, users[0], id) : null);
      const changed = (id) => look(before, id) !== look(after, id);
      const touched = sides.some((s) => s.points.some((p) => p.goal === goal.id && p.users.some((u) => users.includes(u)) && changed(p.page)));
      const [a, b] = sides.map((s) => {
        const start = startOf(s.map, brief, goal, users[0]);
        const answers = s.points.filter((p) => p.goal === goal.id && changed(p.page)).flatMap((p) => p.answers).filter((x) => users.includes(x.user));
        const pages = new Map(s.points.filter((p) => p.goal === goal.id && changed(p.page)).map((p) => {
          const own = p.answers.filter((x) => users.includes(x.user));
          return [p.page, { good: own.filter((x) => x.result === 'right').length, total: own.length }];
        }));
        const walks = s.walks.filter((w) => w.goal === goal.id && users.includes(w.user));
        return {
          pages,
          clicks: start ? wayTo(s.map, brief, goal, users[0], start)?.links.length ?? null : null,
          right: { good: answers.filter((x) => x.result === 'right').length, total: answers.length },
          clear: { good: answers.filter((x) => x.clear === 'yes').length, total: answers.length },
          walked: { good: walks.filter((w) => w.reached).length, total: walks.length },
        };
      });
      // Page by page as well: a page that got worse can hide in the total.
      const steps = [...a.pages].filter(([p]) => b.pages.has(p)).map(([page, was]) => ({ page, before: was, after: b.pages.get(page), result: judgeCounts(was, b.pages.get(page)) }));
      rows.push({ steps, goal: goal.id, users, before: a, after: b, touched, right: touched ? judgeCounts(a.right, b.right) : 'same', clear: touched ? judgeCounts(a.clear, b.clear) : 'same', walked: judgeCounts(a.walked, b.walked), blocked: a.clicks != null && b.clicks == null });
    }
  }
  // By rule and page, because the wording of a finding changes with the labels.
  const key = (f) => `${f.rule}|${f.pages.join()}|${f.pages.length ? '' : f.message}`;
  const solved = sides[0].found.filter((f) => !sides[1].found.some((g) => key(g) === key(f)));
  const added = sides[1].found.filter((f) => !sides[0].found.some((g) => key(g) === key(f)));
  const lost = goalsOf(before, brief).filter((g) => !scope.includes(g));
  const changes = changeList(before, after).length;

  const all = (r) => [r.right, r.clear, r.walked, ...r.steps.map((s) => s.result)];
  const measured = rows.flatMap(all);
  const worse = [...rows.filter((r) => r.blocked || all(r).includes('WORSE')).map((r) => r.goal), ...lost.map((g) => g.id)];
  // Goals nobody was asked about are named, but do not hold up the verdict: some are kept apart on purpose.
  const asked = rows.filter((r) => r.before.right.total || r.after.right.total);
  const kept = [...new Set(rows.filter((r) => r.touched && !asked.includes(r)).map((r) => r.goal))];
  const untested = asked.length ? asked.filter((r) => r.right === 'too little to say').map((r) => r.goal) : rows.map((r) => r.goal);
  // The easy way to please an agent: a link that repeats the question.
  const labels = (m) => [...new Set(m.pages.flatMap((p) => p.links.map((l) => l.label)))];
  const words = (s) => core(s).split(' ');
  const echo = labels(after).filter((l) => !labels(before).includes(l) && words(l).length > 1 && scope.some((g) => words(l).every((w) => words(g.text).includes(w))));
  const doubt = rows.filter((r) => all(r).includes('probably worse')).map((r) => r.goal);
  const verdict = worse.length || added.length ? 'DO NOT KEEP'
    : untested.length || doubt.length ? 'TEST MORE'
      : measured.includes('better') || solved.length ? 'KEEP'
        : 'NOT SHOWN TO BE BETTER';
  const reason = {
    'DO NOT KEEP': [worse.length ? `it is worse for ${[...new Set(worse)].join(', ')}` : '', added.length ? 'it adds a problem' : ''].filter(Boolean).join(', and '),
    'TEST MORE': doubt.length ? `it looks worse for ${[...new Set(doubt)].join(', ')}, but that can still be chance` : `there are fewer than ${ENOUGH} answers on one of the sides for ${[...new Set(untested)].join(', ')}`,
    KEEP: `it ${[solved.length ? 'solves a problem' : '', measured.includes('better') ? 'helps the agents' : ''].filter(Boolean).join(' and ')}, and no goal got worse`,
    'NOT SHOWN TO BE BETTER': 'the difference could be chance. Keep the old one, or test both with more walkers',
  }[verdict];
  return { verdict, reason, rows, solved, added, changes, kept, echo };
}

export function versusText(unmaze, before, after) {
  const v = versus(unmaze, before, after);
  const say = names(unmaze, before);
  const out = [`${before.name} -> ${after.name}`, '', `${v.verdict}: ${v.reason}.`];
  if (v.changes > 5) out.push(`There are ${v.changes} changes at once, so this cannot tell which of them helped.`);
  if (v.echo.length) out.push(`${v.echo.map((l) => `"${l}"`).join(', ')} only repeats the words of the goal. Agents will follow it, but that says nothing about people.`);
  if (v.kept.length) out.push(`Not tested: ${v.kept.join(', ')}.`);
  const pair = (r, k) => `${count(r.before[k].good, r.before[k].total)} -> ${count(r.after[k].good, r.after[k].total)}`;
  for (const r of v.rows) {
    out.push('', `${say.goal(r.goal)}${say.user(r.users) ? ` as ${say.user(r.users)}` : ''}`,
      `  clicks at best     ${r.before.clicks ?? 'cannot'} -> ${r.after.clicks ?? 'CANNOT'}`,
      ...(r.touched ? [`  took shortest way  ${pair(r, 'right')}  ${r.right}`,
      ...r.steps.filter((s) => !['same', 'too little to say'].includes(s.result)).map((s) => `    on ${say.page(s.page)}: ${count(s.before.good, s.before.total)} -> ${count(s.after.good, s.after.total)}  ${s.result}`),
      `  found it clear     ${pair(r, 'clear')}  ${r.clear}`] : ['  nothing they see on the way has changed']),
      `  whole walks done   ${pair(r, 'walked')}  ${r.walked}`);
  }
  if (v.solved.length) out.push('', 'Solved', ...v.solved.map((f) => `  - ${f.message}`));
  if (v.added.length) out.push('', 'New problems', ...v.added.map((f) => `  - ${f.message}`));
  out.push('', 'Answers are counted only on pages that changed.', 'These are agents, not people. Use the counts to compare two versions, never as the share of people who will succeed.');
  return out.join('\n');
}
