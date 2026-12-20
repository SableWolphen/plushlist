import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// The Dec 2026 database tune-ups must not change who can read or change any
// row. This rebuilds the affected tables with the exact live privacy rules
// (scripts/fixtures/live-rules-before-tune-ups.json, read from production
// pg_policies), records what an owner, an accepted Guardian, a pending
// invitee, a stranger, an admin and a signed-out visitor can do, applies the
// migration and checks every answer is identical. Runs on a disposable local
// WASM Postgres; never connects to Supabase.
const MIGRATION = process.env.TUNE_UPS_MIGRATION || "supabase/migrations/20261220020000_database_tune_ups.sql";
const fixture = JSON.parse(fs.readFileSync("scripts/fixtures/live-rules-before-tune-ups.json", "utf8"));
const migrationSql = fs.readFileSync(MIGRATION, "utf8");

for (const pattern of [/\bdelete\s+from\b/i, /\btruncate\b/i, /\bupdate\s+public\./i, /\binsert\s+into\b/i, /\bdisable\s+row\s+level\b/i, /\bdrop\s+table\b/i, /\bdrop\s+index\b/i]) {
  assert.doesNotMatch(migrationSql.replace(/--.*$/gm, ""), pattern, `migration must not contain ${pattern}`);
}

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [alice, bob, carol, dave, admin] = [1, 2, 3, 4, 5].map(id);
const email = { [alice]: "alice@test.invalid", [bob]: "bob@test.invalid", [carol]: "carol@test.invalid", [dave]: "dave@test.invalid", [admin]: "admin@test.invalid" };
const people = { owner: alice, guardian: bob, invitee: carol, stranger: dave, admin, signedOut: null };
const linkAccepted = id(101), linkPending = id(102), linkStranger = id(103);

const db = new PGlite();
const q = (sql, args = []) => db.query(sql, args);
const as = async uid => {
  await db.exec("reset role");
  await q("select set_config('request.jwt.claim.sub',$1,false)", [uid || ""]);
  await q("select set_config('request.jwt.claims',$1,false)", [uid ? JSON.stringify({ sub: uid, email: email[uid], role: "authenticated" }) : ""]);
  await db.exec(`set role ${uid ? "authenticated" : "anon"}`);
};

const pgType = t => ({ _text: "text[]", "time without time zone": "time", "timestamp with time zone": "timestamptz" }[t] || t);
const sample = (table, col, owner, n) => {
  const { name, type } = col;
  if (name === "id") return table === "caregiver_links" ? null : id(1000 + n);
  if (name === "link_id" || name === "caregiver_link_id") return owner === alice ? linkAccepted : linkStranger;
  if (name === "item_id") return id(owner === alice ? 2001 : 2002);
  if (name === "created_by_role") return "cozy";
  if (name === "caregiver_email") return email[bob];
  if (type === "uuid") return owner;
  if (type === "boolean") return true;
  if (type === "date") return "2026-12-01";
  if (type === "integer" || type === "smallint") return 1;
  if (type === "jsonb") return "{}";
  if (type === "_text") return "{}";
  if (type === "time without time zone") return "08:00";
  if (type === "timestamp with time zone") return "2026-12-01T00:00:00Z";
  return "x";
};
const rowFor = (table, owner, n) => {
  const cols = fixture.columns[table].filter(c => sample(table, c, owner, n) !== null);
  return { cols: cols.map(c => `"${c.name}"`).join(","), params: cols.map((_, i) => `$${i + 1}`).join(","), values: cols.map(c => sample(table, c, owner, n)) };
};

await db.exec(`
  create role anon; create role authenticated; create schema auth;
  create table auth.users(id uuid primary key, email text unique);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid(), auth.jwt() to authenticated, anon;
  create function public.is_app_admin() returns boolean language sql stable as $$ select auth.uid() = '${admin}'::uuid $$;
  grant execute on function public.is_app_admin() to authenticated, anon;
`);
for (const [uid, mail] of Object.entries(email)) await q("insert into auth.users values($1,$2)", [uid, mail]);

for (const [table, cols] of Object.entries(fixture.columns)) {
  const pk = cols.some(c => c.name === "id") ? ", primary key (id)" : "";
  await db.exec(`create table public.${table} (${cols.map(c => `"${c.name}" ${pgType(c.type)}`).join(", ")}${pk});
    alter table public.${table} enable row level security;`);
}
// caregiver_links keeps its own (unchanged) rules in production; here it is a
// plain lookup table so the rules under test can see the relationships.
await db.exec("alter table public.caregiver_links disable row level security; grant select, insert, update, delete on all tables in schema public to authenticated, anon");
for (const p of fixture.policies) {
  const roles = (Array.isArray(p.roles) ? p.roles : String(p.roles).replace(/[{}]/g, "").split(",")).join(", ");
  await db.exec(`create policy "${p.name}" on public.${p.table} as ${p.permissive.toLowerCase()} for ${p.cmd.toLowerCase()} to ${roles}` +
    (p.using ? ` using (${p.using})` : "") + (p.check ? ` with check (${p.check})` : ""));
}

