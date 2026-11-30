// Builds all animation-specific SVG/CSS for one layout. Cell colours, positions and counts
// come from the data; nothing here invents activity. Output is deterministic.
//
// Movement metaphor: a signal hopping between circuit nodes. It rests on a node, launches,
// glides with eased motion and lands with a brief activation. The light trace exists only
// while it is in flight; cells light up only at nodes and at real contribution cells.
import { buildCircuit, buildTimeline, easeCss } from "./route.mjs";

const LOOP = 24;
const BASE = ["#12153f", "#243a9c", "#2f4fd0", "#4da3ff", "#b8a8ff"];
const PEAK = ["#2b3fa6", "#4666d8", "#6f9bff", "#a9d6ff", "#e6deff"]; // soft, never white

const pct = (t) => ((t / LOOP) * 100).toFixed(4);

export function buildAnim(layout, g, top) {
  const topSet = new Set(top.map((t) => t.date));
  const topCells = layout.cells.filter((c) => topSet.has(c.date)).sort((a, b) => b.count - a.count).map((c) => ({ week: c.week, row: c.row }));
  const route = buildCircuit(layout.weeks, topCells);
  const dwellKeys = new Set(topCells.map((c) => c.week * 7 + c.row));
  const tl = buildTimeline({ route, g, dwellKeys, loop: LOOP });

  // Activation set: circuit nodes and cells that hold real contributions. Everything else the
  // signal glides over stays dark, so no glowing path is ever left behind.
  const flash = new Map();
  const rings = [];
  for (const c of layout.cells) {
    const key = c.week * 7 + c.row;
    const at = tl.arrival.get(key);
    if (at === undefined) continue;
    const isNode = tl.nodeKeys.has(key);
    if (!isNode && c.count === 0) continue;
    const delay = (at - LOOP).toFixed(3); // negative: steady state from the very first frame
    flash.set(key, delay);
    if (dwellKeys.has(key)) rings.push({ key, delay, kind: "s" });
    else if (isNode) rings.push({ key, delay, kind: "n" });
  }

  const kf = tl.keyframes
    .map((k) => `${pct(k.t)}%{transform:translate(${k.x}px,${k.y}px) rotate(${k.a}deg);opacity:${k.o}${k.e ? `;animation-timing-function:${easeCss}` : ""}}`)
    .join("");
  const tk = tl.tail.map((k) => `${pct(k.t)}%{transform:scaleX(${k.s})}`).join("");
  let css = `
.f,.rg,.run,.tl{animation-duration:${LOOP}s;animation-iteration-count:infinite;animation-timing-function:linear}
.run{animation-name:rn;transform:translate(${tl.start.x}px,${tl.start.y}px) rotate(${tl.startAngle}deg)}
.tl{animation-name:tl;transform:scaleX(0);transform-box:fill-box;transform-origin:right center}
.rg{opacity:0;fill:none;stroke:#4da3ff;stroke-width:1.2;transform-box:fill-box;transform-origin:center;animation-name:rgn}
.rg.s{stroke:#b8a8ff;animation-name:rgs}
@keyframes rn{${kf}}
@keyframes tl{${tk}}
@keyframes rgn{0%{opacity:0;transform:scale(1)}.4%{opacity:.4}3%,100%{opacity:0;transform:scale(1.7)}}
@keyframes rgs{0%{opacity:0;transform:scale(1)}.4%{opacity:.8}5%,100%{opacity:0;transform:scale(2.2)}}`;
  for (let n = 0; n < 5; n++) {
    css += `
.l${n}.f{animation-name:f${n}}
@keyframes f${n}{0%{fill:${BASE[n]}}.4%{fill:${PEAK[n]}}3%,100%{fill:${BASE[n]}}}`;
  }
  css += `
@media (prefers-reduced-motion:reduce){.f,.rg,.run,.tl{animation:none!important}.rn{display:none}}`;

  const ringSvg = rings
    .map((r) => {
      const week = Math.floor(r.key / 7), row = r.key % 7;
      const x = g.x0 + (week % g.perBlock) * g.stride, y = g.y0 + Math.floor(week / g.perBlock) * g.blockPitch + row * g.stride;
      return `<rect class="rg${r.kind === "s" ? " s" : ""}" x="${x}" y="${y}" width="${g.size}" height="${g.size}" rx="2" style="animation-delay:${r.delay}s"/>`;
    })
    .join("");

  // One object: signal-node diamond (hollow, lavender core, axis ticks) with a light trace that
  // stretches only while the signal is in flight and is fully retracted at every node.
  // The group rotates with the heading; +x is the direction of travel.
  const k = g.size / 12;
  const d = (n) => Math.round(n * k * 100) / 100;
  const dia = `M0-${d(7)}L${d(7)} 0 0 ${d(7)}-${d(7)} 0Z`;
  const runner =
    `<g class="rn"><defs><linearGradient id="cat" gradientUnits="userSpaceOnUse" x1="-${d(7)}" y1="0" x2="-${d(30)}" y2="0">` +
    `<stop offset="0" stop-color="#4da3ff" stop-opacity=".8"/><stop offset="1" stop-color="#4da3ff" stop-opacity="0"/></linearGradient></defs>` +
    `<g class="run">` +
    `<g class="tl"><path d="M-${d(6.5)}-${d(2.6)}L-${d(30)}-${d(.5)}V${d(.5)}L-${d(6.5)} ${d(2.6)}Z" fill="url(#cat)"/>` +
    `<path d="M-${d(7)} 0H-${d(21)}" stroke="#b8a8ff" stroke-opacity=".35" stroke-width="${d(.9)}" stroke-linecap="round"/></g>` +
    `<path d="${dia}" fill="none" stroke="#4da3ff" stroke-opacity=".28" stroke-width="${d(4)}"/>` +
    `<path d="${dia}" fill="#04040d" fill-opacity=".55" stroke="#4da3ff" stroke-width="${d(1.3)}"/>` +
    `<rect x="-${d(2.4)}" y="-${d(2.4)}" width="${d(4.8)}" height="${d(4.8)}" fill="#b8a8ff"/>` +
    `<path d="M-${d(10)} 0H-${d(8.5)}M${d(8.5)} 0H${d(10)}M0-${d(10)}V-${d(8.5)}M0 ${d(8.5)}V${d(10)}" stroke="#b8a8ff" stroke-opacity=".7" stroke-width="${d(1.1)}"/>` +
    `</g></g>`;
  return { css, ringSvg, runner, flash, timeline: tl, loop: LOOP };
}
