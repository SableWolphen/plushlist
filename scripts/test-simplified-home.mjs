import assert from "node:assert/strict";
import fs from "node:fs";
import { buildSync } from "esbuild";

const home = fs.readFileSync("src/components/storybook-home.jsx", "utf8");
const today = fs.readFileSync("src/components/today-panel-core.jsx", "utf8");
const app = fs.readFileSync("src/app-source.jsx", "utf8");
const settings = fs.readFileSync("src/components/organized-settings.jsx", "utf8");
const styles = fs.readFileSync("assets/storybook-themes.css", "utf8");
const tasks = fs.readFileSync("src/components/tasks-panel.jsx", "utf8");
const care = fs.readFileSync("src/components/care-panel.jsx", "utf8");
const progress = fs.readFileSync("src/components/progress-panel-core.jsx", "utf8");

buildSync({ entryPoints: ["src/components/today-panel-core.jsx", "src/components/organized-settings.jsx", "src/components/care-panel.jsx", "src/components/progress-panel-core.jsx", "src/components/tasks-panel.jsx"], bundle: true, write: false, outdir: "out", format: "esm", platform: "browser", target: "es2022", loader: { ".jsx": "jsx" } });

assert(home.includes('aria-label="Today\'s checklist"'), "The actual Home checklist remains primary");
assert(home.indexOf('className="pl-storybook-today"') < home.indexOf('className="pl-today-footer-links"'), "Show tasks before extras");
assert(home.includes("onClick={onOpenMood}"), "Direct check-in stays on Today");
assert.equal((home.match(/Journal and weekly reflection in Progress/g)||[]).length,1,"Journal and reflection have one Today link");
assert(!home.includes("<GuardianNudge") && !home.includes("pl-first-minute-support") && home.includes('guardianInviteCount>0'), "Only real incoming invitations may appear on Today");
assert(!home.includes("pl-storybook-schedule") && app.includes("<PlanNavigation view="), "Schedule lives under Plan");
assert(home.includes('className="pl-storybook-capture"') && home.includes('<QuickCapture compact today={period?.date} onQuickAdd={onQuickAdd}'), "Home must create dated tasks inline");
assert(home.includes('toggle?.(row.key,period?.date,!row.done,true)'), "Checklist must still edit the real saved task state");
assert(home.includes("habitTypeForRow(row)"), "Habit identity must remain visible");
assert(!home.includes('className="pl-storybook-support"'), "Home should not duplicate Guardian settings");
assert(home.includes('onReviewGuardianInvitations'), "Home preserves real invitation review without a promo");
assert(home.includes("View tomorrow\'s tasks") && home.includes("Journal and weekly reflection in Progress"), "Tomorrow plan and weekly reflection remain available without extra cards");
assert.equal((home.match(/className="pl-extra-today pl-home-extras"/g)||[]).length,0,"Day tools no longer appears on Today");
assert.equal((today.match(/className="pl-storybook-planning"/g)||[]).length,0,"More for today no longer repeats the planning cards");
assert(app.includes('<PlanNavigation view='), "Tasks and Calendar share Plan navigation");
assert(tasks.includes("groupByTimeOfDay(displayRows)") && tasks.includes('className="pl3-time-group"'), "Plan groups the day into Morning, Afternoon, Evening and Anytime");
assert(app.includes('onPickDate={date => dashboard === "week" ? openCalendarDay(date) : openTaskManager(date, "today")}'), "Tapping a day in Plan's week strip opens that day");
assert(home.includes('setSettingsOpen?.(true)'), "Settings stay available directly from Home");
assert(today.includes('setCalmQuickOpen?.(true)'), "Calm stays available through daily support");
assert(care.includes('<CozySpace '), "Cozy Space remains available in Care");
assert(!today.includes('<details className="pl-home-advanced">'), "Do not nest a second More options drawer");

