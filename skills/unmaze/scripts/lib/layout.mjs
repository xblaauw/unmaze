// Places the blocks of a graph. Nothing here is random: the same map gives the same picture every time.

/** How much of the picture is left open, against what the blocks and their gaps take. */
const ROOM = 1.15;
/** Wide enough for most screens, in pixels: a larger graph first grows downwards. */
const SCREEN = 1110;

const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Where a line from the middle of block `a` towards a point leaves `a`; `back` leaves room for an arrowhead. */
function edgeOf(a, to, back = 0) {
  const dx = to.x - a.x, dy = to.y - a.y, long = Math.hypot(dx, dy) || 1;
  const t = Math.min(a.w / 2 / Math.abs(dx || 1e-9), a.h / 2 / Math.abs(dy || 1e-9)) + back / long;
  return { x: Math.round(a.x + dx * t), y: Math.round(a.y + dy * t) };
}

/** The bends a line can take, the slightest first: how far it swings out near its start, and near its end. */
const SWINGS = [0, 32, 64, 107, 160, 227, 307, 400].flatMap((far, i, all) => all.slice(0, i + 1).flatMap((near) => [[far, far], [far, near], [near, far], [far, -near], [near, -far]].flatMap(([p, q]) => [[p, q], [-p, -q]])))
  .sort(([p, q], [r, s]) => Math.abs(p) + Math.abs(q) + Math.abs(p - q) - Math.abs(r) - Math.abs(s) - Math.abs(r - s));

/** A line from block a to block b that bends no more than it must to stay clear of the other blocks. */
export function route(a, b, nodes, { backA = 0, backB = 0 } = {}) {
  const dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy) || 1;
  const others = nodes.filter((n) => n !== a && n !== b);
  let best;
  for (const [out, back] of SWINGS) {
    if (Math.max(Math.abs(out), Math.abs(back)) > long * 0.7) continue;
    const [c, d] = [[1 / 3, out], [2 / 3, back]].map(([along, far]) => ({ x: Math.round(a.x + dx * along - dy / long * far), y: Math.round(a.y + dy * along + dx / long * far) }));
    const [p, q] = [edgeOf(a, c, backA), edgeOf(b, d, backB)];
    const at = (t) => { const [i, j, k, l] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]; return { x: Math.round(i * p.x + j * c.x + k * d.x + l * q.x), y: Math.round(i * p.y + j * c.y + k * d.y + l * q.y) }; };
    const points = Array.from({ length: 13 }, (_, i) => at(i / 12));
    const hits = others.filter((n) => points.some((o, i) => i && through(points[i - 1], o, n, 5))).length;
    if (!best || hits < best.hits) best = { hits, at, points, path: `M${p.x} ${p.y}${out || back ? `C${c.x} ${c.y} ${d.x} ${d.y} ` : 'L'}${q.x} ${q.y}` };
    if (!best.hits) break;
  }
  return best;
}

const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

/** Does the line from a to b run through block n? */
export function through(a, b, n, gap = 0) {
  let from = 0, to = 1;
  for (const [p, d, half] of [[a.x - n.x, b.x - a.x, n.w / 2 + gap], [a.y - n.y, b.y - a.y, n.h / 2 + gap]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= half) return false; continue; }
    const [t1, t2] = [(-half - p) / d, (half - p) / d];
    from = Math.max(from, Math.min(t1, t2));
    to = Math.min(to, Math.max(t1, t2));
  }
  return from < to;
}

