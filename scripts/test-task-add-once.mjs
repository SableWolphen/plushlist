// Adding a task must never save two rows: not on a double tap, and not when a
// retry follows a save whose answer was lost on the network.
//
// Runs the real addTrackerTask / quickAddTrackerTask code from app-source.jsx
// against a stub store that enforces the (user_id, task_key) primary key.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as once from "../src/task-add-once.mjs";
import schedule from "../assets/plush-schedule.js";
import { quickTaskSchedule } from "../src/quick-task-schedule.mjs";

// --- helper rules -------------------------------------------------------
assert.equal(once.isDuplicateKeyError({ code: "23505", message: "conflict" }), true);
assert.equal(once.isDuplicateKeyError({ message: 'duplicate key value violates unique constraint "tracker_tasks_pkey"' }), true);
assert.equal(once.isDuplicateKeyError({ message: "Failed to fetch" }), false);
assert.equal(once.isDuplicateKeyError(null), false);

const base = { user_id: "u", task_key: "a", task: "Walk", sort_order: 1, day_id: "daily" };
assert.equal(once.taskAttemptSignature(base), once.taskAttemptSignature({ ...base, task_key: "b", sort_order: 7 }), "key and position do not change what the task is");
assert.notEqual(once.taskAttemptSignature(base), once.taskAttemptSignature({ ...base, task: "Run" }));

const attempts = new Map();
let made = 0;
const make = () => `k${++made}`;
const first = once.attemptKeyFor(attempts, "add-task", "sig", make);
assert.equal(once.attemptKeyFor(attempts, "add-task", "sig", make), first, "a retry of the same task reuses its key");
const changed = once.attemptKeyFor(attempts, "add-task", "other", make);
assert.notEqual(changed, first, "a different task gets a new key");
once.forgetAttempt(attempts, "add-task");
assert.notEqual(once.attemptKeyFor(attempts, "add-task", "other", make), changed, "after a save the next add gets a new key");

// --- the real add-task code from app-source.jsx -------------------------
const source = fs.readFileSync(new URL("../src/app-source.jsx", import.meta.url), "utf8");
const addStart = source.indexOf("  const addTrackerTask = (");
assert.ok(addStart > 0, "addTrackerTask must go through the single-flight wrapper");
const addBody = source.slice(addStart, source.indexOf("  // Quick capture:", addStart));
const quickStart = source.indexOf("  const quickAddTrackerTask = (");
assert.ok(quickStart > 0, "quickAddTrackerTask must go through the single-flight wrapper");
const quickBody = source.slice(quickStart, source.indexOf("  const [recentlyDeletedTask", quickStart));

// A store that behaves like tracker_tasks: primary key (user_id, task_key).
function makeStore() {
  const rows = new Map();
  const store = {
    rows,
    inserts: 0,
    loseNextResponse: false,
    gate: null,
    async insert(row) {
      store.inserts += 1;
      if (store.gate) await store.gate;
      const id = `${row.user_id}/${row.task_key}`;
      if (rows.has(id)) return { error: { code: "23505", message: 'duplicate key value violates unique constraint "tracker_tasks_pkey"' } };
      rows.set(id, { ...row });
      if (store.loseNextResponse) {
        store.loseNextResponse = false;
        return { error: { message: "TypeError: Failed to fetch" } };
      }
      return { error: null };
    },
  };
  return store;
}

let uuid = 0;
function addTaskContext(store) {
  const messages = [];
  const shown = [];
  const context = {
    ...once,
    batchSaveInFlightRef: { current: new Set() },
    taskAddAttemptsRef: { current: new Map() },
    user: { id: "cozy" },
    currentAccountIdRef: { current: "cozy" },
    newTaskName: "Read a page", newTaskDay: "daily", newTaskSection: "Morning", newTaskCustomSection: "", newTaskSectionOptions: [],
    trackerTasks: [{ task_key: "morning", day_id: "daily", section: "Morning", task: "Water", sort_order: 1 }],
    SUPPORTER_FEATURES_ENABLED: false,
    crypto: { randomUUID: () => `id-${++uuid}` },
    newTaskKind: "regular", newTaskScheduleType: "weekly", newTaskScheduleDays: [], newTaskReminderTime: "", newTaskWhy: "",
    newTaskSoftLabel: "", newTaskTinyLabel: "", newTaskEstimatedMinutes: "", newTaskEssentialOnLow: false,
    encodeTaskDetail: (x) => x, sectionIsOptional: () => false, trackerProfile: {},
    period: { date: "2026-12-12" }, dateForDayId: () => "2026-12-12",
    setTaskMessage: (x) => messages.push(x), setTrackerTasks: (fn) => shown.push(...fn(context.trackerTasks)),
    askConfirmation: async () => true,
    window: { localStorage: { removeItem() {} }, requestAnimationFrame() {} },
    supabase: {
      from: () => ({
        insert: (row) => store.insert(row),
        update() { const chain = { eq() { return chain; }, then(resolve, reject) { return Promise.resolve({ error: null }).then(resolve, reject); } }; return chain; },
      }),
    },
  };
  for (const name of ["setNewTaskName", "setNewTaskKind", "setNewTaskWhy", "setNewTaskSoftLabel", "setNewTaskTinyLabel", "setNewTaskEstimatedMinutes", "setNewTaskEssentialOnLow", "setNewTaskScheduleDays", "setNewTaskReminderTime", "setNaturalScheduleText", "setNaturalSchedulePreview", "setNewTaskSection", "setNewTaskCustomSection", "setActive", "setSelectedProgressDate"]) context[name] = () => {};
  vm.createContext(context);
  vm.runInContext(`${addBody};this.addTask=addTrackerTask;`, context);
  return { context, messages, shown };
}

