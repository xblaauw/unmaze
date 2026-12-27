// What changing one map into another does to each user type.
import { access, analyseMap, goalsOf } from './analyse.mjs';

export function compareMaps(before, after, brief) {
  const [a, b] = [analyseMap(before, brief), analyseMap(after, brief)];
  const open = access(brief);
  const old = new Map(before.pages.map((p) => [p.id, p]));
  const now = new Map(after.pages.map((p) => [p.id, p]));
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const labels = (p) => p.links.map((l) => [l.to, l.label, l.when]);

  const pages = {
    added: after.pages.filter((p) => !old.has(p.id)),
    removed: before.pages.filter((p) => !now.has(p.id)),
    renamed: after.pages.filter((p) => old.has(p.id) && old.get(p.id).title !== p.title).map((p) => ({ page: p, was: old.get(p.id).title })),
  };
  const inScope = new Set([...goalsOf(before, brief), ...goalsOf(after, brief)]);
  const users = b.users.map((u) => {
    const was = a.users.find((x) => x.id === u.id);
    // What this person sees of a page: links meant for others do not count as a change.
    const view = (p) => p && [p.title, p.lines.filter((l) => open(l.users, u.id)).map((l) => l.text), labels({ links: p.links.filter((l) => open(l.users, u.id)) })];
    const goals = [...inScope].filter((g) => g.users.length && open(g.users, u.id)).map((g) => {
      const find = (r) => {
        const j = r.journeys.find((x) => x.goal === g.id && x.works[u.id]);
        return j ? { steps: j.steps, ...j.works[u.id] } : null;
      };
      const [from, to] = [find(a), find(b)];
      const status = !from && !to ? 'missing' : !from ? 'new' : !to ? 'lost'
        : to.clicks > from.clicks || to.choices > from.choices ? 'harder'
          : to.clicks < from.clicks || to.choices < from.choices ? 'easier' : same(from.steps, to.steps) ? 'same' : 'moved';
      return { goal: g, from, to, status };
    });
    return {
      id: u.id, name: u.name, was, now: u, goals,
      nav: { added: u.nav.filter((l) => !was.nav.includes(l)), removed: was.nav.filter((l) => !u.nav.includes(l)) },
      changed: u.reach.filter((id) => was.reach.includes(id) && !same(view(old.get(id)), view(now.get(id)))).map((id) => now.get(id).title),
    };
  }).filter((u) => u.was.pages || u.now.pages || u.goals.length); // others are outside this slice
  const problems = b.findings.filter((f) => f.level !== 'info' && !a.findings.some((x) => x.message === f.message));
  return { pages, users, problems };
}

export function compareText(c, before, after) {
  const out = [`${before.name} -> ${after.name}`, ''];
  const list = (title, xs) => { if (xs.length) out.push(`${title}: ${xs.join(', ')}`); };
  list('Pages added', c.pages.added.map((p) => p.title));
  list('Pages removed', c.pages.removed.map((p) => p.title));
  list('Pages renamed', c.pages.renamed.map((r) => `${r.was} -> ${r.page.title}`));
  if (out.length === 2) out.push('Same pages, same names');
  for (const u of c.users) {
    out.push('', u.name);
    out.push(`  pages ${u.was.pages} -> ${u.now.pages}, choices per page ${u.was.choices} -> ${u.now.choices}`);
    if (u.nav.added.length) out.push(`  new in their nav: ${u.nav.added.join(', ')}`);
    if (u.nav.removed.length) out.push(`  gone from their nav: ${u.nav.removed.join(', ')}`);
    if (u.changed.length) out.push(`  look different to them: ${u.changed.join(', ')}`);
    for (const g of u.goals) {
      const n = (j) => (j ? `${j.clicks} clicks, ${j.choices} choices` : 'no working journey');
      const mark = { lost: 'LOST  ', harder: 'HARDER', easier: 'easier', same: 'same  ', moved: 'moved ', new: 'new   ', missing: 'NONE  ' }[g.status];
      out.push(`  ${mark} ${g.goal.id} ${g.goal.text}${g.status === 'same' ? '' : `: ${n(g.from)} -> ${n(g.to)}`}`);
    }
  }
  if (c.problems.length) out.push('', 'New problems', ...c.problems.map((f) => `  ${f.message}`));
  return out.join('\n');
}
