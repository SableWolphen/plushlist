// Read-only release authorization check. Never sets repository variables or uploads.
const SCREEN_TOUR_JOB = "Signed-in screens on a phone";

// "passed", "failed" or "waiting" for the phone screen tour of one exact main revision.
async function screenTourState(get, sha) {
  const { workflow_runs: runs } = await get(`actions/workflows/screen-tour.yml/runs?head_sha=${sha}&event=push&per_page=10`);
  const run = runs?.find(item => item.head_sha === sha && item.head_branch === "main");
  if (!run || run.status !== "completed") return "waiting";
  const { jobs } = await get(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
  return jobs?.some(job => job.name === SCREEN_TOUR_JOB && job.status === "completed" && job.conclusion === "success") ? "passed" : "failed";
}

function reader(env, api) {
  const repository = env.GITHUB_REPOSITORY;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || "")) throw new Error("Invalid repository");
  return async (path) => {
    const response = await api(`https://api.github.com/repos/${repository}/${path}`, {
      headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Cannot verify release checks");
    return response.json();
  };
}

// Owner decision (Dec 22, 2026): nothing publishes until the phone screens pass.
// The tour runs beside CodeQL, so the release waits here for it to finish.
export async function waitForScreenTour(env, { api = fetch, tries = 90, pause = () => new Promise(done => setTimeout(done, 30000)) } = {}) {
  const sha = env.GITHUB_SHA || "";
  if (!/^[a-f0-9]{40}$/.test(sha) || env.GITHUB_REF !== "refs/heads/main") throw new Error("Play publishing only runs for a main commit.");
  const get = reader(env, api);
  for (let attempt = 1; attempt <= tries; attempt++) {
    let state = "waiting";
    // One dropped request must not end a long wait; it never counts as a pass.
    try { state = await screenTourState(get, sha); } catch (error) { console.log("Will check again: " + error.message); }
    if (state === "passed") return;
    if (state === "failed") throw new Error("The phone screen tour did not pass, so this revision will not be published.");
    if (attempt < tries) await pause();
  }
  throw new Error("The phone screen tour did not finish in time, so this revision will not be published.");
}

export async function verifyPlayAuthorization(env, api = fetch) {
  const sha = env.GITHUB_SHA || "";
  if (!/^[a-f0-9]{40}$/.test(sha) || env.GITHUB_REF !== "refs/heads/main") {
    throw new Error("Play publishing only runs for a main commit.");
  }
  // Automatic main publishing needs no per-revision approval; manual publishing still does.
  if (env.PLAY_RELEASE_MODE !== "automatic" && env.PLAY_PRODUCTION_RELEASE_SHA !== sha) {
    throw new Error("Manual Play publishing requires explicit authorization for this exact main commit.");
  }
  const get = reader(env, api);
  const { workflow_runs: runs } = await get(`actions/workflows/codeql.yml/runs?head_sha=${sha}&event=push&per_page=10`);
  const run = runs?.find(item => item.head_sha === sha && item.head_branch === "main");
  if (!run) throw new Error("No trusted main CodeQL run for this revision");
  const { jobs } = await get(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
  for (const name of ["Analyze actions", "Analyze javascript-typescript", "Analyze Java and Kotlin"]) {
    if (!jobs?.some(job => job.name === name && job.status === "completed" && job.conclusion === "success")) {
      throw new Error(`Required analysis has not passed: ${name}`);
    }
  }
  if (env.PLAY_RELEASE_MODE === "automatic" && await screenTourState(get, sha) !== "passed") {
    throw new Error("The phone screen tour has not passed for this revision.");
  }
}
if (process.argv[1]?.endsWith("verify-play-authorization.mjs")) {
  if (process.argv.includes("--wait-for-screens")) {
    await waitForScreenTour(process.env);
    console.log("The phone screen tour passed for this exact main revision.");
  } else {
    await verifyPlayAuthorization(process.env);
    console.log("Exact main revision authorized; its required checks passed.");
  }
}
