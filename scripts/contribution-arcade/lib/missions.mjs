// GUEST MISSIONS: public repositories owned by someone else where GitHub
// attributes a contribution to the player in the window.
export function buildMissions(byType, login, privateSink) {
  const map = new Map();
  for (const [type, entries] of Object.entries(byType)) {
    for (const e of entries) {
      const r = e.repository;
      if (r.isPrivate) { privateSink.add(r.nameWithOwner); continue; }
      if (r.owner.login.toLowerCase() === login.toLowerCase()) continue;
      const m = map.get(r.nameWithOwner) ?? { repo: r.nameWithOwner, url: `https://github.com/${r.nameWithOwner}`, types: {} };
      m.types[type] = (m.types[type] ?? 0) + e.contributions.totalCount;
      map.set(r.nameWithOwner, m);
    }
  }
  return [...map.values()].sort((a, b) => a.repo.localeCompare(b.repo));
}
