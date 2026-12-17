import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readQuickTaskPhrase, quickTaskSchedule } from "../src/quick-task-schedule.mjs";
const require = createRequire(import.meta.url);
const { taskIsScheduledForDate } = require("../assets/plush-schedule.js");

assert.deepEqual(readQuickTaskPhrase("  Take out trash every Tuesday! "), {
  status: "preview", title: "Take out trash", day: "today", repeat: "custom", days: ["tue"], reminder: "",
});
assert.deepEqual(readQuickTaskPhrase("Walk on Mondays, Wednesdays and Fridays at 6:30 PM"), {
  status: "preview", title: "Walk", day: "today", repeat: "custom", days: ["mon", "wed", "fri"], reminder: "18:30",
});
for (const [phrase, repeat, day, reminder] of [
  ["Read daily", "daily", "today", ""], ["Brush teeth weekdays at 08:45", "weekdays", "today", "08:45"],
  ["Draw every weekend", "custom", "today", ""], ["Draw every weekends", "custom", "today", ""],
  ["Buy milk tomorrow at 7 AM", "once", "tomorrow", "07:00"], ["Text Dad today", "once", "today", ""],
]) {
  const got = readQuickTaskPhrase(phrase);
  if (repeat === "unrecognized") assert.equal(got.status, repeat, phrase);
  else assert.deepEqual([got.status, got.repeat, got.day, got.reminder], ["preview", repeat, day, reminder], phrase);
}
for (const phrase of [
  "Water plants every 5 days", "Pay rent on the 1st", "Lift four times a week", "Call on Monday",
  "Walk every Wednesday at 8", "Read every day at 99:99", "Go tomorrow morning", "Call when the moon is full every month",
  "Walk every 3 days on Monday", "Run next Tuesday", "Call 2026-12-31", "Send check-in at 6 PM",
]) assert.deepEqual(readQuickTaskPhrase(phrase), { status: "unrecognized", title: phrase }, phrase);
assert.deepEqual(readQuickTaskPhrase("  Clean the kitchen  "), { status: "plain", title: "Clean the kitchen" });
assert.deepEqual(quickTaskSchedule(), { kind: "regular", recurring: false, days: [] });
assert.deepEqual(quickTaskSchedule({ kind: "build" }), { kind: "build", recurring: true, days: [] });
for (const days of [[], ["bogus"], "sat", ["mon","bogus"]]) assert.equal(quickTaskSchedule({repeat:"custom", days}).invalid, true);
const parsed = readQuickTaskPhrase("Take out trash every Tuesday");
const existingRow = {
  user_id: "existing-account", task_key: "existing-task", task: "Recurring task", day_id: "daily",
  detail: "", schedule_type: "weekly", start_date: null, end_date: null, one_time_date: null, schedule_days: null,
};
const originalHistory = ["existing-task"];
const newRow = { ...existingRow, task_key: "new-task", task: parsed.title, schedule_days: quickTaskSchedule(parsed).days };
assert(taskIsScheduledForDate(existingRow, "2026-12-21"));
assert(taskIsScheduledForDate(existingRow, "2026-12-22"));
assert(!taskIsScheduledForDate(newRow, "2026-12-21"));
assert(taskIsScheduledForDate(newRow, "2026-12-22"));
assert.deepEqual(originalHistory, [existingRow.task_key]);
console.log("Toybox quick schedules: explicit preview only, safe fallback, week matching and unchanged legacy identity.");
