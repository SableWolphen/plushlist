const fs = require("fs");
const path = require("path");

function read(file) {
  return fs.readFileSync(path.join(__dirname, "..", file), "utf8").replace(/\r\n/g, "\n");
}

const auto = read(".github/workflows/auto-play-release.yml");
const historical44 = read(".github/workflows/closed-testing-version-44.yml");
const historical45 = read(".github/workflows/closed-testing.yml");
const manual = read(".github/workflows/android-release.yml");
const pages = read(".github/workflows/deploy-pages.yml");
const cloudflare = read(".github/workflows/deploy-cloudflare.yml");
const codeql = read(".github/workflows/codeql.yml");
const promote = read(".github/workflows/promote-android-release.yml");
const tour = read(".github/workflows/screen-tour.yml");
const promoteScript = read("scripts/promote-play-release.py");
const workflowDir = path.join(__dirname, "..", ".github", "workflows");
const allWorkflows = fs.readdirSync(workflowDir).filter(name => /\.ya?ml$/.test(name)).map(name => [name, read(".github/workflows/" + name)]);

const failures = [];
if (!manual.includes("track: internal") || manual.includes("track: $" + "{{ inputs.track")) throw new Error("Manual publishing must hardcode the internal testing track");
function check(ok, label) { if (!ok) failures.push(label); }

check(auto.includes("workflow_call:") && !auto.includes("workflow_run:"), "automatic Play release must be reusable and must not run from workflow_run");
check(codeql.includes("release-android:") && codeql.includes("analyze-source") && codeql.includes("analyze-android"), "CodeQL must call Android publishing only after all analysis jobs succeed");
// Owner decision (Dec 22, 2026): a failed phone screen tour blocks publishing.
check(/release-android:[\s\S]*?needs:[\s\S]*?- phone-screens\n/.test(codeql) && codeql.includes("verify-play-authorization.mjs --wait-for-screens"), "Android publishing must wait for a passing phone screen tour");
check(tour.includes("name: Signed-in screens on a phone"), "the phone screen tour job must keep the name the release gate looks for");
check(codeql.includes("github.event_name == 'push'") && codeql.includes("refs/heads/main") && codeql.includes("secrets: inherit"), "Android publishing must only receive secrets from trusted main pushes");
check(!auto.includes("github.event.workflow_run.head_sha"), "automatic Play release must never use a workflow_run supplied SHA");
check(auto.includes('PLAY_TRACK: production') && !auto.includes('PLAY_TRACK: internal') && !auto.includes('vars.PLAY_AUTO_TRACK'), "automatic Play publishing must go straight to production (owner decision Dec 12, 2026)");
// Owner decision (Dec 12, 2026): every green main revision goes straight to production through
// auto-play-release.yml; the promote workflow can halt, resume or complete a rollout. No other
// workflow may publish to production.
for (const [name, source] of allWorkflows) {
  if (name === "promote-android-release.yml" || name === "auto-play-release.yml") continue;
  check(!/track:\s*production/.test(source) && !/PLAY_TRACK:\s*production/.test(source), `${name} must not publish to the production track`);
}
check(promote.includes("workflow_dispatch:") && !promote.includes("push:") && !promote.includes("workflow_call:") && !promote.includes("schedule:"), "production promotion must only start from a manual run");
check(promote.includes("group: google-play-publish") && promote.includes("github.ref == 'refs/heads/main'"), "production promotion must share the Play lock and run from main");
check(promote.includes("confirm_version_code") && promote.includes("python scripts/promote-play-release.py"), "production promotion must confirm the version and run the gate script");
check(promote.includes("refs/heads/live") && promote.includes("-F force=false"), "promotion must fast-forward the live branch that Cloudflare deploys from");
check(promote.includes("uses: ./.github/workflows/deploy-pages.yml") && promote.includes("inputs.action == 'promote'"), "the website must deploy from the promoted revision");
for (const gate of ["REQUIRED_CODEQL_JOBS", "INTERNAL_PUBLISH_JOB", "SCREEN_TOUR_JOB", "compare/main...", "check_newer_than_production", "internal_release("]) {
  check(promoteScript.includes(gate), `promotion script must keep its gate: ${gate}`);
}
check(tour.includes("branches: [main]") && tour.includes("github.event_name == 'push' && github.sha"), "every main revision must get its own phone screen tour");
const finisher = read(".github/workflows/finish-play-rollout.yml");
check(auto.includes("status: completed") && !auto.includes("status: inProgress") && !auto.includes("userFraction"), "automatic Play releases go to everyone at once (owner decision Dec 14, 2026)");
check(finisher.includes("group: google-play-publish") && finisher.includes("github.ref == 'refs/heads/main'") && finisher.includes("python scripts/finish-play-rollout.py") && !finisher.includes("upload-google-play@"), "the rollout finisher must share the Play lock, run from main and never upload a build");
check(auto.includes("PLAY_RELEASE_MODE: automatic") && auto.includes("github.ref == 'refs/heads/main'"), "automatic Play publishing must run only for trusted main revisions");
check(manual.includes('vars.PLAY_PRODUCTION_RELEASE_SHA == github.sha') && !manual.includes("PLAY_RELEASE_MODE"), "manual publishing must still require exact revision authorization");
check([auto, manual].every(source => source.includes('node scripts/verify-play-authorization.mjs')), "active publishers must verify successful CodeQL for the exact main revision");
check([historical44, historical45].every(source => !source.includes('upload-google-play@')), "historical builds must not publish to Play");
check(auto.includes("group: google-play-publish") && manual.includes("group: google-play-publish") && historical44.includes("group: google-play-publish") && promote.includes("group: google-play-publish"), "all Play publishers must share one concurrency lock");
check(!historical44.includes("push:\n") && historical44.includes("workflow_dispatch:"), "historical v44 release must stay manual-only");
check(!historical45.includes("push:\n") && historical45.includes("workflow_dispatch:"), "historical v45 release must stay manual-only");
check(/push:\n\s+branches: \[main\]/.test(pages) && pages.includes("workflow_call:") && pages.includes("git merge-base --is-ancestor") && pages.includes("github.ref == 'refs/heads/main'"), "the public website must deploy on every main merge and only from main revisions");
check(codeql.includes("branches: [main]"), "CodeQL must stay scoped to main");
check(!cloudflare.includes("push:\n") && cloudflare.includes("workflow_dispatch:"), "redundant GitHub Cloudflare deployment must stay manual-only");
check(codeql.includes("Run complete app tests") && codeql.includes("run: npm test"), "CodeQL must run the full app test gate before Android analysis");
check(auto.includes("ready=false") && auto.includes("needs.gate.outputs.ready == 'true'"), "missing Play credentials must skip publishing instead of failing the release job");
check(auto.indexOf("--bundle-only") < auto.indexOf("- name: Publish to Google Play"), "Android source revision must be verified before publishing");
check(auto.includes("- name: Verify source revision and Google Play track"), "Play upload must verify the resulting track version");
check([codeql, auto, manual].every(source => source.includes('cmdline-tools-version: "12266719"') && source.includes('timeout-minutes: 10')), "Android validation and both release workflows must use the same bounded SDK tools setup");

if (failures.length) {
  console.error("Workflow safety checks failed:\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log("Workflow safety checks passed.");
