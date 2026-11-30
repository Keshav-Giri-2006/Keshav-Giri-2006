import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatDate, ordinal } from "../lib/format.mjs";
import { layoutDays, validateLayout, monthLabelCols, cellFromPosition, WIDE, NARROW } from "../lib/calendar.mjs";
import { topDays } from "../lib/leaderboard.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(dir, "../fixtures/current.json");
const data = JSON.parse(readFileSync(FIXTURE, "utf8"));
const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

test("ordinals: 1-31 and teens", () => {
  const exp = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 10: "10th", 11: "11th", 12: "12th", 13: "13th", 14: "14th", 20: "20th", 21: "21st", 22: "22nd", 23: "23rd", 24: "24th", 30: "30th", 31: "31st" };
  for (const [n, s] of Object.entries(exp)) assert.equal(ordinal(Number(n)), s);
  for (let n = 4; n <= 20; n++) assert.equal(ordinal(n), `${n}th`);
  for (let n = 24; n <= 30; n++) assert.equal(ordinal(n), `${n}th`);
});

test("formatDate: required examples and rejection of bad input", () => {
  assert.equal(formatDate("2026-11-29"), "29th November 2026");
  assert.equal(formatDate("2026-06-22"), "22nd June 2026");
  assert.equal(formatDate("2026-07-12"), "12th July 2026");
  assert.equal(formatDate("2026-11-30"), "30th November 2026");
  assert.equal(formatDate("2026-01-01"), "1st January 2026");
  assert.equal(formatDate("2026-03-31"), "31st March 2026");
  assert.throws(() => formatDate("2026-02-30"));
  assert.throws(() => formatDate("29/11/2026"));
});

test("layout: live window maps every date once, weekday-aligned, with 5 trailing padding slots", () => {
  assert.equal(data.days.length, 366);
  const l = layoutDays(data.days);
  validateLayout(data.days, l);
  assert.equal(l.weeks, 53);
  assert.equal(l.leadingPadding, 0);
  assert.equal(l.trailingPadding, 5);
  assert.equal(l.weeks * 7, 371);
});

test("layout: window starting mid-week gets leading padding", () => {
  const days = Array.from({ length: 10 }, (_, i) => ({ date: iso(Date.parse("2026-12-02T00:00:00Z") + i * DAY), count: 0, level: "NONE" })); // Wednesday
  const l = layoutDays(days);
  validateLayout(days, l);
  assert.equal(l.leadingPadding, 3);
  assert.equal(l.cells[0].row, 3);
  assert.equal(l.weeks * 7, 10 + l.leadingPadding + l.trailingPadding);
});

test("layout: validator catches gaps, duplicates and shifts", () => {
  const mk = (dates) => dates.map((date) => ({ date, count: 0, level: "NONE" }));
  const gap = mk(["2026-01-04", "2026-01-05", "2026-01-07"]);
  assert.throws(() => validateLayout(gap, layoutDays(gap)));
  const dup = mk(["2026-01-04", "2026-01-05", "2026-01-05"]);
  assert.throws(() => validateLayout(dup, layoutDays(dup)));
  const ok = mk(["2026-01-04", "2026-01-05"]);
  const shifted = layoutDays(ok);
  shifted.cells[1].row = 3;
  assert.throws(() => validateLayout(ok, shifted));
});

test("month labels sit on the column whose top cell starts that month", () => {
  const l = layoutDays(data.days);
  const labels = monthLabelCols(l.cells);
  assert.deepEqual(labels.map((c) => c.m + 1), [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  for (const c of labels) {
    const top = l.cells.find((d) => d.week === c.w);
    assert.equal(Number(top.date.slice(5, 7)) - 1, c.m);
    if (c.w > 0) assert.notEqual(Number(l.cells.find((d) => d.week === c.w - 1).date.slice(5, 7)) - 1, c.m);
  }
});

test("top 5 on the live fixture: five distinct, sorted, unchanged", () => {
  const t = topDays(data.days, 5);
  assert.deepEqual(t.map((x) => [x.date, x.count]), [["2026-11-29", 11], ["2026-11-25", 10], ["2026-06-22", 9], ["2026-11-30", 6], ["2026-07-12", 6]]);
  assert.equal(new Set(t.map((x) => x.date)).size, 5);
  for (const x of t) assert.equal(data.days.find((d) => d.date === x.date).count, x.count);
  assert.deepEqual(data.top, t);
});

// --- end-to-end: render both SVGs, then rebuild date -> level from rect positions ---
const run = (out) => execFileSync(process.execPath, [path.join(dir, "../render.mjs"), FIXTURE, out], { encoding: "utf8" });
const out1 = mkdtempSync(path.join(tmpdir(), "arcade-a-"));
const out2 = mkdtempSync(path.join(tmpdir(), "arcade-b-"));
run(out1);
run(out2);

function gridCells(svg, g) {
  const first = layoutDays(data.days).cells[0];
  const firstSunday = Date.parse(first.date + "T00:00:00Z") - first.row * DAY;
  const re = /<rect class="l(\d)" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="[\d.]+" rx="2"\/>/g;
  const found = new Map();
  for (const m of svg.matchAll(re)) {
    if (Number(m[4]) !== g.size) continue; // legend swatches are a different size
    const { week, row } = cellFromPosition(Number(m[2]), Number(m[3]), g);
    assert.ok(Number.isInteger(week) && Number.isInteger(row) && row >= 0 && row <= 6, `off-grid rect ${m[2]},${m[3]}`);
    const date = iso(firstSunday + (week * 7 + row) * DAY);
    assert.ok(!found.has(date), `date drawn twice: ${date}`);
    found.set(date, Number(m[1]));
  }
  return found;
}

for (const [name, file, g] of [["wide", "arcade-stage.svg", WIDE], ["narrow", "arcade-stage-narrow.svg", NARROW]]) {
  test(`render ${name}: exactly the 366 dates, correct levels, no padding cells drawn`, () => {
    const svg = readFileSync(path.join(out1, file), "utf8");
    const found = gridCells(svg, g);
    assert.equal(found.size, 366);
    const LV = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
    for (const d of data.days) assert.equal(found.get(d.date), LV[d.level], `level for ${d.date}`);
    const lastDay = data.days.at(-1).date;
    for (let i = 1; i <= 5; i++) assert.ok(!found.has(iso(Date.parse(lastDay + "T00:00:00Z") + i * DAY)), "padding slot drawn");
  });
  test(`render ${name}: no script or animation, human-readable dates only`, () => {
    const svg = readFileSync(path.join(out1, file), "utf8");
    assert.ok(!/<script|<animate|@keyframes|animation\s*:/.test(svg));
    assert.ok(!/\b20\d\d-\d\d-\d\d\b/.test(svg.replace(/aria-label="[^"]*"|<title>[^<]*<\/title>/g, "")), "ISO date visible in SVG");
    assert.ok(svg.includes("29th November 2026"));
  });
}

test("render: deterministic and both SVGs are well-formed", () => {
  for (const f of ["arcade-stage.svg", "arcade-stage-narrow.svg"]) {
    const a = readFileSync(path.join(out1, f), "utf8");
    assert.equal(a, readFileSync(path.join(out2, f), "utf8"));
    assert.ok(a.startsWith("<svg ") && a.trimEnd().endsWith("</svg>"));
  }
});
