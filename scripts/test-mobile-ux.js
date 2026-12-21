const fs = require("fs");
const path = require("path");

function read(relativePath) {
  return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\r\n/g, "\n");
}

const index = read("index.html");
const app = read("src/app-source.jsx");
const kickoff = read("src/components/weekly-kickoff.jsx");
const ui = read("assets/plushlife-ui.css");
const finalMobile = read("assets/final-mobile-ui.css");
const shared = read("src/components/shared.jsx");
const scheduleEditor = read("src/components/schedule-editor-panel.jsx");
const guardianPanel = read("src/components/guardian-panel.jsx");
const today = read("src/components/today-panel-core.jsx");
const care = read("src/components/care-panel.jsx");
const careExisting = read("src/components/care-panel-existing.jsx");
const progress = read("src/components/progress-panel-existing.jsx");
const growthMoments = read("src/components/growth-moments.jsx");
const careSources = `${care}\n${careExisting}`;
const tasks = read("src/components/tasks-panel.jsx");
const settings = read("src/components/organized-settings.jsx");
const taskPrivacy = read("supabase/migrations/20261002001500_tighten_task_privacy.sql");

const checks = [
  [app.includes("plushlife:schedule-draft:") && app.includes("Recovered unsaved changes") && app.includes("removeScheduleDraftBackup(dayId)"), "Schedule drafts recover per account and day and clear on confirmed save"],
  [app.includes("Unsaved changes · tap Save day") && app.includes("Draft backup unavailable"), "Schedule editor reports unsaved changes and backup failures"],
  [guardianPanel.includes("Locked & pending rewards") && guardianPanel.includes("supportRewards.filter(rewardReady)") && guardianPanel.includes("Use reward 🎁"), "Guardian wallet keeps usable rewards visible and locked gifts behind disclosure"],
  [scheduleEditor.indexOf('className="schedule-status"') < scheduleEditor.indexOf('className="schedule-save"'), "Schedule save status is displayed before save controls"],
  [app.includes("scheduleDraftDirtyRef.current = true") && app.includes("previous.source === source") && app.includes("scheduleDraftDirtyRef.current || previous.source === source"), "Schedule editor hydrates late server data without overwriting unsaved Cozy edits"],
  [app.includes('setScheduleMessage(`${data.label} schedule saved ✨`)') && !app.includes('setScheduleMessage("Schedule saved ✨");'), "Schedule save confirmation reflects the verified write"],
  [shared.includes('zIndex: 4000') && shared.includes('plushlife-confirm-title'), "Schedule-copy confirmation appears above editor"],
  [app.includes('wake: "", morning: "", work: "", workout: "", home: ""'), "Copied custom schedule clears conflicting old-format day fields"],
  [app.includes('const copyScheduleToDays = async') && app.includes('copyScheduleToDays(DAYS.map((day) => day.id), true)') && app.includes('.upsert(rowsToCopy') && app.includes('.select("day_id, entries")'), "Copy to all seven days saves the source day and verifies every copied day"],
  [app.includes('sourceDayId, ...selectedIds') && app.includes('setCopyToDayIds([])') && app.includes('if (!entries.length)'), "Schedule copying preserves source day, clears selection, and blocks empty copy"],
  [scheduleEditor.includes('Copy to all 7 days') && scheduleEditor.includes('onClick={copyScheduleToSelectedDays}'), "Schedule editor makes both selected-day and all-day copy actions discoverable"],
  [guardianPanel.includes('🎁 My rewards') && guardianPanel.includes('Use reward 🎁'), "Human Guardian rewards have a clearly labeled Use reward action"],
  [app.includes('<PlanNavigation view=') && read('src/components/plan-navigation.jsx').includes('onClick={onEditSchedule}'), "Plan keeps task and schedule editing together"],
  [app.includes('onOpenSchedule={() => openWeeklySchedule()}'), "Task page can open the existing schedule editor directly"],
  [tasks.includes('className="pl-task-edit-direct"') && tasks.includes('onClick={() => startEditingTask(row.sourceTask)}'), "Every displayed task has a directly accessible Edit button"],
  [tasks.includes('setShowAllToday(value => !value)') && tasks.includes('setShowDoneToday(value => !value)'), "Completed or hidden daily tasks are discoverable for editing"],
  [finalMobile.includes('#main-content .pl-edit-shortcuts') && finalMobile.includes('#main-content .pl-task-row-actions'), "Mobile editing controls have dedicated responsive styles"],
  [care.includes('hideNavigation={true}') && !care.includes(':first-child{display:none'), "Care omits duplicate navigation without hiding the first tool panel"],
  [careExisting.includes('className="pl-care-library-panel"') && care.includes('.plushcare-library .pl-care-library-panel'), "Care library styling targets its actual panels"],
  [!app.includes('.pl-unified-page-content section,') && !app.includes('.pl-unified-page-content details{'), "ambient themes do not paint structural grids and disclosures as white sheets"],

  [index.includes("viewport-fit=cover"), "viewport respects Android/iOS safe areas"],
  [index.includes("@media (pointer: coarse)") && index.includes("min-height: 44px"), "coarse-pointer controls meet the 44px touch target"],
  [shared.includes("overflow-x: clip") && shared.includes("max-width: 100%"), "shared UI prevents accidental horizontal page overflow"],
  [shared.includes("font-size: 16px !important") && shared.includes("max-width: 380px"), "small-screen form fields avoid browser zoom and cramped text"],
  [shared.includes("PanelErrorBoundary") && shared.includes("Your saved data was not changed"), "tool panels recover locally instead of taking down the whole app"],
  [read("src/components/storybook-home.jsx").includes('className="pl3-row-next-label"') && !today.includes('className="pl-storybook-plush-drawer"'), "Today keeps primary summary cards compact"],
  [today.includes('className="pl-reference-home-overview"') && today.includes("pl-reference-progress") && today.includes("pl-reference-quick-grid"), "Home follows the reference hierarchy with progress, journal, and four quick actions"],
  [today.includes("pl-reference-next") && today.includes("nextRows") && !read("src/components/storybook-home.jsx").includes(">Day tools</summary>") && !today.includes("homeDisplayGroups(homeLayout).map"), "Home has one Next up region without a Day tools drawer"],
  [app.includes('id="plushlife-checkin-trigger"') && app.includes('style={{ display: "none" }}') && read("src/components/storybook-home.jsx").includes("onClick={onOpenMood}") && read("src/components/daily-reflection-flow.jsx").includes("data-plushlife-day-type") && !app.includes("pl-home-day-mode-note"), "Home removes the duplicate check-in banner while keeping check-in and non-Full-day controls reachable"],
  [finalMobile.includes("UX walkthrough hardening · 2026-10-04") && finalMobile.includes(".pl-reference-next-row") && finalMobile.includes("padding-bottom:calc(148px + var(--pl-safe-bottom,0px))"), "whole-app UX audit hardens Next up, safe areas, and fixed-nav clearance"],
  [finalMobile.includes("Android Home viewport-fit regression · 2026-10-05") && finalMobile.includes("grid-template-columns:24px minmax(0,1fr) 58px!important") && finalMobile.includes("width:min(390px,calc(100% - 20px))!important") && finalMobile.includes(".pl-home-extras:not([open])>div"), "Android Home stays inside the viewport, clears the fixed nav, and collapses More for today cleanly"],
  [read("src/components/storybook-home.jsx").includes("onClick={onOpenMood}") && care.includes('aria-label="Care sections"') && care.includes('aria-label="One-minute Reset"') && care.includes('onClick={props.openTodayJournal}') && care.includes(">Start breathing</button>"), "Care exposes check-in and journal shortcuts with direct calming care choices"],
  [finalMobile.includes("PlushLife reference source-of-truth redesign") && finalMobile.includes(".pl-reference-home-overview") && finalMobile.includes(".pl-reference-care-launchers") && finalMobile.includes(".pl-guardian-content"), "final mobile CSS contains the source-of-truth redesign layer"],
  [today.includes('textOverflow: "ellipsis"') && today.includes('whiteSpace: "nowrap"'), "long Today labels are constrained instead of widening the page"],
  [careSources.includes('gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))"') && careSources.includes('gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))"'), "Care tools reflow to available phone width"],
  [tasks.includes('minWidth: 0') && tasks.includes('width: "100%"') && tasks.includes('flexWrap: "wrap"'), "task editing fields and schedule controls can shrink/wrap on narrow phones"],
  [tasks.includes("showAllToday") && tasks.includes("Tasks for the day") && tasks.includes("See the rest"), "Tasks defaults to a calm day view with the rest available on demand"],
  [tasks.includes("More options for") && tasks.includes("🗑️ Delete") && tasks.includes("setPendingTaskDelete"), "visible task rows expose a direct delete action with confirmation"],
  [tasks.includes('row.label || "Untitled task"') && read("src/components/week-panel-purpose.jsx").includes('task.task || "Untitled task"'), "Tasks and Day Replay never render mysterious blank task rows"],
  [taskPrivacy.includes("can_view_tasks") && taskPrivacy.includes("accepted_at is not null") && taskPrivacy.includes("auth.uid()) = user_id"), "task RLS keeps lists private except explicitly permitted Guardian sharing"],
  [app.includes("padding-bottom:calc(104px + var(--pl-safe-bottom,0px))") && app.includes('bottom: "calc(68px + var(--pl-safe-bottom,0px))"'), "content and transient notices stay above the fixed bottom navigation"],
  [app.includes("/* compact-phone-shell */") && app.includes("padding-bottom:calc(104px + var(--pl-safe-bottom,0px))"), "main mobile shell keeps fixed navigation from covering content"],
  [app.includes(".pl-app-bottom-nav") && app.includes("min-height:50px") && app.includes(".pl-app-nav-add{width:38px"), "bottom navigation stays compact instead of becoming oversized"],
  [today.includes("grid-template-columns:78px minmax(0,1fr)!important") && today.includes(".pl-home-hero>.pl-mascot-pat{") && today.includes("position:relative!important") && today.includes(".pl-home-hero>.pl-companion-copy{"), "Home hero uses structural lanes so mascot and greeting cannot overlap"],
  [today.includes(".pl-muted-note{display:none}") && today.includes('[data-plushlife-compact-card="next-step"]{padding:8px 9px 9px!important}'), "Home hides clipped helper copy and keeps the next-step card dense on phones"],
  [careExisting.includes('gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))"'), "Quick Care tiles remain responsive on narrow phones"],
  [!careExisting.includes("linear-gradient(160deg,#1B2245,#2E3A6B 55%,#1B2245)") && careExisting.includes('background: "var(--pl-theme-surface)"'), "PlushSleep keeps the soft non-clinical Care styling"],
  [app.includes(".pl-ambient-theme-layer") && app.includes("--pl-theme-accent") && !app.includes("inset 0 0 0 8px"), "themes remain visible without restoring the heavy app frame"],
  [care.includes(".pl-care-title{margin-top:2px;font-size:15.5px") && care.includes(".pl-care-feeling{min-height:46px"), "Care cards stay compact on phones"],
  [care.includes(".plushcare-library .pl-care-tool{min-height:50px!important") && care.includes(".pl-care-shell{display:grid;gap:6px") && care.includes(".pl-care-spaces{padding:4px 0 0;border-radius:0;border:0;background:transparent;box-shadow:none}"), "Care library avoids oversized tiles and gaps"],
  [read("src/components/progress-panel-existing.jsx").includes(".pl-growth-heading{margin-top:2px;font-size:16px"), "Progress stays compact instead of dashboard-sized"],
  [read("src/components/week-panel.jsx").includes(".pl-calendar-cozy{display:grid;gap:8px;padding-bottom:calc(116px + var(--pl-safe-bottom,0px))}") && read("src/components/week-panel.jsx").includes("border-radius:15px!important") && read("src/components/week-panel.jsx").includes("box-shadow:none!important") && read("src/components/week-panel.jsx").includes(".pl-day-task-row") && read("src/components/week-panel.jsx").includes(".pl-calendar-marker") && !read("src/components/week-panel.jsx").includes(".pl-calendar-cozy section label{") && !finalMobile.includes(".pl-calendar-cozy>div") && !ui.includes(".pl-calendar-cozy>div"), "Calendar keeps compact cards, visible Day task labels, stable plan markers, and no nested wrapper cards"],
  [app.includes("personalScheduleForDate(period.date") && app.includes("personalSchedule={todayPersonalSchedule}"), "Home preview uses today's actual date, not the selected Calendar date"],
  [read("src/components/personal-schedule-display.jsx").includes("if (!next) return null;"), "Home hides the schedule line when no timed item remains"],
  [read("src/components/week-panel-purpose.jsx").includes("<PersonalScheduleDay") && read("src/components/personal-schedule-display.jsx").includes("entries.map"), "Calendar Day retains the complete personal schedule"],
  [today.includes('onClick={() => goToDashboard?.("week")}') && app.includes('onOpenSchedule={() => goToDashboard("week")}'), "date controls open the Calendar"],
  [today.includes('onClick={() => setSettingsOpen?.(true)}') && app.includes('className="pl-mobile-settings-link"') && app.includes('onClick={() => setSettingsOpen(true)}><DesignIcon name="gear"'), "gear controls open Settings"],
  [app.includes('onOpenPlush={() => setCollectionOpen(true)}') && app.includes('<RewardsPanel inline={collectionOpen} open={collectionOpen}') && read("src/components/progress-panel-core.jsx").includes("My Plush & Rewards"), "Progress Plush button opens the existing Rewards collection"],
  [progress.includes('className="pl-growth-weekbar pl-growth-week-summary"') && progress.includes('role="progressbar"') && progress.includes("props.weeklyOverallPct"), "Progress shows the current weekly progress bar"],
  [today.includes('aria-label="Tasks today"') && today.includes("function TasksToday") && today.includes('babyMode ? "Little Jobs" : dinoTheme ? "Dino Missions" : "Today’s tasks"'), "Home includes a dedicated themed Today tasks section"],
  [today.includes("function isHabitRow") && today.includes("!isHabitRow(row)") && today.includes("rows.filter(isHabitRow)"), "Home separates regular tasks from habits instead of mixing them"],
  [app.includes(".pl-unified-page-hero{position:relative;overflow:visible") && app.includes("min-height:0;border-radius:0;background:transparent;border:0;box-shadow:none"), "non-Home page headers stay compact and do not become giant title cards"],
  [progress.includes('className="pl-growth-highlight-row"') && !progress.includes('✨ THIS WEEK’S LITTLE WINS</div>\n        <div className="pl-growth-heading">PlushGrowth'), "Progress avoids duplicating the page title in another card"],
  [growthMoments.includes("inline && !showKeepsake && !moments.length") && growthMoments.includes("<summary>") && !growthMoments.includes("borderRadius: 15, background: \"linear-gradient(145deg,#FFF9FD,#F7FCFA)\""), "empty PlushMoments guidance does not consume a full card"],
  [!care.includes("MamasCorner") && care.includes('aria-label="Care history"'), "Care removes the private corner and keeps history directly reachable"],
  [settings.includes('placeholder="Search settings"') && settings.includes("Privacy & Data") && settings.includes("Experience") && settings.includes("Notifications & Reminders"), "Settings keeps high-complexity options organized and discoverable"],
  [care.includes('section === "quick" && cozyOpen') && care.includes('mode="comforts"') && care.includes('>My comforts</button>'), "Care opens comfort tools directly without mounting them by default"],
  [read("src/components/progress-panel-core.jsx").includes('display: progressDetailsOpen ? undefined : "none"') && read("src/components/progress-panel-core.jsx").includes("Show insights & monthly trends"), "Progress keeps charts and deeper insights behind one reveal"],
  [settings.includes("homeGroups") && settings.includes("pl-settings-related") && settings.includes('parent ? "Back to " + parent : "Back to settings"') && settings.includes('settingsRoutes("Appearance options"'), "Settings keeps one clear way back to the categories"],
  [read("src/components/guardian-panel.jsx").includes("shared with you</summary>") && read("src/components/guardian-panel.jsx").includes('aria-label="Ways to help"'), "Guardian keeps private detail optional and support actions directly reachable"],
  [app.includes("function PopupCloseButton") && app.includes('label="Close delete task"') && fs.readFileSync("src/components/task-edit-sheet.jsx","utf8").includes('aria-label="Close task editor"') && app.includes("<WeeklyKickoff ") && kickoff.includes('aria-label="Close weekly check-in"') && kickoff.includes("onClick={close}") && kickoff.includes("el.showModal()"), "app popups expose visible close buttons"],
  [(app.match(/MAIN_DESTINATIONS.map/g)||[]).length === 2 && read('src/navigation.mjs').includes('label: "Plan"'), "Desktop and bottom navigation share the same destinations"],
  [ui.includes("Shared navigation layout lock") && ui.includes("grid-template-columns:repeat(5,minmax(0,1fr))") && ui.includes(".pl-header-add-button"), "every theme shares the same five-destination bottom navigation geometry"],
  [read("src/components/guardian-panel.jsx").includes("pl-guardian-action-switcher") && read("src/components/guardian-panel.jsx").includes("supportAction"), "Guardian support tools switch in place instead of stacking every form"],
  [guardianPanel.indexOf('aria-label="Guardian views"') < guardianPanel.indexOf("LazyGuardianAgreements embedded"), "Guardian role switching stays above relationship data"],
  [finalMobile.includes("padding-bottom:148px!important") && finalMobile.includes("grid-template-columns:repeat(5,minmax(0,1fr))!important"), "final mobile layer reserves bottom-nav clearance and keeps five equal nav lanes"],
  [finalMobile.includes("#main-content .pl-inline-tool{") && finalMobile.includes("padding-bottom:148px!important"), "inline Tasks and Plush pages also clear the fixed bottom navigation"],
  [finalMobile.includes(".pl-home-hero>.pl-mascot-pat{") && finalMobile.includes("position:relative!important") && finalMobile.includes(".pl-home-hero>.pl-companion-copy{"), "final mobile override cannot reintroduce absolute Home mascot/text overlap"],
  [finalMobile.includes(".classic-sync-strip") && finalMobile.includes(".plushlife-app-header") && finalMobile.includes("display:none!important"), "final mobile override keeps duplicate global chrome suppressed"],
  [app.includes('!compactAppShell && dashboard !== "today" && dashboard !== "guardian"'), "mobile structurally omits duplicate global headers"],
  [app.includes("pl-header-mascot-button") && app.includes("headerMascotDancing") && app.includes("<PlushMascot theme={activeWorld} outfit={selectedOutfit}"), "desktop header keeps the real PlushMascot and tap-to-dance behavior"],
  [read("src/components/theme-world.jsx").includes('const mascotWorld = "soft"') && read("src/components/theme-world.jsx").includes("Themes can change the world around it"), "every theme keeps the original PlushLife mascot art"],
  [app.includes("dailyCheckInLoaded") && app.includes("setCheckInPopupOpen(true)") && app.includes("plushlife:daily-journal-prompt"), "daily check-in and evening journal prompts can surface automatically"],
  [app.includes("weeklyIntentionsLoaded") && app.includes("setWeeklyKickoffNote(entries.find") && app.includes("setWeeklyKickoffOpen(true)"), "weekly intention kickoff remains reachable and loads the previous week"],
  [read("src/components/shared.jsx").includes('aria-label="Close"') && read("src/components/focus-timer.jsx").includes('aria-label="Close timer"') && read("src/components/share-win-modal.jsx").includes('aria-label="Close share popup"') && read("src/components/gentle-onboarding.jsx").includes('aria-label="Close welcome"'), "shared modal components expose close buttons"],
  [read("src/components/rewards-panel.jsx").includes("React.useState(4)") && read("src/components/rewards-panel.jsx").includes(".slice(0, 4)"), "Rewards previews a smaller collection instead of a wall of items"],
];