/** Moves blocks apart, along the shortest way out, until no two are closer than the gap. */
export function apart(nodes, gapX, gapY) {
  const clash = (a, b) => {
    const x = (a.w + b.w) / 2 + gapX - Math.abs(a.x - b.x), y = (a.h + b.h) / 2 + gapY - Math.abs(a.y - b.y);
    return x > 0.01 && y > 0.01 ? { x, y } : null;
  };
  for (let round = 0, moved = true; moved && round < 400; round++) {
    moved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j], c = clash(a, b);
        if (!c) continue;
        moved = true;
        const axis = c.x < c.y ? 'x' : 'y', by = c[axis] / 2 * (a[axis] <= b[axis] ? 1 : -1);
        a[axis] -= by;
        b[axis] += by;
      }
    }
  }
  // Still stuck, which is rare: place them one by one from the top, each below what it would cover.
  const placed = [];
  for (const n of [...nodes].sort((a, b) => a.y - b.y || a.x - b.x)) {
    for (let hit; (hit = placed.find((p) => clash(p, n)));) n.y = hit.y + (hit.h + n.h) / 2 + gapY;
    placed.push(n);
  }
}

/**
 * A force layout: all blocks push each other away, lines pull, and a group pulls its own together
 * (Fruchterman and Reingold, with gravity per group). After that the blocks settle, see below.
 * nodes: [{ id, w, h, group }], edges: [{ from, to, weight }]. Gives every node an x and y: its middle.
 */
export function force(nodes, edges, { gapX = 40, gapY = 40, stretch = 1.8 } = {}) {
  const at = new Map(nodes.map((n) => [n.id, n]));
  const lines = edges.map((e) => ({ a: at.get(e.from), b: at.get(e.to), weight: e.weight ?? 1 })).filter((e) => e.a && e.b && e.a !== e.b);
  const degree = new Map(nodes.map((n) => [n, 0]));
  for (const { a, b, weight } of lines) for (const n of [a, b]) degree.set(n, degree.get(n) + weight);

  // Start with the groups in a circle, each next to the one it shares most lines with.
  const groups = [...new Set(nodes.map((n) => n.group ?? n.id))].map((id) => nodes.filter((n) => (n.group ?? n.id) === id));
  const shared = (g, h) => sum(lines.map((e) => (g.includes(e.a) && h.includes(e.b)) || (g.includes(e.b) && h.includes(e.a)) ? e.weight : 0));
  const ring = [];
  for (const rest = [...groups].sort((g, h) => sum(h.map((n) => degree.get(n))) - sum(g.map((n) => degree.get(n)))); rest.length;) {
    const last = ring[ring.length - 1];
    ring.push(...rest.splice(last ? rest.map((g) => shared(g, last)).reduce((best, s, i, all) => (s > all[best] ? i : best), 0) : 0, 1));
  }
  // Distances are counted in blocks here, so that wide blocks get more room sideways.
  const unit = Math.sqrt(nodes.length);
  ring.forEach((g, i) => g.forEach((n, j) => {
    const [turn, small] = [2 * Math.PI * i / ring.length, 2 * Math.PI * (j + 0.5) / g.length];
    n.x = Math.cos(turn) * unit + Math.cos(small) * 0.6;
    n.y = Math.sin(turn) * unit + Math.sin(small) * 0.6;
  }));

  const ROUNDS = 500;
  for (let round = 0; round < ROUNDS; round++) {
    const heat = 0.5 * (1 - round / ROUNDS) + 0.005;
    const push = new Map(nodes.map((n) => [n, { x: -n.x * 0.06, y: -n.y * 0.06 }]));
    const pull = (n, x, y, f) => { const p = push.get(n); p.x += x * f; p.y += y * f; };
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x || 1e-3, dy = nodes[i].y - nodes[j].y || 1e-3, f = 1.4 / Math.max(dx * dx + dy * dy, 0.05);
        pull(nodes[i], dx, dy, f);
        pull(nodes[j], dx, dy, -f);
      }
    }
    for (const { a, b, weight } of lines) {
      // A page with many lines would drag everything along, so each of its lines pulls less.
      const dx = b.x - a.x, dy = b.y - a.y, f = 0.5 * weight * Math.hypot(dx, dy) / Math.sqrt(degree.get(a) * degree.get(b));
      pull(a, dx, dy, f);
      pull(b, dx, dy, -f);
    }
    for (const g of groups) {
      const x = sum(g.map((n) => n.x)) / g.length, y = sum(g.map((n) => n.y)) / g.length;
      for (const n of g) pull(n, x - n.x, y - n.y, 0.6);
    }
    for (const [n, p] of push) {
      const far = Math.hypot(p.x, p.y), step = Math.min(far * 0.1, heat) / (far || 1);
      n.x += p.x * step;
      n.y += p.y * step;
    }
  }

  // From here on in pixels.
  const wide = sum(nodes.map((n) => n.w)) / nodes.length + gapX, high = sum(nodes.map((n) => n.h)) / nodes.length + gapY;
  const reach = (axis) => Math.max(...nodes.map((n) => n[axis])) - Math.min(...nodes.map((n) => n[axis])) || 1;
  const area = nodes.length * wide * high * ROOM, across = Math.min(Math.sqrt(area * stretch), Math.max(SCREEN, Math.sqrt(area)));
  const [scaleX, scaleY] = [across / reach('x'), area / across / reach('y')];
  for (const n of nodes) { n.x *= scaleX; n.y *= scaleY; }
  apart(nodes, gapX, gapY);
  settle(nodes, lines, { gapX, gapY, wide, high, stretch, limit: Math.max(across, SCREEN) / 2 });

  for (const n of nodes) { n.x = Math.round(n.x); n.y = Math.round(n.y); }
}

