const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const checks = [];
const expect = (condition, label) => checks.push([Boolean(condition), label]);

const app = read("src/app-source.jsx");
const today = read("src/components/today-panel.jsx");
const todayCore = read("src/components/today-panel-core.jsx");
const tasks = read("src/components/tasks-panel.jsx");
const care = read("src/components/care-panel.jsx");
const progress = read("src/components/progress-panel-core.jsx");
const guardian = read("src/components/guardian-panel.jsx");
const together = read("src/components/together-corner.jsx");
const rewards = read("src/components/rewards-panel.jsx");
const settings = read("src/components/organized-settings.jsx");
const calendarMonth = read("src/components/week-panel-existing.jsx");
const calendarDay = read("src/components/week-panel-purpose.jsx");
const weekly = read("assets/weekly-reflection-window.js");
const taskPrivacy = read("supabase/migrations/20261002001500_tighten_task_privacy.sql");

expect(app.includes("setCheckInPopupOpen(true)") && app.includes("dailyCheckInLoaded"), "daily check-in can still surface automatically");
expect(!app.includes("setDailyJournalPromptOpen(true)") && app.includes("openTodayJournal={openTodayJournal}"), "daily journal remains reachable without automatic interruption");
const checkInPriority = app.indexOf('if (checkInPopupOpen) return "check_in"');
const journalPriority = app.indexOf('if (dailyJournalPromptOpen) return "daily_journal"');
const weeklyPriority = app.indexOf('if (weeklyKickoffOpen) return "weekly_kickoff"');
const changelogPriority = app.indexOf('preferences.last_seen_changelog !== CURRENT_CHANGELOG_VERSION');
expect(checkInPriority >= 0 && journalPriority > checkInPriority && weeklyPriority > journalPriority && !app.includes('return "changelog"'), "manual care actions have priority; updates never queue a popup");
const journalPromptEffectStart = app.indexOf('const storageKey = `plushlife:daily-journal-prompt:');
const journalPromptTimer = app.indexOf('const timer = window.setTimeout(() => {', journalPromptEffectStart);
const prematureShownWrite = app.indexOf('window.localStorage.setItem(storageKey, "shown")', journalPromptEffectStart);
expect(read("src/components/viewer-panels.jsx").includes("<ToolPanel inline title={dailyJournalPromptOpen"), "daily journal opens in the page without a modal");
expect(app.includes('onVisible={() => { if (!dailyJournalPromptOpen || !user?.id) return;') && app.includes('window.localStorage.setItem(`plushlife:daily-journal-prompt:'), "daily journal records shown state from the visible panel");
expect(weekly.includes("weekly-reflection-request") && !weekly.includes("scheduleMaybeShow"), "older weekly reflection remains manually reachable without a second automatic popup");
expect(app.includes("setWeeklyKickoffOpen(true)") && app.includes("setWeeklyKickoffNote(entries.find"), "weekly kickoff remains reachable and loads last week's intention");

expect(today.includes("<GentleDayTools") && today.includes("<ShapeMyDay") && today.includes("<EveningGratitude") && today.includes("<CozyDaily"), "Today retains adaptive day, evening journal, and cozy tools");
expect(today.includes("<RestDayCard"), "Today retains the rest-day card");
expect(tasks.includes("<HabitStudio compact toolsOnly") && read("src/components/task-edit-sheet.jsx").includes("<HabitEditGoal"), "Habit tools stay in Plan and habit goals use the shared editor");
expect(read("src/components/storybook-home.jsx").includes(">Day tools</summary>") && read("src/components/progress-panel.jsx").includes("weekly-reflection-request") && todayCore.includes("pl-reference-next"), "Today keeps Next up primary and secondary tools reachable behind one disclosure");
expect(todayCore.includes('aria-label="Open Calendar"') && todayCore.includes('goToDashboard?.("week")') && todayCore.includes("pl-home-greeting-date"), "Home exposes Calendar and the current date without duplicating the heading");
expect(calendarDay.includes("props.setWeekCardIndex(2)") && calendarDay.includes("Monthly schedule") && calendarDay.includes("scheduleForDate(date)") && calendarMonth.includes("Saved journals &amp; intentions") && calendarMonth.includes("setReflectionViewerDate(entry.note_date)"), "month calendar opens planned dates and saved journals remain separately reachable");
expect(calendarDay.includes("PlushJournal from this day") && calendarDay.includes("Check-in from this day") && calendarDay.includes("setReflectionViewerDate(date)") && calendarDay.includes("setCheckInViewerDate(date)"), "Day Replay exposes past journal posts and check-ins independently");

expect(tasks.includes("🗑️ Delete") && tasks.includes("startEditingTask") && tasks.includes("QuickCapture"), "Tasks retains add, edit, and delete");
expect(tasks.includes("importTasksFromText") && tasks.includes("starterPack"), "Tasks retains import and starter-pack paths");
expect(app.includes('.eq("user_id", user.id).order("sort_order")') && taskPrivacy.includes("can_view_tasks"), "task loading stays user-scoped and Guardian sharing remains permission-gated");

expect(read("src/components/storybook-home.jsx").includes("onClick={onOpenMood}") && read("src/components/progress-panel.jsx").includes('["journal","My journal","journal"]') && read("src/components/care-history.jsx").includes("Write in today’s journal") && care.includes("CareHistory"), "Check-in and journal stay on Today, and Care keeps private history");
expect(care.includes("PLUSH_PATHS") && care.includes("SLEEP_TOOLS") && care.includes("soundscape"), "Care retains paths, sleep, and sound tools");

expect(progress.includes("HabitGardenCard") && progress.includes("Show insights & monthly trends"), "Progress retains habit garden and deeper insights");
expect(read("src/components/progress-gold-views.jsx").includes("My story") && read("src/components/progress-gold-views.jsx").includes("Care garden"), "Progress story and care-garden views remain available");

expect(guardian.includes("TogetherCorner") && guardian.includes("Change what they can see"), "Guardian retains Together and sharing controls");
expect(together.includes("Do It Together") && together.includes("setParticipationState") && together.includes("startTimer"), "Do It Together retains co-op participation and timers");

expect(rewards.includes("Next unlock") && rewards.includes("winsJarEntries"), "Rewards retains unlock progress and wins jar");
expect(read("src/components/private-export-panel.jsx").includes("Download my data") && settings.includes("LazyPrivateExportPanel") && settings.includes("Restore from backup") && settings.includes("Privacy & Data"), "Settings retains private export, backup, restore, and privacy tools");

expect(app.includes("PopupCloseButton") && app.includes('aria-label="Close"'), "popup escape controls remain present");
expect(app.includes("swUpdate") || app.includes("update notice") || app.includes("Update now"), "app update notice path remains present");

const failures = checks.filter(([ok]) => !ok);
for (const [ok, label] of checks) console.log(ok ? "✓" : "✗", label);
if (failures.length) {
  console.error("\nCore feature reachability audit failed:", failures.map(([, label]) => label).join("; "));
  process.exit(1);
}
console.log("\nCore feature reachability checks passed:", checks.length);