assert(!today.includes("<DayAgenda"), "Home shows tasks and schedule once; no second agenda inside More for today");
for(const feature of ["<CompletedToday rows=","<Habits rows=","{optionalTools}","<CozyDayHome focusOnly userId="]) {
  assert(today.includes(feature), "Secondary feature was deleted rather than organized: "+feature);
}
assert(settings.includes('["Make it yours", ["themes", "experience", "personalize", "notifications"]]') && settings.includes('["Account & support", ["account", "privacy", "guardian", "support"]]') && settings.includes('id==="gold"'), "Settings groups accessibility and Guardian, with one featured Plus route");
for(const id of ["experience","recommendations","devices","rest","support","gold"]) {
  assert(settings.includes('["'+id+'",'),"Advanced settings missing: "+id);
}
assert(app.includes('<nav className="pl-app-bottom-nav" aria-label="Main navigation">'),"The existing five-tab navigation remains unchanged");
assert(tasks.includes("<QuickCapture key="), "Fast task creation remains available");
assert(styles.includes("grid-template-columns:repeat(4,minmax(0,1fr))"),"Daily actions must fit four across");
assert(styles.includes("#main-content .pl-home-tool-links"),"Explore tools must be easy to tap");
assert(styles.includes("var(--pl-theme-surface)"),"New UI must inherit the selected theme, including dark mode");
assert(styles.includes("@media(max-width:345px)"),"Small phones need a dedicated layout");

assert(care.includes("Add a Guardian") && care.includes("Your Guardian"), "Care needs a way to your trusted person");
assert(care.includes('onSupport:props.onOpenSupport'), "Comforts retain access to the primary Guardian destination");
assert(!care.includes('className="pl-companion-care-entry"'), "Care should not repeat a separate Guardian promotional card");
assert(care.indexOf(">Start breathing</button>") < care.indexOf(">My comforts</button>"), "Care puts primary help before secondary personalization");
assert(care.includes('<CareHistory {...props} />'), "Care history must remain private and reachable");
assert(care.includes('<ExistingCarePanel {...props}'), "Calm, paths and sleep stay available");
assert(progress.includes('label: "Overview"') && progress.includes('label: "My Story"') && progress.includes('label: "Care Areas"'), "Progress views should have plain-English labels");
assert(progress.includes('className="pl-progress-highlights"') && progress.includes("<CozyWeeklyStory") && progress.includes("<LittleWins"), "Weekly win panels should be optional without losing entries");
assert(tasks.includes('["today", "Today"]'), "The default Tasks tab must clearly mean today");
assert(tasks.includes("Add a task"), "Quick task creation should be labeled clearly");
console.log("Simplified PlushLife passed: focused Home, Care, Tasks, Progress, Settings, safe routing and theme-aware mobile layout.");

const {changeRoutine,undoRoutinePark}=await import('../src/habit-routine.mjs');
const date='2030-04-10';
const routineRows=[{key:'a'},{key:'b'},{key:'c'}];
const before=changeRoutine({routine:['a','b','c'],logs:{keep:true}},date,routineRows,'start');
const parked=changeRoutine(before,date,routineRows,'park','a');
assert.deepEqual(parked.routineRun.keys,['b','c','a']);
assert.deepEqual(parked.routineRun.visits,{});
assert.equal(parked.routine,before.routine);
assert.equal(parked.logs,before.logs);
const receipt={before:before.routineRun,after:parked.routineRun};
assert.deepEqual(undoRoutinePark(parked,date,receipt),before);
assert.equal(undoRoutinePark(parked,'2030-04-11',receipt),null);
assert.equal(changeRoutine(before,date,routineRows,'park','b'),null);
assert.equal(changeRoutine(before,date,[{key:'a'}],'park','a'),null);
assert.equal(undoRoutinePark(changeRoutine(parked,date,routineRows,'skip','b'),date,receipt),null);
console.log('Routine Park is today-only, preserves history and never overwrites a newer change.');
