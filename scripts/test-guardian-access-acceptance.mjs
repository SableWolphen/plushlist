import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Guardian access must come from an active, accepted caregiver link.
// Runs the old live policies and then the real migration file against a
// disposable local WASM PostgreSQL database. Never connects to the configured
// Supabase project, its users or its data.
const MIGRATION = "supabase/migrations/20261212170000_guardian_access_requires_acceptance.sql";
const migrationSql = fs.readFileSync(MIGRATION, "utf8");

// The migration is meant to be non-destructive.
for (const pattern of [/\bdrop\s+table\b/i, /\bdrop\s+column\b/i, /\bdelete\s+from\b/i, /\btruncate\b/i, /\bupdate\s+public\./i]) {
  assert.doesNotMatch(migrationSql.replace(/--.*$/gm, ""), pattern, `migration must not contain ${pattern}`);
}

const db = new PGlite();
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [owner, guardian, noflag, pending, newaddr, visitorOld, visitorNew] = [1, 2, 3, 4, 5, 6, 7].map(id);
const [guardianLink, noflagLink, pendingLink] = [11, 12, 13].map(id);
const email = {
  [owner]: "owner@test.invalid",
  [guardian]: "guardian@test.invalid",
  [noflag]: "noflag@test.invalid",
  [pending]: "pending@test.invalid",
  [newaddr]: "newaddr@test.invalid",
  [visitorOld]: "visitor-old@test.invalid",
  [visitorNew]: "visitor-new@test.invalid",
};
const query = (sql, args = []) => db.query(sql, args);
// Supabase reads the caller from the request.jwt.claims JSON; auth.uid() and
// auth.jwt() below are stubbed to read the same settings.
const as = async uid => {
  await db.exec("reset role");
  await query("select set_config('request.jwt.claim.sub',$1,false)", [uid || ""]);
  await query("select set_config('request.jwt.claims',$1,false)", [uid ? JSON.stringify({ sub: uid, email: email[uid], role: "authenticated" }) : ""]);
  await db.exec(`set role ${uid ? "authenticated" : "anon"}`);
};
const asSuperuserClaiming = async uid => {
  await db.exec("reset role");
  await query("select set_config('request.jwt.claim.sub',$1,false)", [uid]);
  await query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: uid, email: email[uid] })]);
};
const count = async table => (await query(`select count(*)::int as n from public.${table}`)).rows[0].n;
const denied = (sql, args = []) => assert.rejects(query(sql, args));
let checks = 0;
const check = (actual, expected, label) => { assert.deepEqual(actual, expected, label); checks++; };

const READ_TABLES = ["rest_days", "user_achievements", "tracker_profiles", "tracker_progress", "support_notes", "support_rewards", "task_suggestions", "guardian_support_requests"];
const readsOf = async uid => {
  await as(uid);
  const result = {};
  for (const table of READ_TABLES) result[table] = await count(table);
  return result;
};
const zeros = Object.fromEntries(READ_TABLES.map(t => [t, 0]));

