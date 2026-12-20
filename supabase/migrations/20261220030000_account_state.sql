-- Account-backed copies of everything PlushLife used to keep only on a device:
-- Stitches and room (rewards), outfits, Habit Studio goals/amounts/routines,
-- Plus sleep mixes and routine packs, appearance and other per-account
-- choices. The app keeps a local copy for speed and offline use; this table is
-- the source that follows the person to a new phone or browser.
--
-- Private to the account owner. Guardians, admins and other accounts have no
-- access. Rows are removed with the account (on delete cascade).

begin;

create table if not exists public.account_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 200),
  value text check (value is null or octet_length(value) <= 262144),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

comment on table public.account_state is
  'Private per-account copies of app data that devices keep locally (rewards, room, outfits, Habit Studio, Plus extras, preferences). Owner-only.';

alter table public.account_state enable row level security;

drop policy if exists "Owners read their account state" on public.account_state;
drop policy if exists "Owners add their account state" on public.account_state;
drop policy if exists "Owners change their account state" on public.account_state;
drop policy if exists "Owners remove their account state" on public.account_state;

create policy "Owners read their account state" on public.account_state
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add their account state" on public.account_state
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change their account state" on public.account_state
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners remove their account state" on public.account_state
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.account_state from anon;
grant select, insert, update, delete on public.account_state to authenticated;

commit;
