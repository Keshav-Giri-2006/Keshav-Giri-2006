// CIRCUIT.RUN: an authored circuit, not a scan. Pure functions; no I/O.
//
// The circuit is a closed rectilinear trace on the 7-row board, described by a fixed list of
// waypoints in board fractions (column fraction, row). It mixes outer-lane runs with inner
// crossovers and jogs of different lengths. Real data only nudges it: each top-5 day is
// inserted as an extra waypoint when that costs at most a few extra cells.
// The runner is NOT required to visit every cell; the calendar already shows all the data.
//
// Everything is in logical (week,row) space; layouts map it to pixels via `center`.

// (column fraction, row). Consecutive points share a column or a row.
const TEMPLATE = [
  [0.04, 6], [0.04, 3], [0.14, 3], [0.14, 0], [0.36, 0], [0.36, 2], [0.46, 2], [0.46, 5],
  [0.62, 5], [0.62, 1], [0.76, 1], [0.76, 4], [0.9, 4], [0.9, 0], [1, 0], [1, 6],
  [0.72, 6], [0.72, 3], [0.52, 3], [0.52, 6], [0.3, 6], [0.3, 4], [0.18, 4], [0.18, 6],
];

const same = (a, b) => a.week === b.week && a.row === b.row;
const manhattan = (a, b) => Math.abs(a.week - b.week) + Math.abs(a.row - b.row);
const clampRow = (r) => Math.max(0, Math.min(6, r));

function legCells(a, b, horizontalFirst) {
  const out = [];
  let { week, row } = a;
  const stepW = Math.sign(b.week - a.week), stepR = Math.sign(b.row - a.row);
  const goH = () => { while (week !== b.week) { week += stepW; out.push({ week, row }); } };
  const goV = () => { while (row !== b.row) { row += stepR; out.push({ week, row }); } };
  if (horizontalFirst) { goH(); goV(); } else { goV(); goH(); }
  return out;
}

// Turns waypoints into a closed list of unit-step cells (first cell = first waypoint).
function trace(points) {
  const cells = [{ ...points[0] }];
  const used = new Set([points[0].week * 7 + points[0].row]);
  const overlap = (list) => list.reduce((n, c) => n + (used.has(c.week * 7 + c.row) ? 1 : 0), 0);
  const total = points.length;
  for (let i = 1; i <= total; i++) {
    const a = cells.at(-1), b = points[i % total];
    if (same(a, b)) continue;
    const h = legCells(a, b, true), v = legCells(a, b, false);
    const pick = a.week === b.week || a.row === b.row || overlap(h) <= overlap(v) ? h : v;
    for (const c of pick) { cells.push(c); used.add(c.week * 7 + c.row); }
  }
  if (same(cells[0], cells.at(-1)) && cells.length > 1) cells.pop(); // closing leg landed on the start
  return cells;
}

// Remove immediate reversals (A,B,A): the runner never doubles back on itself.
function pruneReversals(cells) {
  let c = cells.slice();
  let changed = true;
  while (changed && c.length > 4) {
    changed = false;
    for (let i = 0; i < c.length; i++) {
      const a = c[i], b = c[(i + 1) % c.length], d = c[(i + 2) % c.length];
      if (same(a, d)) {
        const rm = new Set([(i + 1) % c.length, (i + 2) % c.length]);
        c = c.filter((_, j) => !rm.has(j));
        changed = true;
        break;
      }
    }
  }
  return c;
}

const heading = (a, b) => (b.week > a.week ? 0 : b.week < a.week ? 180 : b.row > a.row ? 90 : 270);

// Rotate so the loop starts mid-way along its longest straight run (no corner at t = 0).
function rotateToStraight(cells, avoid) {
  const N = cells.length;
  const h = cells.map((c, i) => heading(c, cells[(i + 1) % N]));
  const runs = [];
  let start = 0;
  while (start < N && h[start] === h[(start - 1 + N) % N]) start++; // find a corner to anchor on
  if (start === N) return cells;
  let i = start;
  for (let n = 0; n < N; ) {
    let len = 1;
    while (len < N && h[(i + len) % N] === h[i]) len++;
    runs.push({ i, len });
    i = (i + len) % N;
    n += len;
  }
  runs.sort((a, b) => b.len - a.len || a.i - b.i);
  for (const r of runs) {
    const mid = (r.i + Math.floor(r.len / 2)) % N;
    if (r.len >= 4 && !avoid.has(cells[mid].week * 7 + cells[mid].row)) return [...cells.slice(mid), ...cells.slice(0, mid)];
  }
  return cells;
}

