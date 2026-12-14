import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Each person's rows stay theirs. Runs the migration that records the live
// privacy rules (audit 17.7) against a disposable local WASM PostgreSQL
// database and checks that one account cannot read, add, change or remove
// another account's rows (audit 18.2). Never connects to the configured
// Supabase project, its users or its data.
const MIGRATION = "supabase/migrations/20261213230000_record_live_privacy_rules.sql";
const migrationSql = fs.readFileSync(MIGRATION, "utf8");

// The migration only records rules. It must never touch data or drop anything.
for (const pattern of [/\bdrop\b/i, /\bdelete\s+from\b/i, /\btruncate\b/i, /\bupdate\s+public\./i, /\binsert\s+into\b/i, /\bdisable\s+row\s+level\b/i]) {
  assert.doesNotMatch(migrationSql.replace(/--.*$/gm, ""), pattern, `migration must not contain ${pattern}`);
}

const db = new PGlite();
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [alice, bob, invitee, stranger] = [1, 2, 3, 4].map(id);
const email = { [alice]: "alice@test.invalid", [bob]: "bob@test.invalid", [invitee]: "invitee@test.invalid", [stranger]: "stranger@test.invalid" };
const query = (sql, args = []) => db.query(sql, args);
const as = async uid => {
  await db.exec("reset role");
  await query("select set_config('request.jwt.claim.sub',$1,false)", [uid || ""]);
  await query("select set_config('request.jwt.claims',$1,false)", [uid ? JSON.stringify({ sub: uid, email: email[uid], role: "authenticated" }) : ""]);
  await db.exec(`set role ${uid ? "authenticated" : "anon"}`);
};
const rows = async (sql, args = []) => (await query(sql, args)).rows;
const changed = async (sql, args = []) => (await query(sql, args)).affectedRows ?? 0;
let checks = 0;
const check = (actual, expected, label) => { assert.deepEqual(actual, expected, label); checks++; };
const rejects = async (sql, args, label) => { await assert.rejects(query(sql, args), undefined, label); checks++; };

// Tables whose rows belong to one person through user_id.
const OWNER_TABLES = {
  app_preferences: { columns: "user_id, value", values: uid => [uid, "cozy"], set: "value = 'changed'" },
  private_notes: { columns: "user_id, body", values: uid => [uid, "private"], set: "body = 'changed'" },
  push_subscriptions: { columns: "user_id, endpoint", values: uid => [uid, `https://push.test.invalid/${uid}`], set: "endpoint = 'changed'" },
  tracker_progress: { columns: "user_id, task_key, completed", values: uid => [uid, "water", true], set: "completed = false" },
};

