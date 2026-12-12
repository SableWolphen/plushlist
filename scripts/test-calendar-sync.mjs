// Reminders calendar: device copy vs. account row. Runs the real merge rules
// and the real GentleCalendar component against a fake account table.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { normalizePending, isDirty, markPending, clearPending, changedSince, pendingFromUntrackedCopy, mergeCalendarState } from "../src/gentle-calendar-sync.mjs";

// --- Merge rules -------------------------------------------------------------
const rent = { id: "rent", title: "Pay rent", date: "2026-12-01", repeat: "monthly" };
const vet = { id: "vet", title: "Vet", date: "2026-12-05", repeat: "once" };
const bins = { id: "bins", title: "Bins", date: "2026-12-03", repeat: "weekly" };

assert.equal(isDirty({}), false);
assert.equal(isDirty(markPending({}, { items: ["a"] })), true);
assert.deepEqual(clearPending({ items: ["a", "b"], done: ["k"] }, { items: ["a"], done: ["k"] }), { items: ["b"], done: [] });
assert.deepEqual(normalizePending({ items: ["a", "a", 3, ""], done: "x" }), { items: ["a"], done: [] });
assert.deepEqual(changedSince({ items: [rent, vet], completed: { a: true } }, { items: [{ ...rent, title: "Rent" }, bins], completed: { a: true, b: true } }), { items: ["rent", "vet", "bins"], done: ["b"] });

// No account row yet: the device copy is the whole state.
assert.deepEqual(mergeCalendarState({ remote: null, local: { items: [rent], completed: { x: true } }, pending: {} }), { items: [rent], completed: { x: true } });

// Another device added "bins"; this device added "vet" and removed "rent".
const merged = mergeCalendarState({
  remote: { items: [rent, bins], completed: { "bins:2026-12-03": true } },
  local: { items: [vet], completed: { "vet:2026-12-05": true } },
  pending: { items: ["vet", "rent"], done: ["vet:2026-12-05"] },
});
assert.deepEqual(merged.items.map((item) => item.id), ["bins", "vet"], "both devices' additions survive and the removal sticks");
assert.deepEqual(merged.completed, { "bins:2026-12-03": true, "vet:2026-12-05": true });

// Items this device did not touch come from the account (a removal elsewhere stays removed).
const untouched = mergeCalendarState({ remote: { items: [bins], completed: {} }, local: { items: [rent, bins, vet], completed: {} }, pending: { items: ["vet"] } });
assert.deepEqual(untouched.items.map((item) => item.id), ["bins", "vet"]);

// Both edited the same item: the newer edit wins; without timestamps this device's edit wins.
const older = { ...rent, title: "Rent (old)", updatedAt: "2026-12-01T10:00:00Z" };
const newer = { ...rent, title: "Rent (new)", updatedAt: "2026-12-02T10:00:00Z" };
assert.equal(mergeCalendarState({ remote: { items: [newer] }, local: { items: [older] }, pending: { items: ["rent"] } }).items[0].title, "Rent (new)");
assert.equal(mergeCalendarState({ remote: { items: [older] }, local: { items: [newer] }, pending: { items: ["rent"] } }).items[0].title, "Rent (new)");
assert.equal(mergeCalendarState({ remote: { items: [{ ...rent, title: "Theirs" }] }, local: { items: [{ ...rent, title: "Mine" }] }, pending: { items: ["rent"] } }).items[0].title, "Mine");

// Unticking on this device is kept, and an untick that removed the key wins too.
assert.deepEqual(mergeCalendarState({ remote: { items: [], completed: { k: true, j: true } }, local: { items: [], completed: { k: false } }, pending: { done: ["k", "j"] } }).completed, { k: false });

// A copy saved before pending changes were tracked: device-only entries count as not synced.
assert.deepEqual(pendingFromUntrackedCopy({ items: [rent, vet], completed: { a: true, b: true } }, { items: [rent], completed: { a: true } }), { items: ["vet"], done: ["b"] });
console.log("Calendar merge rules passed.");

