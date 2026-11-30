import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const wf = readFileSync(path.join(root, ".github/workflows/contribution-arcade.yml"), "utf8");
const pub = readFileSync(path.join(root, "scripts/contribution-arcade/publish.sh"), "utf8");
const count = (s, re) => (s.match(re) || []).length;

test("workflow triggers: schedule every ~6h and manual dispatch only (no push/PR/workflow_run loops)", () => {
  assert.match(wf, /schedule:\s*\n\s*- cron: "43 \*\/6 \* \* \*"/);
  assert.match(wf, /workflow_dispatch:/);
  assert.ok(!/^\s*(push|pull_request|pull_request_target|workflow_run|repository_dispatch):/m.test(wf));
});

test("workflow permissions: read-only by default, write only in the update job, built-in token only", () => {
  assert.match(wf, /^permissions:\r?\n  contents: read\r?\n/m);
  assert.equal(count(wf, /contents: write/g), 1);
  assert.ok(wf.indexOf("contents: write") > wf.indexOf("jobs:"), "write must be job-scoped");
  assert.ok(!/permissions:\s*write-all|id-token|actions: write|pull-requests: write/.test(wf));
});

test("ARCADE_TOKEN is used by exactly the verify and fetch steps and nowhere near publishing", () => {
  assert.equal(count(wf, /secrets\.ARCADE_TOKEN/g), 2);
  assert.ok(!/secrets\.(?!ARCADE_TOKEN)\w+/.test(wf), "no other secret is referenced");
  assert.ok(!/PROFILE_SIGNAL_TOKEN/.test(wf));
  const publishStep = wf.slice(wf.indexOf("- name: Publish to arcade-assets"));
  assert.ok(!publishStep.includes("ARCADE_TOKEN"));
  assert.ok(publishStep.includes("github.token"));
  const before = wf.slice(0, wf.indexOf("- name: Publish to arcade-assets"));
  assert.ok(!before.includes("github.token"), "built-in token is exposed only to the publish step");
});

test("workflow safety: serialised runs, no persisted checkout credentials, bounded runtime", () => {
  assert.match(wf, /concurrency:\s*\r?\n\s*group: contribution-arcade\s*\r?\n\s*cancel-in-progress: false/);
  assert.match(wf, /persist-credentials: false/);
  assert.match(wf, /timeout-minutes: \d+/);
  assert.ok(wf.indexOf("verify-token.mjs") < wf.indexOf("fetch.mjs"), "token verified before fetch");
});

test("publishing: only ever pushes to arcade-assets, never force, never prints the token", () => {
  const pushes = pub.split("\n").filter((l) => /git_remote push|git push/.test(l));
  assert.equal(pushes.length, 1);
  assert.match(pushes[0], /refs\/heads\/\$\{BR\}/);
  assert.match(pub, /BR="arcade-assets"/);
  assert.ok(!/--force|push -f|--force-with-lease|\bmain\b|set -x/.test(pub));
  assert.ok(!/echo[^\n]*GH_TOKEN|echo[^\n]*AUTH/.test(pub));
});

test("existing workflows and sections are not referenced by the arcade workflow", () => {
  assert.ok(!/profile-signal|projects/.test(wf));
});
