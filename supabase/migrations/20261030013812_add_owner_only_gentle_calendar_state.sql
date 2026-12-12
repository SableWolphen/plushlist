-- Copied from the live project's migration history so this folder lists every
-- version the live database has applied. The same change is kept in
-- database/2026-10-31-gentle-calendar-state.sql.
create table if not exists public.gentle_calendar_state (
 user_id uuid primary key references auth.users(id) on delete cascade,
 items jsonb not null default '[]'::jsonb,
 completed jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now(),
 constraint items_array check (jsonb_typeof(items)='array'),
 constraint completed_object check (jsonb_typeof(completed)='object'),
 constraint items_size check (octet_length(items::text) <= 262144),
 constraint completed_size check (octet_length(completed::text) <= 131072)
);
alter table public.gentle_calendar_state enable row level security;
revoke all on public.gentle_calendar_state from anon;
grant select, insert, update, delete on public.gentle_calendar_state to authenticated;
create policy "Calendar owner selects" on public.gentle_calendar_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "Calendar owner inserts" on public.gentle_calendar_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Calendar owner updates" on public.gentle_calendar_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Calendar owner deletes" on public.gentle_calendar_state for delete to authenticated using ((select auth.uid()) = user_id);
