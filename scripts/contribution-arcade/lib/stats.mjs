// PLAYER STATS. Denominator = calendar totalContributions for the same window.
// The five tracked categories are NOT assumed to reconcile: any difference is
// reported as a diagnostic, never as a displayed category or an "OTHER" count.
export function buildStats(totals, calendarTotal) {
  const rows = [
    ["commits", totals.commits],
    ["pullRequests", totals.pullRequests],
    ["issues", totals.issues],
    ["reviews", totals.reviews],
    ["repositories", totals.repositories],
  ].map(([key, count]) => ({
    key,
    count,
    percent: calendarTotal > 0 ? Math.round((count / calendarTotal) * 1000) / 10 : null,
  }));
  const tracked = rows.reduce((a, r) => a + r.count, 0);
  return {
    denominator: calendarTotal,
    rows,
    tracked,
    reconciled: tracked === calendarTotal,
    difference: calendarTotal - tracked, // diagnostic only; never rendered as a category
  };
}
