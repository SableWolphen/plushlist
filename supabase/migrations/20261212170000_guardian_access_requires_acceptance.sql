-- Guardian access requires an accepted, active link.
--
-- Guardian is an optional, consensual link (public.caregiver_links): a trusted
-- adult, identified by email, sees parts of a person's data only after they
-- accept the invitation (accepted_at is set) and only while the owner keeps
-- the link active. The newer policies (daily_progress, tracker_tasks,
-- tracker_schedules) already require
--   link.active and link.accepted_at is not null and <permission flag>
--   and lower(link.caregiver_email) = lower(<caller's JWT email>).
-- Several older policies left out the acceptance check, and two left out the
-- link check entirely. This migration recreates each of them under the same
-- name, command and roles, with the same owner branch and permission flag,
-- and with the Guardian branch held to the pattern above.
--
-- It also:
--   * clears accepted_at when the owner points a link at a different email,
--     so the new address has to accept for itself;
--   * stops record_plushlist_visit from resetting the visit streak when an
--     older date arrives after a newer one (two devices, time zones, or a
--     stale offline write);
--   * unschedules the leftover pg_cron jobs that still reset the legacy
--     tracker_progress mirror.
--
-- Non-destructive: no table, column or row is dropped, deleted or updated.

-- ---------------------------------------------------------------------------
-- rest_days
-- ---------------------------------------------------------------------------
drop policy if exists "Permitted guardians read owners rest days" on public.rest_days;
create policy "Permitted guardians read owners rest days" on public.rest_days
  for select to authenticated
  using (
    exists (
      select 1 from public.caregiver_links link
      where link.owner_user_id = rest_days.user_id
        and link.active
        and link.accepted_at is not null
        and link.can_view_progress
        and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  );

-- ---------------------------------------------------------------------------
-- user_achievements (the owner-only "Users can read their achievements"
-- policy is separate and unchanged)
-- ---------------------------------------------------------------------------
drop policy if exists "Owners and permitted caretakers read achievements" on public.user_achievements;
create policy "Owners and permitted caretakers read achievements" on public.user_achievements
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.caregiver_links link
      where link.owner_user_id = user_achievements.user_id
        and link.active
        and link.accepted_at is not null
        and link.can_view_progress
        and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  );

-- ---------------------------------------------------------------------------
-- tracker_profiles (no permission flag, as before; now active + accepted)
-- ---------------------------------------------------------------------------
drop policy if exists "Owners and invited caretakers read tracker profiles" on public.tracker_profiles;
create policy "Owners and invited caretakers read tracker profiles" on public.tracker_profiles
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.caregiver_links link
      where link.owner_user_id = tracker_profiles.user_id
        and link.active
        and link.accepted_at is not null
        and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  );

-- ---------------------------------------------------------------------------
-- tracker_progress (legacy mirror of daily_progress)
-- ---------------------------------------------------------------------------
drop policy if exists "Owners and permitted caretakers read tracker progress" on public.tracker_progress;
create policy "Owners and permitted caretakers read tracker progress" on public.tracker_progress
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.caregiver_links link
      where link.owner_user_id = tracker_progress.user_id
        and link.active
        and link.accepted_at is not null
        and link.can_view_progress
        and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  );

-- ---------------------------------------------------------------------------
-- support_notes
-- ---------------------------------------------------------------------------
drop policy if exists "Owners and invited adults read notes" on public.support_notes;
create policy "Owners and invited adults read notes" on public.support_notes
  for select to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or exists (
      select 1 from public.caregiver_links link
      where link.owner_user_id = support_notes.owner_user_id
        and link.active
        and link.accepted_at is not null
        and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  );