const screenFit = read("assets/mobile-screen-fit.css");
checks.push(
  [index.includes('href="./assets/mobile-screen-fit.css"'), "Responsive fit styles load in the app shell"],
  [screenFit.includes("@media (max-width: 390px)") && screenFit.includes(".pl3-next-actions"), "Small-screen Today actions stack instead of clipping"],
  [screenFit.includes(".pl3-week-bars") && screenFit.includes(".pl3-week-summary"), "Progress summary adapts to narrow screens"],
  [screenFit.includes(".pl-guardian-content") && screenFit.includes("focus-visible"), "Guardian content and keyboard focus remain usable"],
  [screenFit.includes("prefers-reduced-motion"), "Reduced-motion preference is respected"]
);

const storybookSource = read("src/components/storybook-home.jsx");
checks.push(
  [storybookSource.includes("Single step") && storybookSource.includes("List + Next up") && storybookSource.includes("aria-pressed={defaultViewMode===mode}"), "Today offers a reversible default view"],
  [read("src/today-view.mjs").includes("encodeURIComponent(owner)") && storybookSource.includes("window.localStorage.setItem(key,mode)"), "Today view preference is saved per account"],
  [storybookSource.includes('!quietDay&&!focusOnly&&<div'), "Rest days remain free of task disclosure"],
  [read("assets/toybox-core.css").includes(".pl-today-view-switch div button"), "Today view controls inherit the option sheet’s phone-sized minimum targets"]
);

checks.push(
  [read("src/components/storybook-home.jsx").includes("dataset.plushGentle = simpleToday"), "Gentle preference affects presentation across tabs"],
  [read("assets/mobile-screen-fit.css").includes(':root[data-plush-gentle="true"]'), "Gentle presentation styling is available"],
  [read("src/components/gentle-onboarding.jsx").includes("You can explore everything else later"), "Onboarding reassures users about optional features"]
);
const failures = checks.filter(([ok]) => !ok).map(([, label]) => label);
if (failures.length) {
  console.error("Mobile UX regression checks failed:\n- " + failures.join("\n- "));
  process.exit(1);
}

console.log(`Mobile UX checks passed (${checks.length}).`);
