-- Records the privacy rules (row level security) that are live on PlushLife's
-- database but were never saved in this repository. Read from the live
-- database on 2026-12-13. Audit item 17.7.
--
-- This changes nothing on the live database: each rule is created only when a
-- rule with the same name does not already exist on that table, and only when
-- the table exists. Live already has every one of them, so every block below
-- is skipped there. On a fresh database built from this repository, it adds
-- the same rules, so the copy and the live project match.

-- app_preferences
do $record$
begin
  if to_regclass('public.app_preferences') is null then
    return;
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.app_preferences'::regclass) then
    alter table public.app_preferences enable row level security;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_preferences' and policyname = 'Owners delete preferences') then
    create policy "Owners delete preferences" on public.app_preferences
      for delete to authenticated
      using (( SELECT auth.uid() AS uid) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_preferences' and policyname = 'Owners insert preferences') then
    create policy "Owners insert preferences" on public.app_preferences
      for insert to authenticated
      with check (( SELECT auth.uid() AS uid) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_preferences' and policyname = 'Owners read preferences') then
    create policy "Owners read preferences" on public.app_preferences
      for select to authenticated
      using (( SELECT auth.uid() AS uid) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_preferences' and policyname = 'Owners update preferences') then
    create policy "Owners update preferences" on public.app_preferences
      for update to authenticated
      using (( SELECT auth.uid() AS uid) = user_id)
      with check (( SELECT auth.uid() AS uid) = user_id);
  end if;
end
$record$;

-- caregiver_links
do $record$
begin
  if to_regclass('public.caregiver_links') is null then
    return;
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.caregiver_links'::regclass) then
    alter table public.caregiver_links enable row level security;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'caregiver_links' and policyname = 'Owners add support invitations') then
    create policy "Owners add support invitations" on public.caregiver_links
      for insert to authenticated
      with check (( SELECT auth.uid() AS uid) = owner_user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'caregiver_links' and policyname = 'Owners and invited adults read support invitations') then
    create policy "Owners and invited adults read support invitations" on public.caregiver_links
      for select to authenticated
      using ((( SELECT auth.uid() AS uid) = owner_user_id) OR (active AND (lower(caregiver_email) = lower(COALESCE((( SELECT auth.jwt() AS jwt) ->> 'email'::text), ''::text)))));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'caregiver_links' and policyname = 'Owners delete support invitations') then
    create policy "Owners delete support invitations" on public.caregiver_links
      for delete to authenticated
      using (( SELECT auth.uid() AS uid) = owner_user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'caregiver_links' and policyname = 'Owners update support invitations') then
    create policy "Owners update support invitations" on public.caregiver_links
      for update to authenticated
      using (( SELECT auth.uid() AS uid) = owner_user_id)
      with check (( SELECT auth.uid() AS uid) = owner_user_id);
  end if;
end
$record$;

-- notification_deliveries
do $record$
begin
  if to_regclass('public.notification_deliveries') is null then
    return;
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.notification_deliveries'::regclass) then
    alter table public.notification_deliveries enable row level security;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'notification_deliveries' and policyname = 'Owners read notification deliveries') then
    create policy "Owners read notification deliveries" on public.notification_deliveries
      for select to authenticated
      using (( SELECT auth.uid() AS uid) = user_id);
  end if;
end
$record$;

-- private_notes
do $record$
begin
  if to_regclass('public.private_notes') is null then
    return;
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.private_notes'::regclass) then
    alter table public.private_notes enable row level security;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'private_notes' and policyname = 'Owners add private notes') then
    create policy "Owners add private notes" on public.private_notes
      for insert to authenticated
      with check (( SELECT auth.uid() AS uid) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'private_notes' and policyname = 'Owners delete private notes') then
    create policy "Owners delete private notes" on public.private_notes
      for delete to authenticated
      using (( SELECT auth.uid() AS uid) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'private_notes' and policyname = 'Owners read private notes') then
    create policy "Owners read private notes" on public.private_notes
      for select to authenticated
      using (( SELECT auth.uid() AS uid) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'private_notes' and policyname = 'Owners update private notes') then
    create policy "Owners update private notes" on public.private_notes
      for update to authenticated
      using (( SELECT auth.uid() AS uid) = user_id)
      with check (( SELECT auth.uid() AS uid) = user_id);
  end if;
end
$record$;

-- push_subscriptions
do $record$
begin
  if to_regclass('public.push_subscriptions') is null then
    return;
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.push_subscriptions'::regclass) then
    alter table public.push_subscriptions enable row level security;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'push_subscriptions' and policyname = 'Owners manage push subscriptions') then
    create policy "Owners manage push subscriptions" on public.push_subscriptions
      for all to authenticated
      using (( SELECT auth.uid() AS uid) = user_id)
      with check (( SELECT auth.uid() AS uid) = user_id);
  end if;
end
$record$;

-- task_suggestions
do $record$
begin
  if to_regclass('public.task_suggestions') is null then
    return;
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.task_suggestions'::regclass) then
    alter table public.task_suggestions enable row level security;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'task_suggestions' and policyname = 'Owners delete suggestions') then
    create policy "Owners delete suggestions" on public.task_suggestions
      for delete to authenticated
      using (( SELECT auth.uid() AS uid) = owner_user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'task_suggestions' and policyname = 'Owners update suggestions') then
    create policy "Owners update suggestions" on public.task_suggestions
      for update to authenticated
      using (( SELECT auth.uid() AS uid) = owner_user_id)
      with check (( SELECT auth.uid() AS uid) = owner_user_id);
  end if;
end
$record$;

-- tracker_progress
do $record$
begin
  if to_regclass('public.tracker_progress') is null then
    return;
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.tracker_progress'::regclass) then
    alter table public.tracker_progress enable row level security;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tracker_progress' and policyname = 'Users can add their own tracker progress') then
    create policy "Users can add their own tracker progress" on public.tracker_progress
      for insert to authenticated
      with check (( SELECT auth.uid() AS uid) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tracker_progress' and policyname = 'Users can change their own tracker progress') then
    create policy "Users can change their own tracker progress" on public.tracker_progress
      for update to authenticated
      using (( SELECT auth.uid() AS uid) = user_id)
      with check (( SELECT auth.uid() AS uid) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tracker_progress' and policyname = 'Users can remove their own tracker progress') then
    create policy "Users can remove their own tracker progress" on public.tracker_progress
      for delete to authenticated
      using (( SELECT auth.uid() AS uid) = user_id);
  end if;
end
$record$;
