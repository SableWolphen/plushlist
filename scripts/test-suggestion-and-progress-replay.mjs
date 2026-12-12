// Accepting a Guardian task suggestion adds one task however often it is
// tapped or retried, and the offline progress replay sends the newest local
// state for each day. The real app functions are cut out of app-source.jsx
// and run against a fake Supabase client.
import assert from "node:assert/strict";
import fs from "node:fs";
import { suggestionTaskKey } from "../src/guardian-action-selection.mjs";
import { latestProgressReplay, replayToQueueItems } from "../src/progress-intent-guard.mjs";

const app = fs.readFileSync(new URL("../src/app-source.jsx", import.meta.url), "utf8");
const between = (start, end) => {
  const from = app.indexOf(start);
  const to = app.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `found ${start}`);
  return app.slice(from, to);
};

// --- 5. Task suggestions ------------------------------------------------------
assert.equal(suggestionTaskKey("3f1c2a"), "suggestion-3f1c2a");
assert.equal(suggestionTaskKey("3f1c2a"), suggestionTaskKey("3f1c2a"), "same suggestion, same task key");
assert.notEqual(suggestionTaskKey("a"), suggestionTaskKey("b"));
assert.ok(suggestionTaskKey("x".repeat(500)).length <= 120, "fits the task_key length limit");