export function buildCircuit(weeks, topCells = [], { maxExtra = 8 } = {}) {
  const col = (f) => Math.round(f * (weeks - 1));
  let pts = TEMPLATE.map(([f, r]) => ({ week: col(f), row: clampRow(r) }));
  // Cheapest insertion of top-5 days (strongest first); skip any that would cost too much.
  for (const t of topCells) {
    if (trace(pts).some((c) => same(c, t))) continue; // already on the circuit
    const cands = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const cost = manhattan(a, t) + manhattan(t, b) - manhattan(a, b);
      if (cost <= maxExtra) cands.push({ i, cost });
    }
    cands.sort((x, y) => x.cost - y.cost || x.i - y.i);
    for (const c of cands) {
      const trial = [...pts.slice(0, c.i + 1), { week: t.week, row: t.row }, ...pts.slice(c.i + 1)];
      // Accept only if the cell survives reversal pruning, i.e. it is a real detour, not a spur.
      if (pruneReversals(trace(trial)).some((x) => same(x, t))) { pts = trial; break; }
    }
  }
  let cells = pruneReversals(trace(pts));
  if (cells.length < 8) {
    // Degenerate (tiny) boards: a plain perimeter loop keeps the guarantees.
    cells = [];
    for (let r = 0; r <= 6; r++) cells.push({ week: 0, row: r });
    for (let w = 1; w < Math.max(weeks, 2); w++) cells.push({ week: w, row: 6 });
    for (let r = 5; r >= 0; r--) cells.push({ week: Math.max(weeks, 2) - 1, row: r });
    for (let w = Math.max(weeks, 2) - 2; w >= 1; w--) cells.push({ week: w, row: 0 });
  }
  const avoid = new Set(topCells.map((t) => t.week * 7 + t.row));
  return rotateToStraight(cells, avoid);
}

export const center = (g, week, row) => ({
  x: g.x0 + (week % g.perBlock) * g.stride + g.size / 2,
  y: g.y0 + Math.floor(week / g.perBlock) * g.blockPitch + row * g.stride + g.size / 2,
});

const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;
const norm = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

// Hop easing: a quick launch, a long glide, a soft landing (CSS cubic-bezier).
export const EASE = [0.6, 0.05, 0.25, 1];
export const easeCss = `cubic-bezier(${EASE.join(",")})`;
const bez = (() => {
  const [x1, y1, x2, y2] = EASE;
  const B = (a, b, s) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
  return (p) => { // time fraction at which the eased motion has covered progress p
    let lo = 0, hi = 1;
    for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (B(y1, y2, m) < p) lo = m; else hi = m; }
    return B(x1, x2, (lo + hi) / 2);
  };
})();

