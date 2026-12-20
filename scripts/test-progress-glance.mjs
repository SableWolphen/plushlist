// Progress › Overview "At a glance": rings, mood calendar, routine cards and care squares.
import assert from "node:assert/strict";
import fs from "node:fs";
import { build } from "esbuild";
import {
  buildHistory, progressCheckInLabel, isProgressCheckIn, monthGrid, glanceRings, routineCards, careSquares, dayStory,
  routineIcon, routineHue, moodTone, shiftMonth, monthLabel, periodCare, ROUTINE_HUES,
} from "../src/progress-glance-model.mjs";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const rewards = [
  { count: 1, badge: "🌱", label: "First sprout" },
  { count: 3, badge: "✨", label: "Three caring check-ins" },
  { count: 7, badge: "🏅", label: "Seven caring check-ins" },
];

// Today is Friday 2026-12-11.
const today = "2026-12-11";
const history = [
  { progress_date: "2026-12-07", completed_keys: ["water", "walk"] },
  { progress_date: "2026-12-08", completed_keys: ["water"] },
  { progress_date: "2026-12-10", completed_keys: [] },
  { progress_date: "2026-11-30", completed_keys: ["water"] },
  { progress_date: "bad-date", completed_keys: ["water"] },
];
const checkIns = [
  { check_date: "2026-12-09", mood: "Calm" },
  { check_date: "2026-12-08", mood: "happy" },
  { check_date: "2026-12-05", mood: "not-a-mood" },
];
const consentFixtures=buildHistory({today,joinedAt:"2026-12-01",checkIns:[
  {check_date:"2026-11-30",mood:"happy"},{check_date:"2026-12-08",mood:null,energy:"",capacity:null,day_type:"full"},
  {check_date:"2026-12-09",energy:"steady",capacity:"very_low"},
]});
assert.equal(monthGrid(consentFixtures,"2026-11").cells.at(-1).kind,"before");
assert.equal(monthGrid(consentFixtures,"2026-12").cells.find(cell=>cell.date==="2026-12-08").kind,"empty");
assert.equal(monthGrid(consentFixtures,"2026-12").cells.find(cell=>cell.date==="2026-12-09").kind,"check");
assert.equal(progressCheckInLabel({energy:"steady",capacity:"very_low"}),"Energy: Steady · Capacity: Very low");
assert.equal(isProgressCheckIn({mood:"constructor",energy:"",capacity:null}),true, "nonempty legacy check-ins remain visible");
assert.equal(moodTone("constructor"),null, "inherited object keys are not recognized as mood labels");
assert.equal(progressCheckInLabel({mood:"constructor"}),"Mood check-in", "legacy raw values are not displayed");
const lookups = buildHistory({ history, checkIns, restDates: ["2026-12-10"], today, todayDoneKeys: ["water"] });
assert.equal(lookups.doneByDate.get(today).size, 1, "today's ticks count before they are saved");
assert.ok(!lookups.doneByDate.has("2026-12-10"), "empty days are not counted as done");
assert.ok(!lookups.doneByDate.has("bad-date"));
assert.equal(lookups.moodByDate.get("2026-12-09"), "calm", "moods are read case-insensitively");
assert.ok(!lookups.moodByDate.has("2026-12-05"), "unknown moods are ignored");
const withoutToday = buildHistory({ history: [{ progress_date: today, completed_keys: ["walk"] }], today });
assert.ok(withoutToday.doneByDate.get(today).has("walk"), "saved history for today stays when no live ticks are passed");

// Month calendar
const grid = monthGrid(lookups, "2026-12");
assert.equal(grid.label, "December 2026");
assert.equal(grid.cells.filter((cell) => cell.blank).length, 1, "December 2026 starts on a Tuesday, so one blank before it");
assert.equal(grid.cells.filter((cell) => !cell.blank).length, 31);
const cell = (date) => grid.cells.find((item) => item.date === date);
assert.equal(cell("2026-12-07").kind, "done");
assert.equal(cell("2026-12-08").kind, "mood", "a mood shows its face even on a busy day");
assert.equal(cell("2026-12-08").done, 1);
assert.equal(cell("2026-12-10").kind, "rest");
assert.equal(cell("2026-12-04").kind, "empty");
assert.equal(cell("2026-12-12").kind, "ahead");
assert.ok(cell(today).isToday);
assert.equal(shiftMonth("2026-12", 1), "2027-01");
assert.equal(shiftMonth("2026-01", -1), "2025-12");
assert.equal(monthLabel("2027-01"), "January 2027");