try {
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key, email text unique);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claim', true), ''),
        nullif(current_setting('request.jwt.claims', true), ''))::jsonb
    $$;
    grant usage on schema auth to authenticated, anon;
    grant execute on function auth.uid(), auth.jwt() to authenticated, anon;
    grant select on auth.users to authenticated;

    create table public.caregiver_links(
      id uuid primary key, owner_user_id uuid not null references auth.users(id),
      caregiver_email text not null, label text not null default '',
      active boolean not null default true, accepted_at timestamptz,
      can_view_progress boolean not null default false, can_send_notes boolean not null default false,
      can_add_rewards boolean not null default false, can_suggest_tasks boolean not null default false,
      can_view_mood boolean not null default false, can_view_tasks boolean not null default false,
      can_view_schedule boolean not null default false, care_agreement text,
      created_at timestamptz not null default now(), last_viewed_at timestamptz);
    alter table public.caregiver_links enable row level security;
    create policy "Owners manage their links" on public.caregiver_links for all to authenticated
      using ((select auth.uid()) = owner_user_id) with check ((select auth.uid()) = owner_user_id);
    -- Deliberately permissive: invitees can see their own link even before
    -- accepting, so the table policies below must enforce acceptance themselves.
    create policy "Invitees read their links" on public.caregiver_links for select to authenticated
      using (lower(caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', '')));

    create table public.rest_days(user_id uuid not null references auth.users(id), rest_date date not null, primary key(user_id, rest_date));
    create table public.tracker_profiles(user_id uuid primary key references auth.users(id), display_name text);
    create table public.tracker_progress(user_id uuid not null references auth.users(id), task_key text not null, completed boolean not null default false, updated_at timestamptz default now(), primary key(user_id, task_key));
    create table public.support_notes(id uuid primary key default gen_random_uuid(), owner_user_id uuid not null references auth.users(id), caregiver_user_id uuid not null references auth.users(id), body text not null);
    create table public.support_rewards(id uuid primary key default gen_random_uuid(), owner_user_id uuid not null references auth.users(id), caregiver_user_id uuid not null references auth.users(id), title text not null);
    create table public.task_suggestions(id uuid primary key default gen_random_uuid(), owner_user_id uuid not null references auth.users(id), caregiver_user_id uuid not null references auth.users(id), task text not null);
    create table public.guardian_support_requests(id uuid primary key default gen_random_uuid(), owner_user_id uuid not null references auth.users(id), caregiver_email text not null, request_type text not null default 'company', status text not null default 'open', resolved_at timestamptz);
    alter table public.rest_days enable row level security;
    alter table public.tracker_profiles enable row level security;
    alter table public.tracker_progress enable row level security;
    alter table public.support_notes enable row level security;
    alter table public.support_rewards enable row level security;
    alter table public.task_suggestions enable row level security;
    alter table public.guardian_support_requests enable row level security;
    grant select, insert, update, delete on public.caregiver_links, public.rest_days, public.tracker_profiles,
      public.tracker_progress, public.support_notes, public.support_rewards, public.task_suggestions to authenticated;
    grant select, insert, delete on public.guardian_support_requests to authenticated;
    grant update(status, resolved_at) on public.guardian_support_requests to authenticated;
    create policy "Owners manage their own rest days" on public.rest_days for all to authenticated
      using (auth.uid() = user_id) with check (auth.uid() = user_id);
  `);

  // Existing caregiver_links triggers, exactly as the repository defines them.
  for (const file of [
    "20260730205226_restrict_caregiver_update_to_last_viewed_only.sql",
    "20260802112113_lock_caregiver_links_caregiver_side_updates.sql",
    "20260802112139_fix_caregiver_links_trigger_allow_accept.sql",
  ]) await db.exec(fs.readFileSync(`supabase/migrations/${file}`, "utf8"));
  // user_achievements table, owner policies and the old record_plushlist_visit.
  await db.exec(fs.readFileSync("database/user-achievements.sql", "utf8"));

  // Old live policies (read from production on 2026-12-12).
  const activeEmail = `link.active and lower(link.caregiver_email) = lower(coalesce((auth.jwt() ->> 'email'), ''))`;
  await db.exec(`
    create policy "Owners and addressed Guardians read support requests" on public.guardian_support_requests for select to authenticated
      using ((select auth.uid()) = owner_user_id or lower(caregiver_email) = lower((select auth.jwt()) ->> 'email'));
    create policy "Owners and addressed Guardians update support requests" on public.guardian_support_requests for update to authenticated
      using ((select auth.uid()) = owner_user_id or lower(caregiver_email) = lower((select auth.jwt()) ->> 'email'))
      with check ((select auth.uid()) = owner_user_id or lower(caregiver_email) = lower((select auth.jwt()) ->> 'email'));
    create policy "Permitted guardians read owners rest days" on public.rest_days for select to authenticated
      using (exists (select 1 from public.caregiver_links link where link.owner_user_id = rest_days.user_id and link.can_view_progress and ${activeEmail}));
    create policy "Owners and invited adults read notes" on public.support_notes for select to authenticated
      using ((select auth.uid()) = owner_user_id or exists (select 1 from public.caregiver_links link where link.owner_user_id = support_notes.owner_user_id and ${activeEmail}));
    create policy "Owners and permitted caretakers add notes" on public.support_notes for insert to authenticated
      with check ((auth.uid() = owner_user_id and auth.uid() = caregiver_user_id) or (auth.uid() = caregiver_user_id and exists (select 1 from public.caregiver_links link where link.owner_user_id = support_notes.owner_user_id and link.can_send_notes and ${activeEmail})));
    create policy "Owners update their notes" on public.support_notes for update to authenticated
      using (auth.uid() = owner_user_id) with check (auth.uid() = owner_user_id);
    create policy "Owners delete their notes" on public.support_notes for delete to authenticated using (auth.uid() = owner_user_id);
    create policy "Owners and invited adults read rewards" on public.support_rewards for select to authenticated
      using ((select auth.uid()) = owner_user_id or exists (select 1 from public.caregiver_links link where link.owner_user_id = support_rewards.owner_user_id and ${activeEmail}));
    create policy "Owners and permitted caretakers add rewards" on public.support_rewards for insert to authenticated
      with check ((auth.uid() = owner_user_id and auth.uid() = caregiver_user_id) or (auth.uid() = caregiver_user_id and exists (select 1 from public.caregiver_links link where link.owner_user_id = support_rewards.owner_user_id and link.can_add_rewards and ${activeEmail})));
    create policy "Owners and permitted caretakers update rewards" on public.support_rewards for update to authenticated
      using (auth.uid() = owner_user_id or (auth.uid() = caregiver_user_id and exists (select 1 from public.caregiver_links link where link.owner_user_id = support_rewards.owner_user_id and link.can_add_rewards and ${activeEmail})))
      with check (auth.uid() = owner_user_id or (auth.uid() = caregiver_user_id and exists (select 1 from public.caregiver_links link where link.owner_user_id = support_rewards.owner_user_id and link.can_add_rewards and ${activeEmail})));
    create policy "Owners and permitted caretakers delete rewards" on public.support_rewards for delete to authenticated
      using (auth.uid() = owner_user_id or (auth.uid() = caregiver_user_id and exists (select 1 from public.caregiver_links link where link.owner_user_id = support_rewards.owner_user_id and link.can_add_rewards and ${activeEmail})));
    create policy "Owners and suggesting caretakers read suggestions" on public.task_suggestions for select to authenticated
      using ((select auth.uid()) = owner_user_id or (select auth.uid()) = caregiver_user_id);
    create policy "Permitted caretakers add suggestions" on public.task_suggestions for insert to authenticated
      with check (auth.uid() = caregiver_user_id and exists (select 1 from public.caregiver_links link where link.owner_user_id = task_suggestions.owner_user_id and link.can_suggest_tasks and ${activeEmail}));
    create policy "Owners and invited caretakers read tracker profiles" on public.tracker_profiles for select to authenticated
      using ((select auth.uid()) = user_id or exists (select 1 from public.caregiver_links link where link.owner_user_id = tracker_profiles.user_id and ${activeEmail}));
    create policy "Owners and permitted caretakers read tracker progress" on public.tracker_progress for select to authenticated
      using ((select auth.uid()) = user_id or exists (select 1 from public.caregiver_links link where link.owner_user_id = tracker_progress.user_id and link.can_view_progress and ${activeEmail}));
    create policy "Owners and permitted caretakers read achievements" on public.user_achievements for select to authenticated
      using (auth.uid() = user_id or exists (select 1 from public.caregiver_links link where link.owner_user_id = user_achievements.user_id and link.can_view_progress and ${activeEmail}));
  `);

  for (const [uid, address] of Object.entries(email)) await query("insert into auth.users values($1,$2)", [uid, address]);
  await query(`insert into public.caregiver_links(id, owner_user_id, caregiver_email, accepted_at, can_view_progress, can_send_notes, can_add_rewards, can_suggest_tasks)
    values ($1,$4,'guardian@test.invalid',now(),true,true,true,true),
           ($2,$4,'noflag@test.invalid',now(),false,false,false,false),
           ($3,$4,'pending@test.invalid',null,true,true,true,true)`, [guardianLink, noflagLink, pendingLink, owner]);
  await query("insert into public.rest_days values($1,'2026-12-01')", [owner]);
  await query("insert into public.user_achievements(user_id, visit_streak, best_visit_streak) values($1,2,5)", [owner]);
  await query("insert into public.tracker_profiles values($1,'Owner')", [owner]);
  await query("insert into public.tracker_progress(user_id, task_key, completed) values($1,'daily-water',true)", [owner]);
  await query("insert into public.support_notes(owner_user_id, caregiver_user_id, body) values($1,$2,'Proud of you')", [owner, guardian]);
  await query("insert into public.support_rewards(owner_user_id, caregiver_user_id, title) values($1,$2,'Film night')", [owner, guardian]);
  await query("insert into public.task_suggestions(owner_user_id, caregiver_user_id, task) values($1,$2,'Stretch'),($1,$3,'Walk')", [owner, guardian, pending]);
  await query(`insert into public.guardian_support_requests(owner_user_id, caregiver_email) values
    ($1,'guardian@test.invalid'),($1,'pending@test.invalid'),($1,'noflag@test.invalid')`, [owner]);

  // The fixture reproduces the live leak before the migration runs.
  const leakBefore = await readsOf(pending);
  for (const table of READ_TABLES) assert.ok(leakBefore[table] > 0, `old policy on ${table} should leak to a never-accepted invitee`);
  await as(visitorOld);
  for (const day of ["2026-12-01", "2026-12-02", "2026-12-01"]) await query("select public.record_plushlist_visit($1)", [day]);
  check((await query("select visit_streak from public.user_achievements")).rows, [{ visit_streak: 1 }], "old function resets on an older date");

  await db.exec("reset role");
  await db.exec(migrationSql);
  check((await query("select count(*)::int as n from pg_extension where extname='pg_cron'")).rows[0].n, 0, "pg_cron absent; cron block is a no-op");
  check((await query("select tgname from pg_trigger where tgrelid='public.caregiver_links'::regclass and not tgisinternal order by tgname")).rows.map(r => r.tgname),
    ["caregiver_links_protect_columns", "caregiver_links_restrict_self_update", "caregiver_links_unaccept_on_email_change"], "new trigger fires last");

  // Owner reads their own rows in every table.
  const ownerReads = await readsOf(owner);
  check(ownerReads, { ...ownerReads, rest_days: 1, user_achievements: 1, tracker_profiles: 1, tracker_progress: 1, support_notes: 1, support_rewards: 1, task_suggestions: 2, guardian_support_requests: 3 }, "owner reads");

  // Accepted, active Guardian with every flag.
  check(await readsOf(guardian), { rest_days: 1, user_achievements: 1, tracker_profiles: 1, tracker_progress: 1, support_notes: 1, support_rewards: 1, task_suggestions: 1, guardian_support_requests: 1 }, "accepted guardian reads");
  await as(guardian);
  await query("insert into public.support_notes(owner_user_id, caregiver_user_id, body) values($1,$2,'You did it')", [owner, guardian]);
  await query("insert into public.support_rewards(owner_user_id, caregiver_user_id, title) values($1,$2,'Park trip')", [owner, guardian]);
  await query("insert into public.task_suggestions(owner_user_id, caregiver_user_id, task) values($1,$2,'Drink water')", [owner, guardian]);
  check((await query("update public.guardian_support_requests set status='acknowledged' returning id")).rows.length, 1, "accepted guardian answers request");
  checks += 3;

  // Accepted, active Guardian without permission flags.
  check(await readsOf(noflag), { rest_days: 0, user_achievements: 0, tracker_profiles: 1, tracker_progress: 0, support_notes: 2, support_rewards: 2, task_suggestions: 0, guardian_support_requests: 1 }, "accepted guardian without flags");
  await as(noflag);
  await denied("insert into public.support_notes(owner_user_id, caregiver_user_id, body) values($1,$2,'x')", [owner, noflag]);
  await denied("insert into public.support_rewards(owner_user_id, caregiver_user_id, title) values($1,$2,'x')", [owner, noflag]);
  await denied("insert into public.task_suggestions(owner_user_id, caregiver_user_id, task) values($1,$2,'x')", [owner, noflag]);
  checks += 3;

  // Invited but never accepted: nothing, including their own suggestion and the request addressed to them.
  check(await readsOf(pending), zeros, "never-accepted invitee reads nothing");
  await as(pending);
  await denied("insert into public.support_notes(owner_user_id, caregiver_user_id, body) values($1,$2,'x')", [owner, pending]);
  await denied("insert into public.support_rewards(owner_user_id, caregiver_user_id, title) values($1,$2,'x')", [owner, pending]);
  await denied("insert into public.task_suggestions(owner_user_id, caregiver_user_id, task) values($1,$2,'x')", [owner, pending]);
  check((await query("update public.guardian_support_requests set status='acknowledged' returning id")).rows.length, 0, "invitee cannot answer requests");
  checks += 3;

  // A non-owner's attempt to move the link to another email is snapped back by
  // the earlier triggers, so acceptance is not cleared.
  await asSuperuserClaiming(guardian);
  await query("update public.caregiver_links set caregiver_email='newaddr@test.invalid' where id=$1", [guardianLink]);
  check((await query("select caregiver_email, accepted_at is not null as accepted from public.caregiver_links where id=$1", [guardianLink])).rows,
    [{ caregiver_email: "guardian@test.invalid", accepted: true }], "non-owner email change reverted, acceptance kept");
  // A change of letter case alone is the same address.
  await as(owner);
  await query("update public.caregiver_links set caregiver_email='Guardian@Test.Invalid' where id=$1", [guardianLink]);
  await db.exec("reset role");
  check((await query("select accepted_at is not null as accepted from public.caregiver_links where id=$1", [guardianLink])).rows, [{ accepted: true }], "case-only change keeps acceptance");

  // Owner pauses the link.
  await as(owner);
  await query("update public.caregiver_links set active=false where id=$1", [guardianLink]);
  check(await readsOf(guardian), zeros, "paused guardian reads nothing");
  await as(guardian);
  check((await query("update public.guardian_support_requests set status='resolved' returning id")).rows.length, 0, "paused guardian cannot answer requests");
  check((await query("update public.support_rewards set title='changed' returning id")).rows.length, 0, "paused guardian cannot change rewards");
  check((await query("delete from public.support_rewards returning id")).rows.length, 0, "paused guardian cannot delete rewards");
  await denied("insert into public.support_notes(owner_user_id, caregiver_user_id, body) values($1,$2,'x')", [owner, guardian]);
  await denied("insert into public.task_suggestions(owner_user_id, caregiver_user_id, task) values($1,$2,'x')", [owner, guardian]);
  checks += 2;

  // Owner resumes, then points the link at a different address.
  await as(owner);
  await query("update public.caregiver_links set active=true where id=$1", [guardianLink]);
  check((await readsOf(guardian)).rest_days, 1, "resumed guardian reads again");
  await as(owner);
  await query("update public.caregiver_links set caregiver_email='newaddr@test.invalid' where id=$1", [guardianLink]);
  await db.exec("reset role");
  check((await query("select accepted_at from public.caregiver_links where id=$1", [guardianLink])).rows, [{ accepted_at: null }], "email change clears acceptance");
  check(await readsOf(newaddr), zeros, "new address reads nothing until it accepts");
  check(await readsOf(guardian), zeros, "old address reads nothing");

  // record_plushlist_visit no longer resets on an older date.
  await as(visitorNew);
  const visit = async day => (await query("select visit_streak, best_visit_streak, last_visit_date::text as last from public.record_plushlist_visit($1)", [day])).rows[0];
  for (const day of ["2026-12-01", "2026-12-02"]) await visit(day);
  check(await visit("2026-12-03"), { visit_streak: 3, best_visit_streak: 3, last: "2026-12-03" }, "three days in a row");
  check(await visit("2026-12-02"), { visit_streak: 3, best_visit_streak: 3, last: "2026-12-03" }, "older date leaves streak");
  check(await visit("2026-12-03"), { visit_streak: 3, best_visit_streak: 3, last: "2026-12-03" }, "same day unchanged");
  check(await visit("2026-12-04"), { visit_streak: 4, best_visit_streak: 4, last: "2026-12-04" }, "next day extends");
  check(await visit("2026-12-07"), { visit_streak: 1, best_visit_streak: 4, last: "2026-12-07" }, "gap resets");
  check((await query("select count(*)::int as n from public.user_achievements")).rows[0].n, 1, "visitor sees only their own achievements");

  console.log(`Guardian access acceptance checks passed (${checks} assertions): never-accepted, paused and re-addressed Guardians read nothing; visit streak ignores older dates. No hosted database accessed.`);
} finally {
  await db.close();
}
