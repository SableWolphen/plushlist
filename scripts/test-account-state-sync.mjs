import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { cloudKeyFor, localKeyFor, planSync, mergeRoom, startAccountStateSync, GLOBAL_KEYS } from "../src/account-state-sync.mjs";

// Device-saved data follows the account: rewards, room, outfits, Habit
// Studio, Plus extras and personal choices back up to public.account_state
// and come back on a new device. Nothing is silently lost, and one account
// never sees another's rows.
const A = "94521d6f-6328-4bbd-8471-947896cd651f", B = "11111111-2222-4333-8444-555555555555";

// --- which keys follow the account -----------------------------------------
assert.equal(cloudKeyFor(`plushlife:account:${A}:room:v1`, A), "plushlife:account:{uid}:room:v1");
assert.equal(cloudKeyFor(`plushlife:habit-studio:${A}:v1`, A), "plushlife:habit-studio:{uid}:v1");
assert.equal(cloudKeyFor(`plush.plus-depth.v1:${A}:mix`, A), "plush.plus-depth.v1:{uid}:mix");
assert.equal(cloudKeyFor(`plushlist-mascot-${A}`, A), "plushlist-mascot-{uid}");
assert.equal(cloudKeyFor("plushlife:appearance-mode:v1", A), "global:plushlife:appearance-mode:v1");
for (const key of ["sb-pvitdhixycegmcovapyh-auth-token", `plushlife:warm-start:v1:${A}:2026-12-19`, `plushlife:profile:v2:${A}:pending`, `plushlist-pending-${A}`, `plushlife:account-state-meta:v1:${A}`, "plushlife:device-id:v1"])
  assert.equal(cloudKeyFor(key, A), null, `${key} stays on the device`);
assert.equal(cloudKeyFor(`plushlife:account:${B}:room:v1`, A), null, "another account's data on this device is never uploaded");
assert.equal(localKeyFor("plushlife:account:{uid}:room:v1", B), `plushlife:account:${B}:room:v1`);
assert.equal(localKeyFor("backup:abc:plushlife:account:{uid}:room:v1", A), null, "backups are never written back over device data");
assert.equal(localKeyFor("global:something-else", A), null);
assert.ok(GLOBAL_KEYS.includes("plushlife:appearance-mode:v1"));

// --- merging --------------------------------------------------------------
const room = (days, owned, spent, extra = {}) => JSON.stringify({ days, owned, layout: {}, spent, ...extra });
const merged = JSON.parse(mergeRoom(
  room({ "2026-12-18": { steps: 5, hello: 1 } }, ["clip"], 30, { wear: "clip" }),
  room({ "2026-12-18": { steps: 3 }, "2026-12-19": { steps: 2 } }, ["beanie"], 40, { wear: "beanie" })));
assert.deepEqual(merged.days, { "2026-12-18": { steps: 5, hello: 1 }, "2026-12-19": { steps: 2 } }, "earned credits never go down");
assert.deepEqual(merged.owned.sort(), ["beanie", "clip"], "items bought on either device are kept");
assert.equal(merged.spent, 40);
assert.equal(merged.wear, "beanie", "the newer outfit choice wins");