// --- The real component against a fake account table ---------------------------
const require = createRequire(import.meta.url);
const React = require("react");
const Renderer = require("react-test-renderer");
globalThis.React = React;
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};
globalThis.window = { confirm: () => true };
const bundle = await build({ entryPoints: [new URL("../src/components/gentle-calendar.jsx", import.meta.url).pathname], bundle: true, write: false, format: "cjs", platform: "node", jsx: "transform", logLevel: "silent" });
const mod = { exports: {} };
new Function("module", "exports", "require", bundle.outputFiles[0].text)(mod, mod.exports, require);
const { GentleCalendar } = mod.exports;

function fakeClient(rows) {
  const calls = { reads: 0, writes: [] };
  const client = {
    calls,
    failRead: false,
    from() {
      return {
        select() { return { eq: () => ({ maybeSingle: async () => { calls.reads += 1; if (client.failRead) return { data: null, error: { message: "offline" } }; return { data: rows.row ? JSON.parse(JSON.stringify(rows.row)) : null, error: null }; } }) }; },
        upsert: async (payload) => { calls.writes.push(payload); rows.row = { items: payload.items, completed: payload.completed }; return { error: null }; },
      };
    },
  };
  return client;
}
const settle = async () => { for (let i = 0; i < 6; i += 1) await Renderer.act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); }); };
const user = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const key = (part) => `plushlife:gentle-calendar:v2:${user}:${part}`;
const textOf = (tree) => JSON.stringify(tree.toJSON());
const byLabel = (tree, label) => tree.root.find((node) => node.props && node.props["aria-label"] === label);
const buttonText = (tree, words) => tree.root.find((node) => node.type === "button" && JSON.stringify(node.props.children).includes(words));

// 1a: an upload that failed leaves the change marked; the next load sends it instead of taking the account copy.
{
  store.clear();
  const rows = { row: { items: [rent], completed: {} } };
  store.set(key("items"), JSON.stringify([rent, vet]));
  store.set(key("done"), JSON.stringify({}));
  store.set(key("pending"), JSON.stringify({ items: ["vet"], done: [] }));
  const client = fakeClient(rows);
  let tree;
  await Renderer.act(async () => { tree = Renderer.create(React.createElement(GentleCalendar, { userId: user, client })); });
  await settle();
  assert.equal(client.calls.writes.length, 1, "unsynced device changes are sent after the load");
  assert.deepEqual(rows.row.items.map((item) => item.id).sort(), ["rent", "vet"], "the device-only reminder is not lost");
  assert.deepEqual(JSON.parse(store.get(key("pending"))), { items: [], done: [] }, "the pending mark clears once the account has it");
  Renderer.act(() => tree.unmount());
}

// 1a (upgrade): a copy saved before pending marks existed still sends its device-only reminders.
{
  store.clear();
  const rows = { row: { items: [rent], completed: {} } };
  store.set(key("items"), JSON.stringify([rent, vet]));
  const client = fakeClient(rows);
  let tree;
  await Renderer.act(async () => { tree = Renderer.create(React.createElement(GentleCalendar, { userId: user, client })); });
  await settle();
  assert.deepEqual(rows.row.items.map((item) => item.id).sort(), ["rent", "vet"]);
  Renderer.act(() => tree.unmount());
}

// Clean device copy: the account row wins, nothing is written.
{
  store.clear();
  const rows = { row: { items: [bins], completed: {} } };
  store.set(key("items"), JSON.stringify([rent]));
  store.set(key("pending"), JSON.stringify({ items: [], done: [] }));
  const client = fakeClient(rows);
  let tree;
  await Renderer.act(async () => { tree = Renderer.create(React.createElement(GentleCalendar, { userId: user, client })); });
  await settle();
  assert.equal(client.calls.writes.length, 0);
  assert.deepEqual(JSON.parse(store.get(key("items"))).map((item) => item.id), ["bins"]);
  Renderer.act(() => tree.unmount());
}

