// STATIC renderer (Phase 1b): data.json -> assets/arcade-stage.svg + arcade-stage-narrow.svg.
// No animation of any kind yet. Deterministic: same input -> same bytes.
// Usage: node render.mjs [input.json] [outputDir]
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { formatDate } from "./lib/format.mjs";
import { buildAnim } from "./lib/anim.mjs";
import { layoutDays, validateLayout, monthLabelCols, WIDE, NARROW } from "./lib/calendar.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const inPath = process.argv[2] ? path.resolve(process.argv[2]) : here("./data.json");
const outDir = process.argv[3] ? path.resolve(process.argv[3]) : here("../../assets/");
const data = JSON.parse(await readFile(inPath, "utf8"));

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "." : s);
const LV = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const LABELS = { commits: "COMMITS", pullRequests: "PULL REQUESTS", issues: "ISSUES", reviews: "CODE REVIEWS", repositories: "REPOS CREATED" };
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

const STYLE = `
text{font-family:'Courier New',Consolas,Menlo,monospace}
.hd{fill:#b8a8ff;font-size:12px;letter-spacing:2px;font-weight:700}
.hs{fill:#6a72b8;font-size:10px;letter-spacing:1.5px}
.ph{fill:#b8a8ff;font-size:10.5px;letter-spacing:1.5px;font-weight:700}
.tx{fill:#f2f2ff;font-size:11px;font-weight:700}
.mu{fill:#6a72b8;font-size:10px;letter-spacing:.5px}
.ft{fill:#4f58a0;font-size:9.5px;letter-spacing:.8px}
.rk{fill:#b8a8ff;font-size:11px;font-weight:700}
.em{fill:#6a72b8;font-size:10px;letter-spacing:.5px}
.l0{fill:#12153f}.l1{fill:#243a9c}.l2{fill:#2f4fd0}.l3{fill:#4da3ff}.l4{fill:#b8a8ff}`;

const layout = layoutDays(data.days);
validateLayout(data.days, layout); // throws on any gap, duplicate or weekday shift
function days() {
  return layout.cells;
}

// Grid. perBlock = weeks per block (wide: all weeks in one block).
function grid(g, { x0, y0, size, stride, perBlock, blockPitch }, flash) {
  const out = [];
  const blocks = new Map();
  for (const d of g) {
    const b = Math.floor(d.week / perBlock);
    const x = x0 + (d.week % perBlock) * stride;
    const y = y0 + b * blockPitch + d.row * stride;
    const lv = LV[d.level] ?? 0;
    const fk = flash?.get(d.week * 7 + d.row);
    const fx = fk !== undefined ? ` f" style="animation-delay:${fk}s` : "";
    out.push(`<rect class="l${lv}${fx}" x="${x}" y="${y}" width="${size}" height="${size}" rx="2"/>`);
    const r = blocks.get(b) ?? { from: d.date, to: d.date };
    r.to = d.date;
    blocks.set(b, r);
  }
  return { svg: out.join(""), blocks };
}

function monthLabels(g, x0, y, stride) {
  return monthLabelCols(g).map((c) => `<text x="${x0 + c.w * stride}" y="${y}" class="mu" style="font-size:9.5px">${MONTHS[c.m]}</text>`).join("");
}

function legend(xRight, y) {
  let s = `<text x="${xRight - 5 * 13 - 40}" y="${y + 8}" class="mu" style="font-size:9.5px" text-anchor="end">LESS</text>`;
  for (let i = 0; i < 5; i++) s += `<rect class="l${i}" x="${xRight - 5 * 13 - 34 + i * 13}" y="${y}" width="10" height="10" rx="2"/>`;
  s += `<text x="${xRight - 28}" y="${y + 8}" class="mu" style="font-size:9.5px">MORE</text>`;
  return s;
}

function card(x, y, w, h, title) {
  return `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="6" fill="#080a1c" stroke="#b8a8ff" stroke-opacity=".38"/><rect x="14" y="0" width="28" height="2" fill="#b8a8ff"/><text x="14" y="21" class="ph">${esc(title)}</text><line x1="14" y1="29" x2="${w - 14}" y2="29" stroke="#2f4fd0" stroke-opacity=".45"/>`;
}