const local = entries => new Map(Object.entries(entries));
let plan = planSync(local({ "k1": { value: "a", at: 5 } }), []);
assert.deepEqual(plan.toCloud.map(r => [r.key, r.value]), [["k1", "a"]], "new device data uploads");
plan = planSync(local({}), [{ key: "k1", value: "cloud", updated_at: "2026-12-19T00:00:00Z" }]);
assert.deepEqual(plan.toLocal.map(r => [r.key, r.value]), [["k1", "cloud"]], "a new device downloads account data");
plan = planSync(local({ k1: { value: "newer", at: Date.parse("2026-12-20T00:00:00Z") } }), [{ key: "k1", value: "older", updated_at: "2026-12-19T00:00:00Z" }]);
assert.deepEqual([plan.toLocal.length, plan.toCloud[0]?.value], [0, "newer"], "the newer device change wins");
plan = planSync(local({ k1: { value: "older", at: Date.parse("2026-12-18T00:00:00Z") } }), [{ key: "k1", value: "newer", updated_at: "2026-12-19T00:00:00Z" }]);
assert.deepEqual([plan.toLocal[0]?.value, plan.toCloud.length], ["newer", 0], "the newer account copy wins");
plan = planSync(local({ k1: { value: "unknown-age", at: 0 } }), [{ key: "k1", value: "account", updated_at: "2026-12-19T00:00:00Z" }], "dev1");
assert.equal(plan.toLocal[0].value, "account");
assert.deepEqual(plan.toCloud.map(r => [r.key, r.value]), [["backup:dev1:k1", "unknown-age"]], "conflicting older device data is kept as a backup, not lost");
const roomKey = "plushlife:account:{uid}:room:v1";
plan = planSync(local({ [roomKey]: { value: room({ d: { steps: 1 } }, ["a"], 0), at: 0 } }), [{ key: roomKey, value: room({ d: { steps: 4 } }, ["b"], 10), updated_at: "2026-12-19T00:00:00Z" }]);
assert.deepEqual(JSON.parse(plan.toLocal[0].value).owned.sort(), ["a", "b"], "rewards from both devices are combined");
assert.equal(plan.toCloud.length, 1);

// --- browser runtime ----------------------------------------------------------
class FakeStorage {
  constructor() { this.map = new Map(); }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(String(k), String(v)); }
  removeItem(k) { this.map.delete(k); }
}
const tokenFor = userId => JSON.stringify({ access_token: "header.payload.sig", user: { id: userId } });
function device(cloudRows) {
  // A fresh prototype per device so patches never leak between fake devices.
  class S extends FakeStorage {}
  for (const name of ["setItem", "removeItem"]) S.prototype[name] = FakeStorage.prototype[name];
  const storage = new S(), session = new FakeStorage();
  let reloads = 0;
  const calls = [];
  const win = { localStorage: storage, sessionStorage: session, location: { reload() { reloads++; } }, addEventListener() {}, document: { addEventListener() {}, visibilityState: "visible" } };
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    const auth = options.headers?.Authorization;
    if ((options.method || "GET") === "GET") {
      const user = decodeURIComponent(url.match(/user_id=eq\.([^&]+)/)[1]);
      return { ok: true, json: async () => cloudRows.filter(r => r.user_id === user) };
    }
    for (const row of JSON.parse(options.body)) {
      const existing = cloudRows.find(r => r.user_id === row.user_id && r.key === row.key);
      if (existing) Object.assign(existing, row); else cloudRows.push(row);
    }
    return { ok: !!auth };
  };
  return { storage, win, fetchImpl, calls, reloads: () => reloads };
}
const cloud = [];
const phone = device(cloud);
phone.storage.setItem("sb-pvitdhixycegmcovapyh-auth-token", tokenFor(A));
phone.storage.setItem(`plushlife:account:${A}:room:v1`, room({ "2026-12-19": { steps: 5 } }, ["clip"], 30));
phone.storage.setItem(`plushlife:habit-studio:${A}:v1`, JSON.stringify({ goals: { brush: { minimum: 1 } } }));
phone.storage.setItem(`plushlife:account:${B}:room:v1`, "someone else");
const phoneSync = startAccountStateSync({ win: phone.win, fetchImpl: phone.fetchImpl });
await phoneSync.pull();
assert.deepEqual(cloud.map(r => r.key).sort(), ["plushlife:account:{uid}:room:v1", "plushlife:habit-studio:{uid}:v1"], "existing phone data backs up on first sync; other accounts' data does not");
assert.ok(cloud.every(r => r.user_id === A));
assert.equal(phone.reloads(), 0, "nothing new arrived, so no restart");

