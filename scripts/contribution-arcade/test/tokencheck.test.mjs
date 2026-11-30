import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assess } from "../lib/tokencheck.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const ok = { status: 200, login: "Keshav-Giri-2006", expectedLogin: "keshav-giri-2006", scopesHeader: null, probeStatus: 403 };

test("token check: passes a read-only fine-grained style token", () => {
  const r = assess(ok);
  assert.equal(r.ok, true);
  assert.deepEqual(r.problems, []);
});

test("token check: fails on bad auth, wrong account, write ability, risky scopes", () => {
  assert.equal(assess({ ...ok, status: 401 }).ok, false);
  assert.equal(assess({ ...ok, login: "someone-else" }).ok, false);
  assert.equal(assess({ ...ok, probeStatus: 422 }).ok, false); // authorised write probe
  assert.equal(assess({ ...ok, probeStatus: 201 }).ok, false);
  assert.equal(assess({ ...ok, probeStatus: 500 }).ok, false); // inconclusive is not a pass
  assert.equal(assess({ ...ok, scopesHeader: "repo, workflow" }).ok, false);
  assert.equal(assess({ ...ok, scopesHeader: "public_repo" }).ok, false);
  assert.equal(assess({ ...ok, scopesHeader: "read:user" }).ok, true);
  assert.equal(assess({ ...ok, scopesHeader: "" }).ok, true);
});

test("token check: result text never contains a token-looking string", () => {
  const r = assess({ ...ok, scopesHeader: "read:user" });
  assert.ok(!/gh[pousr]_[A-Za-z0-9]{10,}|github_pat_/.test(JSON.stringify(r)));
});

test("fetch and verify refuse to run without ARCADE_TOKEN (no fallback credential)", () => {
  const env = { ...process.env, ARCADE_TOKEN: "", GITHUB_TOKEN: "x-not-used", GH_TOKEN: "x-not-used", PROFILE_SIGNAL_TOKEN: "x-not-used" };
  for (const f of ["../fetch.mjs", "../verify-token.mjs"]) {
    const r = spawnSync(process.execPath, [path.join(dir, f)], { env, encoding: "utf8" });
    assert.equal(r.status, 1, f);
    assert.match(r.stderr, /ARCADE_TOKEN is not set/);
  }
});
