-- Database tune-ups from the Supabase performance advisor (Dec 2026).
--
-- Who can read or change which rows does NOT change. Every rule below keeps
-- its exact meaning; only how Postgres evaluates it changes:
--
-- 1. auth.uid() / auth.jwt() are wrapped as (select auth.uid()) so Postgres
--    works out the signed-in person once per query instead of once per row.
-- 2. Tables with two read rules for the same people get one combined rule
--    (Postgres has to check every permissive rule on every row otherwise).
--
-- The Together rules and the missing foreign-key indexes from the same advisor
-- report are handled by 20261220004421_bound_sign_in_diagnostics_and_index_
-- guardian_foreign_keys.sql (PR #540), so they are left alone here.
--
-- Checked by scripts/test-database-tune-ups.mjs, which compares what each of
-- an owner, an accepted Guardian, a pending invitee and a stranger can see and
-- change before and after this migration on a disposable local database.

begin;

-- 1. Evaluate the signed-in person once per query -------------------------

alter policy "Users can send feedback" on public.feedback_messages
  with check (((select auth.uid()) = user_id) or (user_id is null));

alter policy "Users can insert their own error logs" on public.app_error_logs
  with check (((select auth.uid()) = user_id) or (user_id is null));

alter policy "Owners delete their notes" on public.support_notes
  using ((select auth.uid()) = owner_user_id);

alter policy "Owners update their notes" on public.support_notes
  using ((select auth.uid()) = owner_user_id)
  with check ((select auth.uid()) = owner_user_id);

alter policy "Owners manage their weekly checkins" on public.weekly_intention_checkins
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Owners upsert their own presence" on public.user_presence
  with check ((select auth.uid()) = user_id);

alter policy "Owners update their own presence" on public.user_presence
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Owners manage their daily check-ins" on public.daily_check_ins
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Users log their own onboarding events" on public.onboarding_events
  with check ((select auth.uid()) = user_id);

alter policy "Owners read their own entitlements" on public.entitlements
  using ((select auth.uid()) = user_id);

alter policy "Owners or explicitly permitted guardians read schedules" on public.tracker_schedules
  using (((select auth.uid()) = user_id) or exists (
    select 1 from public.caregiver_links link
    where link.owner_user_id = tracker_schedules.user_id and link.active
      and link.accepted_at is not null and link.can_view_schedule
      and lower(link.caregiver_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))));

alter policy "Owners or explicitly permitted guardians read schedule exceptio" on public.schedule_exceptions
  using (((select auth.uid()) = user_id) or exists (
    select 1 from public.caregiver_links link
    where link.owner_user_id = schedule_exceptions.user_id and link.active
      and link.accepted_at is not null and link.can_view_schedule
      and lower(link.caregiver_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))));

-- 2. One read rule per table --------------------------------------------

-- tracker_tasks had two identical read rules (one used coalesce(can_view_tasks,
-- false), which allows exactly the same rows). Keep the already-optimised one.
drop policy if exists "Owners or explicitly permitted guardians read tracker tasks" on public.tracker_tasks;

-- user_achievements: the owner-only read rule is already covered by the
-- owner-or-permitted-caretaker rule.
drop policy if exists "Users can read their achievements" on public.user_achievements;

-- rest_days: owners kept "ALL", which overlaps the Guardian read rule. Split
-- the owner's writes out and combine the two reads.
drop policy if exists "Owners manage their own rest days" on public.rest_days;
drop policy if exists "Permitted guardians read owners rest days" on public.rest_days;
drop policy if exists "Owners and permitted guardians read rest days" on public.rest_days;
drop policy if exists "Owners add rest days" on public.rest_days;
drop policy if exists "Owners change rest days" on public.rest_days;
drop policy if exists "Owners remove rest days" on public.rest_days;
create policy "Owners and permitted guardians read rest days" on public.rest_days
  for select to authenticated
  using (((select auth.uid()) = user_id) or exists (
    select 1 from public.caregiver_links link
    where link.owner_user_id = rest_days.user_id and link.active
      and link.accepted_at is not null and link.can_view_progress
      and lower(link.caregiver_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))));
create policy "Owners add rest days" on public.rest_days
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change rest days" on public.rest_days
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners remove rest days" on public.rest_days
  for delete to authenticated using ((select auth.uid()) = user_id);

-- cozy_shared_cards: same split. Writes still require the card to belong to
-- one of the owner's own Guardian links.
drop policy if exists "Cozy manages their shared cards" on public.cozy_shared_cards;
drop policy if exists "Accepted active Guardian reads selected card" on public.cozy_shared_cards;
drop policy if exists "Cozy and accepted Guardian read shared cards" on public.cozy_shared_cards;
drop policy if exists "Cozy adds shared cards" on public.cozy_shared_cards;
drop policy if exists "Cozy changes shared cards" on public.cozy_shared_cards;
drop policy if exists "Cozy removes shared cards" on public.cozy_shared_cards;
create policy "Cozy and accepted Guardian read shared cards" on public.cozy_shared_cards
  for select to authenticated
  using (((select auth.uid()) = owner_user_id) or (active and exists (
    select 1 from public.caregiver_links l
    where l.id = cozy_shared_cards.link_id and l.owner_user_id = cozy_shared_cards.owner_user_id
      and l.active and l.accepted_at is not null
      and lower(l.caregiver_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), '')))));
create policy "Cozy adds shared cards" on public.cozy_shared_cards
  for insert to authenticated
  with check (((select auth.uid()) = owner_user_id) and exists (
    select 1 from public.caregiver_links l
    where l.id = cozy_shared_cards.link_id and l.owner_user_id = (select auth.uid())));
create policy "Cozy changes shared cards" on public.cozy_shared_cards
  for update to authenticated
  using ((select auth.uid()) = owner_user_id)
  with check (((select auth.uid()) = owner_user_id) and exists (
    select 1 from public.caregiver_links l
    where l.id = cozy_shared_cards.link_id and l.owner_user_id = (select auth.uid())));
create policy "Cozy removes shared cards" on public.cozy_shared_cards
  for delete to authenticated
  using ((select auth.uid()) = owner_user_id);

commit;