// CIRCUIT.RUN timeline. The signal does not crawl: it rests on circuit NODES (corners, top-5
// days, layout crossings, plus one relay node that anchors the loop seam) and hops between
// them with eased motion. A short light trace exists only while hopping; each landing is a
// brief activation. Same 24 s loop for every layout.
export function buildTimeline({ route, g, dwellKeys = new Set(), loop = 24, dwell = 0.4, warp = 0.24, hold = 0.14, base = 0.16, perCell = 0.05 }) {
  const N = route.length;
  const P = route.map((r) => center(g, r.week, r.row));
  const nxt = (i) => (i + 1) % N;
  const prv = (i) => (i - 1 + N) % N;
  const H = route.map((r, i) => heading(r, route[nxt(i)]));
  const isWarp = (i) => Math.abs(P[i].x - P[nxt(i)].x) + Math.abs(P[i].y - P[nxt(i)].y) > g.stride + 0.01;
  const seen = new Set();
  const first = [];
  const dwellAt = new Array(N).fill(false);
  route.forEach((r, i) => {
    const k = r.week * 7 + r.row;
    if (!seen.has(k)) {
      seen.add(k);
      first.push(i);
      if (dwellKeys.has(k) && !isWarp(i) && !isWarp(prv(i))) dwellAt[i] = true;
    }
  });
  const corner = (i) => i > 0 && H[prv(i)] !== H[i];
  const nodeIdx = [0];
  for (let i = 1; i < N; i++) if (corner(i) || dwellAt[i] || isWarp(prv(i)) || isWarp(i)) nodeIdx.push(i);
  const m = nodeIdx.length;
  const segs = nodeIdx.map((from, k) => {
    const to = k + 1 < m ? nodeIdx[k + 1] : N;
    const L = to - from;
    return { from, to, L, warp: L === 1 && isWarp(from) };
  });
  const nDwell = nodeIdx.filter((i) => dwellAt[i]).length;
  const nWarp = segs.filter((s) => s.warp).length;
  const denom = m * hold + segs.filter((s) => !s.warp).reduce((a, s) => a + base + perCell * s.L, 0);
  const f = (loop - nDwell * dwell - nWarp * warp) / denom;
  if (!(f > 0)) throw new Error("Loop too short for circuit");

  const holdOf = (k) => f * hold + (dwellAt[nodeIdx[k]] ? dwell : 0);
  const travel = segs.map((s) => (s.warp ? warp : f * (base + perCell * s.L)));
  const A = new Array(m), D = new Array(m);
  A[0] = 0;
  D[0] = f * hold / 2;
  for (let k = 1; k < m; k++) { A[k] = D[k - 1] + travel[k - 1]; D[k] = A[k] + holdOf(k); }
  const endArrive = D[m - 1] + travel[m - 1];
  if (Math.abs(endArrive + (f * hold) / 2 - loop) > 1e-6) throw new Error("Timeline does not sum to loop");

  const kf = [];
  const add = (time, p, o, a, e = false) => kf.push({ t: time, x: r1(p.x), y: r1(p.y), o, a: r2(a), e });
  const tail = [];
  let theta = H[0];
  for (let k = 0; k < m; k++) {
    const i = nodeIdx[k], p = P[i];
    const thetaIn = theta;
    const thetaOut = corner(i) ? thetaIn + norm(H[i] - H[prv(i)]) : thetaIn;
    add(A[k], p, 1, thetaIn);
    if (k > 0 && thetaOut !== thetaIn) add(A[k] + Math.min(0.1, 0.6 * (D[k] - A[k])), p, 1, thetaOut);
    const seg = segs[k];
    add(D[k], p, 1, thetaOut, !seg.warp);
    if (seg.warp) {
      add(D[k] + warp / 2, p, 0, thetaOut);
      add(D[k] + warp / 2 + 0.001, P[nxt(i + seg.L - 1) % N], 0, thetaOut);
    } else {
      const tr = travel[k];
      const peak = Math.min(1, 0.4 + 0.12 * seg.L);
      tail.push({ t: D[k], s: 0 }, { t: D[k] + 0.4 * tr, s: r2(peak) }, { t: D[k] + 0.82 * tr, s: 0 });
    }
    theta = thetaOut;
  }
  add(endArrive, P[0], 1, theta);
  add(loop, P[0], 1, theta);
  tail.unshift({ t: 0, s: 0 });
  tail.push({ t: loop, s: 0 });
  const dedupe = (arr) => arr.filter((x, i) => i === 0 || x.t - arr[i - 1].t > 1e-9);
  const keyframes = dedupe(kf);

  // First-visit time of every circuit cell: nodes at landing, in-between cells by eased progress.
  const timeOf = new Array(N);
  segs.forEach((s, k) => {
    for (let j = s.from; j < s.to; j++) {
      timeOf[j] = j === s.from ? A[k] : D[k] + travel[k] * (s.warp ? 1 : bez((j - s.from) / s.L));
    }
  });
  timeOf[0] = 0;
  const arrival = new Map();
  for (const i of first) arrival.set(route[i].week * 7 + route[i].row, timeOf[i]);
  const nodeKeys = new Set(nodeIdx.map((i) => route[i].week * 7 + route[i].row));
  return { loop, scale: f, nSteps: N, nWarp, nDwell, nodeIdx, nodeKeys, segs, travel, A, D, keyframes, tail: dedupe(tail), arrival, start: P[0], startAngle: H[0], route, points: P, headings: H };
}
