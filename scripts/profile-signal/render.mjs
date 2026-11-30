// Renders the Profile Signal SVGs from metrics.json. Deterministic: the same
// metrics always produce byte-identical output (no timestamps, no randomness).
//
// Usage: node render.mjs [metrics.json] [outDir]
//
// Design rules (see scripts/profile-signal/README.md):
//  * The DEFAULT style of every element is the final, settled state. Animation
//    is an additive layer that only runs "from" an earlier state, so an
//    environment that ignores animation still shows the correct numbers.
//  * Digit-roll counters: each digit is a clipped window onto a 0-9 strip that
//    is translated to the final digit. Digits sit in fixed-width cells, so
//    alignment never depends on the font's real glyph widths.
//  * Meters are magnitude indicators on documented log-style ladders (below).
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const METRICS = process.argv[2] || path.join(here, "metrics.json");
const OUT_DIR = process.argv[3] || path.join(here, "..", "..", "assets");

// Meter ladders: segment i is lit when value >= LADDER[i]. 12 segments each.
// These describe magnitude only. They are not percentages and not goals.
export const LADDERS = {
  stars: [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000],
  contributions: [1, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000],
  repos: [1, 2, 3, 5, 8, 10, 15, 20, 30, 50, 75, 100],
  followers: [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000],
};

const CARDS = [
  { key: "stars", label: "STARS", accent: "#b8a8ff" },
  { key: "contributions", label: "CONTRIBUTIONS", labelNarrow: "CONTRIBS", accent: "#4da3ff" },
  { key: "repos", label: "PUBLIC REPOS", labelNarrow: "REPOS", accent: "#35e0f0" },
  { key: "followers", label: "FOLLOWERS", accent: "#3ddc84" },
];

const LAYOUTS = {
  wide: { W: 780, pad: 20, cols: 4, gap: 12, cardH: 116, label: 11, fs: 34, footer: "SCALE: 12-STEP LOG MAGNITUDE  |  NOT A PERCENTAGE OR GOAL" },
  narrow: { W: 288, pad: 12, cols: 2, gap: 10, cardH: 110, label: 9.5, fs: 30, footer: "12-STEP LOG MAGNITUDE | NOT A %" },
};

const f = (n) => Number(n.toFixed(2));

function renderCard(card, i, v, L, x, y, cardW, narrow) {
  const t0 = 0.9 + i * 0.4; // this card powers on
  const inner = cardW - 28;
  const text = v.toLocaleString("en-US");
  const chars = [...text];
  const base = 0.6; // monospace advance in em
  const raw = chars.reduce((a, c) => a + (c === "," ? 0.5 : 1) * base * L.fs, 0);
  const s = Math.min(1, inner / raw);
  const fs = L.fs * s;
  const winH = Math.round(L.fs * 1.3 * s);
  const winTop = 30;
  const baseline = winH * 0.78;

  let cx = 14;
  let out = "";
  let di = 0;
  for (const c of chars) {
    const cell = (c === "," ? 0.5 : 1) * base * fs;
    if (c === ",") {
      out += `<text x="${f(cx + cell / 2)}" y="${f(winTop + baseline)}" text-anchor="middle" class="n" style="font-size:${f(fs)}px">,</text>`;
    } else {
      const d = Number(c);
      let strip = "";
      for (let k = 0; k < 10; k++) {
        strip += `<text x="${f(cell / 2)}" y="${f(k * winH + baseline)}" text-anchor="middle" class="n" style="font-size:${f(fs)}px">${k}</text>`;
      }
      const delay = f(t0 + 0.25 + di * 0.07);
      out += `<svg x="${f(cx)}" y="${winTop}" width="${f(cell)}" height="${winH}" overflow="hidden"><g class="roll a" style="transform:translateY(${-d * winH}px);animation-delay:${delay}s">${strip}</g></svg>`;
      di++;
    }
    cx += cell;
  }

  const ladder = LADDERS[card.key];
  const lit = ladder.filter((t) => v >= t).length;
  const segGap = 3;
  const segW = (inner - segGap * 11) / 12;
  const my = narrow ? 86 : 90;
  let meter = "";
  for (let k = 0; k < 12; k++) {
    const on = k < lit;
    const style = on ? ` style="animation-delay:${f(t0 + 0.55 + k * 0.05)}s"` : "";
    meter += `<rect class="${on ? "seg a" : "off"}" x="${f(14 + k * (segW + segGap))}" y="${my}" width="${f(segW)}" height="8" rx="1.5" fill="${on ? card.accent : "#1a1f3d"}"${style}/>`;
  }

  const label = narrow && card.labelNarrow ? card.labelNarrow : card.label;
  const lvl = `${String(lit).padStart(2, "0")}/12`;
  return (
    `<g transform="translate(${f(x)} ${y})"><g class="card a" style="animation-delay:${f(t0)}s">` +
    `<rect width="${f(cardW)}" height="${L.cardH}" rx="6" fill="#080a1c" stroke="${card.accent}" stroke-opacity=".38"/>` +
    `<rect x="14" y="0" width="28" height="2" fill="${card.accent}"/>` +
    `<text x="14" y="21" class="lb" style="font-size:${L.label}px" fill="${card.accent}">${String(i + 1).padStart(2, "0")} ${label}</text>` +
    `<text x="14" y="${my + 21}" class="lv" style="font-size:${narrow ? 8 : 9}px">LVL ${lvl}</text>` +
    out +
    meter +
    `<rect class="flash a" width="${f(cardW)}" height="${L.cardH}" rx="6" fill="${card.accent}" style="animation-delay:${f(t0)}s"/>` +
    `</g></g>`
  );
}

