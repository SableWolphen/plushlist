-- Records why a sign-in failed, so a failed Google or email sign-in shows its cause.
-- Holds no email, name, IP or token: only the step that failed, the error code and the platform.
create table public.sign_in_failures (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  stage text not null check (stage in (
    'google_start','google_no_url','google_return','google_empty','google_finish',
    'provider_return','password','email_code_send','email_code_verify')),
  error_code text not null check (char_length(error_code) between 1 and 80),
  platform text not null check (platform in ('android','web'))
);
create index sign_in_failures_created on public.sign_in_failures(created_at desc);
alter table public.sign_in_failures enable row level security;
revoke all on public.sign_in_failures from anon, authenticated;

create or replace function public.report_sign_in_failure(p_stage text, p_code text, p_platform text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_stage is null or p_stage not in (
    'google_start','google_no_url','google_return','google_empty','google_finish',
    'provider_return','password','email_code_send','email_code_verify') then return; end if;
  -- A flood of reports adds nothing new, so stop recording past 300 an hour.
  if (select count(*) from public.sign_in_failures where created_at > now() - interval '1 hour') >= 300 then return; end if;
  insert into public.sign_in_failures(stage, error_code, platform)
  values (p_stage,
          left(coalesce(nullif(regexp_replace(p_code, '[^A-Za-z0-9_.:-]', '', 'g'), ''), 'unknown'), 80),
          case when p_platform = 'android' then 'android' else 'web' end);
  delete from public.sign_in_failures where created_at < now() - interval '90 days';
end $$;
revoke all on function public.report_sign_in_failure(text, text, text) from public;
grant execute on function public.report_sign_in_failure(text, text, text) to anon, authenticated;
