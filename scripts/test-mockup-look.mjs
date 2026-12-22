// The cozy mockup look: the five main screens render their new pieces from real
// data and existing handlers, and the stylesheet that dresses them loads last.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { buildSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const { create, act } = require("react-test-renderer");
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
globalThis.React = React;
globalThis.window = globalThis.window || {};
window.PlushLifeSchedule = require("../assets/plush-schedule.js");
window.PlushLifeThemeCopy = { worlds: { soft: { asset: "soft" } } };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const bundle = async (entry) => {
  const out = buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "browser", target: "es2022", loader: { ".jsx": "jsx" }, logLevel: "silent" });
  return import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
};
// Loads a component with some imports swapped for small stand-ins, as the other screen tests do.
const load = (file, replacements, scope) => {
  let source = read(file);
  for (const [pattern, replacement] of replacements) source = source.replace(pattern, replacement);
  const out = buildSync({ stdin: { contents: source, resolveDir: new URL("../src/components", import.meta.url).pathname, loader: "jsx" }, bundle: true, write: false, format: "cjs", platform: "node", logLevel: "silent" });
  const context = { module: { exports: {} }, React, console, ...scope };
  vm.runInNewContext(out.outputFiles[0].text, context);
  return context.module.exports;
};
const textOf = (node) => (node.children || []).map((child) => typeof child === "string" ? child : textOf(child)).join("");

// ---------- Today ----------
const { StorybookHome } = await bundle("src/components/storybook-home.jsx");
const { CHECKIN_MOODS, moodLabel, visibleMoodChoices } = await import("../src/mood-catalog.mjs");
assert.equal(CHECKIN_MOODS.length, 12, "Preserve labels for older saved moods");
assert.deepEqual(["calm","okay","tired"].map(moodLabel), ["Calm","Okay","Tired"]);
assert.deepEqual(visibleMoodChoices(false, "overwhelmed").map(([id])=>id), ["happy","calm","okay","tired","stressed","anxious","overwhelmed"]);
assert.equal(visibleMoodChoices(true).length,12);
const steps = [
  { key: "water", label: "Drink water" },
  { key: "teeth", label: "Brush teeth", sourceTask: { reminder_time: "09:00" } },
  { key: "break", label: "Take a little break", sourceTask: { reminder_time: "12:00" } },
];
const moods = [];
let rewardsOpened = 0;
const todayProps = { userId: "mockup", rows: steps, viewDone: { water: true }, period: { date: "2026-12-12" }, toggle: () => {}, mood: "calm", onOpenMood: () => { moods.push("open"); }, onOpenRewards: () => { rewardsOpened += 1; }, goToDashboard: () => {} };
// The old fuller preference continues to open the new disclosure below Next up.
const store = new Map([["plushlife:today-simple:mockup", "false"]]);
window.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) };
const today = renderToStaticMarkup(React.createElement(StorybookHome, todayProps));
assert.ok(today.includes("pl-toybox-today-header") && !today.includes("pl-mockup-subtitle"), "Today uses one compact header without the extra slogan");
assert.ok(today.includes("Daily check-in"), "Today opens its one mood editor");
assert.ok(!today.includes("pl-mockup-mood-row"), "Today doesn't render a duplicate editor");
assert.ok(today.includes("pl-today-blocks") && today.includes('aria-label="Suggested next step"') && today.includes("pl3-row-next-label"), "Grouped Today has a primary Next up action and a highlighted list row");
assert.ok(today.includes(">1 of 3 done</span>"), "the checklist counts real completions");
assert.ok(today.includes('class="pl-mockup-row-time"'), "timed steps show their time on the right");
assert.ok(!today.includes("Comfort me"), "Care stays in its own tab, not a duplicate card");
assert.equal((today.match(/aria-label="Open My Plush"/g)||[]).length,1,"My Plush has one clear entry");
assert.ok(today.includes("Open your cozy room"), "My Plush explains where it goes");
assert.ok(!today.includes(">Day tools</summary>") && today.includes("Journal and weekly reflection in Progress"), "removes the drawer and keeps the Progress link");
assert.ok(!today.includes("Keep Today simple"), "the old duplicate view switch is gone");
store.set("plushlife:today-simple:mockup", "true");
store.set("plushlife:today-view:mockup:mode", "step");
const simple = renderToStaticMarkup(React.createElement(StorybookHome, todayProps));
assert.ok(!simple.includes('class="pl-today-steps" open=""') && simple.includes("<h2>Next up</h2>") && simple.includes(">1 of 3 done</span>"), "the simpler Today keeps the hero and count while the list is collapsed");
store.set("plushlife:today-simple:mockup", "false");
store.delete("plushlife:today-view:mockup:mode");
let todayTree;
await act(async () => { todayTree = create(React.createElement(StorybookHome, todayProps)); });
const moodButton = todayTree.root.findAll((node) => node.type === "button" && textOf(node).includes("Daily check-in"))[0];
await act(async () => { await moodButton.props.onClick(); });
assert.deepEqual(moods, ["open"], "Today opens the canonical editor without writing");
const rewardsButton = todayTree.root.findAll((node) => node.type === "button" && node.props["aria-label"] === "Open My Plush")[0];
act(() => rewardsButton.props.onClick());
assert.equal(rewardsOpened, 1, "My Plush keeps the open callback");
act(() => todayTree.unmount());
const withoutMood = renderToStaticMarkup(React.createElement(StorybookHome, { ...todayProps, onOpenMood: undefined }));
assert.ok(!withoutMood.includes("Daily check-in"), "without an editor the shortcut stays hidden");
assert.ok(read("src/app-source.jsx").includes("<MoodCheckIn"), "The canonical editor saves via the existing check-in handler");
assert.ok(read("src/components/storybook-home.jsx").includes("<ThemeScene decorative focus"), "Today keeps the original mascot");