export function render(m, layoutName) {
  const L = LAYOUTS[layoutName];
  const narrow = layoutName === "narrow";
  const rows = Math.ceil(CARDS.length / L.cols);
  const cardW = (L.W - 2 * L.pad - L.gap * (L.cols - 1)) / L.cols;
  const top = 48;
  const cardsEnd = top + rows * L.cardH + (rows - 1) * L.gap;
  const H = cardsEnd + 34;

  const cards = CARDS.map((c, i) => {
    const x = L.pad + (i % L.cols) * (cardW + L.gap);
    const y = top + Math.floor(i / L.cols) * (L.cardH + L.gap);
    return renderCard(c, i, m[c.key], L, x, y, cardW, narrow);
  }).join("");

  const summary =
    `Profile signal: ${m.stars} stars, ${m.contributions} contributions, ` +
    `${m.repos} public repositories, ${m.followers} followers.`;
  const sweepTo = L.W + 80;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.W} ${H}" width="${L.W}" height="${H}" role="img" aria-label="${summary}">
<title>${summary}</title>
<desc>Retro terminal style panel showing four GitHub profile metrics with digit counters and segmented magnitude meters.</desc>
<style>
text{font-family:'Courier New',Consolas,Menlo,monospace}
.n{fill:#f2f2ff;font-weight:700}
.lb{letter-spacing:1.5px;font-weight:700}
.lv{fill:#6a72b8;letter-spacing:1px}
.hd{fill:#b8a8ff;font-size:12px;letter-spacing:2px;font-weight:700}
.hs{fill:#6a72b8;font-size:10px;letter-spacing:1.5px}
.ft{fill:#4f58a0;font-size:${narrow ? 8.5 : 9.5}px;letter-spacing:1px}
.card,.seg,.roll,.flash{animation-fill-mode:backwards}
.card{animation:on .45s ease-out}
.flash{opacity:0;animation:fl .7s ease-out}
.roll{animation:roll 1.1s cubic-bezier(.2,.7,.2,1)}
.seg{animation:sg .3s ease-out}
.sweep{opacity:0;transform:translateX(${sweepTo}px);animation:sw 1.7s ease-in-out}
.edge{animation:ed .9s ease-out backwards}
.glow{opacity:0;animation:gl 1.1s ease-in-out 3s}
@keyframes on{from{opacity:0}}
@keyframes fl{from{opacity:.3}}
@keyframes roll{from{transform:translateY(0)}}
@keyframes sg{from{opacity:.1}}
@keyframes sw{0%{transform:translateX(-80px);opacity:0}12%{opacity:1}88%{opacity:1}100%{transform:translateX(${sweepTo}px);opacity:0}}
@keyframes ed{from{stroke-opacity:.15}}
/* Ambient (post-intro, decorative only; never touches metric values or meter segments): a faint scanline every 16s and a gentle status-light pulse. */
.scan{opacity:0;transform:translateY(-4px);animation:sc 16s linear 6s infinite}
.pulse{animation:pu 4s ease-in-out 4s infinite}
@keyframes sc{0%{transform:translateY(-4px);opacity:0}2%{opacity:1}20%{opacity:1}22%{transform:translateY(${H + 4}px);opacity:0}100%{transform:translateY(${H + 4}px);opacity:0}}
@keyframes pu{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes gl{0%,100%{opacity:0}45%{opacity:.85}}
@media (prefers-reduced-motion:reduce){.a,.sweep,.edge,.glow,.scan,.pulse{animation:none!important}}
</style>
<defs>
<linearGradient id="psbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0a22"/><stop offset="1" stop-color="#04040d"/></linearGradient>
<linearGradient id="pssw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#35e0f0" stop-opacity="0"/><stop offset=".6" stop-color="#4da3ff" stop-opacity=".28"/><stop offset="1" stop-color="#b8a8ff" stop-opacity=".6"/></linearGradient>
<pattern id="psln" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#b8a8ff" fill-opacity=".035"/></pattern>
<clipPath id="pscl"><rect x=".5" y=".5" width="${L.W - 1}" height="${H - 1}" rx="10"/></clipPath>
</defs>
<rect x=".5" y=".5" width="${L.W - 1}" height="${H - 1}" rx="10" fill="url(#psbg)"/>
<rect x=".5" y=".5" width="${L.W - 1}" height="${H - 1}" rx="10" fill="url(#psln)"/>
<rect class="edge" x=".5" y=".5" width="${L.W - 1}" height="${H - 1}" rx="10" fill="none" stroke="#2f4fd0" stroke-opacity=".85"/>
<text x="${L.pad}" y="23" class="hd">&gt; ${narrow ? "SIGNAL" : "PROFILE_SIGNAL"}.sys</text>
<circle class="pulse" cx="${L.W - L.pad - 80}" cy="19.5" r="3" fill="#3ddc84"/>
<text x="${L.W - L.pad}" y="23" text-anchor="end" class="hs">AUTO-SYNC</text>
<line x1="${L.pad}" y1="34" x2="${L.W - L.pad}" y2="34" stroke="#2f4fd0" stroke-opacity=".5"/>
${cards}
<text x="${L.W / 2}" y="${cardsEnd + 21}" text-anchor="middle" class="ft">${L.footer}</text>
<g clip-path="url(#pscl)"><rect class="sweep" x="0" y="0" width="80" height="${H}" fill="url(#pssw)"/><rect class="scan" x="0" y="0" width="${L.W}" height="1.5" fill="#b8a8ff" fill-opacity=".16"/></g>
<rect class="glow" x=".5" y=".5" width="${L.W - 1}" height="${H - 1}" rx="10" fill="none" stroke="#4da3ff" stroke-width="1.5"/>
</svg>
`;
}

const metrics = JSON.parse(await readFile(METRICS, "utf8"));
for (const k of ["stars", "contributions", "repos", "followers"]) {
  if (!Number.isInteger(metrics[k]) || metrics[k] < 0) throw new Error(`Invalid metric: ${k}`);
}
await writeFile(path.join(OUT_DIR, "profile-signal.svg"), render(metrics, "wide"));
await writeFile(path.join(OUT_DIR, "profile-signal-narrow.svg"), render(metrics, "narrow"));
console.log("profile-signal: SVGs written to " + path.resolve(OUT_DIR));
