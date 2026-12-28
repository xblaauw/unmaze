// The work list: what to do to the real system to get from one map to another.

const uniq = (a) => [...new Set(a)];
export const everyone = (users) => (users.length ? users.join(', ') : 'everyone');
export const same = (x, y) => [...x].sort().join('|') === [...y].sort().join('|');

/** Pairs up links, so one that only changed its label or audience is one change and not two. */
function diffLinks(before, after) {
  const gone = [...before], added = [], altered = [];
  const take = (test) => { const i = gone.findIndex(test); return i < 0 ? null : gone.splice(i, 1)[0]; };
  const rest = after.filter((l) => !take((x) => x.to === l.to && x.label === l.label && x.when === l.when && same(x.users, l.users)));
  for (const l of rest) {
    const was = take((x) => x.to === l.to && x.label === l.label) ?? take((x) => x.to === l.to) ?? take((x) => x.label === l.label);
    if (was) altered.push({ was, now: l }); else added.push(l);
  }
  return { gone, added, altered };
}

export const once = (links) => {
  const seen = new Map(links.map((l) => [JSON.stringify([l.to, l.label, l.when, l.users]), l]));
  return [...seen.values()];
};

export function changeList(before, after) {
  const old = new Map(before.pages.map((p) => [p.id, p]));
  const now = new Map(after.pages.map((p) => [p.id, p]));
  const title = (id) => (now.get(id) ?? old.get(id))?.title ?? id;
  const link = (l) => `"${l.label}" to ${title(l.to)}${l.when ? `, only when ${l.when}` : ''}${l.users.length ? `, for ${everyone(l.users)}` : ''}`;
  const linkChanges = (a, b) => {
    const d = diffLinks(a, b);
    return [
      ...d.added.map((l) => `Add the link ${link(l)}`),
      ...d.gone.map((l) => `Remove the link "${l.label}" to ${title(l.to)}`),
      ...d.altered.map(({ was, now: l }) => {
        const what = [];
        if (was.label !== l.label) what.push(`rename it to "${l.label}"`);
        if (was.to !== l.to) what.push(`send it to ${title(l.to)} instead of ${title(was.to)}`);
        if (was.when !== l.when) what.push(l.when ? `show it only when ${l.when}` : `show it always, not only when ${was.when}`);
        if (!same(was.users, l.users)) what.push(`show it to ${everyone(l.users)}, instead of ${everyone(was.users)}`);
        return `Change the link "${was.label}": ${what.join(', and ')}`;
      }),
    ];
  };

  const lines = (p) => p.lines.map((l) => (l.users.length ? `${l.text}, for ${everyone(l.users)}` : l.text));

  const items = [];
  const add = (kind, page, steps, source = null) => { if (steps.length) items.push({ kind, page: page?.id ?? null, title: page?.title ?? 'Global nav', source, steps }); };

  const nav = (map) => once(map.pages.flatMap((p) => p.links.filter((l) => l.global)));
  add('nav', null, linkChanges(nav(before), nav(after)));
  for (const p of after.pages) {
    const was = old.get(p.id);
    const links = p.links.filter((l) => !l.global);
    if (!was) {
      add('new', p, [
        ...(p.summary ? [`Purpose: ${p.summary}`] : []),
        `Open to: ${everyone(p.users)}`,
        ...lines(p).map((c) => `Contains: ${c}`),
        ...links.map((l) => `Link: ${link(l)}`),
      ], p.source);
      continue;
    }
    const steps = [];
    if (was.title !== p.title) steps.push(`Rename the page from "${was.title}" to "${p.title}"`);
    if (!same(was.users, p.users)) steps.push(`Open it to ${everyone(p.users)}, instead of ${everyone(was.users)}`);
    for (const c of lines(p)) if (!lines(was).includes(c)) steps.push(`Add to the page: ${c}`);
    for (const c of lines(was)) if (!lines(p).includes(c)) steps.push(`Take off the page: ${c}`);
    if ((was.entry == null) !== (p.entry == null)) steps.push(p.entry != null ? `People can now arrive here by ${p.entry || 'link'}` : 'People no longer arrive here from outside');
    steps.push(...linkChanges(was.links.filter((l) => !l.global), links));
    add('change', p, uniq(steps), was.source ?? p.source);
  }
  for (const p of before.pages) if (!now.has(p.id)) add('remove', p, ['Remove the page, and anything only it used'], p.source);
  return items;
}

export function changesText(items, before, after) {
  if (!items.length) return `${before.name} and ${after.name} have the same structure.`;
  const verb = { nav: 'CHANGE', new: 'NEW   ', change: 'CHANGE', remove: 'REMOVE' };
  const out = [`From ${before.name} to ${after.name}: ${items.length} ${items.length === 1 ? 'place' : 'places'} to change`];
  items.forEach((x, i) => {
    out.push('', `${i + 1}. ${verb[x.kind]} ${x.title}${x.page ? ` (${x.page})` : ''}${x.source ? `, found at ${x.source}` : ''}`);
    for (const s of x.steps) out.push(`   - ${s}`);
  });
  return out.join('\n');
}