function top5(x, y, w, h) {
  let s = card(x, y, w, h, "TOP 5 // RECORD DAYS");
  const top = data.top;
  if (!top.length) s += `<text x="14" y="52" class="em">NO ACTIVE DAYS IN WINDOW</text>`;
  const max = Math.max(1, ...top.map((t) => t.count));
  const barX = 38, barMax = w - 14 - barX - 34;
  top.forEach((t, i) => {
    const yy = 47 + i * 23;
    const bw = Math.max(2, Math.round((t.count / max) * barMax));
    s += `<text x="14" y="${yy}" class="rk">#${t.rank}</text><text x="38" y="${yy}" class="tx">${esc(formatDate(t.date))}</text>`;
    s += `<rect x="${barX}" y="${yy + 5}" width="${barMax}" height="3" rx="1" fill="#151a4a"/><rect x="${barX}" y="${yy + 5}" width="${bw}" height="3" rx="1" fill="${i === 0 ? "#b8a8ff" : "#4da3ff"}"/>`;
    s += `<text x="${w - 14}" y="${yy}" class="tx" text-anchor="end">${t.count}</text>`;
  });
  s += `<text x="14" y="${h - 10}" class="ft">SORT: COUNT DESC, DATE DESC</text></g>`;
  return s;
}

function stats(x, y, w, h) {
  const st = data.stats;
  let s = card(x, y, w, h, "PLAYER STATS");
  st.rows.forEach((r, i) => {
    const yy = 47 + i * 23;
    const pct = r.percent;
    s += `<text x="14" y="${yy}" class="tx" style="font-size:10.5px">${LABELS[r.key] ?? esc(r.key)}</text>`;
    s += `<text x="${w - 64}" y="${yy}" class="tx" text-anchor="end">${r.count}</text><text x="${w - 14}" y="${yy}" class="mu" text-anchor="end">${pct === null ? "--" : pct.toFixed(1) + "%"}</text>`;
    s += `<rect x="14" y="${yy + 5}" width="${w - 28}" height="2" fill="#151a4a"/><rect x="14" y="${yy + 5}" width="${pct ? Math.max(1, ((w - 28) * pct) / 100).toFixed(1) : 0}" height="2" fill="#4da3ff"/>`;
  });
  const note = st.reconciled
    ? `5 TYPES SUM TO ${st.denominator}: RECONCILED`
    : st.difference > 0
      ? `${st.tracked} OF ${st.denominator} ATTRIBUTED, ${st.difference} UNMAPPED`
      : `TRACKED EXCEEDS TOTAL BY ${-st.difference}`;
  s += `<text x="14" y="${h - 22}" class="ft">OF ${st.denominator} CALENDAR CONTRIBUTIONS</text><text x="14" y="${h - 10}" class="ft">${esc(note)}</text></g>`;
  return s;
}

function lobby(x, y, w, h) {
  let s = card(x, y, w, h, "CO-OP LOBBY");
  const l = data.lobby;
  if (!l.length) {
    s += `<text x="14" y="46" class="em">NO VERIFIED PLAYER 2</text><text x="14" y="${h - 10}" class="ft">NEEDS SHARED PUBLIC COMMITS</text>`;
  } else {
    l.slice(0, 2).forEach((p, i) => {
      const e = p.repos[0];
      s += `<text x="14" y="${46 + i * 14}" class="tx" style="font-size:10px">${esc(clip(p.login, 16))}</text><text x="${w - 14}" y="${46 + i * 14}" class="mu" text-anchor="end">${e.commits} COMMITS</text>`;
    });
    if (l.length > 2) s += `<text x="14" y="${h - 10}" class="ft">+${l.length - 2} MORE</text>`;
  }
  return s + "</g>";
}

function missions(x, y, w, h) {
  let s = card(x, y, w, h, "GUEST MISSIONS");
  const m = data.missions;
  if (!m.length) {
    s += `<text x="14" y="46" class="em">NO PUBLIC GUEST MISSIONS</text><text x="14" y="${h - 10}" class="ft">OTHERS' PUBLIC REPOS ONLY</text>`;
  } else {
    m.slice(0, 2).forEach((p, i) => {
      const n = Object.values(p.types).reduce((a, b) => a + b, 0);
      s += `<text x="14" y="${46 + i * 14}" class="tx" style="font-size:10px">${esc(clip(p.repo, Math.floor((w - 70) / 6.2)))}</text><text x="${w - 14}" y="${46 + i * 14}" class="mu" text-anchor="end">${n}</text>`;
    });
    if (m.length > 2) s += `<text x="14" y="${h - 10}" class="ft">+${m.length - 2} MORE</text>`;
  }
  return s + "</g>";
}