// 1b: a failed load never writes the device copy over the account row.
{
  store.clear();
  const rows = { row: { items: [rent, bins], completed: {} } };
  store.set(key("pending"), JSON.stringify({ items: [], done: [] }));
  const client = fakeClient(rows);
  client.failRead = true;
  let tree;
  await Renderer.act(async () => { tree = Renderer.create(React.createElement(GentleCalendar, { userId: user, client })); });
  await settle();
  assert.match(textOf(tree), /using device copy/);
  // Add a reminder while the account could not be read.
  Renderer.act(() => { byLabel(tree, "Reminder name").props.onChange({ target: { value: "Call mum" } }); });
  await Renderer.act(async () => { buttonText(tree, "Save calendar reminder").props.onClick(); });
  await settle();
  assert.equal(client.calls.writes.length, 0, "no account write before a successful load");
  assert.deepEqual(rows.row.items.map((item) => item.id), ["rent", "bins"], "the account row is untouched");
  assert.equal(JSON.parse(store.get(key("pending"))).items.length, 1, "the new reminder is marked as not synced");
  // Retry: the load now works and the new reminder is merged in, nothing else is lost.
  client.failRead = false;
  await Renderer.act(async () => { buttonText(tree, "Retry account sync").props.onClick(); });
  await settle();
  assert.equal(client.calls.writes.length, 1);
  assert.deepEqual(rows.row.items.map((item) => item.title), ["Pay rent", "Bins", "Call mum"]);
  Renderer.act(() => tree.unmount());
}

// 1c: another device's change made after this one loaded survives this device's save.
{
  store.clear();
  const rows = { row: { items: [rent], completed: {} } };
  const client = fakeClient(rows);
  let tree;
  await Renderer.act(async () => { tree = Renderer.create(React.createElement(GentleCalendar, { userId: user, client })); });
  await settle();
  rows.row = { items: [rent, bins], completed: { "bins:2026-12-03": true } }; // the other phone saved meanwhile
  Renderer.act(() => { byLabel(tree, "Reminder name").props.onChange({ target: { value: "Water plants" } }); });
  await Renderer.act(async () => { buttonText(tree, "Save calendar reminder").props.onClick(); });
  await settle();
  assert.deepEqual(rows.row.items.map((item) => item.title), ["Pay rent", "Bins", "Water plants"], "both phones' reminders are kept");
  assert.deepEqual(rows.row.completed, { "bins:2026-12-03": true });
  // Removing still works after a merge.
  await Renderer.act(async () => { tree.root.find((node) => node.type === "button" && node.props["aria-label"] === "Remove all occurrences of Pay rent").props.onClick(); });
  await settle();
  assert.deepEqual(rows.row.items.map((item) => item.title), ["Bins", "Water plants"], "a removal is not undone by the merge");
  Renderer.act(() => tree.unmount());
}

// 1d: browsing to another day while editing does not move the series.
{
  store.clear();
  const today = new Date();
  const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const start = iso(today);
  const rows = { row: { items: [{ id: "walk", title: "Walk", date: start, repeat: "once", time: "", category: "life", important: false }], completed: {} } };
  const client = fakeClient(rows);
  let tree;
  await Renderer.act(async () => { tree = Renderer.create(React.createElement(GentleCalendar, { userId: user, client })); });
  await settle();
  Renderer.act(() => { buttonText(tree, "Day").props.onClick(); });
  Renderer.act(() => { tree.root.find((node) => node.type === "button" && node.props["aria-label"] === "Edit series Walk").props.onClick(); });
  Renderer.act(() => { byLabel(tree, "Next period").props.onClick(); });
  Renderer.act(() => { byLabel(tree, "Next period").props.onClick(); });
  assert.notEqual(byLabel(tree, "Calendar selected date").props.value, start, "the calendar moved on");
  assert.equal(byLabel(tree, "Series start date").props.value, start, "the edit form keeps the series' own day");
  Renderer.act(() => { byLabel(tree, "Reminder name").props.onChange({ target: { value: "Evening walk" } }); });
  await Renderer.act(async () => { buttonText(tree, "Save series changes").props.onClick(); });
  await settle();
  const saved = rows.row.items.find((item) => item.id === "walk");
  assert.equal(saved.title, "Evening walk");
  assert.equal(saved.date, start, "saving an edit keeps the series on its own day");
  Renderer.act(() => tree.unmount());
}
console.log("Calendar sync component checks passed (dirty copy, failed load, merge, edit date).");
