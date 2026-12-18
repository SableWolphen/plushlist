const fs = require("fs");
const path = require("path");

function read(relativePath) {
  return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\r\n/g, "\n");
}

const today = read("src/components/today-panel.jsx");
const todayCore = read("src/components/today-panel-core.jsx");
const completed = read("src/components/completed-task-flow.jsx");
const progress = read("src/components/progress-panel.jsx");
const growthMove = read("src/components/growth-next-move.jsx");
const smartNextStep = read("src/components/smart-next-step.jsx");
const taskIntelligence = read("src/task-intelligence.mjs");
const shared = read("src/components/shared.jsx");
const settings = read("src/components/organized-settings.jsx");
const companionSync = read("src/components/companion-cloud-sync.jsx");
const appSource = read("src/app-source.jsx");
const runtime = read("assets/plush-runtime.js");
const syncWww = read("scripts/sync-www.js");
const packageJson = read("package.json");
const deviceBackup = read("src/device-backup.js");
const goldAccess = read("src/plush-gold.js");
const goldPreview = read("src/components/plush-gold-preview.jsx");
const landing = read("src/components/landing.jsx");
const loginPage = read("login.html");
const shapeMyDay = read("src/components/shape-my-day.jsx");
const restDay = read("src/components/rest-day.jsx");
const focusTimer = read("src/components/focus-timer.jsx");
const quickCapture = read("src/components/quick-capture.jsx");
const onboardingArc = read("src/components/onboarding-arc.jsx");
const eveningGratitude = read("src/components/evening-gratitude.jsx");
const shareCard = read("src/components/share-card.js");
const shareWinModal = read("src/components/share-win-modal.jsx");
const tasksPanel = read("src/components/tasks-panel.jsx");