/**
 * Columns from left to right: a block stands right of everything it points to. Lines that pass a column get a place
 * in it, so that they run between the blocks. Gives every node an x and y, and every edge its points.
 */
export function layered(nodes, edges, { gapX = 90, gapY = 24 } = {}) {
  const at = new Map(nodes.map((n) => [n.id, n]));
  const lines = edges.filter((e) => e.from !== e.to && at.has(e.from) && at.has(e.to));
  const depth = new Map();
  const deep = (id, path = []) => {
    if (path.includes(id)) return -1; // a circle in the brief: this line will point the other way
    if (!depth.has(id)) depth.set(id, Math.max(-1, ...lines.filter((e) => e.from === id).map((e) => deep(e.to, [...path, id]))) + 1);
    return depth.get(id);
  };
  const columns = [];
  const put = (n, c) => { n.col = c; (columns[c] ??= []).push(n); return n; };
  for (const n of nodes) put(n, deep(n.id));
  const next = new Map(); // who stands beside whom, one column further
  for (const e of lines) {
    const [a, b] = [at.get(e.from), at.get(e.to)], [low, high] = a.col < b.col ? [a, b] : [b, a];
    const between = Array.from({ length: Math.max(0, high.col - low.col - 1) }, (_, i) => put({ w: 0, h: 10 }, low.col + 1 + i));
    e.path = [low, ...between, high];
    if (low !== a) e.path.reverse();
    for (let i = 0; i + 1 < e.path.length; i++) for (const [x, y] of [[i, i + 1], [i + 1, i]]) next.set(e.path[x], [...(next.get(e.path[x]) ?? []), e.path[y]]);
  }
  const mean = (n, way) => { const l = (next.get(n) ?? []).filter((m) => m.col === n.col + way); return l.length ? sum(l.map((m) => m.y)) / l.length : n.y; };
  const stack = (col) => { let y = 0; for (const n of col) { n.y = y + n.h / 2; y += n.h + gapY; } for (const n of col) n.y -= (y - gapY) / 2; };
  columns.forEach(stack);
  for (let round = 0; round < 12; round++) {
    for (const way of [-1, 1]) {
      for (const col of way < 0 ? columns : [...columns].reverse()) {
        const want = new Map(col.map((n) => [n, mean(n, way)]));
        col.sort((a, b) => want.get(a) - want.get(b));
        stack(col);
      }
    }
  }
  // With the order known, move every block towards its neighbours as far as the ones above and below allow.
  for (let round = 0; round < 40; round++) {
    for (const col of columns) {
      const want = col.map((n) => (mean(n, -1) + mean(n, 1)) / 2);
      col.forEach((n, i) => { n.y = i ? Math.max(want[i], col[i - 1].y + (col[i - 1].h + n.h) / 2 + gapY) : want[i]; });
      const shift = sum(col.map((n, i) => n.y - want[i])) / col.length;
      for (const n of col) n.y -= shift;
    }
  }
  const all = columns.flat(), top = Math.min(...all.map((n) => n.y - n.h / 2));
  let x = 0;
  for (const col of columns) {
    const w = Math.max(...col.map((n) => n.w));
    for (const n of col) { n.x = x + w / 2; n.y = Math.round(n.y - top); n.room = w; }
    x += w + gapX;
  }
  return { width: x - gapX, height: Math.max(...all.map((n) => n.y + n.h / 2)) };
}

