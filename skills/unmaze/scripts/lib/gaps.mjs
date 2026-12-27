// Makes visible what is not there: lays the layers over each other and asks about every empty square.
import { access, adjacency, distances } from './analyse.mjs';

/** Only the name of a state, without the explanation behind a colon. */
const short = (s) => s.text.split(/[:.]/)[0].trim();

export function gaps(brief, map) {
  const open = access(brief);
  const things = brief.words.filter((w) => w.id);
  const statesOf = (id) => brief.lives.filter((l) => l.thing === id).flatMap((l) => l.states);
  const entries = map?.pages.filter((p) => p.id === 'index.html' || p.entry != null).map((p) => p.id) ?? [];
  const rows = brief.users.map((u) => {
    const reach = map ? distances(adjacency(map, [u.id], open), entries) : new Map();
    return {
      user: u.name,
      cells: things.map((t) => {
        const states = statesOf(t.id);
        const does = states.filter((s) => s.by.some((b) => b === u.id)).map((s) => s.id);
        const jobs = brief.goals.filter((g) => open(g.users, u.id) && g.done.some((d) => states.some((s) => s.id === d))).map((g) => g.id);
        const mine = map?.pages.filter((p) => reach.has(p.id)) ?? [];
        const sees = [mine.some((p) => p.collections.includes(t.id)) && 'list', mine.some((p) => p.item === t.id) && 'page'].filter(Boolean);
        return { thing: t.word, does, jobs, sees };
      }),
    };
  });

  const ask = [];
  if (!things.length) ask.push('No things are named yet. What would people want a list of?');
  for (const r of rows) {
    for (const c of r.cells) {
      if (c.does.length && map && !c.sees.length) ask.push(`${r.user} does something with ${c.thing}, but no page they can open is marked as showing one. How do they get to it?`);
      if (!c.does.length && !c.jobs.length && !c.sees.length) ask.push(r.user === c.thing ? `${r.user}: they are also something the app keeps, but cannot see what it says about themselves. Is that right?` : `${r.user} and ${c.thing}: nothing. Do they never see one, or is something missing?`);
    }
  }
  for (const t of things) {
    const states = statesOf(t.id);
    if (!states.length) { ask.push(`${t.word}: nothing happens to it. How does one get there, does it ever change, and does it ever go away?`); continue; }
    for (const s of states) {
      if (s.by.includes('time') || s.by.includes('outside')) ask.push(`${t.word}, "${short(s)}": this happens without anyone in the app. Who needs to know, and how do they hear?`);
      if (map && !map.pages.some((p) => [...p.shows, ...p.confirms].some((x) => x.ids.includes(s.id)))) ask.push(`${t.word}, "${short(s)}": no page is marked as telling anyone. Where do people see it?`);
    }
  }
  return { things: things.map((t) => t.word), rows, ask };
}

export function gapsText(result, map) {
  const cell = (c) => [...c.does, ...c.jobs, ...c.sees].join(', ') || '?';
  const table = [['', ...result.things], ...result.rows.map((r) => [r.user, ...r.cells.map(cell)])];
  const wide = table[0].map((_, i) => Math.max(...table.map((r) => r[i].length)));
  const out = [`What each person does with each thing${map ? `, and what they can open in "${map.name}"` : ''}:`, '', ...table.map((r) => `  ${r.map((x, i) => x.padEnd(wide[i])).join('   ')}`.trimEnd())];
  if (result.ask.length) out.push('', 'Is this right, or is something missing?', '', ...result.ask.map((a) => `- ${a}`));
  out.push('', 'An empty square is a question, not a mistake. This only finds gaps between what is already named.');
  return out.join('\n');
}
