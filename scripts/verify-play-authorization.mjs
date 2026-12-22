// Read-only release authorization check. Never sets repository variables or uploads.
export async function verifyPlayAuthorization(env, api = fetch, wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const sha = env.GITHUB_SHA || "";
  if (!/^[a-f0-9]{40}$/.test(sha) || env.GITHUB_REF !== "refs/heads/main") {
    throw new Error("Play publishing only runs for a main commit.");
  }
  // Automatic main publishing needs no per-revision approval; manual publishing still does.
  if (env.PLAY_RELEASE_MODE !== "automatic" && env.PLAY_PRODUCTION_RELEASE_SHA !== sha) {
    throw new Error("Manual Play publishing requires explicit authorization for this exact main commit.");
  }
  const repository = env.GITHUB_REPOSITORY;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || "")) throw new Error("Invalid repository");
  const get = async (path) => {
    const response = await api(`https://api.github.com/repos/${repository}/${path}`, {
      headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Cannot verify release checks");
    return response.json();
  };
  const { workflow_runs: runs } = await get(`actions/workflows/codeql.yml/runs?head_sha=${sha}&event=push&per_page=10`);
  const run = runs?.find(item => item.head_sha === sha && item.head_branch === "main");
  if (!run) throw new Error("No trusted main CodeQL run for this revision");
  const { jobs } = await get(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
  for (const name of ["Analyze actions", "Analyze javascript-typescript", "Analyze Java and Kotlin"]) {
    if (!jobs?.some(job => job.name === name && job.status === "completed" && job.conclusion === "success")) {
      throw new Error(`Required analysis has not passed: ${name}`);
    }
  }
  // Screen tour runs independently of CodeQL. Require the same main push, even
  // when the Android build is faster or a manual publish is requested.
  for (let attempt = 0; attempt <= 60; attempt++) {
    const { workflow_runs } = await get(`actions/workflows/screen-tour.yml/runs?head_sha=${sha}&event=push&per_page=10`);
    const tour = workflow_runs?.find(item => item.head_sha === sha && item.head_branch === "main" && item.event === "push");
    if (!tour) throw new Error("No main Screen tour for this revision");
    if (tour.status === "completed") {
      if (tour.conclusion !== "success") throw new Error("Screen tour did not pass: " + tour.conclusion);
      const result = await get(`actions/runs/${tour.id}/jobs?filter=latest&per_page=100`);
      const phone = result.jobs?.find(job => job.name === "Signed-in screens on a phone");
      if (phone?.conclusion !== "success" || !phone.steps?.some(step =>
        step.name === "Check the daily check-in is solid and readable in every world" && step.conclusion === "success"
      )) throw new Error("Phone accessibility checks did not pass");
      return;
    }
    if (attempt < 60) await wait(30000);
  }
  throw new Error("Timed out waiting for Screen tour");
}
if (process.argv[1]?.endsWith("verify-play-authorization.mjs")) {
  await verifyPlayAuthorization(process.env);
  console.log("Exact main revision authorized; CodeQL and the phone Screen tour passed.");
}