/**
 * Lets blocks trade places and take small steps for as long as the picture gets easier to read: shorter lines,
 * fewer lines that cross or run through a block, groups that stay together, and all of it close to the middle.
 */
function settle(nodes, lines, { gapX, gapY, wide, high, stretch, limit }) {
  const mine = new Map(nodes.map((n) => [n, lines.filter((e) => e.a === n || e.b === n)]));
  const alike = new Map(nodes.map((n) => [n, nodes.filter((m) => m !== n && m.group != null && m.group === n.group)]));
  const middle = { x: sum(nodes.map((n) => n.x)) / nodes.length, y: sum(nodes.map((n) => n.y)) / nodes.length };
  const far = (a, b) => Math.hypot((a.x - b.x) / wide, (a.y - b.y) / high);
  let work = 0;
  const cost = (...moved) => {
    work++;
    const own = new Set(moved.flatMap((n) => mine.get(n)));
    let total = 0;
    for (const e of own) {
      total += e.weight * 0.5 * far(e.a, e.b);
      for (const f of lines) if (!own.has(f) && cross(e.a, e.b, f.a, f.b)) total += 0.3;
      for (const n of nodes) if (n !== e.a && n !== e.b && through(e.a, e.b, n, 5)) total += 2;
    }
    for (const n of moved) {
      for (const e of lines) if (!own.has(e) && through(e.a, e.b, n, 5)) total += 2;
      for (const m of alike.get(n)) total += far(n, m) / Math.sqrt(alike.get(n).length);
      total += 0.3 * (((n.x - middle.x) / stretch) ** 2 + (n.y - middle.y) ** 2) / high ** 2;
    }
    return total;
  };
  const free = (n) => nodes.every((m) => m === n || Math.abs(m.x - n.x) >= (m.w + n.w) / 2 + gapX - 1 || Math.abs(m.y - n.y) >= (m.h + n.h) / 2 + gapY - 1);
  const steps = [0.25, 0.5, 1, 2].flatMap((far) => [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => [x * far * wide / 2, y * far * high]));
  for (let round = 0, better = true; better && round < 12; round++) {
    better = false;
    for (const [i, a] of nodes.entries()) {
      if (work * lines.length > 3e6) return; // a very large map: good enough, and no waiting
      for (const b of nodes.slice(i + 1)) {
        const before = cost(a, b);
        const swap = () => { [a.x, b.x] = [b.x, a.x]; [a.y, b.y] = [b.y, a.y]; };
        swap();
        if (free(a) && free(b) && cost(a, b) < before - 1e-6) better = true; else swap();
      }
      let best = { x: a.x, y: a.y, cost: cost(a) };
      const from = best;
      for (const [x, y] of steps) {
        a.x = from.x + x;
        a.y = from.y + y;
        if (!free(a) || Math.abs(a.x - middle.x) > Math.max(limit, Math.abs(from.x - middle.x))) continue;
        const now = cost(a);
        if (now < best.cost - 1e-6) best = { x: a.x, y: a.y, cost: now };
      }
      [a.x, a.y] = [best.x, best.y];
      if (best !== from) better = true;
    }
  }
}
