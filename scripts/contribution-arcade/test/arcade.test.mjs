import test from "node:test";
import assert from "node:assert/strict";
import { topDays } from "../lib/leaderboard.mjs";
import { buildStats } from "../lib/stats.mjs";
import { buildMissions } from "../lib/missions.mjs";
import { buildLobby } from "../lib/lobby.mjs";
import { assertNoLeak } from "../lib/privacy.mjs";

const d = (date, count) => ({ date, count });

test("top: count desc, date desc on ties, max five, skips zero days", () => {
  const t = topDays([d("2026-01-01", 6), d("2026-02-01", 6), d("2026-03-01", 11), d("2026-04-01", 0), d("2026-05-01", 1), d("2026-06-01", 2), d("2026-07-01", 3)]);
  assert.deepEqual(t.map((x) => x.date), ["2026-03-01", "2026-02-01", "2026-01-01", "2026-07-01", "2026-06-01"]);
  assert.equal(t.length, 5);
});

test("top: fewer than five active days returns fewer, never padded", () => {
  assert.equal(topDays([d("2026-01-01", 1), d("2026-01-02", 0)]).length, 1);
  assert.equal(topDays([]).length, 0);
});

test("stats: reconciled and unreconciled cases, never an OTHER row", () => {
  const ok = buildStats({ commits: 57, pullRequests: 5, issues: 0, reviews: 0, repositories: 7 }, 69);
  assert.equal(ok.reconciled, true);
  assert.equal(ok.rows.length, 5);
  assert.equal(ok.rows[0].percent, 82.6);
  const bad = buildStats({ commits: 10, pullRequests: 0, issues: 0, reviews: 0, repositories: 0 }, 14);
  assert.equal(bad.reconciled, false);
  assert.equal(bad.difference, 4);
  assert.equal(bad.rows.length, 5);
  assert.equal(buildStats({ commits: 0, pullRequests: 0, issues: 0, reviews: 0, repositories: 0 }, 0).rows[0].percent, null);
});

const repo = (nameWithOwner, owner, isPrivate, n = 1) => ({
  repository: { nameWithOwner, isPrivate, owner: { login: owner } },
  contributions: { totalCount: n },
});

test("missions: external public only; private and own excluded and recorded", () => {
  const sink = new Set();
  const m = buildMissions(
    { commits: [repo("me/own", "me", false), repo("org/pub", "org", false, 3), repo("x/secret", "x", true)], pullRequests: [repo("org/pub", "org", false, 2)] },
    "me",
    sink,
  );
  assert.deepEqual(m.map((x) => [x.repo, x.types]), [["org/pub", { commits: 3, pullRequests: 2 }]]);
  assert.deepEqual([...sink], ["x/secret"]);
});

test("lobby: needs public evidence, excludes self, aliases and bots", () => {
  const rc = [
    { repo: "me/a", contributors: [{ login: "me", contributions: 5 }, { login: "Pal", contributions: 2 }, { login: "myalias", contributions: 1 }, { login: "dependabot[bot]", type: "Bot", contributions: 9 }] },
    { repo: "other/b", contributors: [{ login: "Stranger", contributions: 4 }] },
  ];
  assert.deepEqual(buildLobby(rc, "me", ["myalias"]).map((p) => p.login), ["Pal"]);
});

test("privacy: leak scan throws on a non-public name", () => {
  assert.throws(() => assertNoLeak('{"a":"x/secret"}', new Set(["X/Secret"])));
  assert.doesNotThrow(() => assertNoLeak('{"a":1}', new Set(["x/secret"])));
});
