import assert from "node:assert/strict";
import fs from "node:fs";
import {
  activeHumanGuardians, guardianMode, guardianTypeLabel, guardianPersonName,
} from "../src/guardian-mode.mjs";

const cozy="00000000-0000-4000-8000-000000000001", other="00000000-0000-4000-8000-000000000002";
const accepted={owner_user_id:cozy,active:true,accepted_at:"2026-10-14T12:00:00Z",caregiver_email:"trusted@example.com",label:"Mommy"};
const pending={...accepted,accepted_at:null}, paused={...accepted,active:false}, stranger={...accepted,owner_user_id:other};
assert.equal(guardianMode([],cozy,null),"checking","Never decide before relationships load");
assert.equal(guardianMode([accepted],cozy,cozy),"person","An accepted person is the Guardian");
assert.equal(guardianMode([pending],cozy,cozy),"choose","A pending invitation is not a Guardian yet");
assert.equal(guardianMode([paused],cozy,cozy),"choose","A paused Guardian does not have access");
assert.equal(guardianMode([stranger],cozy,cozy),"choose","Another account's Guardian never applies");
assert.equal(activeHumanGuardians([accepted,pending,paused,stranger],cozy).length,1);
assert.equal(guardianTypeLabel("person"),"Connected person");
assert.equal(guardianTypeLabel("choose"),"No Guardian yet");
assert.equal(guardianPersonName(accepted),"Mommy");
assert.equal(guardianPersonName({...accepted,label:"Guardian"}),"trusted@example.com");

const app=fs.readFileSync("src/app-source.jsx","utf8");
const main=fs.readFileSync("src/components/guardian-panel.jsx","utf8") + fs.readFileSync("src/components/guardian-space-header.jsx", "utf8");
const home=fs.readFileSync("src/components/storybook-home.jsx","utf8");
const worker=fs.readFileSync("src/worker.js","utf8");
const wrangler=fs.readFileSync("wrangler.jsonc","utf8");
const legal=fs.readFileSync("legal.html","utf8");
assert(app.includes("supportLinksLoadedFor"),"Never infer 'no human' before relationships load");
for (const gone of ["src/guardian-bot.mjs","src/guardian-reminders.mjs","src/plush-guardian-api.mjs","src/components/plush-guardian-core.jsx","src/components/plush-guardian-tools.jsx","src/components/plush-guardian-settings.jsx","src/components/plush-guardian.jsx"]) {
  assert(!fs.existsSync(gone), "Retired automatic Guardian file is back: " + gone);
}
assert(!/Bot Mommy|Bot Daddy|automaticGuardian/.test(app), "No automatic Guardian remains in the app");
assert(!worker.includes("env.AI") && !worker.includes("@cf/") && !wrangler.includes('"ai"'), "No Workers AI binding");
assert(worker.includes('"/api/plush-guardian"') && worker.includes('"/api/mamas-corner"') && worker.includes(", 410)"), "Old chat routes answer as retired");
assert(!legal.includes("Workers AI") && legal.includes("Send choices to OpenAI") && legal.includes("Guardian is always a person"), "Privacy page distinguishes optional planning from human Guardians");
assert(main.includes('aria-label="Optional human Guardian"') && main.includes("guardianDisplayName"),"Human Guardian card identifies connected trusted person");
assert(main.includes('setGuardianArea("support")') && main.includes('["together","'),"Human invitations, permissions and Together remain reachable");
assert(main.includes('className="pl-human-guardian-rewards"'),"Human Guardian rewards remain accessible");
assert(main.includes('Time together') && app.includes('openTaskManager(period.date, "today")'),"Tasks remain in Plan and shared routines remain in Together");
assert(home.includes('onReviewGuardianInvitations') && app.includes('onReviewGuardianInvitations={reviewGuardianInvitations}') && fs.readFileSync('src/navigation.mjs','utf8').includes('guardian'),"Invitations and the dedicated tab lead to the one human Guardian interface");
const { buildSync } = await import("esbuild");
buildSync({entryPoints:["src/components/guardian-panel.jsx","src/app-source.jsx","src/worker.js"],bundle:true,write:false,outdir:"out",format:"esm",platform:"browser",target:"es2022",loader:{".jsx":"jsx"}});
console.log("Guardian is human-only: accepted people only, no automatic Guardian, no AI route, and the app still builds.");
