// Snoozed task reminders follow their task, reminder sync uses today's real
// completion, account deletion cancels everything, and the notification
// interaction log is kept per account. Runs the real Android scheduler with a
// fake notification plugin.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { build } from "esbuild";

const bundle = await build({ entryPoints: [new URL("../src/native-bridge.js", import.meta.url).pathname], bundle: true, write: false, format: "iife", platform: "browser", logLevel: "silent" });
const FIXED = new Date(2026, 11, 11, 9, 0).getTime();
class FakeDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
}
const ALICE = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

function loadBridge({ pending = [], signedInAs = ALICE } = {}) {
  const cancelled = [];
  const listeners = {};
  const store = new Map();
  if (signedInAs) store.set("sb-pvitdhixycegmcovapyh-auth-token", JSON.stringify({ access_token: "token", user: { id: signedInAs } }));
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  const noop = () => Promise.resolve();
  const window = {
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    Capacitor: { Plugins: { LocalNotifications: {
      createChannel: noop, registerActionTypes: noop,
      addListener: (name, callback) => { listeners[name] = callback; },
      cancel: async ({ notifications }) => { cancelled.push(...notifications.map((item) => item.id)); },
      getPending: async () => ({ notifications: pending }),
      schedule: async () => {},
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
  return { native: window.PlushLifeNativeNotifications, cancelled, listeners, store };
}

const snooze = (id, taskKey) => ({ id, extra: { plushlifeKind: "task-snooze", taskKey } });
const pending = [
  snooze(1, "walk"), // still open today
  snooze(2, "water"), // done today
  snooze(3, "deleted-task"), // gone
  snooze(4, "path-step-123"), // a care-path nudge, not a task
  { id: 5, extra: { plushlifeKind: "task-reminder", taskKey: "walk" } },
  { id: 6, extra: { plushlifeKind: "something-else" } },
];

// 2a: re-syncing cancels snoozes for tasks that are done today or deleted.
{
  const { native, cancelled } = loadBridge({ pending });
  await native.syncDailyReminders({ enabled: true, times: ["12:30"], restDates: [], taskReminders: [], openTaskKeys: ["walk", "bins"] });
  assert.deepEqual(cancelled.sort(), [2, 3, 5], "done and deleted tasks lose their snoozes; open tasks and care-path nudges keep theirs");
}
// Without the list of open tasks (an older caller), snoozes are left alone.
{
  const { native, cancelled } = loadBridge({ pending });
  await native.syncDailyReminders({ enabled: true, times: ["12:30"], restDates: [], taskReminders: [] });
  assert.deepEqual(cancelled, [5]);
}
// Switching reminders off or signing out cancels every snooze, like every task reminder.
{
  const { native, cancelled } = loadBridge({ pending });
  await native.syncDailyReminders({ enabled: false });
  assert.deepEqual(cancelled.sort(), [1, 2, 3, 4, 5]);
}
// 3: deleting the account cancels everything this app scheduled.
{
  const { native, cancelled } = loadBridge({ pending });
  await native.cancelAll();
  assert.deepEqual(cancelled.sort(), [1, 2, 3, 4, 5, 6]);
}

// 3: the notification interaction log is kept per signed-in account.
{
  const { listeners, store } = loadBridge({ pending: [] });
  store.set("plushlife:notification-events:v1", JSON.stringify([{ id: "old", action: "opened" }]));
  listeners.localNotificationActionPerformed({ actionId: "tap", notification: { id: 9, extra: { plushlifeKind: "task-reminder", taskKey: "walk" } } });
  assert.equal(store.has("plushlife:notification-events:v1"), false, "the shared log is moved to the signed-in account");
  const events = JSON.parse(store.get(`plushlife:notification-events:v1:${ALICE}`));
  assert.deepEqual(events.map((event) => event.id.split(":")[0]), ["old", "9"]);
}
{
  const { listeners, store } = loadBridge({ pending: [], signedInAs: null });
  listeners.localNotificationActionPerformed({ actionId: "tap", notification: { id: 9, extra: {} } });
  assert.deepEqual([...store.keys()].filter((key) => key.includes("notification-events")), [], "nothing is logged while signed out");
}

// 2b + wiring in the app.
const app = fs.readFileSync(new URL("../src/app-source.jsx", import.meta.url), "utf8");
const sync = app.slice(app.indexOf("const taskReminders = trackerTasks"), app.indexOf("const doneCount = rows.filter"));
assert.match(sync, /done: !!done\[task\.task_key\]/, "reminders skip only what is really done today");
assert.doesNotMatch(sync, /viewDone/, "the day being viewed never changes which reminders are scheduled");
assert.match(sync, /openTaskKeys: trackerTasks\.filter\(\(task\) => !task\.archived_at && !done\[task\.task_key\]\)/);
assert.match(sync, /JSON\.stringify\(done\)/, "reminders re-sync when today's completion changes");
const deleteAccount = app.slice(app.indexOf("const deleteMyAccount = async"), app.indexOf("const COPING_OPTIONS_TAGGED"));
assert.match(deleteAccount, /PlushLifeNativeNotifications\?\.cancelAll\?\.\(\)/, "account deletion cancels every scheduled reminder");
assert.match(deleteAccount, /clearAccountDeviceData\(window\.localStorage, user\?\.id\)/);
console.log("Reminder snooze cancellation, today's-completion sync and account-deletion cancel checks passed.");