// Rings count days of care, never days missed.
const rings = glanceRings(lookups, "2026-12-01");
assert.deepEqual(rings.map((ring) => ring.id), ["week", "month", "year"]);
const week = rings.find((ring) => ring.id === "week");
assert.equal(week.count, 4, "Mon, Tue, Wed check-in and today");
assert.equal(week.possible, 5, "Monday to Friday so far");
const year = rings.find((ring) => ring.id === "year");
assert.equal(year.possible, 11, "days before joining are not counted");
assert.equal(year.count, 5, "November 30 was before joining");
assert.deepEqual(glanceRings(buildHistory({ today: "" })), []);
assert.deepEqual(periodCare(lookups,"2026-12-01","2026-12-31"),{ count:5, possible:11 }, "check-in + check-off deduplicate, rest and future do not count");
assert.equal(periodCare(lookups,"2026-12-12","2026-12-31").count,0);
assert.equal(periodCare(lookups,"2026-11-01","2026-11-30").count,1);

// Routine cards
const tasks = [
  { task_key: "water", task: "Drink water", sort_order: 2 },
  { task_key: "walk", task: "Morning walk", sort_order: 1 },
  { task_key: "water", task: "Drink water (Tuesday copy)", sort_order: 5 },
  { task_key: "old", task: "Old task", archived_at: "2026-11-01" },
  { task_key: "extra", task: "Bonus stretch", is_bonus: true },
  { task_key: "read", task: "Read a page", sort_order: 3 },
];
const cards = routineCards(lookups, tasks, rewards, 6);
assert.deepEqual(cards.map((card) => card.key), ["water", "walk", "read"], "most-cared-for first, archived and bonus left out, no duplicates");
const water = cards[0];
assert.equal(water.icon, "💧");
assert.equal(water.week.length, 7);
assert.equal(water.week[6].date, today);
assert.ok(water.week[6].isToday && water.week[6].done);
assert.equal(water.weekCount, 3);
assert.equal(water.total, 4);
assert.equal(water.thisMonth, 3);
assert.equal(water.earned.badge, "✨");
assert.equal(water.next.badge, "🏅");
assert.equal(water.nextPct, Math.round((4 / 7) * 100));
assert.equal(cards[2].total, 0);
assert.equal(cards[2].earned, null);
assert.equal(cards[2].next.count, 1, "a brand new routine works toward its first sprout");
assert.equal(routineCards(lookups, tasks, rewards, 1).length, 1, "the limit keeps the list short");
assert.ok(cards.every((card) => card.week.every((day) => typeof day.done === "boolean")), "days are done or not, never marked missed");
assert.equal(routineCards(lookups, [{ task_key: "x", task: "" }], rewards)[0].name, "Little routine");

assert.equal(routineIcon("Take my meds"), "💊");
assert.equal(routineIcon("Something new"), "✨");
assert.ok(ROUTINE_HUES.includes(routineHue("water")));
assert.equal(routineHue("water"), routineHue("water"), "a routine keeps its color");
assert.equal(moodTone("SAD").face, "😢");
assert.equal(moodTone("unknown"), null);

// Care squares
const squares = careSquares(lookups, 18);
assert.equal(squares.columns.length, 18);
assert.ok(squares.columns.every((column) => column.length === 7));
const flat = squares.columns.flat();
assert.equal(flat.find((item) => item.date === "2026-12-07").level, 4, "the busiest day is darkest");
assert.ok(flat.find((item) => item.date === "2026-12-13").future);
assert.ok(flat.find((item) => item.date === "2026-12-10").rest);
assert.equal(flat.find((item) => item.date === "2026-12-04").level, 0);

