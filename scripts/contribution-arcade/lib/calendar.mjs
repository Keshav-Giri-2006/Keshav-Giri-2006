// Date -> grid-cell mapping, shared by the renderer and the tests.
// GitHub's calendar: columns are weeks starting Sunday, rows are Sunday..Saturday (0..6).
// Positions in the final (and possibly first) week that fall outside the data window are
// PADDING: they are never drawn, so they cannot be mistaken for zero-contribution days.
const DAY = 86400000;
const toUTC = (iso) => Date.parse(iso + "T00:00:00Z");

export const WIDE = { x0: 20, y0: 58, size: 12, stride: 14, perBlock: 99, blockPitch: 0 };
export const NARROW = { x0: 20, y0: 60, size: 11, stride: 13, perBlock: 18, blockPitch: 7 * 13 + 20 };

export function layoutDays(days) {
  const first = new Date(toUTC(days[0].date)).getUTCDay();
  const cells = days.map((d, i) => ({ ...d, week: Math.floor((i + first) / 7), row: (i + first) % 7 }));
  const weeks = cells.at(-1).week + 1;
  return { cells, weeks, leadingPadding: first, trailingPadding: weeks * 7 - days.length - first };
}

// Throws unless the window is contiguous, duplicate-free, and every cell's row equals the
// date's real weekday and its week equals the Sunday-based week index.
export function validateLayout(days, layout) {
  const seen = new Set();
  const slots = new Set();
  const firstSunday = toUTC(days[0].date) - new Date(toUTC(days[0].date)).getUTCDay() * DAY;
  layout.cells.forEach((c, i) => {
    if (seen.has(c.date)) throw new Error(`Duplicate date ${c.date}`);
    seen.add(c.date);
    if (i > 0 && toUTC(c.date) - toUTC(days[i - 1].date) !== DAY) throw new Error(`Gap or disorder before ${c.date}`);
    const t = toUTC(c.date);
    if (c.row !== new Date(t).getUTCDay()) throw new Error(`Weekday mismatch for ${c.date}`);
    if (c.week !== Math.floor((t - firstSunday) / (7 * DAY))) throw new Error(`Week mismatch for ${c.date}`);
    const slot = c.week * 7 + c.row;
    if (slots.has(slot)) throw new Error(`Two dates share cell ${slot}`);
    slots.add(slot);
  });
  if (layout.weeks * 7 !== days.length + layout.leadingPadding + layout.trailingPadding) throw new Error("Padding does not account for all positions");
}

// Month labels: placed above the first column whose top-most present cell is in a new month;
// a label is dropped when the next one is fewer than 3 columns away (would collide).
export function monthLabelCols(cells) {
  const cand = [];
  let prev = -1;
  for (let w = 0; w <= cells.at(-1).week; w++) {
    const top = cells.find((d) => d.week === w);
    const m = Number(top.date.slice(5, 7)) - 1;
    if (m !== prev) cand.push({ w, m });
    prev = m;
  }
  return cand.filter((c, i) => !cand[i + 1] || cand[i + 1].w - c.w >= 3);
}

// Inverse mapping used by tests: pixel position of a rendered cell -> { week, row }.
export function cellFromPosition(x, y, g) {
  const b = g.blockPitch ? Math.floor((y - g.y0) / g.blockPitch) : 0;
  const col = (x - g.x0) / g.stride;
  const row = (y - g.y0 - b * g.blockPitch) / g.stride;
  return { week: b * g.perBlock + col, row };
}
