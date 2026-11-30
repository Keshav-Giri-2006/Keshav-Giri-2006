// TOP 5 / RECORD DAYS: exactly `n` entries, count desc, then date desc.
export function topDays(days, n = 5) {
  return days
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, n)
    .map((d, i) => ({ rank: i + 1, date: d.date, count: d.count }));
}