drop policy if exists "Owners and permitted caretakers add notes" on public.support_notes;
create policy "Owners and permitted caretakers add notes" on public.support_notes
  for insert to authenticated
  with check (
    ((select auth.uid()) = owner_user_id and (select auth.uid()) = caregiver_user_id)
    or (
      (select auth.uid()) = caregiver_user_id
      and exists (
        select 1 from public.caregiver_links link
        where link.owner_user_id = support_notes.owner_user_id
          and link.active
          and link.accepted_at is not null
          and link.can_send_notes
          and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    )
  );

-- ---------------------------------------------------------------------------
-- support_rewards
-- ---------------------------------------------------------------------------
drop policy if exists "Owners and invited adults read rewards" on public.support_rewards;
create policy "Owners and invited adults read rewards" on public.support_rewards
  for select to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or exists (
      select 1 from public.caregiver_links link
      where link.owner_user_id = support_rewards.owner_user_id
        and link.active
        and link.accepted_at is not null
        and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  );

drop policy if exists "Owners and permitted caretakers add rewards" on public.support_rewards;
create policy "Owners and permitted caretakers add rewards" on public.support_rewards
  for insert to authenticated
  with check (
    ((select auth.uid()) = owner_user_id and (select auth.uid()) = caregiver_user_id)
    or (
      (select auth.uid()) = caregiver_user_id
      and exists (
        select 1 from public.caregiver_links link
        where link.owner_user_id = support_rewards.owner_user_id
          and link.active
          and link.accepted_at is not null
          and link.can_add_rewards
          and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    )
  );

drop policy if exists "Owners and permitted caretakers update rewards" on public.support_rewards;
create policy "Owners and permitted caretakers update rewards" on public.support_rewards
  for update to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or (
      (select auth.uid()) = caregiver_user_id
      and exists (
        select 1 from public.caregiver_links link
        where link.owner_user_id = support_rewards.owner_user_id
          and link.active
          and link.accepted_at is not null
          and link.can_add_rewards
          and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    )
  )
  with check (
    (select auth.uid()) = owner_user_id
    or (
      (select auth.uid()) = caregiver_user_id
      and exists (
        select 1 from public.caregiver_links link
        where link.owner_user_id = support_rewards.owner_user_id
          and link.active
          and link.accepted_at is not null
          and link.can_add_rewards
          and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    )
  );

drop policy if exists "Owners and permitted caretakers delete rewards" on public.support_rewards;
create policy "Owners and permitted caretakers delete rewards" on public.support_rewards
  for delete to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or (
      (select auth.uid()) = caregiver_user_id
      and exists (
        select 1 from public.caregiver_links link
        where link.owner_user_id = support_rewards.owner_user_id
          and link.active
          and link.accepted_at is not null
          and link.can_add_rewards
          and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    )
  );

-- ---------------------------------------------------------------------------
-- task_suggestions
-- The read policy used to check only caregiver_user_id, so a removed or
-- paused Guardian could still read the suggestions they wrote.
-- ---------------------------------------------------------------------------
drop policy if exists "Owners and suggesting caretakers read suggestions" on public.task_suggestions;
create policy "Owners and suggesting caretakers read suggestions" on public.task_suggestions
  for select to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or (
      (select auth.uid()) = caregiver_user_id
      and exists (
        select 1 from public.caregiver_links link
        where link.owner_user_id = task_suggestions.owner_user_id
          and link.active
          and link.accepted_at is not null
          and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    )
  );

drop policy if exists "Permitted caretakers add suggestions" on public.task_suggestions;
create policy "Permitted caretakers add suggestions" on public.task_suggestions
  for insert to authenticated
  with check (
    (select auth.uid()) = caregiver_user_id
    and exists (
      select 1 from public.caregiver_links link
      where link.owner_user_id = task_suggestions.owner_user_id
        and link.active
        and link.accepted_at is not null
        and link.can_suggest_tasks
        and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    )
  );

-- ---------------------------------------------------------------------------
-- guardian_support_requests
-- These policies used to check only the request's caregiver_email, so a
-- removed, paused or never-accepted address could still read and answer
-- requests. The addressed Guardian now also needs an active, accepted link
-- to that owner. Column grants (update of status, resolved_at only) and the
-- column-protection trigger are unchanged.
-- ---------------------------------------------------------------------------
drop policy if exists "Owners and addressed Guardians read support requests" on public.guardian_support_requests;
create policy "Owners and addressed Guardians read support requests"
  on public.guardian_support_requests for select to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or (
      lower(caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      and exists (
        select 1 from public.caregiver_links link
        where link.owner_user_id = guardian_support_requests.owner_user_id
          and link.active
          and link.accepted_at is not null
          and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    )
  );

drop policy if exists "Owners and addressed Guardians update support requests" on public.guardian_support_requests;
create policy "Owners and addressed Guardians update support requests"
  on public.guardian_support_requests for update to authenticated
  using (
    (select auth.uid()) = owner_user_id
    or (
      lower(caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      and exists (
        select 1 from public.caregiver_links link
        where link.owner_user_id = guardian_support_requests.owner_user_id
          and link.active
          and link.accepted_at is not null
          and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    )
  )
  with check (
    (select auth.uid()) = owner_user_id
    or (
      lower(caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      and exists (
        select 1 from public.caregiver_links link
        where link.owner_user_id = guardian_support_requests.owner_user_id
          and link.active
          and link.accepted_at is not null
          and lower(link.caregiver_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    )
  );

-- ---------------------------------------------------------------------------
-- caregiver_links: a new email has to accept for itself
--
-- Acceptance belongs to the address that accepted. If the owner points a
-- link at a different email, accepted_at is cleared so the new address must
-- accept through accept_support_invitation (which only sets accepted_at
-- while it is null and only for the matching email). A change of letter
-- case alone is not a different address.
--
-- Trigger order: PostgreSQL fires BEFORE ROW triggers on the same table in
-- name order. The existing ones are caregiver_links_protect_columns and
-- caregiver_links_restrict_self_update, which snap caregiver_email back for
-- anyone other than the owner. This trigger's name sorts after both, so it
-- compares the email that will actually be stored: an attempted change by a
-- non-owner that the earlier triggers reverted does not clear acceptance,
-- and only a real change by the owner does. The AFTER UPDATE
-- invalidate_guardian_agreements trigger already revokes agreements on an
-- email or accepted_at change and is unaffected.
-- ---------------------------------------------------------------------------
create or replace function public.clear_caregiver_acceptance_on_email_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if lower(new.caregiver_email) is distinct from lower(old.caregiver_email) then
    new.accepted_at := null;
  end if;
  return new;
end;
$$;

-- Trigger functions are never meant to be called as RPCs; trigger firing
-- does not need EXECUTE, so this has no effect on the trigger itself.
revoke execute on function public.clear_caregiver_acceptance_on_email_change() from public, anon, authenticated;

drop trigger if exists caregiver_links_unaccept_on_email_change on public.caregiver_links;
create trigger caregiver_links_unaccept_on_email_change
  before update on public.caregiver_links
  for each row execute function public.clear_caregiver_acceptance_on_email_change();

-- ---------------------------------------------------------------------------
-- record_plushlist_visit: an older date never resets the streak
--
-- A visit dated before last_visit_date (two devices, time zones, or a stale
-- offline write) now leaves visit_streak, best_visit_streak and
-- last_visit_date as they are. Same-day and next-day visits behave exactly
-- as before; any gap still resets the streak to 1. Signature, return type,
-- language, security and search_path are unchanged, and CREATE OR REPLACE
-- keeps the existing grants (execute for authenticated only).
-- ---------------------------------------------------------------------------
create or replace function public.record_plushlist_visit(p_visit_date date)
returns public.user_achievements
language plpgsql
security invoker
set search_path = ''
as $$
declare
  result public.user_achievements;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  insert into public.user_achievements (
    user_id,
    visit_streak,
    best_visit_streak,
    last_visit_date
  )
  values (
    (select auth.uid()),
    1,
    1,
    p_visit_date
  )
  on conflict (user_id) do update
  set
    visit_streak = case
      when public.user_achievements.last_visit_date > p_visit_date
        then public.user_achievements.visit_streak
      when public.user_achievements.last_visit_date = p_visit_date
        then public.user_achievements.visit_streak
      when public.user_achievements.last_visit_date = p_visit_date - 1
        then public.user_achievements.visit_streak + 1
      else 1
    end,
    best_visit_streak = case
      when public.user_achievements.last_visit_date > p_visit_date
        then public.user_achievements.best_visit_streak
      else greatest(
        public.user_achievements.best_visit_streak,
        case
          when public.user_achievements.last_visit_date = p_visit_date
            then public.user_achievements.visit_streak
          when public.user_achievements.last_visit_date = p_visit_date - 1
            then public.user_achievements.visit_streak + 1
          else 1
        end
      )
    end,
    last_visit_date = greatest(
      coalesce(public.user_achievements.last_visit_date, p_visit_date),
      p_visit_date
    ),
    updated_at = now()
  returning * into result;

  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Retire the legacy tracker_progress reset jobs
--
-- tracker_progress is a legacy mirror. The app reads today's completions from
-- daily_progress and only falls back to tracker_progress when there is no
-- daily_progress row for today, so the weekly job that still clears
-- tracker_progress every Monday can only make that fallback wrong. The daily
-- job is already inactive. Guarded so this is a no-op where pg_cron or the
-- jobs do not exist (local databases, branch previews).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(job.jobid)
    from cron.job as job
    where job.jobname in ('sables-tracker-weekly-reset', 'sables-tracker-daily-reset');
  end if;
end
$$;
