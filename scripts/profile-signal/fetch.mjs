// Fetches the four Profile Signal metrics from the GitHub GraphQL API and
// writes scripts/profile-signal/metrics.json.
//
// Auth: PROFILE_SIGNAL_TOKEN (read-only token; never printed). For local runs
// export it from your own shell. The workflow's GITHUB_TOKEN is NOT used
// here; it is reserved for the commit step.
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const LOGIN = process.env.PROFILE_LOGIN || "Keshav-Giri-2006";
const TOKEN = process.env.PROFILE_SIGNAL_TOKEN;
const OUT = fileURLToPath(new URL("./metrics.json", import.meta.url));

if (!TOKEN) {
  console.error("PROFILE_SIGNAL_TOKEN is not set; refusing to fall back to another token.");
  process.exit(1);
}

async function gql(query, variables = {}) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "profile-signal-generator",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}`);
  const body = await res.json();
  if (body.errors?.length) {
    throw new Error("GraphQL error: " + body.errors.map((e) => e.message).join("; "));
  }
  return body.data;
}

// 1) Followers, public repo count, contribution years, and stars (paginated).
//    ownerAffiliations: OWNER with privacy: PUBLIC includes forks and archived
//    repos, matching the account's public repository count.
const BASE = `
query($login:String!, $after:String) {
  user(login:$login) {
    followers { totalCount }
    contributionsCollection { contributionYears }
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC, first: 100, after: $after) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes { stargazerCount }
    }
  }
}`;

let after = null;
let stars = 0;
let repos = 0;
let followers = 0;
let years = [];
let seen = 0;
for (;;) {
  const { user } = await gql(BASE, { login: LOGIN, after });
  if (!user) throw new Error(`User not found: ${LOGIN}`);
  followers = user.followers.totalCount;
  years = user.contributionsCollection.contributionYears;
  repos = user.repositories.totalCount;
  for (const n of user.repositories.nodes) {
    stars += n.stargazerCount;
    seen += 1;
  }
  if (!user.repositories.pageInfo.hasNextPage) break;
  after = user.repositories.pageInfo.endCursor;
}
if (seen !== repos) throw new Error(`Repository pagination mismatch: ${seen} of ${repos}`);

// 2) Per-year calendar totals. contributionsCollection is limited to a
//    one-year window, so each listed year gets its own aliased sub-query.
//    restrictedContributionsCount is deliberately NOT added; the calendar
//    total is the metric (validated against the public profile).
const now = new Date();
const thisYear = now.getUTCFullYear();
const parts = years.map((y) => {
  const from = `${y}-01-01T00:00:00Z`;
  const to = y === thisYear ? now.toISOString() : `${y}-12-31T23:59:59Z`;
  return `y${y}: contributionsCollection(from:"${from}", to:"${to}") { contributionCalendar { totalContributions } }`;
});
const { user: cu } = await gql(`query($login:String!){ user(login:$login){ ${parts.join("\n")} } }`, {
  login: LOGIN,
});
const contributionsByYear = {};
let contributions = 0;
for (const y of [...years].sort()) {
  const n = cu[`y${y}`].contributionCalendar.totalContributions;
  contributionsByYear[y] = n;
  contributions += n;
}

const metrics = { stars, contributions, repos, followers, contributionsByYear };
// No timestamps: the file only changes when a displayed value changes.
await writeFile(OUT, JSON.stringify(metrics, null, 2) + "\n");
console.log(`profile-signal: stars=${stars} contributions=${contributions} repos=${repos} followers=${followers}`);