// Double tap while the first save is still on its way: one insert, one row.
{
  const store = makeStore();
  let release;
  store.gate = new Promise((resolve) => { release = resolve; });
  const { context, shown } = addTaskContext(store);
  const tapOne = context.addTask();
  const tapTwo = context.addTask();
  await Promise.resolve();
  release();
  await Promise.all([tapOne, tapTwo]);
  assert.equal(store.inserts, 1, "a second tap while saving must not send a second insert");
  assert.equal(store.rows.size, 1);
  assert.equal(shown.filter((row) => row.task === "Read a page").length, 1);
}

// Saved, but the answer was lost; the person taps Add again.
{
  const store = makeStore();
  store.loseNextResponse = true;
  const { context, messages, shown } = addTaskContext(store);
  await context.addTask();
  assert.equal(store.rows.size, 1, "the first attempt reached the database");
  assert.match(messages.at(-1), /Couldn't add that task/);
  assert.equal(shown.length, 0, "nothing is shown as added when the answer was lost");
  await context.addTask();
  assert.equal(store.inserts, 2, "the retry is sent");
  assert.equal(store.rows.size, 1, "the retry must not create a second row");
  assert.match(messages.at(-1), /Added/);
  assert.equal(shown.filter((row) => row.task === "Read a page").length, 1);
  // A later, separate add of another task gets a fresh key.
  context.newTaskName = "Stretch";
  await context.addTask();
  assert.equal(store.rows.size, 2);
}

// A real failure keeps the key; a changed task after it gets a new key.
{
  const store = makeStore();
  const failing = { from: () => ({ insert: async (row) => { store.inserts += 1; store.lastKey = row.task_key; return { error: { message: "offline" } }; } }) };
  const { context } = addTaskContext(store);
  context.supabase = failing;
  await context.addTask();
  const firstKey = store.lastKey;
  await context.addTask();
  assert.equal(store.lastKey, firstKey, "retrying the same task reuses its key");
  context.newTaskName = "Something else";
  await context.addTask();
  assert.notEqual(store.lastKey, firstKey);
}

// Quick add: same guarantees.
function quickContext(store) {
  const state = { rows: [] };
  const context = {
    ...once,
    batchSaveInFlightRef: { current: new Set() },
    taskAddAttemptsRef: { current: new Map() },
    quickTaskSchedule, user: { id: "cozy" }, currentAccountIdRef: { current: "cozy" }, trackerTasks: [],
    setQuickAddMessage() {}, dayIdForDate: schedule.dayIdForDate, offsetDate: schedule.offsetDate,
    taskIsScheduledForDate: schedule.taskIsScheduledForDate,
    isTaskPausedOnDate: (task, date) => task.paused_since && task.paused_since <= date && (!task.paused_until || task.paused_until >= date),
    period: { date: "2026-12-12" }, todayDayId: "sat",
    SUPPORTER_FEATURES_ENABLED: false, taskSectionsForDay: () => ["Morning"], sectionIsOptional: () => false, encodeTaskDetail: (x) => x,
    crypto: { randomUUID: () => `q-${++uuid}` },
    supabase: { from: () => ({ insert: (row) => store.insert(row) }) },
    warmStartCacheKey: () => "cache", window: { localStorage: { removeItem() {} } },
    setTrackerTasks: (update) => { state.rows = update([]); },
  };
  vm.createContext(context);
  vm.runInContext(`${quickBody};this.quick=quickAddTrackerTask;`, context);
  return { context, state };
}
{
  const store = makeStore();
  let release;
  store.gate = new Promise((resolve) => { release = resolve; });
  const { context } = quickContext(store);
  const a = context.quick("Milk", "today");
  const b = context.quick("Milk", "today");
  await Promise.resolve();
  release();
  const results = await Promise.all([a, b]);
  assert.deepEqual(results, [true, false], "the second quick-add tap is ignored and reports not added");
  assert.equal(store.inserts, 1);
}
{
  const store = makeStore();
  store.loseNextResponse = true;
  const { context, state } = quickContext(store);
  assert.equal(await context.quick("Milk", "today"), false);
  assert.equal(await context.quick("Milk", "today"), true);
  assert.equal(store.rows.size, 1, "quick-add retry after a lost answer must not create a second row");
  assert.equal(state.rows.filter((row) => row.task === "Milk").length, 1);
}

// The same one-off on another date is not a duplicate. A real overlap
// (same day, or an active repeating task on that day) still is.
{
  const store = makeStore();
  const { context } = quickContext(store);
  context.trackerTasks = [
    { ...base, task:"Groceries", day_id:"sat", schedule_type:"once", one_time_date:"2026-12-12" },
    { ...base, task:"Library", schedule_type:"weekly", schedule_days:["mon","tue","wed","thu","fri"] },
    { ...base, task:"Feed dog", schedule_type:"weekly" },
  ];
  assert.equal(await context.quick("  groceries  ", "today"), false);
  assert.equal(await context.quick("Groceries","selected",{selectedDate:"2026-12-19"}), true);
  assert.equal(await context.quick("Library","today"), true, "Weekday task does not block a weekend");
  assert.equal(await context.quick("Library","selected",{selectedDate:"2026-12-14"}), false);
  assert.equal(await context.quick("Feed dog","tomorrow"), false);
  assert.equal(store.rows.size, 2);
}

console.log("Task add checks passed: double tap sends one insert, retry after a lost answer reuses the key and keeps one row, quick add too.");
