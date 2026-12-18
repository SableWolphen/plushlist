import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { personalScheduleForDate, nextPersonalScheduleEntry, scheduleMinute } from "../src/personal-schedule-display.mjs";
const require = createRequire(import.meta.url);
const schedule = require("../assets/plush-schedule.js");
const date = "2026-12-17";
const options = [
  { day_id: schedule.dayIdForDate(date), entries: [
    { time: "08:00", text: "Breakfast" }, { time: "18:00:00", text: "Walk the dogs" },
    { time: "", text: "Unscheduled" }, { time: "99:00", text: "Invalid time" },
    { time: "16:00", text: "  " }, { time: "17:00", label: "An old label" },
  ] },
  { day_id: schedule.dayIdForDate("2026-12-18"), wake: "7:00 AM" },
];
const exceptions = [
  { id:"r", start_date:"2026-12-16", end_date:"2026-12-17", entries:[{ time:"16:15", text:"Visit" }] },
  { id:"n", start_date:"2026-12-18", end_date:"2026-12-18", entries:[{ time:"16:15", text:"Wrong date" }] },
];
const projected = personalScheduleForDate(date, options, exceptions, schedule);
assert.deepEqual(projected.map(({text}) => text), ["Breakfast","Visit","An old label","Walk the dogs","Unscheduled","Invalid time"]);
assert.equal(projected[1].source,"temporary");
assert.equal(nextPersonalScheduleEntry(projected,date,new Date(date+"T16:14:59"),schedule.trackerPeriod).text,"Visit");
assert.equal(nextPersonalScheduleEntry(projected,date,new Date(date+"T16:15:00"),schedule.trackerPeriod).text,"An old label");
assert.equal(nextPersonalScheduleEntry(projected,date,new Date(date+"T18:00:00"),schedule.trackerPeriod),null);
assert.equal(nextPersonalScheduleEntry(projected,date,new Date("2026-12-18T00:00:00"),schedule.trackerPeriod),null);
assert.equal(personalScheduleForDate("2026-12-18",options,exceptions,schedule)[0].text,"Wake up");
assert.equal(scheduleMinute("24:00"),null);
assert.equal(scheduleMinute("12:60"),null);
assert.equal(scheduleMinute("00:00"),0);
if (Intl.DateTimeFormat().resolvedOptions().timeZone === "America/Chicago") {
  assert.equal(nextPersonalScheduleEntry([{text:"Nonexistent",minute:150},{text:"Existing",minute:210}],
    "2026-03-08",new Date("2026-03-08T01:55:00"),schedule.trackerPeriod).text,"Existing");
}
console.log("Personal schedule date, legacy data, ordering, notes, DST and expiration passed.");
