import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCircuit } from "../lib/route.mjs";
import { buildAnim } from "../lib/anim.mjs";
import { layoutDays, validateLayout, WIDE, NARROW } from "../lib/calendar.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(dir, "../fixtures/current.json");
const data = JSON.parse(readFileSync(FIXTURE, "utf8"));
const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const win = (start, n) => Array.from({ length: n }, (_, i) => ({ date: iso(Date.parse(start + "T00:00:00Z") + i * DAY), count: i % 5 === 0 ? 2 : 0, level: i % 5 === 0 ? "SECOND_QUARTILE" : "NONE" }));
const key = (c) => c.week * 7 + c.row;
const live = layoutDays(data.days);
const topCells = (l, top) => l.cells.filter((c) => top.some((t) => t.date === c.date)).sort((a, b) => b.count - a.count).map((c) => ({ week: c.week, row: c.row }));
const liveCircuit = buildCircuit(live.weeks, topCells(live, data.top));
const head = (a, b) => (b.week > a.week ? "R" : b.week < a.week ? "L" : b.row > a.row ? "D" : "U");
const runsOf = (cells) => {
  const N = cells.length, h = cells.map((c, i) => head(c, cells[(i + 1) % N]));
  let s = 0;
  while (h[s] === h[(s - 1 + N) % N]) s++;
  const runs = [];
  for (let i = s, n = 0; n < N; ) { let len = 1; while (len < N && h[(i + len) % N] === h[i]) len++; runs.push({ dir: h[i], len }); i = (i + len) % N; n += len; }
  return { runs, h };
};

// Every start weekday x a few lengths, because the real window start moves daily.
const windows = [];
for (let d = 0; d < 7; d++) for (const n of [366, 40, 8]) windows.push([`2026-11-${String(1 + d).padStart(2, "0")}`, n]);

test("circuit: closed, unit steps, never doubles back, starts mid-run, for every window shape", () => {
  for (const [start, n] of windows) {
    const days = win(start, n);
    const l = layoutDays(days);
    validateLayout(days, l);
    const c = buildCircuit(l.weeks, topCells(l, [{ date: days[Math.min(5, n - 1)].date }]));
    const N = c.length;
    for (let i = 0; i < N; i++) {
      const a = c[i], b = c[(i + 1) % N], d = c[(i + 2) % N];
      assert.equal(Math.abs(a.week - b.week) + Math.abs(a.row - b.row), 1, `non-adjacent step ${i} in ${start}/${n}`);
      assert.ok(a.row >= 0 && a.row <= 6 && a.week >= 0 && a.week < l.weeks, "off board");
      assert.ok(!(a.week === d.week && a.row === d.row), `U-turn at ${i} in ${start}/${n}`);
    }
    assert.equal(head(c.at(-1), c[0]), head(c[0], c[1]), `corner at the seam in ${start}/${n}`);
  }
});

test("circuit (live window): an authored trace, not a scan of the board", () => {
  const c = liveCircuit;
  const uniq = new Set(c.map(key));
  const { runs } = runsOf(c);
  const rowCount = (r) => c.filter((x) => x.row === r).length;
  assert.ok(uniq.size > 371 * 0.2 && uniq.size < 371 * 0.55, `covers ${uniq.size} of 371 positions`); // not every cell
  assert.ok((c.length - uniq.size) / c.length <= 0.1, "too much retracing");
  assert.ok(runs.length >= 20, "too few turns");
  assert.ok(new Set(runs.map((r) => r.len)).size >= 6, "segment lengths are not varied");
  assert.ok(Math.max(...runs.map((r) => r.len)) >= 10 && Math.max(...runs.map((r) => r.len)) <= 24);
  assert.ok(runs.filter((r) => (r.dir === "U" || r.dir === "D") && r.len >= 6).length <= 1, "repeated full-height sweeps");
  assert.ok(rowCount(0) >= 15 && rowCount(6) >= 15, "outer lanes unused");
  assert.ok([2, 3, 4].reduce((n, r) => n + rowCount(r), 0) >= 25, "no inner movement");
  // Crossovers: positions the trace passes twice on perpendicular headings.
  const { h } = runsOf(c);
  const seen = new Map();
  c.forEach((x, i) => seen.set(key(x), [...(seen.get(key(x)) ?? []), h[i]]));
  const cross = [...seen.values()].filter((v) => v.length === 2 && (("LR".includes(v[0])) !== ("LR".includes(v[1])))).length;
  assert.ok(cross >= 2, `only ${cross} crossovers`);
});