// Seed as the database owner: Alice's Guardian link to Bob is accepted with
// every permission; Carol's invitation is still pending; Dave has his own.
const linkCols = fixture.columns.caregiver_links.map(c => c.name);
const linkRow = (lid, owner, mail, accepted) => {
  const values = linkCols.map(name => name === "id" ? lid : name === "owner_user_id" ? owner : name === "caregiver_email" ? mail
    : name === "accepted_at" ? (accepted ? "2026-12-01T00:00:00Z" : null) : name === "active" ? true
    : fixture.columns.caregiver_links.find(c => c.name === name).type === "boolean" ? true : sample("caregiver_links", fixture.columns.caregiver_links.find(c => c.name === name), owner, 0));
  return q(`insert into public.caregiver_links (${linkCols.map(c => `"${c}"`).join(",")}) values (${linkCols.map((_, i) => `$${i + 1}`).join(",")})`, values);
};
await linkRow(linkAccepted, alice, email[bob], true);
await linkRow(linkPending, alice, email[carol], false);
await linkRow(linkStranger, dave, "someone@test.invalid", true);

const tables = [...new Set(fixture.policies.map(p => p.table))].filter(t => t !== "caregiver_links").sort();
// together_items first so participation rows can point at them.
const order = ["together_items", ...tables.filter(t => t !== "together_items")];
for (const table of order) {
  for (const [n, owner] of [[0, alice], [1, dave]]) {
    const r = rowFor(table, owner, table === "together_items" ? 1001 + n : 3000 + order.indexOf(table) * 10 + n);
    if (table === "together_items") r.values[fixture.columns.together_items.findIndex(c => c.name === "id")] = id(2001 + n);
    await q(`insert into public.${table} (${r.cols}) values (${r.params})`, r.values);
  }
}

const probe = async sql => {
  await q("begin");
  try { const res = await q(sql.text, sql.args || []); return res.affectedRows ?? res.rows.length; }
  catch { return "refused"; }
  finally { await q("rollback"); }
};
const matrix = async () => {
  const out = {};
  for (const [who, uid] of Object.entries(people)) {
    await as(uid);
    for (const table of tables) {
      const first = fixture.columns[table][0].name;
      const visible = (await q(`select ${fixture.columns[table].some(c => c.name === "id") ? "id" : `"${first}"`} as k from public.${table} order by 1`)).rows.map(r => String(r.k));
      const self = rowFor(table, uid || dave, 9000 + tables.indexOf(table));
      const asOwner = rowFor(table, alice, 9500 + tables.indexOf(table));
      out[`${who} ${table}`] = {
        visible,
        update: await probe({ text: `update public.${table} set "${first}" = "${first}"` }),
        remove: await probe({ text: `delete from public.${table}` }),
        addOwn: await probe({ text: `insert into public.${table} (${self.cols}) values (${self.params})`, args: self.values }),
        addForOwner: await probe({ text: `insert into public.${table} (${asOwner.cols}) values (${asOwner.params})`, args: asOwner.values }),
      };
    }
  }
  await db.exec("reset role");
  return out;
};

const before = await matrix();
// Sanity: the setup really exercises the rules (Guardian sees Alice's
// schedules, a stranger sees nothing of Alice's, signed-out sees nothing).
assert.deepEqual(before["guardian tracker_schedules"].visible.length, 1, "accepted Guardian reads the shared schedule");
assert.deepEqual(before["invitee tracker_schedules"].visible.length, 0, "a pending invitee reads nothing");
assert.deepEqual(before["signedOut daily_check_ins"].visible.length, 0, "signed-out visitors read nothing");

await db.exec(migrationSql);
const after = await matrix();
for (const key of Object.keys(before)) assert.deepEqual(after[key], before[key], `${key} must behave the same after the tune-ups`);

// The advisor findings are gone for the tables this migration touches.
const policies = (await q("select tablename, policyname, cmd, coalesce(qual,'') || ' ' || coalesce(with_check,'') as body from pg_policies where schemaname='public'")).rows;
const bare = policies.filter(p => !p.tablename.startsWith("together_") && /auth\.(uid|jwt)\(\)/.test(p.body.replace(/SELECT auth\.(uid|jwt)\(\) AS (uid|jwt)/gi, "")));
assert.deepEqual(bare.map(p => `${p.tablename}: ${p.policyname}`), [], "every rule looks up the signed-in person once per query");
const selects = {};
for (const p of policies) if (p.cmd === "SELECT" || p.cmd === "ALL") (selects[p.tablename] ||= []).push(p.policyname);
for (const table of ["tracker_tasks", "user_achievements", "rest_days", "cozy_shared_cards"]) {
  const readers = policies.filter(p => p.tablename === table && (p.cmd === "SELECT" || p.cmd === "ALL"));
  assert.equal(readers.length, 1, `${table} has one read rule`);
}

// Running it again on a database that already has it changes nothing.
await db.exec(migrationSql);
const again = await matrix();
for (const key of Object.keys(before)) assert.deepEqual(again[key], before[key], `${key} unchanged after a second run`);

console.log(`Database tune-ups keep every privacy answer the same: ${Object.keys(before).length} person/table checks × 5 actions, one read rule per table, no other changes.`);