function frame(W, H, header, right, body, label, extraCss = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<desc>Retro arcade style panel: a contribution calendar grid with a top five record days table, player stats, a co-op lobby and guest missions.</desc>
<style>${STYLE}${extraCss}</style>
<defs>
<linearGradient id="cabg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0a22"/><stop offset="1" stop-color="#04040d"/></linearGradient>
<pattern id="caln" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#b8a8ff" fill-opacity=".035"/></pattern>
</defs>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="10" fill="url(#cabg)"/>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="10" fill="url(#caln)"/>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="10" fill="none" stroke="#2f4fd0" stroke-opacity=".85"/>
<text x="20" y="23" class="hd">${esc(header)}</text>
<text x="${W - 20}" y="23" text-anchor="end" class="hs">${esc(right)}</text>
<line x1="20" y1="34" x2="${W - 20}" y2="34" stroke="#2f4fd0" stroke-opacity=".5"/>
${body}
</svg>
`;
}

function ariaLabel() {
  const st = data.stats;
  const top = data.top.map((t) => `${formatDate(t.date)} ${t.count}`).join(", ");
  const rows = st.rows.map((r) => `${LABELS[r.key].toLowerCase()} ${r.count}`).join(", ");
  return `Contribution Arcade for ${data.login}: ${st.denominator} contributions from ${formatDate(data.window.from)} to ${formatDate(data.window.to)}. Top days: ${top || "none"}. Stats: ${rows}. Co-op lobby: ${data.lobby.length ? data.lobby.length + " verified" : "no verified players"}. Guest missions: ${data.missions.length ? data.missions.length : "none"}.`;
}

const caption = () => `${formatDate(data.window.from)} TO ${formatDate(data.window.to)} // ${data.window.dayCount} DAYS // ${data.stats.denominator} CONTRIBUTIONS`;
const g = days();

function wide(animated = false) {
  const W = 780, stride = WIDE.stride;
  const gy = WIDE.y0;
  const an = animated ? buildAnim(layout, WIDE, data.top) : null;
  let b = monthLabels(g, 20, 52, stride);
  b += grid(g, WIDE, an?.flash).svg;
  if (an) b += an.ringSvg + an.runner;
  b += `<text x="20" y="${gy + 7 * stride + 14}" class="mu" style="font-size:10px">${esc(caption())}</text>` + legend(W - 20, gy + 7 * stride + 5);
  const py = gy + 7 * stride + 28;
  const h = 182;
  b += top5(20, py, 236, h) + stats(266, py, 270, h) + lobby(546, py, 214, 86) + missions(546, py + 96, 214, 86);
  b += `<text x="20" y="${py + h + 20}" class="ft">SOURCE: GITHUB CONTRIBUTION CALENDAR // ${animated ? "CIRCUIT.RUN 24S LOOP" : "STATIC LAYOUT PREVIEW"}</text>`;
  return frame(W, py + h + 32, "> ARCADE.OS // CIRCUIT.RUN", "PLAYER 1: KESHAV GIRI", b, ariaLabel(), an?.css);
}

function narrow(animated = false) {
  const W = 288, pitch = NARROW.blockPitch;
  const gy = NARROW.y0;
  let b = "";
  const an = animated ? buildAnim(layout, NARROW, data.top) : null;
  const gr = grid(g, NARROW, an?.flash);
  for (const [i, r] of gr.blocks) b += `<text x="20" y="${gy + i * pitch - 8}" class="mu" style="font-size:9.5px">${formatDate(r.from)} TO ${formatDate(r.to)}</text>`;
  b += gr.svg;
  if (an) b += an.ringSvg + an.runner;
  const nb = gr.blocks.size;
  let y = gy + nb * pitch - 6;
  b += `<text x="20" y="${y + 8}" class="mu" style="font-size:9.5px">${data.window.dayCount} DAYS // ${data.stats.denominator} CONTRIBUTIONS</text>` 
  + legend(W - 20, y + 14);
  y += 40;
  const pw = W - 40;
  b += top5(20, y, pw, 182); y += 192;
  b += stats(20, y, pw, 182); y += 192;
  b += lobby(20, y, pw, 86); y += 96;
  b += missions(20, y, pw, 86); y += 96;
  b += `<text x="20" y="${y + 8}" class="ft">SOURCE: GITHUB CONTRIBUTION CALENDAR</text><text x="20" y="${y + 20}" class="ft">${animated ? "CIRCUIT.RUN 24S LOOP" : "STATIC LAYOUT PREVIEW"}</text>`;
  return frame(W, y + 32, "> ARCADE.OS", "KESHAV GIRI", b, ariaLabel(), an?.css);
}

await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "arcade-stage.svg"), wide());
await writeFile(path.join(outDir, "arcade-stage-narrow.svg"), narrow());
await writeFile(path.join(outDir, "arcade-run.svg"), wide(true));
await writeFile(path.join(outDir, "arcade-run-narrow.svg"), narrow(true));
console.log(`arcade render: wrote 4 SVGs (2 static fallback, 2 animated) to ${outDir}`);
