// Tries every order in which things can happen to the things of the brief, and gives the shortest story of each that goes wrong.
import { access, adjacency, distances } from './analyse.mjs';

const LIMIT = 50000; // situations of things that move together. Above it nothing is claimed about them
const NATURE = { time: 'Time', outside: 'Outside the app' };
const short = (s) => s.text.split(/[:.,]/)[0].trim();
const uniq = (a) => [...new Set(a)];

/** The lives whose order is told: which state can come after which, and where it may stop. */
function livesOf(brief) {
  const told = new Map(), untold = [];
  for (const thing of uniq(brief.lives.map((l) => l.thing))) {
    const states = brief.lives.filter((l) => l.thing === thing).flatMap((l) => l.states).filter((s) => s.id);
    const word = brief.words.find((w) => w.id === thing)?.word ?? thing;
    if (!states.some((s) => s.from || s.end)) { untold.push(word); continue; }
    // The first state always begins a life. Another one does when it says "new".
    told.set(thing, { thing, word, of: brief.words.filter((w) => w.id === thing).flatMap((w) => w.of), ends: states.some((s) => s.end), states: new Map(states.map((s, i) => [s.id, { ...s, name: short(s), begins: i === 0 || !!s.from?.includes('new'), from: s.from ?? [] }])) });
  }
  return { told, untold };
}

/** One choice of a state for each thing: a button that names two states of one thing does one of them. */
function choices(sets) {
  let out = [[]];
  for (const thing of uniq(sets.map((s) => s.thing))) out = out.flatMap((done) => sets.filter((s) => s.thing === thing).map((s) => [...done, s]));
  return out;
}

/** Everything that can make something happen: the buttons of the map, and what the brief leaves to time, to outside, or to people when there is no map of it. */
function movesOf(brief, map, lives) {
  const open = access(brief), moves = [], placed = new Set();
  const stateOf = (id) => [...lives.values()].filter((l) => l.states.has(id)).map((l) => ({ thing: l.thing, state: id }));
  if (map) {
    const entries = map.pages.filter((p) => p.id === 'index.html' || p.entry != null).map((p) => p.id);
    const reach = new Map(brief.users.map((u) => [u.id, distances(adjacency(map, [u.id], open), entries)]));
    for (const p of map.pages) {
      for (const l of p.links.filter((x) => x.kind === 'action' && x.does.length)) {
        const users = brief.users.filter((u) => reach.get(u.id).has(p.id) && open(p.users, u.id) && open(l.users, u.id)).map((u) => u.id);
        const sets = l.does.flatMap(stateOf);
        if (!users.length || !sets.length) continue;
        sets.forEach((s) => placed.add(s.state));
        for (const c of choices(sets)) moves.push({ users, sets: c, label: l.label, page: p.title, when: l.when });
      }
    }
  }
  for (const life of lives.values()) {
    for (const s of life.states.values()) {
      const sets = [{ thing: life.thing, state: s.id }];
      for (const n of s.by.filter((b) => NATURE[b])) moves.push({ users: [n], sets });
      const people = s.by.filter((b) => !NATURE[b]);
      // A map of a part may leave out who does it. A map of everything may not.
      if ((people.length || !s.by.length) && (!map || (map.slice.length && !placed.has(s.id)))) moves.push({ users: people, sets });
    }
  }
  return moves;
}

/** Things that one button changes together have to be tried together. */
function clusters(lives, moves) {
  const group = new Map([...lives.keys()].map((t) => [t, new Set([t])]));
  for (const m of moves) {
    const all = new Set(m.sets.flatMap((s) => [...group.get(s.thing)]));
    for (const t of all) group.set(t, all);
  }
  return [...new Set(group.values())].map((g) => [...lives.keys()].filter((t) => g.has(t)));
}

/** What a move does here: what changes, and what it would change but may not. The first is what the button is about: when that cannot change, there is no such button now, and this is null. */
function tryMove(lives, at, move) {
  const changes = [], refused = [];
  for (const { thing, state } of move.sets) {
    const now = at[thing], to = lives.get(thing).states.get(state);
    if (now === state) continue;
    if (now ? to.from.includes(now) : to.begins) changes.push({ thing, state });
    else if (now) refused.push({ thing, state });
    // A loan of a tool cannot begin before there is a tool.
    else if (!at[move.sets[0].thing] && lives.get(move.sets[0].thing).of.includes(thing)) return null;
  }
  if (changes[0]?.thing !== move.sets[0].thing) return null;
  return { changes, refused, next: { ...at, ...Object.fromEntries(changes.map((c) => [c.thing, c.state])) } };
}

