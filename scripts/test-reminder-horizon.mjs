// Reminders are scheduled three weeks ahead, so they keep coming when the app
// isn't opened, and never more than 400 at once (Android allows an app about
// 500 alarms); the soonest are kept. Runs the real scheduler with a fake plugin.
import assert from "node:assert/strict";
import vm from "node:vm";
import { build } from "esbuild";

const bundle = await build({ entryPoints: [new URL("../src/native-bridge.js", import.meta.url).pathname], bundle: true, write: false, format: "iife", platform: "browser", logLevel: "silent" });
const OWNER = "fixture-owner-one";
const FIXED = new Date(2026, 11, 12, 8, 0).getTime();
class FakeDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
}
function loadBridge() {
  const scheduled = [];
  const memory = new Map([["sb-pvitdhixycegmcovapyh-auth-token",JSON.stringify({access_token:"fixture",user:{id:OWNER}})]]);
  const localStorage = { getItem: (key) => (memory.has(key) ? memory.get(key) : null), setItem: (key, value) => memory.set(key, String(value)), removeItem: (key) => memory.delete(key) };
  const noop = () => Promise.resolve();
  const window = {
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    Capacitor: { Plugins: { LocalNotifications: {
      createChannel: noop, registerActionTypes: noop, addListener() {},
      cancel: noop, getPending: async () => ({ notifications: [] }),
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
  return { native: window.PlushLifeNativeNotifications, scheduled };
}
const base = { owner: OWNER, enabled: true, times: ["12:00"], quietStart: "22:00", quietEnd: "07:00", restDates: [] };

// A daily task reminder at 09:00 is scheduled for 21 days, the last one 20 days out.
let bridge = loadBridge();
await bridge.native.syncDailyReminders({ ...base, taskReminders: [{ taskKey: "walk", label: "Walk", time: "09:00", scheduleDays: [] }] });
const walks = bridge.scheduled.filter((item) => item.extra.plushlifeKind === "task-reminder");
assert.equal(walks.length, 21, "three weeks of daily task reminders");
const last = new Date(Math.max(...walks.map((item) => new Date(item.schedule.at).getTime())));
assert.equal(Math.round((last.getTime() - new Date(2026, 11, 12, 9, 0).getTime()) / 86400000), 20, "last one is 20 days after the first");
assert.equal(bridge.scheduled.filter((item) => item.extra.plushlifeKind === "daily-reminder").length, 21, "check-in reminders also run three weeks");

// Many tasks: capped at 400, soonest kept, in time order.
bridge = loadBridge();
const many = Array.from({ length: 30 }, (_, index) => ({ taskKey: "t" + index, label: "Task " + index, time: String(8 + (index % 12)).padStart(2, "0") + ":30", scheduleDays: [] }));
await bridge.native.syncDailyReminders({ ...base, times: ["08:00", "12:00", "17:00", "20:00"], taskReminders: many });
assert.equal(bridge.scheduled.length, 400, "never more than 400 at once");
const times = bridge.scheduled.map((item) => new Date(item.schedule.at).getTime());
assert.ok(times.every((time, index) => index === 0 || times[index - 1] <= time), "kept in time order");
const firstDayCount = bridge.scheduled.filter((item) => new Date(item.schedule.at).getDate() === 12).length;
assert.ok(firstDayCount > 20, "today's reminders are kept first");
console.log("Reminder horizon checks passed: three weeks ahead, capped at 400, soonest kept.");
