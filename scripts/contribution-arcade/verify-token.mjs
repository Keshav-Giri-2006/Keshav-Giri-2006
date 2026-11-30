// Safe, read-only verification of ARCADE_TOKEN. Prints status lines only; never the token.
// Exit 0 = authenticated, read-only and able to read the public contribution calendar.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { assess } from "./lib/tokencheck.mjs";

const cfg = JSON.parse(await readFile(fileURLToPath(new URL("./config.json", import.meta.url)), "utf8"));
const TOKEN = process.env.ARCADE_TOKEN;
if (!TOKEN) {
  console.error("verify-token: ARCADE_TOKEN is not set (no fallback credential is used).");
  process.exit(1);
}
const repo = process.env.GITHUB_REPOSITORY || `${cfg.login}/${cfg.login}`;
const H = { Authorization: `bearer ${TOKEN}`, "User-Agent": "contribution-arcade-token-check", Accept: "application/vnd.github+json" };

const me = await fetch("https://api.github.com/user", { headers: H });
const body = me.ok ? await me.json() : {};
const probe = await fetch(`https://api.github.com/repos/${repo}/git/refs`, {
  method: "POST",
  headers: { ...H, "Content-Type": "application/json" },
  body: JSON.stringify({ ref: "refs/heads/arcade-token-probe", sha: "0000000000000000000000000000000000000000" }),
});
const result = assess({
  status: me.status,
  login: body.login,
  expectedLogin: cfg.login,
  scopesHeader: me.headers.get("x-oauth-scopes"),
  probeStatus: probe.status,
});

// Can it read the public contribution calendar and per-category totals? (Same query shape as fetch.mjs.)
let calendar = "not attempted";
if (me.ok) {
  const g = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { ...H, "Content-Type": "application/json" },
    body: JSON.stringify({ query: `query($l:String!){user(login:$l){contributionsCollection{totalCommitContributions contributionCalendar{totalContributions weeks{contributionDays{date}}}}}}`, variables: { l: cfg.login } }),
  });
  const j = await g.json().catch(() => ({}));
  const cc = j?.data?.user?.contributionsCollection;
  if (cc?.contributionCalendar) {
    const days = cc.contributionCalendar.weeks.reduce((n, w) => n + w.contributionDays.length, 0);
    calendar = `readable (${days} days, ${cc.contributionCalendar.totalContributions} contributions)`;
  } else {
    calendar = `NOT readable (HTTP ${g.status}${j?.errors ? ", GraphQL error" : ""})`;
    result.problems.push("cannot read the contribution calendar");
    result.ok = false;
  }
}

console.log(`authenticated as: ${me.ok ? body.login : "(failed)"}  [HTTP ${me.status}]`);
for (const n of result.notes) console.log(`note: ${n}`);
console.log(`contribution calendar: ${calendar}`);
for (const p of result.problems) console.log(`PROBLEM: ${p}`);
console.log(result.ok ? "RESULT: PASS (authenticated, read-only, calendar readable)" : "RESULT: FAIL");
process.exit(result.ok ? 0 : 1);