const decideSource = between("  // One decision per suggestion at a time", "  const removeSupportAdult");
function makeDecide({ tasks = [], insertError = null, existingRow = null, slowInsert = false } = {}) {
  const state = { tasks: [...tasks], inserts: [], updates: [], messages: [] };
  const supabase = {
    from(table) {
      return {
        insert: async (row) => {
          state.inserts.push(row);
          if (slowInsert) await new Promise((resolve) => setTimeout(resolve, 20));
          return { error: insertError };
        },
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existingRow, error: null }) }) }) }),
        update: (values) => ({ eq: () => ({ eq: async () => { state.updates.push({ table, values }); return { error: null }; } }) }),
      };
    },
  };
  const React = { useRef: (value) => ({ current: value }) };
  const factory = new Function("React", "user", "supabase", "trackerTasks", "setTrackerTasks", "taskSectionsForDay", "suggestionSectionsById", "taskIsOptional", "setSupportMessage", "setTaskSuggestions", "setSuggestionSectionsById", "suggestionTaskKey",
    `${decideSource}\nreturn decideTaskSuggestion;`);
  const decide = factory(React, { id: "owner-1" }, supabase, state.tasks,
    (update) => { state.tasks = typeof update === "function" ? update(state.tasks) : update; },
    () => ["Morning"], {}, () => false, (message) => state.messages.push(message), () => {}, () => {}, suggestionTaskKey);
  return { decide, state };
}
const suggestion = { id: "sugg-1", task: "Drink water", caregiver_name: "Sam", suggested_day_id: "mon" };
{
  const { decide, state } = makeDecide({ slowInsert: true });
  await Promise.all([decide(suggestion, "accepted"), decide(suggestion, "accepted")]);
  assert.equal(state.inserts.length, 1, "a double tap adds the task once");
  assert.equal(state.inserts[0].task_key, "suggestion-sugg-1");
  assert.equal(state.tasks.filter((task) => task.task_key === "suggestion-sugg-1").length, 1);
  // Once finished, the guard is released (a later decision is not blocked forever).
  await decide({ ...suggestion, id: "sugg-2" }, "declined");
  assert.equal(state.updates.length, 2);
}
{
  const { decide, state } = makeDecide({ tasks: [{ task_key: "suggestion-sugg-1", task: "Drink water" }] });
  await decide(suggestion, "accepted");
  assert.equal(state.inserts.length, 0, "a retry finds the task it already added");
  assert.equal(state.updates.length, 1, "and still marks the suggestion accepted");
}
{
  const existingRow = { task_key: "suggestion-sugg-1", task: "Drink water", day_id: "mon" };
  const { decide, state } = makeDecide({ insertError: { code: "23505" }, existingRow });
  await decide(suggestion, "accepted");
  assert.equal(state.tasks.filter((task) => task.task_key === "suggestion-sugg-1").length, 1, "a task added from another device is shown once");
  assert.equal(state.updates.length, 1);
  assert.match(state.messages.at(-1), /accepted/);
}
{
  const { decide, state } = makeDecide({ insertError: { code: "42501" } });
  await decide(suggestion, "accepted");
  assert.equal(state.updates.length, 0, "a real failure leaves the suggestion open");
  assert.match(state.messages.at(-1), /couldn't be added/);
}
console.log("Task suggestion double-tap and retry checks passed.");

// --- 6. Offline progress replay ----------------------------------------------
{
  const queue = [
    { progressDate: "2026-12-10", completedKeys: ["a"], taskKey: null, completed: null },
    { progressDate: "2026-12-11", completedKeys: ["walk"], taskKey: "walk", completed: true },
    { progressDate: "2026-12-11", completedKeys: ["walk", "water"], taskKey: "water", completed: true },
  ];
  const replay = latestProgressReplay(queue, { "2026-12-11": ["water"] });
  assert.deepEqual(replay, [
    { progressDate: "2026-12-10", completedKeys: ["a"], tasks: [] },
    { progressDate: "2026-12-11", completedKeys: ["water"], tasks: [{ taskKey: "walk", completed: false }, { taskKey: "water", completed: true }] },
  ], "one write per day, carrying the newest local state");
  assert.deepEqual(replayToQueueItems(replay[0]), [{ progressDate: "2026-12-10", completedKeys: ["a"], taskKey: null, completed: null }]);
  assert.equal(replayToQueueItems(replay[1]).length, 2);
}

const flushSource = between("  const queueFlushRef = React.useRef(null);", "  useEffect(() => {\n    pendingQueueRef.current = [];");
async function runFlush({ queue, latest, failDaily = false }) {
  const writes = [];
  const supabase = {
    from(table) {
      return { upsert: async (row) => { writes.push({ table, ...row }); return { error: failDaily && table === "daily_progress" ? { message: "offline" } : null }; } };
    },
  };
  const stored = {};
  const refs = { pendingQueueRef: { current: queue }, latestLocalProgressRef: { current: latest }, activeUserIdRef: { current: "owner-1" } };
  const factory = new Function("React", "user", "navigator", "supabase", "window", "pendingQueueRef", "latestLocalProgressRef", "activeUserIdRef", "setSyncStatus", "setLastSyncedAt", "beginProgressWrite", "endProgressWrite", "serializeProgressWrite", "latestProgressReplay", "replayToQueueItems",
    `${flushSource}\nreturn flushPendingQueue;`);
  const flush = factory({ useRef: (value) => ({ current: value }) }, { id: "owner-1" }, { onLine: true }, supabase,
    { localStorage: { setItem: (key, value) => { stored[key] = JSON.parse(value); } } },
    refs.pendingQueueRef, refs.latestLocalProgressRef, refs.activeUserIdRef, () => {}, () => {}, () => 1, () => {}, (request) => request(), latestProgressReplay, replayToQueueItems);
  await flush();
  return { writes, stored, queue: refs.pendingQueueRef.current };
}
{
  // Offline: ticked walk, then water. Back online the person unticked walk
  // before the replay ran. The replay must not tick walk again.
  const queue = [
    { progressDate: "2026-12-11", completedKeys: ["walk"], taskKey: "walk", completed: true },
    { progressDate: "2026-12-11", completedKeys: ["walk", "water"], taskKey: "water", completed: true },
  ];
  const { writes, queue: left } = await runFlush({ queue, latest: { "2026-12-11": ["water"] } });
  const daily = writes.filter((write) => write.table === "daily_progress");
  assert.equal(daily.length, 1, "one daily write for the day");
  assert.deepEqual(daily[0].completed_keys, ["water"], "the newest local state wins");
  assert.deepEqual(writes.filter((write) => write.table === "tracker_progress").map((write) => [write.task_key, write.completed]), [["walk", false], ["water", true]]);
  assert.deepEqual(left, []);
}
{
  // After an app restart there is no in-memory state: the newest queued snapshot is used.
  const queue = [
    { progressDate: "2026-12-11", completedKeys: ["walk"], taskKey: "walk", completed: true },
    { progressDate: "2026-12-11", completedKeys: ["walk", "water"], taskKey: "water", completed: true },
  ];
  const { writes } = await runFlush({ queue, latest: {} });
  assert.deepEqual(writes.find((write) => write.table === "daily_progress").completed_keys, ["walk", "water"]);
}
{
  // A failed replay stays queued, now holding the newest state.
  const queue = [{ progressDate: "2026-12-11", completedKeys: ["walk"], taskKey: "walk", completed: true }];
  const { queue: left, stored } = await runFlush({ queue, latest: { "2026-12-11": [] }, failDaily: true });
  assert.deepEqual(left, [{ progressDate: "2026-12-11", completedKeys: [], taskKey: "walk", completed: false }]);
  assert.deepEqual(stored["plushlist-pending-owner-1"], left);
}
// Every local change to a day's completion updates what the replay will send.
const rememberCalls = app.match(/rememberLocalProgress\(/g) || [];
assert.equal(rememberCalls.length, 5, "toggle (today and past days, with their rollbacks) and mark-past-done record the newest state");
assert.match(between("  const rememberLocalProgress = (date, keys) => {", "  };"), /pendingQueueRef\.current\.map\(\(item\) => item\.progressDate === date \? \{ \.\.\.item, completedKeys: \[\.\.\.keys\] \} : item\)/);
console.log("Offline progress replay checks passed: newest state per day, restart fallback, failed replay kept.");
