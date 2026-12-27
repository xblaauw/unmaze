// The link test: someone who has never seen the map gets one page and one goal, and says which link they would take.
// Afterwards they are put on the right page, so one bad link does not hide the next.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { access, goalsOf } from './analyse.mjs';
import { wayTo, judge } from './goals.mjs';
import { folder, versionOf, findMap, pageText, CLEAR } from './rehearse.mjs';

const MOST = 10;
const fileOf = (dir, id) => join(folder(dir), `${id}.json`);
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/** Where a goal starts for someone. Its other journeys start elsewhere, in a situation the goal does not describe. */
export const startOf = (map, brief, goal, user) => map.journeys.find((j) => j.goal === goal.id && j.steps.length > 1 && (!user || access(brief)(j.users, user)))?.steps[0];

/** What someone gets to see on the way to a goal. */
function sight(map, brief, goal, user) {
  const start = startOf(map, brief, goal, user);
  const way = start && wayTo(map, brief, goal, user, start);
  return way ? way.pages.slice(0, way.links.length).map((p) => pageText({ brief }, map, user, p)).join('\n') : `none ${user}`;
}

/** User types who see the same on the way to a goal are asked as one: their answers say the same thing. */
export function audiences(maps, brief, goal) {
  const groups = new Map();
  for (const u of goal.users.length ? goal.users : [null]) {
    const key = maps.map((m) => sight(m, brief, goal, u)).join('\n\n');
    groups.set(key, [...(groups.get(key) ?? []), u]);
  }
  return [...groups.values()];
}

/** Every place on the shortest way to a goal where there is something to choose, in walking order. */
export function choicePoints(map, brief, only) {
  const points = [];
  for (const goal of goalsOf(map, brief).filter((g) => !only?.length || only.includes(g.id))) {
    for (const users of audiences([map], brief, goal)) {
      const start = startOf(map, brief, goal, users[0]);
      const way = start && wayTo(map, brief, goal, users[0], start);
      way?.pages.slice(0, way.links.length).forEach((page, i) => {
        const key = `${goal.id}|${users.join()}|${page}`;
        if (pageText.links({ brief }, map, users[0], page).length > 1 && !points.some((p) => p.key === key)) points.push({ key, goal: goal.id, users, page, via: way.links.slice(0, i).map((l) => l.label) });
      });
    }
  }
  return points;
}

export function readQuizzes(dir) {
  const at = folder(dir);
  return existsSync(at) ? readdirSync(at).filter((f) => /^q\w+\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(join(at, f), 'utf8'))) : [];
}

function question(unmaze, map, quiz) {
  const q = quiz.questions[quiz.answers.length];
  if (!q) return 'Thank you, that was all.';
  const { brief } = unmaze;
  const goal = brief.goals.find((g) => g.id === q.goal);
  const person = brief.users.find((u) => u.id === q.user);
  return [
    `Question ${quiz.answers.length + 1} of ${quiz.questions.length}. This one stands on its own.`, '',
    person ? `You are: ${person.name}. ${person.about}` : '', goal.start ? `The situation: ${goal.start}` : '', `You want to: ${goal.text}`,
    q.via.length ? `So far you clicked: ${q.via.map((l) => `"${l}"`).join(', then ')}. Now you see this page.` : '', '',
    pageText(unmaze, map, q.user, q.page, q.order), '',
    `Next: unmaze pick ${quiz.id} <number | none> --clear <yes | partly | no> --why "..."`,
  ].filter((l, i, a) => l || a[i - 1]).join('\n');
}

