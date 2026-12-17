// Calendar reminders send a phone notification: timed ones at their time,
// important ones and bills with no time at 9 AM. Ticked-off days, past times
// and quiet hours are skipped, discreet mode hides the name, and removing a
// reminder cancels its notification on the next sync. Runs the real Android
// scheduler with a fake notification plugin.
import assert from "node:assert/strict";
import vm from "node:vm";
import { build } from "esbuild";
import { calendarReminderPlan, readCalendarForAccount, calendarStorageKey } from "../src/calendar-notifications.mjs";

const now = new Date(2026, 11, 12, 8, 0);
const items = [
  { id: "a", title: "Dentist", date: "2026-12-13", repeat: "once", time: "10:30", category: "life", important: false },
  { id: "b", title: "Pay rent", date: "2026-12-01", repeat: "monthly", time: "", category: "bill", important: true },
  { id: "c", title: "Water plants", date: "2026-12-12", repeat: "daily", time: "", category: "home", important: false },
  { id: "d", title: "Call mom", date: "2026-12-12", repeat: "once", time: "07:00", category: "life", important: false },
  { id: "e", title: "Library book due", date: "2026-12-14", repeat: "once", time: "", category: "life", important: true },
];

// 1: timed and important reminders are planned; untimed ordinary ones and past times are not.
let plan = calendarReminderPlan(items, {}, now, { days: 30 });
const titles = plan.map((entry) => entry.title);
assert.deepEqual(titles, ["Dentist", "Library book due", "Pay rent"], "timed, important and bill reminders only");
const dentist = plan.find((entry) => entry.title === "Dentist");
assert.equal(new Date(dentist.at).getHours(), 10);
assert.equal(new Date(dentist.at).getMinutes(), 30);
assert.equal(dentist.timed, true);
const book = plan.find((entry) => entry.title === "Library book due");
assert.equal(new Date(book.at).getHours(), 9, "untimed important reminder goes at 9 AM");
assert.equal(plan.find((entry) => entry.title === "Pay rent").key, "b:2027-01-01", "next rent is Jan 1");

// 2: a ticked-off occurrence is not planned.
plan = calendarReminderPlan(items, { "a:2026-12-13": true }, now, { days: 30 });
assert.ok(!plan.some((entry) => entry.title === "Dentist"), "done occurrence skipped");

// 3: limits and bad input.
assert.equal(calendarReminderPlan(items, {}, now, { days: 30, max: 1 }).length, 1);
assert.deepEqual(calendarReminderPlan(null, null, now), []);
assert.deepEqual(calendarReminderPlan(items, {}, new Date("nope")), []);
assert.deepEqual(calendarReminderPlan([{ id: "x", title: "Odd", date: "2026-12-13", repeat: "once", time: "25:00" }], {}, now), []);

// 4: the device copy is read per account only.
const store = new Map([[calendarStorageKey("alice", "items"), JSON.stringify(items)], [calendarStorageKey("alice", "done"), JSON.stringify({ "a:2026-12-13": true })]]);
const storage = { getItem: (key) => (store.has(key) ? store.get(key) : null) };
assert.equal(readCalendarForAccount(storage, "alice").items.length, 5);
assert.deepEqual(readCalendarForAccount(storage, "bob"), { items: [], done: {} }, "another account sees nothing");
assert.deepEqual(readCalendarForAccount(storage, ""), { items: [], done: {} });

// 5: the real scheduler sends them, with quiet hours, discreet text and cancelling.
const bundle = await build({ entryPoints: [new URL("../src/native-bridge.js", import.meta.url).pathname], bundle: true, write: false, format: "iife", platform: "browser", logLevel: "silent" });
const OWNER = "fixture-owner-one";
const FIXED = now.getTime();
class FakeDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
}
function loadBridge(pending = []) {
  const scheduled = [];
  const cancelled = [];
  const memory = new Map([["sb-pvitdhixycegmcovapyh-auth-token",JSON.stringify({access_token:"fixture",user:{id:OWNER}})]]);
  const localStorage = { getItem: (key) => (memory.has(key) ? memory.get(key) : null), setItem: (key, value) => memory.set(key, String(value)), removeItem: (key) => memory.delete(key) };
  const noop = () => Promise.resolve();
  const window = {
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    Capacitor: { Plugins: { LocalNotifications: {
      createChannel: noop, registerActionTypes: noop, addListener() {},
      cancel: async ({ notifications }) => { cancelled.push(...notifications.map((item) => item.id)); },
      getPending: async () => ({ notifications: pending }),
      schedule: async ({ notifications }) => { scheduled.push(...notifications); },
    } } },
    PlushLifeCare: {
      DAY_IDS: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"],
      localDateString: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      notificationId: (key) => [...String(key)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7),
    },
  };
  const document = { addEventListener() {}, dispatchEvent() {}, querySelectorAll: () => [], getElementById: () => null };
  const context = vm.createContext({ window, document, localStorage, console: { error() {}, warn() {}, log() {} }, Date: FakeDate, Promise, setTimeout, clearTimeout, CustomEvent: class {}, KeyboardEvent: class {}, Event: class {} });
  vm.runInContext(bundle.outputFiles[0].text, context);
  return { native: window.PlushLifeNativeNotifications, scheduled, cancelled };
}
const calendarOnly = (list) => list.filter((item) => item.extra && item.extra.plushlifeKind === "calendar-reminder");
const base = { owner: OWNER, enabled: true, times: ["12:00"], quietStart: "22:00", quietEnd: "07:00", restDates: ["2026-12-13"], taskReminders: [] };
const plan30 = calendarReminderPlan(items, {}, now, { days: 30 });

let bridge = loadBridge();
await bridge.native.syncDailyReminders({ ...base, calendarReminders: plan30 });
let sent = calendarOnly(bridge.scheduled);
assert.equal(sent.length, 3, "one notification per planned reminder");
assert.equal(sent[0].title, "Reminder: Dentist", "named when not discreet");
assert.equal(new Date(sent[0].schedule.at).getHours(), 10);
assert.ok(sent.some((item) => item.title === "Reminder: Dentist"), "rest day does not silence a dated reminder");

bridge = loadBridge();
await bridge.native.syncDailyReminders({ ...base, discreet: true, calendarReminders: plan30 });
assert.ok(calendarOnly(bridge.scheduled).every((item) => !item.title.includes("Dentist") && !item.body.includes("Dentist")), "discreet hides the name");

bridge = loadBridge();
await bridge.native.syncDailyReminders({ ...base, quietStart: "10:00", quietEnd: "11:00", calendarReminders: plan30 });
assert.ok(!calendarOnly(bridge.scheduled).some((item) => item.title === "Reminder: Dentist"), "quiet hours skip it");

bridge = loadBridge();
await bridge.native.syncDailyReminders({ ...base, enabled: false, calendarReminders: plan30 });
assert.equal(calendarOnly(bridge.scheduled).length, 0, "nothing when reminders are off");

// Removing a reminder: the old calendar notification is cancelled and not sent again.
const old = { id: 99, extra: { plushlifeKind: "calendar-reminder", calendarKey: "a:2026-12-13" } };
bridge = loadBridge([old]);
const withoutDentist = calendarReminderPlan(items.filter((item) => item.id !== "a"), {}, now, { days: 30 });
await bridge.native.syncDailyReminders({ ...base, calendarReminders: withoutDentist });
assert.ok(bridge.cancelled.includes(99), "old calendar notification cancelled");
assert.ok(!calendarOnly(bridge.scheduled).some((item) => item.title === "Reminder: Dentist"), "removed reminder not sent");

console.log("calendar notifications: ok");
