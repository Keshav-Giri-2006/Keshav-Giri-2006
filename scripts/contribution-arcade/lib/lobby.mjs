// CO-OP LOBBY: another human, not the player or a confirmed alias, with at least
// one commit on the default branch of a PUBLIC repo the player also contributed to.
// Collaborator/permission lists are deliberately not evidence.
import { isBot } from "./privacy.mjs";

export function buildLobby(repoContributors, login, aliases) {
  const self = new Set([login, ...aliases].map((s) => s.toLowerCase()));
  const players = new Map();
  for (const { repo, contributors } of repoContributors) {
    const mine = contributors.find((c) => c.login.toLowerCase() === login.toLowerCase());
    if (!mine) continue; // player must be a verified contributor there too
    for (const c of contributors) {
      if (self.has(c.login.toLowerCase()) || isBot(c.login, c.type)) continue;
      const p = players.get(c.login) ?? { login: c.login, url: `https://github.com/${c.login}`, repos: [] };
      p.repos.push({ repo, commits: c.contributions });
      players.set(c.login, p);
    }
  }
  return [...players.values()].sort((a, b) => a.login.localeCompare(b.login));
}