test("circuit (live window): passes through all five top-5 days", () => {
  const onCircuit = new Set(liveCircuit.map(key));
  for (const t of topCells(live, data.top)) assert.ok(onCircuit.has(key(t)));
  assert.equal(topCells(live, data.top).length, 5);
});

for (const [name, g] of [["wide", WIDE], ["narrow", NARROW]]) {
  const a = buildAnim(live, g, data.top);
  const tl = a.timeline;
  const onCircuit = new Set(tl.route.map(key));

  test(`timeline ${name}: 24 s loop, seamless seam (position, opacity, heading), ordered keyframes`, () => {
    assert.equal(tl.loop, 24);
    const k = tl.keyframes;
    assert.equal(k[0].t, 0);
    assert.equal(k.at(-1).t, 24);
    assert.deepEqual([k[0].x, k[0].y, k[0].o], [k.at(-1).x, k.at(-1).y, k.at(-1).o]);
    assert.equal((((k.at(-1).a - k[0].a) % 360) + 360) % 360, 0, "end heading differs from start heading");
    for (let i = 1; i < k.length; i++) assert.ok(k[i].t > k[i - 1].t, `keyframe order at ${i}`);
    assert.ok(k.every((f) => f.o === 0 || f.o === 1));
    // The seam sits inside a rest at the relay node, so no motion crosses the loop boundary.
    assert.deepEqual([k[1].x, k[1].y], [k[0].x, k[0].y]);
    assert.deepEqual([k.at(-2).x, k.at(-2).y], [k.at(-1).x, k.at(-1).y]);
  });

  test(`timeline ${name}: a signal hopping between circuit nodes, not a crawl`, () => {
    const k = tl.keyframes;
    assert.ok(tl.nodeIdx.length >= 20 && tl.nodeIdx.length <= 48, `${tl.nodeIdx.length} nodes`);
    let hops = 0;
    for (let i = 1; i < k.length; i++) {
      const moved = k[i].x !== k[i - 1].x || k[i].y !== k[i - 1].y;
      if (!moved || k[i].o === 0 || k[i - 1].o === 0) continue;
      hops++;
      assert.ok(k[i - 1].e, "a hop must start with an eased launch");
      assert.equal(k[i].a, k[i - 1].a, "no turning during flight");
      assert.ok(k[i].x === k[i - 1].x || k[i].y === k[i - 1].y, "diagonal hop");
      const dt = k[i].t - k[i - 1].t;
      assert.ok(dt >= 0.2 && dt <= 1.3, `hop duration ${dt}`);
    }
    assert.equal(hops, tl.segs.filter((s) => !s.warp).length);
  });

  test(`timeline ${name}: every landing is a rest; top-5 days rest longer`, () => {
    for (let n = 1; n < tl.nodeIdx.length; n++) {
      const rest = tl.D[n] - tl.A[n];
      assert.ok(rest >= 0.1, `rest ${rest} at node ${n}`);
      const r = tl.route[tl.nodeIdx[n]];
      const isTop = data.top.some((t) => live.cells.find((c) => c.date === t.date && key(c) === key(r)));
      if (isTop && tl.nDwell === 5) assert.ok(rest >= 0.5, "dwell too short");
    }
    assert.equal(tl.nDwell, 5);
  });

  test(`timeline ${name}: heading changes are quick quarter turns made only while resting`, () => {
    const k = tl.keyframes;
    let turns = 0;
    for (let i = 1; i < k.length; i++) {
      if (k[i].a === k[i - 1].a) continue;
      turns++;
      assert.equal(Math.abs(k[i].a - k[i - 1].a), 90);
      assert.ok(k[i].x === k[i - 1].x && k[i].y === k[i - 1].y, "turned while moving");
      assert.ok(k[i].t - k[i - 1].t <= 0.1001);
    }
    assert.ok(turns >= 10);
  });

  test(`timeline ${name}: the light trace exists only in flight and is retracted at every node`, () => {
    const t = tl.tail;
    assert.deepEqual([t[0].t, t.at(-1).t, t[0].s, t.at(-1).s], [0, 24, 0, 0]);
    for (let n = 0; n < tl.nodeIdx.length; n++) {
      for (const when of [tl.A[n], tl.D[n]]) {
        const f = t.find((x) => Math.abs(x.t - when) < 1e-6);
        assert.ok(!f || f.s === 0, "trace visible at a node");
      }
    }
    assert.ok(Math.max(...t.map((x) => x.s)) >= 0.5 && Math.max(...t.map((x) => x.s)) <= 1);
    let on = 0;
    for (let ms = 0; ms < 24000; ms += 10) {
      const x = ms / 1000, i = t.findIndex((f) => f.t > x);
      const [p, q] = [t[i - 1], t[i]];
      if (p.s + ((q.s - p.s) * (x - p.t)) / (q.t - p.t) > 0.05) on++;
    }
    assert.ok(on / 2400 < 0.6, `trace is visible ${(on / 24).toFixed(0)}% of the loop`);
  });

  test(`timeline ${name}: warps only at layout block edges, fully faded, never a visible teleport`, () => {
    const per = g.perBlock, R = tl.route;
    let crossings = 0;
    for (let i = 0; i < R.length; i++) if (Math.floor(R[i].week / per) !== Math.floor(R[(i + 1) % R.length].week / per)) crossings++;
    assert.equal(tl.nWarp, crossings);
    if (name === "wide") assert.equal(tl.nWarp, 0);
    else assert.ok(tl.nWarp >= 4 && tl.nWarp <= 8);
    const k = tl.keyframes;
    for (let i = 1; i < k.length; i++) {
      const jump = Math.abs(k[i].x - k[i - 1].x) + Math.abs(k[i].y - k[i - 1].y) > g.stride * 1.01 && k[i].t - k[i - 1].t < 0.01;
      if (jump) assert.ok(k[i].o === 0 && k[i - 1].o === 0, "visible teleport");
    }
  });

  test(`anim ${name}: brief activation only at nodes and real contribution cells; no glowing chain`, () => {
    const active = new Set(live.cells.filter((c) => c.count > 0 && onCircuit.has(key(c))).map(key));
    const nodeCells = new Set(live.cells.filter((c) => tl.nodeKeys.has(key(c))).map(key));
    assert.ok(a.flash.size >= 15 && a.flash.size <= 60, `${a.flash.size} cells activate`);
    for (const kk of a.flash.keys()) assert.ok(nodeCells.has(kk) || active.has(kk));
    for (const kk of nodeCells) assert.ok(a.flash.has(kk), "node not activated");
    for (const kk of active) assert.ok(a.flash.has(kk), "contribution cell not activated");
    for (const c of live.cells) {
      const d = a.flash.get(key(c));
      if (d === undefined) continue;
      assert.ok(Number(d) >= -24 && Number(d) <= 0);
      assert.ok(Math.abs(Number(d) - (tl.arrival.get(key(c)) - 24)) < 0.0006);
    }
    // Longest run of consecutive circuit cells that all activate: a chain would read as a trail.
    let best = 0, cur = 0;
    for (const r of [...tl.route, ...tl.route]) { cur = a.flash.has(key(r)) ? cur + 1 : 0; best = Math.max(best, cur); }
    assert.ok(best <= 3, `chain of ${best} lit cells`);
    const rings = a.ringSvg.match(/class="rg( s)?"/g) || [];
    assert.equal(rings.filter((r) => r.includes(" s")).length, 5);
    assert.equal(rings.length, nodeCells.size);
  });

  test(`anim ${name}: activation decays in under a second`, () => {
    assert.ok(/@keyframes f0\{0%\{fill:#12153f\}\.4%\{fill:#2b3fa6\}3%,100%\{fill:#12153f\}\}/.test(a.css));
    assert.ok(/@keyframes rgn\{[\s\S]*?\.4%\{opacity:\.4\}3%,100%\{opacity:0/.test(a.css));
  });
}

test("wide and narrow animations follow the same circuit in the same order", () => {
  const order = (g) => {
    const a = buildAnim(live, g, data.top);
    return [...a.timeline.arrival.entries()].sort((x, y) => x[1] - y[1]).map((e) => e[0]);
  };
  assert.deepEqual(order(WIDE), order(NARROW));
});

// --- rendered files ---
const out1 = mkdtempSync(path.join(tmpdir(), "arcade-an-a-"));
const out2 = mkdtempSync(path.join(tmpdir(), "arcade-an-b-"));
for (const o of [out1, out2]) execFileSync(process.execPath, [path.join(dir, "../render.mjs"), FIXTURE, o]);
const read = (o, f) => readFileSync(path.join(o, f), "utf8");

function wellFormed(svg) {
  const stack = [];
  for (const m of svg.matchAll(/<(\/?)([A-Za-z][\w:-]*)([^>]*?)(\/?)>/g)) {
    if (m[4] === "/") continue;
    if (m[1] === "/") assert.equal(stack.pop(), m[2], "mismatched close tag");
    else stack.push(m[2]);
  }
  assert.equal(stack.length, 0, "unclosed tags");
}

function stripAnimation(svg) {
  let s = svg.replace(/<style>[\s\S]*?<\/style>/, "<style/>");
  s = s.replace(/ f" style="animation-delay:-?[\d.]+s"/g, '"');
  s = s.replace(/<rect class="rg[^>]*\/>/g, "");
  const i = s.indexOf('<g class="rn">');
  if (i >= 0) {
    let depth = 0, j = i;
    for (const m of s.slice(i).matchAll(/<(\/?)g\b[^>]*>/g)) {
      depth += m[1] ? -1 : 1;
      if (depth === 0) { j = i + m.index + m[0].length; break; }
    }
    s = s.slice(0, i) + s.slice(j);
  }
  return s.replace(/CIRCUIT\.RUN 24S LOOP|STATIC LAYOUT PREVIEW/g, "FOOT");
}

for (const [anim, still] of [["arcade-run.svg", "arcade-stage.svg"], ["arcade-run-narrow.svg", "arcade-stage-narrow.svg"]]) {
  test(`${anim}: well-formed, self-contained, accessible, reduced-motion aware`, () => {
    const svg = read(out1, anim);
    wellFormed(svg);
    assert.ok(!/<script|<foreignObject|<image|@import|@font-face|xlink:href|\shref=|url\(\s*["']?https?:|<a[\s>]/i.test(svg), "external dependency or script");
    assert.ok(svg.includes("@media (prefers-reduced-motion:reduce)"));
    assert.ok(/prefers-reduced-motion:reduce\)\{[^}]*animation:none!important/.test(svg));
    assert.ok(/<title>/.test(svg) && /role="img"/.test(svg));
    assert.ok(svg.includes("@keyframes rn{"));
    assert.ok(!/<animate|<set\b/.test(svg), "SMIL not used");
  });

  test(`${anim}: a single runner object with one light trace (no trailing copies, no body)`, () => {
    const svg = read(out1, anim);
    assert.equal((svg.match(/class="run"/g) || []).length, 1);
    assert.equal((svg.match(/<g opacity=/g) || []).length, 0);
    assert.equal((svg.match(/id="cat"/g) || []).length, 1);
    assert.equal((svg.match(/class="tl"/g) || []).length, 1);
    assert.ok(svg.includes('fill="url(#cat)"'));
  });

  test(`${anim}: identical data and layout to the static fallback (only animation hooks differ)`, () => {
    assert.equal(stripAnimation(read(out1, anim)), stripAnimation(read(out1, still)));
  });

  test(`${anim}: deterministic`, () => {
    assert.equal(read(out1, anim), read(out2, anim));
  });

  test(`${still}: static fallback stays animation-free`, () => {
    assert.ok(!/@keyframes|animation|<script|class="rn"/.test(read(out1, still)));
  });
}

test("animated SVG keeps the approved dimensions and rendered date format", () => {
  assert.ok(read(out1, "arcade-run.svg").includes('viewBox="0 0 780 398"'));
  assert.ok(read(out1, "arcade-run-narrow.svg").includes('viewBox="0 0 288 1035"'));
  for (const f of ["arcade-run.svg", "arcade-run-narrow.svg"]) assert.ok(read(out1, f).includes("29th November 2026"));
});
