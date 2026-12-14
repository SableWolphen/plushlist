// The habit coach copy and the notification interaction log are kept per
// signed-in account, an old shared copy moves to the first account that reads
// it, and sign-out / account deletion clear what they should.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  HABIT_COACH_KEY, NOTIFICATION_EVENTS_KEY, accountDeviceKey, resolveAccountDeviceKey,
  readAccountDeviceJson, writeAccountDeviceJson, readAccountDeviceRaw, writeAccountDeviceRaw, clearAccountDeviceData,
} from "../src/account-device-storage.mjs";

const ALICE = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const BOB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const AUTH = "sb-pvitdhixycegmcovapyh-auth-token";
function memoryStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}
const session = (id) => JSON.stringify({ access_token: "token", user: { id } });

assert.equal(accountDeviceKey(HABIT_COACH_KEY, ALICE), `plushlife:habit-coach:v1:${ALICE}`);
assert.equal(accountDeviceKey(HABIT_COACH_KEY, null), null);
assert.equal(accountDeviceKey(HABIT_COACH_KEY, "x"), null);

// A Monday dismissal from an earlier version applies once. A new dismissal
// stays with its owner and does not hide another account's Monday greeting.
{
  const week = "plushlife:weekly-kickoff-done:2026-12-14";
  const next = "plushlife:weekly-kickoff-done:2026-12-21";
  const store = memoryStorage({ [week]: "1" });
  assert.equal(readAccountDeviceRaw(week, store, ALICE), "1");
  assert.equal(readAccountDeviceRaw(week, store, BOB), null);
  assert.equal(readAccountDeviceRaw(next, store, ALICE), null);
  assert.equal(writeAccountDeviceRaw(next, "1", store, BOB), true);
  assert.equal(readAccountDeviceRaw(next, store, ALICE), null);
  assert.equal(readAccountDeviceRaw(next, store, BOB), "1");
}

// One-time move of the shared copy to the account signed in when it is first read.
{
  const store = memoryStorage({ [HABIT_COACH_KEY]: JSON.stringify({ goals: { walk: 3 } }), [AUTH]: session(ALICE) });
  assert.deepEqual(readAccountDeviceJson(HABIT_COACH_KEY, {}, store), { goals: { walk: 3 } }, "Alice keeps her existing habit data");
  assert.equal(store.getItem(HABIT_COACH_KEY), null, "the shared key is gone after the move");
  assert.ok(store.getItem(`${HABIT_COACH_KEY}:${ALICE}`));
  // Bob signs in next on the same phone: he does not see Alice's data.
  store.setItem(AUTH, session(BOB));
  assert.deepEqual(readAccountDeviceJson(HABIT_COACH_KEY, {}, store), {}, "the next account starts empty");
  assert.equal(writeAccountDeviceJson(HABIT_COACH_KEY, { goals: { read: 1 } }, store), true);
  assert.deepEqual(readAccountDeviceJson(HABIT_COACH_KEY, {}, store, ALICE), { goals: { walk: 3 } }, "Alice's copy is untouched by Bob");
}
// An account copy that already exists is never replaced by a shared one.
{
  const store = memoryStorage({ [HABIT_COACH_KEY]: "{\"old\":true}", [`${HABIT_COACH_KEY}:${ALICE}`]: "{\"mine\":true}" });
  assert.equal(resolveAccountDeviceKey(HABIT_COACH_KEY, store, ALICE), `${HABIT_COACH_KEY}:${ALICE}`);
  assert.equal(readAccountDeviceRaw(HABIT_COACH_KEY, store, ALICE), "{\"mine\":true}");
  assert.equal(store.getItem(HABIT_COACH_KEY), null);
}
// Signed out: nothing is read or written, and the shared copy is not handed to anyone.
{
  const store = memoryStorage({ [HABIT_COACH_KEY]: "{\"old\":true}" });
  assert.equal(readAccountDeviceRaw(HABIT_COACH_KEY, store), null);
  assert.equal(writeAccountDeviceRaw(HABIT_COACH_KEY, "{}", store), false);
  assert.equal(store.getItem(HABIT_COACH_KEY), "{\"old\":true}");
  assert.equal([...store.map.keys()].length, 1);
}
// Sign-out clears the interaction log and any shared copy; the account's own
// habit coach copy stays (it is not stored anywhere else). Deletion clears all.
{
  const store = memoryStorage({
    [HABIT_COACH_KEY]: "{}", [NOTIFICATION_EVENTS_KEY]: "[]",
    [`${HABIT_COACH_KEY}:${ALICE}`]: "{}", [`${NOTIFICATION_EVENTS_KEY}:${ALICE}`]: "[]",
    [`${HABIT_COACH_KEY}:${BOB}`]: "{}", [`${NOTIFICATION_EVENTS_KEY}:${BOB}`]: "[]",
  });
  clearAccountDeviceData(store, ALICE, { keepHabitCoach: true });
  assert.deepEqual([...store.map.keys()].sort(), [`${HABIT_COACH_KEY}:${ALICE}`, `${HABIT_COACH_KEY}:${BOB}`, `${NOTIFICATION_EVENTS_KEY}:${BOB}`].sort());
  clearAccountDeviceData(store, ALICE);
  assert.deepEqual([...store.map.keys()].sort(), [`${HABIT_COACH_KEY}:${BOB}`, `${NOTIFICATION_EVENTS_KEY}:${BOB}`].sort(), "deletion removes only this account's copies");
}

// No code path reads or writes the shared keys directly any more.
const root = path.resolve(new URL("..", import.meta.url).pathname);
const sources = [];
const walk = (dir) => { for (const name of fs.readdirSync(dir)) { const full = path.join(dir, name); if (fs.statSync(full).isDirectory()) walk(full); else if (/\.(jsx?|mjs)$/.test(name)) sources.push(full); } };
walk(path.join(root, "src"));
for (const file of sources) {
  const text = fs.readFileSync(file, "utf8");
  const rel = path.relative(root, file);
  assert.doesNotMatch(text, /localStorage\.(get|set)Item\(\s*HABIT_STATE_KEY\s*[,)]/, `${rel} must use the account copy of the habit coach`);
  assert.doesNotMatch(text, /localStorage\.(get|set)Item\(\s*["']plushlife:(habit-coach|notification-events):v1["']/, `${rel} must use the account copy`);
}
const weekly = fs.readFileSync(path.join(root, "assets/weekly-reflection-window.js"), "utf8");
assert.match(weekly, /safeJson\(habitStateKey\(\), \{\}\)/);
assert.doesNotMatch(weekly, /safeJson\(HABIT_STATE_KEY/);
const app = fs.readFileSync(path.join(root, "src/app-source.jsx"), "utf8");
const signOut = app.slice(app.indexOf("Cancel pending device-local reminders before clearing"), app.indexOf("const preferenceSaveChainRef"));
assert.match(signOut, /clearAccountDeviceData\(window\.localStorage, user\?\.id, \{ keepHabitCoach: true \}\)/, "sign-out clears this account's interaction log");
console.log("Per-account habit coach and notification log storage checks passed.");
