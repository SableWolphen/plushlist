import assert from "node:assert/strict";
import { verifyPlayAuthorization, waitForScreenTour } from "./verify-play-authorization.mjs";
const sha = "a".repeat(40);
const env = { GITHUB_SHA: sha, GITHUB_REF: "refs/heads/main", GITHUB_REPOSITORY: "SableWolphen/plushlist", PLAY_PRODUCTION_RELEASE_SHA: sha };
const jobs = ["Analyze actions", "Analyze javascript-typescript", "Analyze Java and Kotlin"].map(name => ({ name, status: "completed", conclusion: "success" }));
const tourJob = conclusion => ({ name: "Signed-in screens on a phone", status: "completed", conclusion });
// Run 1 is CodeQL and run 2 is the phone screen tour, as separate workflows.
const api = (overrides = {}) => async url => ({ ok: true, json: async () => url.includes("/runs/2/jobs?") ? { jobs: [tourJob(overrides.tour ?? "success")] }
  : url.includes("/jobs?") ? { jobs: overrides.jobs ?? jobs }
  : { workflow_runs: [{ id: url.includes("screen-tour.yml") ? 2 : 1, head_sha: sha, head_branch: "main", status: "completed", ...(url.includes("screen-tour.yml") ? overrides.tourRun : overrides.run) }] } });
await verifyPlayAuthorization(env, api());
const automatic = { ...env, PLAY_RELEASE_MODE: "automatic", PLAY_PRODUCTION_RELEASE_SHA: "" };
await verifyPlayAuthorization(automatic, api());
for (const patch of [{ GITHUB_REF: "refs/heads/feature" }, { GITHUB_SHA: "" }]) {
  await assert.rejects(verifyPlayAuthorization({ ...automatic, ...patch }, () => { throw Error("must not call API"); }));
}
await assert.rejects(verifyPlayAuthorization(automatic, api({ jobs: jobs.map(j => ({ ...j, conclusion: "failure" })) })));
for (const patch of [{ PLAY_PRODUCTION_RELEASE_SHA: "" }, { PLAY_PRODUCTION_RELEASE_SHA: "b".repeat(40) }, { GITHUB_REF: "refs/heads/feature" }, { GITHUB_SHA: "" }]) {
  await assert.rejects(verifyPlayAuthorization({ ...env, ...patch }, () => { throw Error("must not call API"); }));
}
await assert.rejects(verifyPlayAuthorization(env, api({ run: { head_sha: "b".repeat(40) } })));
await assert.rejects(verifyPlayAuthorization(env, api({ jobs: jobs.slice(0, 2) })));
await assert.rejects(verifyPlayAuthorization(env, api({ jobs: jobs.map(j => ({ ...j, conclusion: "failure" })) })));
await assert.rejects(verifyPlayAuthorization(env, async () => ({ ok: false })));
// Automatic publishing also needs a finished, passing phone tour of this exact revision.
for (const bad of [{ tour: "failure" }, { tour: "cancelled" }, { tourRun: { status: "in_progress" } }, { tourRun: { head_sha: "b".repeat(40) } }, { tourRun: { head_branch: "feature" } }]) {
  await assert.rejects(verifyPlayAuthorization(automatic, api(bad)), /phone screen tour/);
}
// The wait keeps looking through "not started", "still running" and a dropped request.
const replies = [api({ tourRun: { head_sha: "b".repeat(40) } }), api({ tourRun: { status: "in_progress" } }), async () => { throw Error("offline"); }, api()];
let pauses = 0;
await waitForScreenTour(automatic, { api: (...args) => replies[pauses](...args), pause: async () => { pauses++; } });
assert.equal(pauses, 3);
await assert.rejects(waitForScreenTour(automatic, { api: api({ tour: "failure" }), pause: () => { throw Error("must stop at once"); } }), /did not pass/);
await assert.rejects(waitForScreenTour(automatic, { api: api({ tourRun: { status: "queued" } }), tries: 3, pause: async () => {} }), /did not finish/);
await assert.rejects(waitForScreenTour({ ...automatic, GITHUB_REF: "refs/heads/feature" }, { api: () => { throw Error("must not call API"); } }), /main commit/);
console.log("Play authorization: manual needs exact approval, automatic needs main, both need passing analysis, and automatic needs passing phone screens.");