try {
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key, email text unique);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true), '')::jsonb
    $$;
    grant usage on schema auth to authenticated, anon;
    grant execute on function auth.uid(), auth.jwt() to authenticated, anon;

    create table public.app_preferences(user_id uuid primary key references auth.users(id), value text);
    create table public.private_notes(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id), body text not null);
    create table public.push_subscriptions(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id), endpoint text not null);
    create table public.tracker_progress(user_id uuid not null references auth.users(id), task_key text not null, completed boolean not null default false, primary key(user_id, task_key));
    create table public.notification_deliveries(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id), kind text not null);
    create table public.caregiver_links(
      id uuid primary key default gen_random_uuid(), owner_user_id uuid not null references auth.users(id),
      caregiver_email text not null, active boolean not null default true, accepted_at timestamptz,
      can_suggest_tasks boolean not null default false, can_view_progress boolean not null default false);
    create table public.task_suggestions(id uuid primary key default gen_random_uuid(), owner_user_id uuid not null references auth.users(id), caregiver_user_id uuid not null references auth.users(id), task text not null, status text not null default 'new');
    grant select, insert, update, delete on all tables in schema public to authenticated, anon;
  `);
  for (const uid of [alice, bob, invitee, stranger]) await query("insert into auth.users values($1,$2)", [uid, email[uid]]);

  await db.exec(migrationSql);
  const countRules = async () => (await rows("select count(*)::int as n from pg_policies where schemaname = 'public'"))[0].n;
  const rulesAfterFirstRun = await countRules();
  check(rulesAfterFirstRun, 19, "the migration records all 19 live rules");
  // Running it again (as on the live database, where every rule exists) adds nothing.
  await db.exec(migrationSql);
  check(await countRules(), rulesAfterFirstRun, "a second run changes nothing");
  const rlsOff = await rows("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
  check(rlsOff, [], "row level security is on for every table");
  // The read rules for habit progress and suggestions are already in the
  // repository (and live); added here, as they are live, so the checks below
  // see the rows.
  await db.exec(`create policy "Owners and permitted caretakers read tracker progress" on public.tracker_progress for select to authenticated
    using ((select auth.uid()) = user_id or exists (select 1 from public.caregiver_links link
      where link.owner_user_id = tracker_progress.user_id and link.active and link.accepted_at is not null and link.can_view_progress
        and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))))`);
  await db.exec(`create policy "Owners and suggesting caretakers read suggestions" on public.task_suggestions for select to authenticated
    using ((select auth.uid()) = owner_user_id or ((select auth.uid()) = caregiver_user_id and exists (select 1 from public.caregiver_links link
      where link.owner_user_id = task_suggestions.owner_user_id and link.active and link.accepted_at is not null
        and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', '')))))`);

  // Each person adds their own row in every owner table.
  for (const uid of [alice, bob]) {
    await as(uid);
    for (const [table, spec] of Object.entries(OWNER_TABLES)) {
      const vals = spec.values(uid);
      await query(`insert into public.${table}(${spec.columns}) values(${vals.map((_, i) => `$${i + 1}`).join(",")})`, vals);
    }
  }
  for (const [table, spec] of Object.entries(OWNER_TABLES)) {
    await as(alice);
    check((await rows(`select user_id from public.${table}`)).map(r => r.user_id), [alice], `${table}: Alice sees only her row`);
    check(await changed(`update public.${table} set ${spec.set} where user_id = $1`, [bob]), 0, `${table}: Alice cannot change Bob's row`);
    check(await changed(`delete from public.${table} where user_id = $1`, [bob]), 0, `${table}: Alice cannot remove Bob's row`);
    const forged = spec.values(bob).map((v, i) => (i === 0 ? bob : typeof v === "string" ? `${v}-forged` : v));
    await rejects(`insert into public.${table}(${spec.columns}) values(${forged.map((_, i) => `$${i + 1}`).join(",")})`, forged, `${table}: Alice cannot add a row as Bob`);
    await rejects(`update public.${table} set user_id = $1 where user_id = $2`, [bob, alice], `${table}: Alice cannot hand her row to Bob`);
    await as(stranger);
    check(await rows(`select user_id from public.${table}`), [], `${table}: a signed-in stranger sees nothing`);
    await as(null);
    check(await rows(`select user_id from public.${table}`), [], `${table}: a signed-out visitor sees nothing`);
    await as(bob);
    check((await rows(`select user_id from public.${table}`)).map(r => r.user_id), [bob], `${table}: Bob still has his row`);
  }
  await as(alice);
  check(await changed("delete from public.private_notes where user_id = $1", [alice]), 1, "Alice can remove her own private note");

  // Delivery records are written by the server only; people can read their own.
  await db.exec("reset role");
  await query("insert into public.notification_deliveries(user_id, kind) values($1,'reminder'),($2,'reminder')", [alice, bob]);
  await as(alice);
  check((await rows("select user_id from public.notification_deliveries")).map(r => r.user_id), [alice], "Alice reads only her own deliveries");
  await rejects("insert into public.notification_deliveries(user_id, kind) values($1,'reminder')", [alice], "people cannot write delivery records");
  check(await changed("delete from public.notification_deliveries"), 0, "people cannot remove delivery records");

  // Guardian invitations: the owner manages them; the invited adult can see an
  // active invitation addressed to them, and nobody else can.
  await as(alice);
  const [link] = await rows("insert into public.caregiver_links(owner_user_id, caregiver_email, accepted_at, can_suggest_tasks) values($1,'Invitee@Test.Invalid',now(),true) returning id", [alice]);
  await rejects("insert into public.caregiver_links(owner_user_id, caregiver_email) values($1,'stranger@test.invalid')", [bob], "nobody can invite on someone else's behalf");
  await as(invitee);
  check((await rows("select id from public.caregiver_links")).map(r => r.id), [link.id], "the invited adult sees the invitation addressed to them");
  check(await changed("update public.caregiver_links set can_suggest_tasks = false"), 0, "the invited adult cannot change the invitation");
  check(await changed("delete from public.caregiver_links"), 0, "the invited adult cannot remove the invitation");
  await as(stranger);
  check(await rows("select id from public.caregiver_links"), [], "a stranger sees no invitations");
  await as(alice);
  check(await changed("update public.caregiver_links set active = false where id = $1", [link.id]), 1, "the owner can pause the invitation");
  await as(invitee);
  check(await rows("select id from public.caregiver_links"), [], "a paused invitation is hidden from the invited adult");

  // Task suggestions: only the person they were made for can change or remove them.
  await as(alice);
  check(await changed("update public.caregiver_links set active = true where id = $1", [link.id]), 1, "the owner can resume the invitation");
  await db.exec("reset role");
  await query("insert into public.task_suggestions(owner_user_id, caregiver_user_id, task) values($1,$2,'Drink water')", [alice, invitee]);
  await as(invitee);
  check((await rows("select task from public.task_suggestions")).map(r => r.task), ["Drink water"], "the Guardian can see the suggestion they made");
  check(await changed("update public.task_suggestions set status = 'accepted'"), 0, "the Guardian cannot accept their own suggestion");
  check(await changed("delete from public.task_suggestions"), 0, "the Guardian cannot remove a suggestion");
  await as(bob);
  check(await changed("update public.task_suggestions set status = 'accepted'"), 0, "another person cannot change the suggestion");
  await as(alice);
  check(await changed("update public.task_suggestions set status = 'accepted' where owner_user_id = $1", [alice]), 1, "the owner can accept a suggestion");
  check(await changed("delete from public.task_suggestions where owner_user_id = $1", [alice]), 1, "the owner can remove a suggestion");

  console.log(`live privacy rules: ${checks} checks passed`);
} finally {
  await db.close();
}
