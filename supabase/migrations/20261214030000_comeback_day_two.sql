-- Comeback emails, Dec 2026.
-- Usage data: almost nobody came back the day after signing up, and the
-- first comeback email waited three days. The first gentle email now goes
-- after 2 days away and the second after 7.
-- "Away" now counts real activity too (a ticked step or a check-in), so
-- someone using the app every day without signing in again is never told
-- to come back. Stages '3d' and '10d' stay valid for rows already marked.

create or replace function public.plushlife_gmail_comeback_candidates()
returns table(user_id uuid, email text, last_visit timestamptz, stage text, days_away integer, activity_key text, unsubscribe_url text)
language sql
security definer
set search_path to 'public', 'auth', 'vault', 'extensions'
as $function$
with activity as (
  select a.user_id, max(a.d)::timestamptz as last_active
  from (
    select dp.user_id, dp.progress_date as d from public.daily_progress dp
      where jsonb_typeof(dp.completed_keys) = 'array' and jsonb_array_length(dp.completed_keys) > 0
    union all
    select ci.user_id, ci.check_date from public.daily_check_ins ci
  ) a
  group by a.user_id
), base as (
  select
    u.id as user_id,
    u.email::text as email,
    greatest(p.last_active_at, ua.last_visit_date::timestamptz, act.last_active, u.last_sign_in_at, u.created_at) as last_visit,
    coalesce(u.raw_app_meta_data, '{}'::jsonb) as app_meta
  from auth.users u
  left join public.user_presence p on p.user_id = u.id
  left join public.user_achievements ua on ua.user_id = u.id
  left join activity act on act.user_id = u.id
  where u.email is not null
    and u.email_confirmed_at is not null
    and coalesce((u.raw_app_meta_data->>'comeback_email_opt_out')::boolean, false) = false
), staged as (
  select
    *,
    floor(extract(epoch from (now() - last_visit)) / 86400)::int as days_away,
    case
      when now() - last_visit >= interval '7 days' then '7d'
      when now() - last_visit >= interval '2 days' then '2d'
      else null
    end as stage
  from base
  where last_visit is not null
), eligible as (
  select *
  from staged
  where stage is not null
    -- At most two emails per time away: once at 2 days, once at 7.
    and not (
      coalesce(app_meta->'comeback_email_state'->>'activity_key','') = last_visit::text
      and app_meta->'comeback_email_state' ? ('sent_' || stage)
    )
)
select
  e.user_id,
  e.email,
  e.last_visit,
  e.stage,
  e.days_away,
  e.last_visit::text as activity_key,
  case
    when s.secret is null then null
    else 'https://pvitdhixycegmcovapyh.supabase.co/functions/v1/unsubscribe-comeback-email?uid=' ||
      replace(replace(e.user_id::text, '+', '-'), '/', '_') || '&sig=' ||
      regexp_replace(
        replace(replace(encode(hmac(e.user_id::text::bytea, s.secret::bytea, 'sha256'), 'base64'), '+', '-'), '/', '_'),
        '=+$',''
      )
  end as unsubscribe_url
from eligible e
left join lateral (
  select decrypted_secret as secret
  from vault.decrypted_secrets
  where name = 'plushlist_cron_secret'
  order by created_at desc
  limit 1
) s on true;
$function$;

create or replace function public.plushlife_mark_gmail_comeback_sent(p_user_id uuid, p_stage text, p_activity_key text, p_message_id text default null)
returns void
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  meta jsonb;
  state jsonb;
begin
  if p_stage not in ('2d','7d','3d','10d') then
    raise exception 'invalid stage';
  end if;

  select coalesce(raw_app_meta_data, '{}'::jsonb)
    into meta
  from auth.users
  where id = p_user_id
  for update;

  if meta is null then
    raise exception 'user not found';
  end if;

  state := coalesce(meta->'comeback_email_state', '{}'::jsonb);
  state := state || jsonb_build_object(
    'activity_key', p_activity_key,
    'sent_' || p_stage, now()::text,
    'last_message_id', p_message_id
  );

  update auth.users
  set raw_app_meta_data = meta || jsonb_build_object('comeback_email_state', state),
      updated_at = now()
  where id = p_user_id;
end;
$function$;

revoke all on function public.plushlife_gmail_comeback_candidates() from public, anon, authenticated;
revoke all on function public.plushlife_mark_gmail_comeback_sent(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.plushlife_gmail_comeback_candidates() to service_role;
grant execute on function public.plushlife_mark_gmail_comeback_sent(uuid, text, text, text) to service_role;