// ---------- Plan ----------
const { PlanNavigation } = await bundle("src/components/plan-navigation.jsx");
const plan = renderToStaticMarkup(React.createElement(PlanNavigation, { view: "today", onSelect: () => {}, onEditSchedule: () => {}, selectedDate: "2026-12-12", today: "2026-12-12", onPickDate: () => {} }));
assert.ok(plan.includes("<h1>Plan</h1>"), "Plan title");
assert.ok(plan.includes("December 2026"), "Plan shows the month");
assert.equal((plan.match(/aria-label="(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+/g) || []).length, 7, "Plan shows a Monday to Sunday strip");
assert.ok(plan.includes('<span aria-hidden="true"><span class="garden-short">M</span><span class="garden-long">Mon</span></span><strong>7</strong>'), "day chips offer compact and wide labels with the date");
assert.match(plan, /aria-current="date" aria-pressed="true" aria-label="Sat 12, today"[^>]*><span aria-hidden="true"><span class="pl-week-today-word">Today<\/span><\/span><strong>12<\/strong>/, "today is selected and explicitly labeled");
const planPrevious = renderToStaticMarkup(React.createElement(PlanNavigation, { view: "today", onSelect: () => {}, selectedDate: "2026-12-11", today: "2026-12-12", onPickDate: () => {} }));
assert.match(planPrevious, /aria-pressed="true" aria-label="Fri 11, past"/, "a previous date can be selected without marking it today");
assert.match(planPrevious, /aria-current="date" aria-pressed="false" aria-label="Sat 12, today"/, "today remains distinct from the selection");
const tasksSource = read("src/components/tasks-panel.jsx");
assert.ok(tasksSource.includes('aria-expanded={addOpen}') && !tasksSource.includes('className="pl-plan-add"'), "One date-level action opens and closes the composer");
assert.ok(tasksSource.includes("<QuickCapture") && tasksSource.includes("onQuickAdd={quickAddTrackerTask}"), "adding still uses the existing quick add");
const { planTime } = await bundle("src/components/tasks-panel.jsx");
assert.equal(planTime({ reminder_time: "09:00" }), "morning");
assert.equal(planTime({ reminder_time: "12:00" }), "lunch");
assert.equal(planTime({ reminder_time: "15:30" }), "afternoon");
assert.equal(planTime({ reminder_time: "20:00" }), "evening");
assert.equal(planTime({}), "anytime");

// ---------- Care ----------
const content = { COMFORT_TOOLS: [{ id: "breathing", name: "Breathing", icon: "🌿" }], PLUSH_PATHS: [], SLEEP_TOOLS: [{ id: "sleep", title: "Wind down" }], SOUNDSCAPES: [{ id: "rain", label: "Rain" }], GENTLE_AFFIRMATIONS: ["Rest counts"], DAYS: [] };
const careScope = { window: { PlushLifeContent: content, PlushLifeSchedule: { pathOfTheWeekId: () => "path", formatTime12: (x) => x }, requestAnimationFrame: () => 0, addEventListener:()=>{}, removeEventListener:()=>{} } };
const { CarePanel } = load("src/components/care-panel.jsx", [
  [/import \{ CozySpace \}[^;]+;/, "const CozySpace=()=>null;"],
  [/import \{ CareHistory \}[^;]+;/, "const CareHistory=()=>null;"],
  [/import \{ EXTRA_PLUSH_PATHS \}[^;]+;/, "const EXTRA_PLUSH_PATHS=[];"],
  [/import \{ hasGoldFeature \}[^;]+;/, "const hasGoldFeature=()=>false;"],
  [/import \{ addCaringDay[^;]+;/, 'const addCaringDay=()=>{},localDay=()=>"2026-12-12",recordMoment=()=>{},recordPathFeedback=()=>{},pathAdaptation=()=>null,sleepMemory=()=>({}),supportMemory=()=>({});'],
  [/import \{ beginRecommendation[^;]+;/, "const beginRecommendation=()=>{},profileContext=()=>({}),recommendationFit=()=>null,recordRecommendationOutcome=()=>{},syncSessionOutcomes=()=>{};"],
], careScope);
const started = [];
let journalOpened = 0;
const sections = [];
let care;
const careProps = { open: true, user: { id: "mockup" }, careSection: "quick", setCareSection: (id) => sections.push(id), setCareMessage: () => {}, setCareSituationsExpanded: () => {}, HELP_ME_NOW_OPTIONS: [], careSessionHistory: [], pathProgress: [], period: { weekStart: "2026-12-07" }, openCareSession: (id) => started.push(id), setSleepToolOpen: () => {}, openTodayJournal: () => { journalOpened += 1; } };
act(() => { care = create(React.createElement(CarePanel, careProps)); });
const careText = JSON.stringify(care.toJSON());
for (const words of ["A little room to breathe.", "Take a 60-second Reset", "Start whenever you're ready.", "Reset", "Calming exercises", "My comforts", "Sleep", "Urgent help & crisis resources"]) assert.ok(careText.includes(words), `Care shows ${words}`);
const careButton = (label) => care.root.findAll((node) => node.type === "button" && (node.props["aria-label"] === label || textOf(node).trim() === label))[0];
act(() => careButton("Start breathing").props.onClick());
assert.deepEqual(started, ["breathing"], "Start breathing opens the existing breathing tool");
assert(!careButton("My journal"), "Journal has one home under Progress");
assert(careButton("My comforts"), "Comforts are visible without a Cozy Space chooser");
act(() => careButton("My comforts").props.onClick());
assert(careButton("Close comforts"), "Comforts opens in one step");
assert.equal(journalOpened, 0);
act(() => careButton("Sleep").props.onClick());
act(() => care.update(React.createElement(CarePanel, {...careProps,careSection:sections.at(-1)})));
assert(!careButton("Start breathing") && !careButton("My comforts"), "Sleep stays separate and keeps urgent help");
assert(careButton("Urgent help & crisis resources"));
act(() => careButton("Reset").props.onClick());
assert.deepEqual([...sections], ["sleep", "quick"], "There is one Reset page and a separate Sleep page");
act(() => care.unmount());

// ---------- Progress ----------
const { ProgressPanel } = await bundle("src/components/progress-panel.jsx");
const weekDays = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"].map((date, index) => ({ date, done: index === 2 ? 0 : index + 1, possible: 6 }));
const progressProps = { open: true, progressView: "overview", setProgressView: () => {}, weekDays, period: { date: "2026-12-12" }, user: { created_at: "2026-01-01T12:00:00" }, littleWinsTotal: 24, earnedBadges: [{ id: "first_step", badge: "🌱", name: "First Step" }, { id: "honest_checkin", badge: "♥", name: "Honest Check-In" }, { id: "regular_visitor", badge: "🧸", name: "Regular Visitor" }], onOpenPlush: () => {} };
const progress = renderToStaticMarkup(React.createElement(ProgressPanel, progressProps));
assert.ok(progress.includes("My progress"), "Progress title");
for (const label of ["Weekly reflection", "Activity history", "Preview Deep Dive, Plus", "Weekly recap &amp; mood patterns"]) assert.ok(progress.includes(label), label+" is findable on the Progress hub.");
const { ProgressPlusExample } = await bundle("src/components/progress-plus-example.jsx");
const silhouette = renderToStaticMarkup(React.createElement(ProgressPlusExample));
assert.ok(silhouette.includes('aria-hidden="true"') && silhouette.includes("Sample data") && silhouette.includes("Try a sample week"));
assert.equal(renderToStaticMarkup(React.createElement(ProgressPlusExample, {accessGranted:true})), "", "Paid access does not show nonmember sample.");
assert.equal(renderToStaticMarkup(React.createElement(ProgressPlusExample, {accessGranted:true,previewIncluded:true})), "", "A verified member does not need a Plus teaser during the free preview.");
assert.ok(!progress.includes("24 little wins") && !progress.includes("Across your saved history."), "Lifetime wins are saved for Memories, not the Progress overview");
const { WeekSummary } = await bundle("src/components/progress-week.jsx");
const weekly = renderToStaticMarkup(React.createElement(WeekSummary, {today:progressProps.period.date,weekDays}));
assert.ok(weekly.includes("<h2>This week</h2>"), "One dedicated weekly summary");
assert.ok(weekly.includes('data-kind="done" aria-current="date"'), "today is marked");
assert.ok(weekly.includes('data-kind="empty"') && weekly.includes("No completed step recorded"), "No entry is neutral and described without relying on color");
assert.ok(!progress.includes("My achievements") && progress.includes("First Step") && progress.includes("Milestones"), "recent badges appear without duplicating the full collection");
assert.ok(!progress.includes("My Plush &amp; Rewards") && !progress.includes("Memories &amp; scrapbook"), "Companion extras stay in My Plush instead of repeating on the Progress hub.");
const withCareHistory = renderToStaticMarkup(React.createElement(ProgressPanel, { ...progressProps, careHistory: {checkInHistoryStatus:"ready"} }));
assert.ok(withCareHistory.includes("<span>Care history</span>") && !withCareHistory.includes("Your saved check-ins will appear here."), "Private care history is linked directly without mounting on the overview.");
const quietProgress = renderToStaticMarkup(React.createElement(ProgressPanel, { ...progressProps, littleWinsTotal: 0, earnedBadges: [] }));
assert.ok(!quietProgress.includes('aria-label="Little wins"') && !quietProgress.includes("My achievements"), "empty lifetime and achievements panels are omitted");

// ---------- Guardian ----------
const headerScope = { window: {} };
const { GuardianSpaceHeader, GUARDIAN_HOME_ROWS } = load("src/components/guardian-space-header.jsx", [[/import[^;]+;/, "const CozyScene=()=>null,DesignIcon=()=>null;"]], headerScope);
assert.deepEqual(JSON.parse(JSON.stringify(GUARDIAN_HOME_ROWS.map(([id, title]) => [id, title]))), [["tasks","Shared to-dos"], ["rewards","Rewards"], ["checkins", "Feelings"], ["reference", "Shared notes"], ["together", "Time together"], ["agreement", "Our agreement"], ["behavior", "Behavior notes"]], "the Shared rows open existing workspace pages");
const picked = [];
let guardian;
act(() => { guardian = create(React.createElement(GuardianSpaceHeader, { area: "home", onSelect: (id) => picked.push(id), relationshipLabel: "", connected: true, onSupport: () => {}, onRewards: () => {} })); });
const guardianText = JSON.stringify(guardian.toJSON());
for (const words of ["Your Guardians", "How sharing works", "Your Guardian only sees what you turn on.", "Ask for help", "Shared activities", "Sharing settings", "What stays yours"]) assert.ok(guardianText.includes(words), `Guardian shows ${words}`);
assert(!guardianText.includes("Open conversation"), "No virtual Guardian chat");
act(() => guardian.update(React.createElement(GuardianSpaceHeader, { area: "care", onSelect: (id) => picked.push(id), relationshipLabel: "", connected: true, onSupport: () => {}, onRewards: () => picked.push("rewards") })));
const guardianCareText = JSON.stringify(guardian.toJSON());
for (const [, title, line] of GUARDIAN_HOME_ROWS) assert.ok(guardianCareText.includes(title) && guardianCareText.includes(line), `Care row ${title} explains itself`);
for (const [, title] of GUARDIAN_HOME_ROWS) act(() => guardian.root.findAll((node) => node.type === "button" && textOf(node).includes(title))[0].props.onClick());
assert.deepEqual(picked, ["tasks","rewards","checkins", "reference", "together", "agreement", "behavior"]);
act(() => guardian.unmount());
// The quote only shows a real note when an accepted Guardian link exists.
const guardianPanelScope = { window: { PlushLifeContent: { DAYS: [], COMFORT_TOOLS: [] }, PlushLifeSchedule: { dayIdForDate: () => "sat", formatTime12: (x) => x }, PlushLifeHelpers: { formatRelativeTime: () => "recently" } } };
const headerSource = read("src/components/guardian-space-header.jsx").replace(/import[^;]+;/, "const CozyScene=()=>null,DesignIcon=()=>null;").replaceAll("export ", "");
const { GuardianPanel } = load("src/components/guardian-panel.jsx", [
  [/import \{ CozySharing, SharedCozyCard \}[^;]+;/, "const CozySharing=()=>null,SharedCozyCard=CozySharing;"],
  [/import \{ CozyRewardWishlist \}[^;]+;/, "const CozyRewardWishlist=()=>null;"],
  [/import \{ ToolPanel \}[^;]+;/, 'const ToolPanel=({children})=>React.createElement("div",null,children);'],
  [/import \{ (?:GuardianInvitePrivacy, )?(?:GuardianLetter, )?GuardianSpaceHeader \}[^;]+;/, headerSource],
  [/const LazyGuardianAgreements[^;]+;/, "const LazyGuardianAgreements=()=>null;"],
  [/import \{ openPlushGuardian, useGuardianState \}[^;]+;/, "const openPlushGuardian=()=>{},useGuardianState=()=>({prefs:{automaticReminders:true}});"],
], guardianPanelScope);
const note = { id: "n1", body: "Proud of you today", created_at: "2026-12-11T10:00:00Z", caregiver_name: "Sam" };
const panelProps = (links) => {
  const props = { open: true, user: { id: "cozy" }, guardianLinksReady: true, supportViewMode: "mine", supportOwnerId: "cozy", ownedSupportLinks: links, supportNotes: [note], supportRewards: [], period: { date: "2026-12-12" } };
  for (const name of ["pendingSupportInvites", "supportPeople", "invitedSupportLinks", "supportRelationships", "guardianSupportRequests", "supportAchievements", "supportDailyEssentialKeys", "supportScheduledTodayKeys", "taskSuggestions", "GUARDIAN_ROLE_PRESETS"]) props[name] = [];
  return props;
};
const quoteOf = (links) => {
  let tree;
  act(() => { tree = create(React.createElement(GuardianPanel, panelProps(links))); });
  const blocks = tree.root.findAllByType("blockquote");
  const quote = blocks.length ? textOf(blocks[0]) : undefined;
  act(() => tree.unmount());
  return quote;
};
assert.equal(quoteOf([{ id: "l", owner_user_id: "cozy", active: true, accepted_at: "2026-12-01" }]), "Proud of you today", "an accepted Guardian's latest note is shown");
assert.equal(quoteOf([{ id: "l", owner_user_id: "cozy", active: true, accepted_at: null }]), undefined, "without an accepted link no Guardian note is shown");
assert.equal(quoteOf([]), undefined);

// ---------- Navigation and stylesheet ----------
const { MAIN_DESTINATIONS } = await import("../src/navigation.mjs");
assert.deepEqual(MAIN_DESTINATIONS.map((item) => item.label), ["Today", "Plan", "Care", "Progress", "Guardian"]);
for (const { icon } of MAIN_DESTINATIONS) assert.ok(fs.existsSync(new URL(`../assets/figma/icon-${icon}.svg`, import.meta.url)), `nav icon ${icon} ships`);
const css = read("assets/plushlife-mockup.css");
const links = [...read("index.html").matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]);
assert.deepEqual(links.slice(-2), ["./assets/plushlife-mockup.css", "./assets/toybox-core.css"], "the scoped Today and Plan layer follows the app-wide mockup");
assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, "braces balance");
assert.ok(/\.pl-app-nav-btn>span:not\(\.pl-design-icon\)\{[^}]*white-space:nowrap/.test(css), "nav labels stay on one line");
assert.ok(/\.pl-mockup-mood-row button b\{[^}]*white-space:nowrap/.test(css), "mood labels never split mid-word");
assert.ok(!/position:fixed/.test(css), "no new fixed layers");
assert.ok(!/(?<![-a-z])(?:min-)?width:\s*(?:[2-9]\d\d|\d{4,})px/.test(css), "no wide fixed widths that could scroll sideways on a 320px phone");
for (const name of [...css.matchAll(/data-plan-time="([a-z]+)"/g)].map((match) => match[1])) assert.ok(["morning", "lunch", "afternoon", "evening"].includes(name));
const worker = read("service-worker.js");
for (const icon of ["sun", "fork", "moon", "sparkle", "gift", "heart", "headphones", "bedtime", "trophy", "book", "shield", "people", "calendar", "chevron", "companion"]) {
  assert.ok(fs.existsSync(new URL(`../assets/figma/icon-${icon}.svg`, import.meta.url)), `icon-${icon}.svg exists`);
  assert.ok(worker.includes(`./assets/figma/icon-${icon}.svg`), `icon-${icon}.svg works offline`);
}
// The default look's chosen tab and Plan day chip stay readable.
const app = read("src/app-source.jsx");
const looks = app.match(/const noThemePalette = preferences\.dark_mode \? \{([\s\S]*?)\} : \{([\s\S]*?)\};/);
const colours = (block) => Object.fromEntries([...block.matchAll(/(\w+): "(#[0-9A-Fa-f]{6})"/g)].map((match) => [match[1], match[2]]));
const [dark, light] = [colours(looks[1]), colours(looks[2])];
assert.equal(light.background, "#FFF9F3", "default page is vanilla cream");
assert.equal(light.surface2, "#F3E5D4", "default secondary surface is teddy beige");
assert.equal(light.ink, "#514039", "default text is cocoa");
const rgb = (hex) => hex.match(/[a-f\d]{2}/gi).map((v) => parseInt(v, 16));
const hex = (values) => "#" + values.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a, share, b) => hex(rgb(a).map((v, i) => v * share + rgb(b)[i] * (1 - share)));
const luminance = (color) => rgb(color).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
for (const [label, palette, chip, chipInk] of [["light", light, mix(light.accent, 0.4, light.surface), light.ink], ["dark", dark, dark.accent, dark.onAccent]]) {
  const navPill = mix(palette.accent, 0.14, palette.surface);
  const navInk = mix(palette.accent, 0.78, palette.ink);
  assert.ok(contrast(navInk, navPill) >= 4.5, `${label}: chosen tab label is readable`);
  assert.ok(contrast(chipInk, chip) >= 4.5, `${label}: chosen Plan day is readable`);
  assert.ok(contrast(palette.ink, mix("#A7B99B", label === "dark" ? 0.22 : 0.28, palette.surface)) >= 4.5, `${label}: text on the sage cards is readable`);
  assert.ok(contrast(palette.ink, mix("#B8CBE0", label === "dark" ? 0.2 : 0.42, palette.surface)) >= 4.5, `${label}: text on the blue tile is readable`);
}
assert.ok(contrast("#FFFFFF", "#5F7A55") >= 4.5, "Start breathing text is readable");

console.log("Mockup look passed: Today feelings and little steps, Plan week and cards, Care breathing and section choices, Progress wins, week and achievements, Guardian companion and rows, navigation.");