export function startQuiz(unmaze, map, only) {
  const { brief, dir } = unmaze;
  for (const id of only ?? []) if (!brief?.goals.some((g) => g.id === id)) throw new Error(`there is no goal "${id}" in the brief`);
  const points = choicePoints(map, brief, only);
  if (!points.length) throw new Error(`map "${map.name}" has no choices to test: it needs goals with journeys that can be walked`);
  const version = versionOf(map, brief);
  // Those with the fewest answers first, so that a few walkers cover a large map evenly.
  const count = new Map(points.map((p) => [p.key, 0]));
  for (const q of readQuizzes(dir)) if (q.version === version) q.questions.slice(0, q.answers.length).forEach((p) => count.set(p.key, (count.get(p.key) ?? 0) + 1));
  // One user type per goal for each walker: after the first, they would know the answers.
  const least = (g) => Math.min(...points.filter((p) => p.goal === g.goal && p.users === g.users).map((p) => count.get(p.key)));
  const mine = new Map();
  for (const p of shuffle(points)) if (!mine.has(p.goal) || least(p) < least(mine.get(p.goal))) mine.set(p.goal, p);
  const chosen = new Set(shuffle(points.filter((p) => mine.get(p.goal).users === p.users)).sort((a, b) => count.get(a.key) - count.get(b.key)).slice(0, MOST));
  // Goals in any order, but within a goal in walking order: a later page would give the earlier one away.
  const questions = shuffle([...mine.keys()]).flatMap((g) => { const user = shuffle(mine.get(g).users)[0]; return points.filter((p) => chosen.has(p) && p.goal === g).map((p) => ({ ...p, user })); }).map((p) => {
    const links = map.pages.find((x) => x.id === p.page).links;
    // The menu keeps its order, as in a real app. The rest is shuffled, because agents favour certain positions.
    return { ...p, order: [...links.keys()].filter((i) => links[i].global).concat(shuffle([...links.keys()].filter((i) => !links[i].global))) };
  });
  const quiz = { id: `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, t: new Date().toISOString(), map: map.name, version, questions, answers: [] };
  mkdirSync(folder(dir), { recursive: true });
  writeFileSync(fileOf(dir, quiz.id), JSON.stringify(quiz));
  return question(unmaze, map, quiz);
}

export function answerQuiz(unmaze, id, choice, clear, why) {
  const { dir, brief } = unmaze;
  if (!/^q[a-z0-9]+$/.test(id) || !existsSync(fileOf(dir, id))) throw new Error(`there is no link test "${id}"`);
  if (!CLEAR.includes(clear)) throw new Error('say how clear the page made your choice, with --clear yes, partly or no');
  if (!why) throw new Error('say why, with --why "..."');
  const quiz = JSON.parse(readFileSync(fileOf(dir, id), 'utf8'));
  const map = findMap(unmaze, quiz);
  if (!map) throw new Error('the map has changed since this test began: start a new one');
  const q = quiz.questions[quiz.answers.length];
  if (!q) throw new Error('this test has ended');
  let label = null, result = 'none';
  if (choice !== 'none') {
    const page = map.pages.find((p) => p.id === q.page);
    const link = pageLinks(unmaze, map, q)[Number(choice) - 1];
    if (!/^\d+$/.test(choice) || !link) throw new Error(`there is no choice "${choice}" here`);
    label = link.label;
    result = judge(map, brief, brief.goals.find((g) => g.id === q.goal), q.user, page.id, link);
  }
  quiz.answers.push({ label, result, clear, why });
  writeFileSync(fileOf(dir, id), JSON.stringify(quiz));
  return question(unmaze, map, quiz);
}

function pageLinks(unmaze, map, q) {
  return pageText.links(unmaze, map, q.user, q.page, q.order);
}

/** All answers about one version of a map, per choice point. */
export function quizResults(unmaze, map) {
  const version = versionOf(map, unmaze.brief);
  const points = choicePoints(map, unmaze.brief).map((p) => ({ ...p, answers: [] }));
  for (const quiz of readQuizzes(unmaze.dir)) {
    if (quiz.version !== version) continue;
    quiz.answers.forEach((a, i) => {
      const q = quiz.questions[i];
      points.find((p) => p.goal === q.goal && p.page === q.page && p.users.includes(q.user))?.answers.push({ ...a, user: q.user });
    });
  }
  return points;
}
