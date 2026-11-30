// Last gate before publishing: generated files must be sane, self-contained and consistent.
// Usage: node validate-output.mjs <outDir> <data.json>
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const [outDir, dataPath] = process.argv.slice(2);
if (!outDir || !dataPath) { console.error("usage: validate-output.mjs <outDir> <data.json>"); process.exit(2); }
const FILES = ["arcade-run.svg", "arcade-run-narrow.svg", "arcade-stage.svg", "arcade-stage-narrow.svg"];
const problems = [];

const data = JSON.parse(await readFile(dataPath, "utf8"));
if (!Array.isArray(data.days) || data.days.length < 365 || data.days.length > 372) problems.push(`unexpected day count ${data.days?.length}`);
if (!Array.isArray(data.top) || data.top.length > 5) problems.push("top list is not at most five entries");
if (typeof data.stats?.reconciled !== "boolean") problems.push("stats.reconciled missing");
if (data.days.reduce((n, d) => n + d.count, 0) !== data.stats.denominator) problems.push("calendar total does not match the denominator");

for (const f of FILES) {
  const p = path.join(outDir, f);
  const size = (await stat(p).catch(() => ({ size: 0 }))).size;
  if (size < 10_000 || size > 250_000) { problems.push(`${f}: implausible size ${size}`); continue; }
  const svg = await readFile(p, "utf8");
  if (!svg.startsWith("<svg ") || !svg.trimEnd().endsWith("</svg>")) problems.push(`${f}: not a complete SVG`);
  if (/<script|<foreignObject|<image|@import|@font-face|xlink:href|\shref=|url\(\s*["']?https?:/i.test(svg)) problems.push(`${f}: script or external reference`);
  const animated = f.startsWith("arcade-run");
  if (animated && !svg.includes("prefers-reduced-motion")) problems.push(`${f}: missing reduced-motion rule`);
  if (!animated && /@keyframes|animation/.test(svg)) problems.push(`${f}: static fallback contains animation`);
  if (!svg.includes(data.window.from.slice(0, 4))) problems.push(`${f}: window year not rendered`);
}

if (problems.length) {
  for (const p of problems) console.error(`validate-output: ${p}`);
  process.exit(1);
}
console.log(`validate-output: ${FILES.length} SVGs and data.json are consistent`);