/** Every situation that can come about, shortest story first. What comes after a clash is kept apart, since that story is wrong already. */
function explore(lives, things, moves) {
  const key = (at) => things.map((t) => at[t] ?? '').join('|');
  const start = { at: {}, before: null, by: null, sure: true, ways: [], into: [] };
  const nodes = new Map([[key({}), start]]), later = [];
  const visit = (queue) => {
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      for (const move of moves) {
        const done = tryMove(lives, node.at, move);
        if (!done) continue;
        const way = { move, ...done };
        node.ways.push(way);
        if (node.sure && done.refused.length) { later.push([node, way]); continue; }
        if (!step(node, way, queue)) return false;
      }
    }
    return true;
  };
  const step = (node, way, queue) => {
    const k = key(way.next);
    let to = nodes.get(k);
    if (!to) {
      if (nodes.size >= LIMIT) return false;
      nodes.set(k, to = { at: way.next, before: node, by: way, sure: node.sure && !way.refused.length, ways: [], into: [] });
      queue.push(to);
    }
    to.into.push({ from: node, way });
    return true;
  };
  const queue = [];
  const whole = visit([start]) && later.every(([node, way]) => step(node, way, queue)) && visit(queue);
  return { nodes: [...nodes.values()], whole };
}

/** The situations from which one of the given ones can still be reached, those included. */
function backFrom(goals) {
  const found = new Set(goals), queue = [...goals];
  for (let i = 0; i < queue.length; i++) for (const { from } of queue[i].into) if (!found.has(from)) { found.add(from); queue.push(from); }
  return found;
}

export function prove(brief, map = null) {
  const { told: lives, untold } = livesOf(brief);
  const moves = movesOf(brief, map, lives), open = access(brief), findings = [], tooLarge = [];
  const nameOf = (u) => NATURE[u] ?? brief.users.find((x) => x.id === u)?.name ?? u;
  const who = (m) => m.users.map(nameOf).join(' or ') || 'Somebody';
  const state = (thing, id) => lives.get(thing).states.get(id).name;
  const is = (thing, id) => `${lives.get(thing).word} is "${state(thing, id)}"`;
  const what = (m) => (m.label ? `"${m.label}" on ${m.page}` : null);
  const line = ({ move, changes }) => `${who(move)}${move.label ? `: ${what(move)}` : ''} -> ${changes.map((c) => is(c.thing, c.state)).join(', ')}`;
  const story = (node) => { const out = []; for (let n = node; n.by; n = n.before) out.unshift(line(n.by)); return out; };
  const add = (group, rule, message, node) => findings.push({ group, rule, message, story: node ? story(node) : [] });

  let situations = 0, more = false;
  for (const things of clusters(lives, moves)) {
    const own = moves.filter((m) => things.includes(m.sets[0].thing));
    const { nodes, whole } = explore(lives, things, own);
    situations += nodes.length;
    if (!whole) { tooLarge.push(things.map((t) => lives.get(t).word)); continue; }
    more ||= nodes.some((n) => !n.sure);

    // One button changes two things, and one of them cannot change that way.
    const clashes = new Map();
    for (const node of nodes.filter((n) => n.sure)) {
      for (const way of node.ways) {
        for (const r of way.refused) {
          const main = way.changes[0], k = [r.thing, node.at[r.thing], r.state, main.thing].join('|');
          const c = clashes.get(k) ?? { node, r, main, buttons: new Map() };
          if (c.node === node) c.only = node.ways.filter((w) => !NATURE[w.move.users[0]] && w.changes.some((x) => x.thing === main.thing)).every((w) => w.refused.length);
          c.buttons.set(what(way.move), way);
          clashes.set(k, c);
        }
      }
    }
    for (const { node, r, main, buttons, only } of clashes.values()) {
      const names = [...buttons.keys()], one = names.length === 1, now = node.at[main.thing];
      add('fix', 'clash', `${names.join(', ')}: ${one ? 'this makes' : 'each makes'} ${lives.get(r.thing).word} "${state(r.thing, r.state)}", but it is "${state(r.thing, node.at[r.thing])}" by then, and that does not go from there. ${now && only ? `Nobody can do anything else with ${lives.get(main.thing).word} at that moment. ` : ''}What should happen?`, node);
    }

    for (const t of things) {
      const life = lives.get(t), here = nodes.filter((n) => n.at[t]);
      for (const s of life.states.values()) {
        if (here.some((n) => n.at[t] === s.id)) continue;
        const can = own.some((m) => m.sets.some((x) => x.state === s.id));
        add('fix', 'never', `${life.word} can never be "${s.name}": ${can ? s.from.length || s.begins ? 'what has to come before it never happens' : 'the brief does not say what it comes after (data-from)' : s.by.length ? `no button that ${s.by.map(nameOf).join(' or ')} can get to does it` : 'nobody does it'}.`);
      }
      const changes = (n) => n.ways.some((w) => w.changes.some((c) => c.thing === t));
      const goesOn = backFrom(nodes.filter((n) => n.at[t] && changes(n)));
      const stuck = new Map();
      for (const n of here) if (n.sure && !life.states.get(n.at[t]).end && !goesOn.has(n) && !stuck.has(n.at[t])) stuck.set(n.at[t], n);
      for (const [id, n] of stuck) {
        const always = here.every((x) => x.at[t] !== id || !goesOn.has(x));
        add(life.ends ? 'fix' : 'decide', 'stuck', `${life.word} stays "${state(t, id)}" forever${always ? '' : ', when it goes like this'}. ${always ? 'Is that where it ends (data-end), or is a way on missing?' : 'Who gets it going again?'}`, n);
      }
      if (life.ends && !stuck.size) {
        const canEnd = backFrom(here.filter((n) => life.states.get(n.at[t]).end));
        const lost = here.find((n) => n.sure && !canEnd.has(n));
        if (lost) add('fix', 'no-end', `${life.word} goes round and can never end any more, from "${state(t, lost.at[t])}" on.`, lost);
      }

      // Two at the same moment: what one does rules out what the other is about to do.
      for (const s of life.states.values()) {
        const node = nodes.find((n) => n.sure && n.at[t] === s.id);
        if (!node) continue;
        const acts = node.ways.filter((w) => !w.refused.length).map((w) => ({ w, to: w.changes.find((c) => c.thing === t)?.state })).filter((a) => a.to);
        const late = new Map();
        for (const a of acts.filter((x) => !NATURE[x.w.move.users[0]])) {
          for (const b of acts) {
            const [ua, ub] = [who(a.w.move), who(b.w.move)];
            if (ua === ub || a.to === b.to || life.states.get(a.to).from.includes(b.to)) continue;
            late.set([ua, a.to, ub, b.to].join('|'), `${ua} is about to make it "${state(t, a.to)}", but ${ub} just made it "${state(t, b.to)}"`);
          }
        }
        if (late.size) add('decide', 'same-moment', `${is(t, s.id)}. ${[...late.values()].join('. Or: ')}. What does who comes too late see?`);
      }
    }
  }

  const wrong = new Map();
  for (const m of moves.filter((x) => x.label)) {
    for (const { thing, state: id } of m.sets) {
      const { by } = lives.get(thing).states.get(id), not = m.users.filter((u) => !open(by, u));
      if (not.length) wrong.set(`${what(m)}|${id}`, `${what(m)} lets ${not.map(nameOf).join(' and ')} make ${lives.get(thing).word} "${state(thing, id)}", but in the brief that is done by ${by.map(nameOf).join(' or ')}.`);
    }
  }
  for (const message of wrong.values()) add('fix', 'wrong-person', message);
  const order = ['clash', 'stuck', 'no-end', 'never', 'wrong-person', 'same-moment'];
  findings.sort((a, b) => order.indexOf(a.rule) - order.indexOf(b.rule));
  return { map: map?.name ?? null, things: [...lives.values()].map((l) => l.word), untold, situations, tooLarge, more, conditions: uniq(moves.filter((m) => m.when).map(what)).length, findings };
}

