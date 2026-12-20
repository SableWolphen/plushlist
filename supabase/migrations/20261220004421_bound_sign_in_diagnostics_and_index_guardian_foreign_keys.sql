-- Protect the existing best-effort, pre-auth diagnostics RPC. It still returns
-- void and never applies a limit to authentication itself. No identity added.
create or replace function public.report_sign_in_failure(p_stage text, p_code text, p_platform text)
returns void language plpgsql volatile security definer set search_path='' as $$
declare
  reported_at timestamptz;
  -- Use the same constant for every call; do not derive it from caller input.
  limiter_key constant bigint := pg_catalog.hashtextextended('plushlife:sign-in-failure-diagnostics:v1', 0);
begin
  if p_stage is null or p_stage not in (
    'google_start','google_no_url','google_return','google_empty','google_finish',
    'provider_return','password','email_code_send','email_code_verify') then return; end if;
  -- Each read-committed call sees rows committed by prior holders. An unusual
  -- snapshot/transaction or a busy counter can drop diagnostics, not sign-ins.
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed'
     or not pg_catalog.pg_try_advisory_xact_lock(limiter_key) then return; end if;
  reported_at := pg_catalog.clock_timestamp();
  -- Uses the existing created_at index and stops after reaching 300 events.
  if exists (
    select 1 from public.sign_in_failures
    where created_at > reported_at - interval '1 hour'
    order by created_at desc
    offset 299 limit 1
  ) then return; end if;

  insert into public.sign_in_failures(created_at, stage, error_code, platform)
  values (reported_at, p_stage,
          coalesce(nullif(pg_catalog.regexp_replace(pg_catalog.left(p_code, 80), '[^A-Za-z0-9_.:-]', '', 'g'), ''), 'unknown'),
          case when p_platform = 'android' then 'android' else 'web' end);

  -- Preserve the 90-day retention target without an unbounded delete in a
  -- network request; skip rows held by any maintenance transaction.
  delete from public.sign_in_failures f using (
    select id from public.sign_in_failures
    where created_at < reported_at - interval '90 days'
    order by created_at
    limit 100 for update skip locked
  ) as expired
  where f.id = expired.id;
end $$;
revoke all on function public.report_sign_in_failure(text, text, text) from public;
grant execute on function public.report_sign_in_failure(text, text, text) to anon, authenticated;

-- These are exact Guardian/Together tables defined in source migrations.
-- A valid, nonpartial leading B-tree key already covers an FK regardless of
-- the index name. Do not duplicate it or remove any existing index.
do $indexes$
declare
  fk record;
  index_name text;
begin
  for fk in
    select n.nspname as schema_name, c.relname as table_name, c.oid as table_oid, a.attname, a.attnum
    from pg_catalog.pg_constraint co
    join pg_catalog.pg_class c on c.oid=co.conrelid
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=co.conkey[1]
    where n.nspname='public' and co.contype='f' and pg_catalog.array_length(co.conkey,1)=1
      and c.relname in (
        'guardian_agreements','guardian_agreement_tasks','guardian_agreement_moods',
        'guardian_behavior_events','guardian_behavior_reviews','guardian_shared_notebooks','guardian_notebook_revisions',
        'together_items','together_item_participation'
      )
      and not exists (
        select 1 from pg_catalog.pg_index i
        join pg_catalog.pg_class ix on ix.oid=i.indexrelid
        join pg_catalog.pg_am am on am.oid=ix.relam
        where i.indrelid=c.oid and am.amname='btree'
          and i.indisvalid and i.indisready and i.indislive and i.indpred is null and i.indkey[0]=a.attnum
      )
    order by c.relname, a.attname
  loop
    index_name := fk.table_name || '_' || fk.attname || '_fk_idx';
    execute pg_catalog.format('create index if not exists %I on %I.%I (%I)', index_name, fk.schema_name, fk.table_name, fk.attname);
  end loop;
end
$indexes$;

-- Optimize only these known policy comparisons, preserving exact expressions,
-- roles, operations, policy mode, consent predicates, and companion policies.
do $policies$
declare
  policy record;
  compare_uid constant text := 'auth\.uid\(\)([[:space:]]*=[[:space:]]*(owner_user_id|created_by_user_id|item\.owner_user_id)\M)';
  with_uid constant text := '(select auth.uid())\1';
  using_clause text;
  check_clause text;
begin
  -- Only initplan-wrap a statement-stable identity function.
  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid=pg_catalog.to_regprocedure('auth.uid()') and p.provolatile in ('s','i')
  ) then return; end if;

  for policy in
    select p.polname, c.relname, pg_catalog.pg_get_expr(p.polqual,c.oid) as using_sql,
      pg_catalog.pg_get_expr(p.polwithcheck,c.oid) as check_sql
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid=p.polrelid
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public'
      and (
        (c.relname='together_items' and p.polname in (
          'Together relationship members read items','Together relationship members create items','Together creators or Cozy delete items'))
        or (c.relname='together_item_participation' and p.polname='Together relationship members read participation')
      )
  loop
    using_clause := pg_catalog.regexp_replace(policy.using_sql,compare_uid,with_uid,'g');
    check_clause := pg_catalog.regexp_replace(policy.check_sql,compare_uid,with_uid,'g');
    if using_clause is distinct from policy.using_sql or check_clause is distinct from policy.check_sql then
      execute pg_catalog.format('alter policy %I on public.%I%s%s', policy.polname, policy.relname,
        case when using_clause is null then '' else pg_catalog.format(' using (%s)',using_clause) end,
        case when check_clause is null then '' else pg_catalog.format(' with check (%s)',check_clause) end);
    end if;
  end loop;
end
$policies$;