phone.storage.setItem(`plush.plus-depth.v1:${A}:mix`, JSON.stringify({ rain: 0.4 }));
phone.storage.setItem("plushlife:warm-start:v1:" + A + ":2026-12-19", "cache");
await phoneSync.flush();
assert.ok(cloud.some(r => r.key === "plush.plus-depth.v1:{uid}:mix"), "a new change uploads");
assert.ok(!cloud.some(r => r.key.includes("warm-start")), "caches stay on the device");
phoneSync.stop();

const laptop = device(cloud);
laptop.storage.setItem("sb-pvitdhixycegmcovapyh-auth-token", tokenFor(A));
const laptopSync = startAccountStateSync({ win: laptop.win, fetchImpl: laptop.fetchImpl });
await laptopSync.pull({ allowReload: true });
assert.equal(JSON.parse(laptop.storage.getItem(`plushlife:account:${A}:room:v1`)).spent, 30, "Stitches spending arrives on a new device");
assert.ok(laptop.storage.getItem(`plushlife:habit-studio:${A}:v1`).includes("brush"), "Habit Studio goals arrive on a new device");
assert.equal(laptop.reloads(), 1, "the app restarts once so screens show the restored data");
await laptopSync.pull({ allowReload: true });
assert.equal(laptop.reloads(), 1, "and only once");
// Signing out clears this account's copies from the device; the backup stays and comes back.
for (const key of [...laptop.storage.map.keys()]) if (key.includes(A)) laptop.storage.removeItem(key);
await laptopSync.flush();
assert.ok(cloud.find(r => r.key === "plush.plus-depth.v1:{uid}:mix").value.includes("rain"), "clearing the device never erases the account backup");
laptop.win.sessionStorage.removeItem(`plushlife:account-state-reloaded:${A}`);
await laptopSync.pull({ allowReload: true });
assert.ok(laptop.storage.getItem(`plushlife:account:${A}:room:v1`), "signing back in restores everything");
laptopSync.stop();

const other = device(cloud);
other.storage.setItem("sb-pvitdhixycegmcovapyh-auth-token", tokenFor(B));
const otherSync = startAccountStateSync({ win: other.win, fetchImpl: other.fetchImpl });
await otherSync.pull({ allowReload: true });
assert.equal(other.storage.getItem(`plushlife:account:${B}:room:v1`), null, "a different account gets nothing from this one");
otherSync.stop();

// --- the table is private to its owner --------------------------------------
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
  insert into auth.users values ('${A}'), ('${B}');
`);
const migration = fs.readFileSync("supabase/migrations/20261220030000_account_state.sql", "utf8");
await db.exec(migration);
await db.exec(migration); // a second run changes nothing
const as = async uid => { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || ""]); await db.exec(`set role ${uid ? "authenticated" : "anon"}`); };
await as(A);
await db.query("insert into public.account_state(user_id,key,value) values ($1,'k','mine')", [A]);
await assert.rejects(db.query("insert into public.account_state(user_id,key,value) values ($1,'k','planted')", [B]), undefined, "cannot write into another account");
await as(B);
assert.equal((await db.query("select * from public.account_state")).rows.length, 0, "another account cannot read it");
assert.equal((await db.query("update public.account_state set value='x'")).affectedRows, 0);
assert.equal((await db.query("delete from public.account_state")).affectedRows, 0);
await as(null);
await assert.rejects(db.query("select * from public.account_state"), undefined, "signed-out visitors have no access");
await db.exec("reset role");
await assert.rejects(db.query("insert into public.account_state(user_id,key,value) values ($1,'big',$2)", [A, "x".repeat(262145)]), undefined, "values are size-limited");
await db.query("delete from auth.users where id=$1", [A]);
assert.equal((await db.query("select count(*)::int n from public.account_state")).rows[0].n, 0, "deleting the account deletes its saved data");

console.log("Account state sync passed: device data backs up and restores, newer changes win, rewards merge, conflicts are kept as backups, caches and other accounts stay local, owner-only table.");
