import assert from "node:assert/strict";
import { verifyPlayAuthorization } from "./verify-play-authorization.mjs";
const sha = "a".repeat(40);
const env = { GITHUB_SHA: sha, GITHUB_REF: "refs/heads/main", GITHUB_REPOSITORY: "SableWolphen/plushlist", PLAY_PRODUCTION_RELEASE_SHA: sha };
const jobs = ["Analyze actions", "Analyze javascript-typescript", "Analyze Java and Kotlin"].map(name => ({ name, status: "completed", conclusion: "success" }));
const tour = { id: 2, head_sha: sha, head_branch: "main", event: "push", status: "completed", conclusion: "success" };
const phone = { name: "Signed-in screens on a phone", conclusion: "success", steps: [
  {name:"Check the daily check-in is solid and readable in every world", conclusion:"success"}
]};
const api = (overrides = {}) => async url => ({ ok: true, json: async () => {
  if(url.includes("screen-tour.yml")) return {workflow_runs: overrides.tours ?? [tour]};
  if(url.includes("/runs/2/jobs")) return {jobs: overrides.phones ?? [phone]};
  if(url.includes("/jobs?")) return { jobs: overrides.jobs ?? jobs };
  return { workflow_runs: [{ id: 1, head_sha: sha, head_branch: "main", ...overrides.run }] };
}});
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
for (const mode of [env, automatic]) {
  for (const tours of [[],[{...tour, head_sha:"b".repeat(40)}],[{...tour, event:"pull_request"}],[{...tour, conclusion:"failure"}],[{...tour, conclusion:"cancelled"}]]) {
    await assert.rejects(verifyPlayAuthorization(mode,api({tours})),/Screen tour/);
  }
  await assert.rejects(verifyPlayAuthorization(mode,api({phones:[{...phone,steps:[]}]})),/accessibility/);
}
const tours=[{...tour,status:"in_progress"}];
await verifyPlayAuthorization(automatic, api({tours}), async ()=>{tours[0]=tour;});
await assert.rejects(verifyPlayAuthorization(automatic,api({tours:[{...tour,status:"queued"}]}),async()=>{}),/Timed out/);
console.log("Play authorization: manual needs exact approval, automatic needs main, and both need passing analysis and a successful phone tour.");