export function proveText(r) {
  const out = [], n = (x, one) => `${x} ${one}${x === 1 ? '' : 's'}`;
  if (!r.things.length) return 'Nothing to prove yet: no life in the brief says what comes after what. Put data-from on its states, and data-end where it may stop: see reference/format.md.';
  out.push(`Tried ${n(r.situations, 'situation')} that can come about with one ${r.things.join(', one ')}, ${r.map ? `using the buttons of "${r.map}"` : 'using only the brief'}.`);
  for (const [group, title] of [['fix', 'To fix'], ['decide', 'To decide']]) {
    const list = r.findings.filter((f) => f.group === group);
    if (!list.length) continue;
    out.push('', `${title} (${list.length})`);
    for (const f of list) out.push('', `- ${f.message}`, ...f.story.map((s, i) => `    ${i + 1}. ${s}`));
  }
  if (!r.findings.length && !r.tooLarge.length) out.push('', 'Nothing goes wrong in any of them: nothing gets stuck, no button does what cannot be, and every state can come about.');
  out.push('');
  for (const t of r.tooLarge) out.push(`NOT PROVEN, too many situations: ${t.join(', ')}.`);
  if (r.more) out.push('What comes after a button that cannot do all it says was not judged. Run this again when that is settled.');
  if (r.untold.length) out.push(`Not looked at, since the brief does not say what comes after what: ${r.untold.join(', ')}.`);
  if (r.conditions) out.push(`${n(r.conditions, 'button')} ${r.conditions === 1 ? 'is' : 'are'} only there under a condition (data-when). This cannot read conditions, and takes them to be there always.`);
  out.push('It holds for the brief as it is written, with one of each thing. It does not say that the brief is right, or what happens with two of the same.');
  return out.join('\n');
}