// Tapped day story stays kind
assert.match(dayStory(lookups, tasks, "2026-12-07").summary, /You did 2 little things/);
assert.deepEqual(dayStory(lookups, tasks, "2026-12-07").doneNames.sort(), ["Drink water", "Morning walk"]);
assert.match(dayStory(lookups, tasks, "2026-12-09").summary, /checked in/);
assert.match(dayStory(lookups, tasks, "2026-12-10").summary, /rest day was recorded/);
assert.match(dayStory(lookups, tasks, "2026-12-04").summary, /That's okay/);
assert.match(dayStory(lookups, tasks, "2026-12-20").summary, /hasn't happened yet/);
assert.equal(dayStory(lookups, tasks, "nope"), null);

// No streak pressure anywhere in the new pieces
const component = read("src/components/progress-glance.jsx");
const model = read("src/progress-glance-model.mjs");
for (const source of [component, model]) {
  assert.doesNotMatch(source, /🔥|streak|missed|don't break|lose your/i, "the glance never pressures or shames");
}

// Wiring: free totals/routines first, detailed calendar in My history.
const panel = read("src/components/progress-panel.jsx");
assert.match(panel, /import \{ ProgressGlance \} from "\.\/progress-glance\.jsx"/, "the first Progress content is bundled for offline navigation");
assert.match(panel, /part="top" showSummary=\{false\} afterCalendar=\{progressLinks\}/);
assert.match(panel, /destinationKey==="activity"[\s\S]*?<ProgressGlance today=\{props\.period\?\.date\} history=\{props\.littleWinHistory\}/);
const app = read("src/app-source.jsx");
assert.match(app, /<ProgressPanel [^\n]*restDates=\{restDates\} trackerTasks=\{trackerTasks\} habitRewards=\{HABIT_REWARDS\}/);
assert.match(read("src/components/mood-check-in.jsx"), /visibleMoodChoices\(expanded, mood\).+ tone\]/, "check-in uses colors from the same mood catalog");
const html = read("index.html");
assert.ok(html.indexOf("progress-glance.css") > html.indexOf("canvas-look.css"), "glance styles load after the canvas look");
const css = read("assets/progress-glance.css");
assert.match(css, /var\(--pl-theme-surface/, "cards follow the theme so dark mode works");
assert.match(css, /prefers-reduced-motion/);

// Render
{
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const React = require("react");
  const Renderer = require("react-test-renderer");
  globalThis.React = React;
  const out = await build({ entryPoints: [new URL("../src/components/progress-glance.jsx", import.meta.url).pathname], bundle: true, write: false, format: "cjs", platform: "node", jsx: "transform", logLevel: "silent" });
  const mod = { exports: {} };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, require);
  const { ProgressGlance } = mod.exports;
  const text = (tree) => JSON.stringify(tree.toJSON());
  let tree;
  Renderer.act(() => { tree = Renderer.create(React.createElement(ProgressGlance, { today, history, checkIns, restDates: ["2026-12-10"], tasks, rewards, joinedAt: "2026-12-01T10:00:00Z" })); });
  assert.match(text(tree), /This week/);
  assert.match(text(tree), /December 2026/);
  assert.match(text(tree), /Drink water/);
  assert.match(text(tree), /Your care, last few months/);
  const next = tree.root.findByProps({ "aria-label": "Next month" });
  assert.equal(next.props.disabled, true, "you can't page into future months");
  Renderer.act(() => tree.root.findByProps({ "aria-label": "Previous month" }).props.onClick());
  assert.match(text(tree), /November 2026/);
  Renderer.act(() => tree.root.findByProps({ "aria-label": "Next month" }).props.onClick());
  const day = tree.root.findAll((node) => node.type === "button" && String(node.props["aria-label"] || "").startsWith("2026-12-07"))[0];
  Renderer.act(() => day.props.onClick());
  assert.match(text(tree), /You did 2 little things/);

  let added = 0;
  Renderer.act(() => { tree.update(React.createElement(ProgressGlance, { today, history: [], checkIns: [], restDates: [], tasks: [], rewards, onAddRoutine: () => { added += 1; } })); });
  assert.match(text(tree), /Add a little routine/);
  Renderer.act(() => tree.root.findByProps({ children: "Add a routine" }).props.onClick());
  assert.equal(added, 1);

  const many = Array.from({ length: 30 }, (_, index) => ({ task_key: `t${index}`, task: `Routine ${index}` }));
  Renderer.act(() => { tree.update(React.createElement(ProgressGlance, { today, history: [], checkIns: [], tasks: many, rewards })); });
  assert.equal(tree.root.findAll((node) => node.type === "article").length, 2, "two routines at first keeps the page short");
  Renderer.act(() => tree.root.findByProps({ children: "Show all 30" }).props.onClick());
  assert.equal(tree.root.findAll((node) => node.type === "article").length, 30);
  Renderer.act(() => { tree.update(React.createElement(ProgressGlance, { today, history, checkIns, tasks, rewards, part: "top" })); });
  assert.match(text(tree), /Progress period|Mood and care calendar/);
  assert.doesNotMatch(text(tree), /Your care, last few months/);
  const rings = tree.root.findByProps({"aria-label":"Days of care"}).findAllByType("strong");
  assert.deepEqual(rings.map(node=>node.parent.props.className.split(" ").at(-1)),["is-month","is-week","is-year"]);
  Renderer.act(() => { tree.update(React.createElement(ProgressGlance, { today, history, checkIns, tasks, rewards, part: "history" })); });
  assert.doesNotMatch(text(tree), /Your routines|Days of care|Mood and care calendar/);
  assert.match(text(tree), /Your care, last few months/);
  Renderer.act(() => { tree.update(React.createElement(ProgressGlance, { today: "", tasks: many })); });
  assert.equal(tree.toJSON(), null, "nothing shows without a date");
}

console.log("Progress at-a-glance rings, mood calendar, routine cards and care squares passed.");