const checks = [
  [deviceBackup.includes("indexedDB") && deviceBackup.includes("DEVICE_BACKUP_TABLES") && deviceBackup.includes("cloudDataDeleted: false"), "on-device backup is additive and never deletes cloud data"],
  [deviceBackup.includes("MAX_DEVICE_SNAPSHOTS = 3") && deviceBackup.includes("verifyDeviceBackup") && deviceBackup.includes("SHA-256"), "device backup keeps verified recovery snapshots"],
  [deviceBackup.includes("AUTO_BACKUP_START_DELAY_MS = 30000") && deviceBackup.includes("BACKUP_QUERY_BATCH_SIZE = 4"), "automatic device backup stays off the critical startup window and avoids a network burst"],
  [runtime.includes("PREFETCH_DELAY_MS = 8000") && runtime.includes("PREFETCH_LIMIT = 2"), "lazy-panel prefetch waits until after startup and limits background competition"],
  [deviceBackup.includes("caregiver_links") === false && deviceBackup.includes("push_subscriptions") === false && deviceBackup.includes("supporter_payments") === false, "device backup excludes relationship, push-token and payment rows"],
  [appSource.includes("scheduleAutomaticDeviceBackup") && appSource.includes("refreshDeviceBackup") && !appSource.includes("email: user.email || null"), "app creates device backups and minimizes presence data"],
  [settings.includes("On-device backup") && settings.includes("Nothing is deleted from the cloud automatically"), "Privacy & Data explains lossless device backup behavior"],
  // The tier comparison was removed from the signed-out landing intentionally
  // (review directive): the sign-in panel now states everything is unlocked
  // with no tiers or paywalls instead of comparing Free and Gold.
  [!landing.includes("PlushLife Free") && !landing.includes("Plush Gold") && !landing.includes("FREE PREVIEW"), "signed-out landing omits the removed Free/Gold tier comparison"],
  // The dedicated login page no longer duplicates the Free/Gold tier comparison
  // (hidden comparison HTML and its tier CSS were removed intentionally).
  [!loginPage.includes("PlushLife Free") && !loginPage.includes("Plush Gold") && !loginPage.includes("tier-grid"), "dedicated login page omits the removed Free/Gold tier comparison"],
  [!loginPage.includes("FREE PREVIEW"), "login page omits the removed tier preview banner"],
  [goldAccess.includes('PLUSH_GOLD_ACCESS_MODE = "free_preview"') && goldAccess.includes("PLUSH_GOLD_BILLING_ENABLED = false"), "Plush Gold stays fully unlocked with billing disabled during preview"],
  [goldAccess.includes("advanced_growth_insights") && goldAccess.includes("smart_next_step") && goldAccess.includes("adaptive_habit_coaching") && goldAccess.includes("advanced_reminders") && goldAccess.includes("habit_experiments") && goldAccess.includes("recovery_intelligence") && goldAccess.includes("expanded_growth_history") && goldAccess.includes("multiple_focus_habits") && goldAccess.includes("advanced_planning") && goldAccess.includes("advanced_personalization") && goldAccess.includes("priority_history_protection") && goldAccess.includes("gold_reports"), "Plush Gold has one central registry for current and reserved premium capabilities"],
  [goldPreview.includes("You can explore Plus without subscribing") && goldPreview.includes("Purchases aren’t open yet"), "Plush Gold preview stays discoverable during the free preview"],
  [settings.includes("PlushLife Plus Preview") && settings.includes("<PlushGoldPreview user={user} supabaseClient={supabaseClient} />"), "Plush Gold preview is discoverable from Settings"],
  [progress.includes('hasGoldFeature("advanced_growth_insights",access)') && smartNextStep.includes('hasGoldFeature("smart_next_step")'), "advanced intelligence routes through the Gold entitlement model"],
  [completed.includes("COMPLETED_LINGER_MS = 4200"), "completed tasks stay visible long enough for an easy undo"],
  [completed.includes("Undo is available for a few seconds") && completed.includes("moved to Completed Today"), "screen-reader completion and undo announcements exist"],
  [today.includes("useCompletedTaskFlow(props.toggle, props.viewDone, props.rows || [])"), "all Today modes use shared completion flow"],
  [today.indexOf("<FirstDaysGuide") < today.indexOf("<TodayPanelCore"), "first-days guidance is promoted above the main Today flow"],
  [!today.includes("HabitRetentionTools") && !today.includes("HabitResilienceSuite"), "advanced habit tool suites stay off Today"],
  [today.includes("useSmartNextStep") && smartNextStep.includes("focusHabitId") && smartNextStep.includes("rankSmartTask") && taskIntelligence.includes("preferredPeriod") && taskIntelligence.includes("stability") && taskIntelligence.includes("completionLikelihood") && taskIntelligence.includes("lowCapacity"), "One Next Step quietly ranks Focus Habit, timing, stability and capacity"],
  [today.includes('dayType === "rest" ? null') && today.includes("smartNextStep.task || props.nextStepTask") && today.includes("smartNextStepHidden ? null"), "Next Step stays available across caring day modes while Rest Day remains quiet"],
  [read("src/components/storybook-home.jsx").includes('className="pl3-row-next-label"') && !todayCore.includes('className="pl-storybook-plush-drawer"'), "Today shows the next step in the checklist without duplicating its Plush hero"],
  [todayCore.includes('whiteSpace: "nowrap"') && todayCore.includes('textOverflow: "ellipsis"'), "compact Today summaries prevent long text from growing the page"],
  [todayCore.includes("nextStepReason") && todayCore.includes("No catching up. We're only looking at today."), "Today explains smart next-step choices and keeps comeback language guilt-free"],
  [todayCore.includes("Resume normally") && todayCore.includes("Essentials only") && todayCore.includes("Lighter routine"), "returning users get clear restart choices"],
  [!today.includes('import("./baby-today.jsx")'), "Nursery does not ship a separate Today implementation"],
  [progress.includes("<GrowthNextMove />") && growthMove.includes("PLUSH COACH") && growthMove.includes("observed days"), "PlushGrowth puts one evidence-backed adjustment before deeper analytics"],
  [progress.includes("Why PlushLife thinks this:"), "habit insights explain their evidence"],
  [read("src/components/progress-panel-existing.jsx").includes("insightsOpen && <React.Suspense fallback={<InsightToolsFallback />}><LazyWhatWorksForMe"), "deep PlushGrowth tools wait until Habit Insights is opened"],
  [settings.includes("REMINDER LOAD") && settings.includes("This suggestion comes from your own recent check-in timing."), "reminders include quiet load guidance and evidence for timing suggestions"],
  [settings.includes("Reduce visual decisions, ambient theme effects, and extra decoration."), "Simple Layout explains its ambient-theme impact inline"],
  [companionSync.includes("FALLBACK_SYNC_MS = 120000") && companionSync.includes("plushlife:habit-coach-updated") && !companionSync.includes("12000)"), "companion sync is event-driven instead of frequent polling"],
  [appSource.includes("WARM_START_CACHE_VERSION = 1") && appSource.includes("warm-cache-hydrated") && appSource.includes("tracker-sync-ready"), "signed-in warm starts hydrate locally before server refresh"],
  [appSource.includes("React.useMemo(() => new Map") && appSource.includes("requiredKeysCache = new Map"), "history maps and repeated schedule lookups avoid redundant render work"],
  [runtime.includes("first-user-interaction") && runtime.includes("boot-shell-ready") && runtime.includes("first-app-render"), "local diagnostics separate boot, app render and first interaction"],
  [syncWww.includes("plush-boot-shell") && syncWww.includes("Critical app entry:"), "production build provides an instant boot shell and reports critical bundle size"],
  [packageJson.includes("check-bundle-budget.js"), "production sync enforces the permanent bundle budget"],
  [shared.includes("previousActive") && shared.includes("firstFocusable"), "dialogs restore and manage keyboard focus"],
  [shared.includes("minHeight: 44"), "shared dialog action meets minimum touch target"],
  [settings.includes("Reduce visual decisions, ambient theme effects, and extra decoration."), "Simple Layout/theme interaction is explained"],
  // Compassionate proactive triage + rest as a feature (2026-09-28 pass)
  [today.includes("<ShapeMyDay") && today.includes("<RestDayCard") && appSource.includes("<FocusTimer") && today.includes("<OnboardingArc") && today.includes("<EveningGratitude"), "Home retains proactive care and the shared timer is available across screens"],
  [shapeMyDay.includes("essential_on_low_capacity") && shapeMyDay.includes("estimated_minutes") && shapeMyDay.includes("plushlife:shape-my-day:v1"), "Shape-my-day builds its plan from low-capacity metadata and remembers dismissal per date"],
  [shapeMyDay.includes("plushlife:start-focus-timer") && focusTimer.includes("plushlife:start-focus-timer"), "the gentle timer opens from Shape-my-day via a decoupled event"],
  [shapeMyDay.includes("Nothing is erased"), "Shape-my-day promises it never rewrites the task list"],
  [restDay.includes("GENTLE_AFFIRMATIONS") && restDay.includes("COMFORT_TOOLS") && restDay.includes("careDaysTotal"), "rest day pairs an affirmation with comfort tools and the care-day count"],
  [focusTimer.includes("AudioContext") && focusTimer.includes("Stopping early is always okay"), "gentle timer chimes softly and never scolds for stopping"],
  [tasksPanel.includes("<QuickCapture") && quickCapture.includes("someday") && appSource.includes("quickAddTrackerTask"), "quick capture sits atop Add & organize with Today/Tomorrow/Someday routing"],
  [appSource.includes('paused_until: someday ? "2099-12-31"') , "Someday quick-adds park as paused-indefinite tasks (resumable, no schema change)"],
  [onboardingArc.includes("plushlife:onboarding-arc:v1") && onboardingArc.includes("WHEN YOU FEEL READY"), "the 7-day onboarding arc tracks one dismissible nudge per day locally"],
  [eveningGratitude.includes("plushlife:gratitude") && appSource.includes('addEventListener("plushlife:gratitude"') && appSource.includes("One good thing:"), "evening gratitude flows into today's private note via the existing upsert"],
  // Share-a-win growth loop: real shareable cards, no screenshot instructions
  [shareCard.includes("drawWinCard") && shareCard.includes("drawWeeklyCard") && shareCard.includes("sharePngFile") && shareCard.includes("PLUSH_APP_URL"), "share-card lib renders win + weekly cards and shares via Web Share API with fallbacks"],
  [eveningGratitude.includes("ShareWinModalLazy") && eveningGratitude.includes("React.lazy") && eveningGratitude.includes("Share your win") && shareWinModal.includes("outside your private journal"), "evening gratitude offers an explicit, privacy-noted share action after saving (lazy-loaded)"],
  [appSource.includes("shareWeeklyCard") && appSource.includes("drawWeeklyCard") && !appSource.includes("Take a screenshot to share"), "weekly share card shares a real image instead of asking for a screenshot"],
];

const failures = checks.filter(([ok]) => !ok).map(([, label]) => label);
if (failures.length) {
  console.error("Product quality regression checks failed:\n- " + failures.join("\n- "));
  process.exit(1);
}

console.log(`Product quality checks passed (${checks.length}).`);
