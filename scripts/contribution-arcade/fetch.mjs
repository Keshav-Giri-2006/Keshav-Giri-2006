// Fetches public contribution data and writes data.json (no timestamps).
// Auth: ARCADE_TOKEN only (read-only; never printed, no fallback token).
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { topDays } from "./lib/leaderboard.mjs";
import { buildStats } from "./lib/stats.mjs";
import { buildMissions } from "./lib/missions.mjs";
import { buildLobby } from "./lib/lobby.mjs";
import { assertNoLeak } from "./lib/privacy.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const cfg = JSON.parse(await readFile(here("./config.json"), "utf8"));
const TOKEN = process.env.ARCADE_TOKEN;
if (!TOKEN) {
  console.error("ARCADE_TOKEN is not set; refusing to fall back to another token.");
  process.exit(1);
}
const H = { Authorization: `bearer ${TOKEN}`, "User-Agent": "contribution-arcade-generator", Accept: "application/vnd.github+json" };

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { ...H, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}`);
  const b = await res.json();
  if (b.errors?.length) throw new Error("GraphQL error: " + b.errors.map((e) => e.message).join("; "));
  return b.data;
}
async function rest(path) {
  const res = await fetch("https://api.github.com" + path, { headers: H });
  if (res.status === 204) return [];
  if (!res.ok) throw new Error(`REST HTTP ${res.status}`); // path omitted: it may name a repo
  return res.json();
}

const REPO = "repository{nameWithOwner isPrivate owner{login}} contributions{totalCount}";
const { user } = await gql(
  `query($l:String!){ user(login:$l){
    contributionsCollection {
      startedAt endedAt restrictedContributionsCount
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      totalPullRequestReviewContributions totalRepositoryContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } }
      commits: commitContributionsByRepository(maxRepositories:100){ ${REPO} }
      pullRequests: pullRequestContributionsByRepository(maxRepositories:100){ ${REPO} }
      issues: issueContributionsByRepository(maxRepositories:100){ ${REPO} }
      reviews: pullRequestReviewContributionsByRepository(maxRepositories:100){ ${REPO} }
    } } }`,
  { l: cfg.login },
);
if (!user) throw new Error("User not found");
const c = user.contributionsCollection;

const days = c.contributionCalendar.weeks
  .flatMap((w) => w.contributionDays)
  .map((d) => ({ date: d.date, count: d.contributionCount, level: d.contributionLevel }));
const calendarTotal = c.contributionCalendar.totalContributions;
if (days.reduce((a, d) => a + d.count, 0) !== calendarTotal) throw new Error("Calendar day sum does not match calendar total.");

const privateNames = new Set();
const byType = { commits: c.commits, pullRequests: c.pullRequests, issues: c.issues, reviews: c.reviews };
const missions = buildMissions(byType, cfg.login, privateNames);

// Public repos the player contributed to (own + external) -> contributor evidence.
const publicRepos = new Set();
for (const list of Object.values(byType)) {
  for (const e of list) {
    if (e.repository.isPrivate) privateNames.add(e.repository.nameWithOwner);
    else publicRepos.add(e.repository.nameWithOwner);
  }
}
const repoContributors = [];
for (const repo of [...publicRepos].sort()) {
  const contributors = await rest(`/repos/${repo}/contributors?per_page=100`);
  repoContributors.push({ repo, contributors: contributors.map((x) => ({ login: x.login, type: x.type, contributions: x.contributions })) });
}

const data = {
  login: cfg.login,
  window: { from: days[0].date, to: days.at(-1).date, dayCount: days.length, startedAt: c.startedAt, endedAt: c.endedAt },
  days,
  top: topDays(days, cfg.topN),
  stats: buildStats(
    {
      commits: c.totalCommitContributions,
      pullRequests: c.totalPullRequestContributions,
      issues: c.totalIssueContributions,
      reviews: c.totalPullRequestReviewContributions,
      repositories: c.totalRepositoryContributions,
    },
    calendarTotal,
  ),
  restrictedContributions: c.restrictedContributionsCount,
  lobby: buildLobby(repoContributors, cfg.login, cfg.confirmedAliases),
  missions,
};
const out = JSON.stringify(data, null, 2) + "\n";
assertNoLeak(out, privateNames);
await writeFile(here("./data.json"), out);
console.log(
  `arcade: window=${data.window.from}..${data.window.to} total=${calendarTotal} top=${data.top.length} ` +
    `reconciled=${data.stats.reconciled} (diff ${data.stats.difference}) lobby=${data.lobby.length} ` +
    `missions=${data.missions.length} nonPublicReposDropped=${privateNames.size}`,
);
