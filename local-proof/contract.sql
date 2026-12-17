-- SYNTHETIC PROOF ONLY. Do not deploy this fixture.
-- Expose only the public RPC wrappers through PostgREST, never this schema.
create schema daypart_private;
revoke all on schema daypart_private from public,anon;
grant usage on schema daypart_private to authenticated;
create table daypart_private.task_daypart_trial_v1 (
  user_id uuid primary key references auth.users(id) on delete cascade,
  editable boolean not null default false
);
alter table daypart_private.task_daypart_trial_v1 enable row level security;
grant select on daypart_private.task_daypart_trial_v1 to authenticated;
create policy read_my_trial on daypart_private.task_daypart_trial_v1 for select to authenticated using (user_id=(select auth.uid()));

create table daypart_private.task_dayparts_v1 (
  user_id uuid not null references auth.users(id) on delete cascade,
  task_key text not null check (char_length(task_key) between 1 and 120),
  part text check (part in ('morning','afternoon','evening','anytime')),
  revision integer not null default 1 check (revision>=1),
  last_request text not null check (last_request ~ '^[a-f0-9]{64}$'),
  primary key (user_id,task_key)
);
alter table daypart_private.task_dayparts_v1 enable row level security;
revoke all on daypart_private.task_dayparts_v1,daypart_private.task_daypart_trial_v1 from public,anon;
grant select,insert,update on daypart_private.task_dayparts_v1 to authenticated;
create policy read_my_parts on daypart_private.task_dayparts_v1 for select to authenticated using (user_id=(select auth.uid()));
create policy add_my_part on daypart_private.task_dayparts_v1 for insert to authenticated
  with check (user_id=(select auth.uid()) and exists (select 1 from daypart_private.task_daypart_trial_v1 pilot where pilot.user_id=(select auth.uid()) and pilot.editable));
create policy update_my_part on daypart_private.task_dayparts_v1 for update to authenticated
  using (user_id=(select auth.uid()) and exists (select 1 from daypart_private.task_daypart_trial_v1 pilot where pilot.user_id=(select auth.uid()) and pilot.editable))
  with check (user_id=(select auth.uid()) and exists (select 1 from daypart_private.task_daypart_trial_v1 pilot where pilot.user_id=(select auth.uid()) and pilot.editable));

create function public.read_task_dayparts_v1() returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object('version',1,'owner',auth.uid(),
  'editable',coalesce((select editable from daypart_private.task_daypart_trial_v1 where user_id=auth.uid()),false),
  'items',coalesce((select jsonb_agg(jsonb_build_object('task_key',task_key,'part',part,'revision',revision)) from daypart_private.task_dayparts_v1 p where user_id=auth.uid() and exists(select 1 from public.tracker_tasks t where t.user_id=p.user_id and t.task_key=p.task_key)),'[]'::jsonb))
$$;

create function public.create_task_with_daypart_v1(task_row jsonb,daypart text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare caller uuid:=auth.uid();
declare submitted public.tracker_tasks;
declare saved daypart_private.task_dayparts_v1;
declare fingerprint text:=encode(sha256(convert_to(jsonb_build_object('create',task_row-'sort_order','part',daypart)::text,'UTF8')),'hex');
begin
 if caller is null or not coalesce((select editable from daypart_private.task_daypart_trial_v1 where user_id=caller),false) then raise exception 'Time of day unavailable' using errcode='42501'; end if;
 submitted:=jsonb_populate_record(null::public.tracker_tasks,task_row);
 if submitted.user_id is distinct from caller or daypart is null or daypart not in ('morning','afternoon','evening','anytime') then raise exception 'Invalid time-of-day request' using errcode='22023'; end if;
 insert into public.tracker_tasks(user_id,task_key,day_id,section,task,detail,sort_order,is_bonus,schedule_type,start_date,end_date,one_time_date,schedule_days,reminder_time,why_note,soft_label,tiny_label,estimated_minutes,essential_on_low_capacity,paused_since,paused_until)
 values(caller,submitted.task_key,submitted.day_id,submitted.section,submitted.task,submitted.detail,submitted.sort_order,submitted.is_bonus,submitted.schedule_type,submitted.start_date,submitted.end_date,submitted.one_time_date,submitted.schedule_days,submitted.reminder_time,submitted.why_note,submitted.soft_label,submitted.tiny_label,submitted.estimated_minutes,submitted.essential_on_low_capacity,submitted.paused_since,submitted.paused_until)
 on conflict (user_id,task_key) do nothing;
 if found then
  insert into daypart_private.task_dayparts_v1(user_id,task_key,part,last_request) values(caller,submitted.task_key,daypart,fingerprint) returning * into saved;
 else
  select p.* into saved from daypart_private.task_dayparts_v1 p where p.user_id=caller and p.task_key=submitted.task_key for update;
  if not found or saved.last_request is distinct from fingerprint then raise exception 'Task create conflict' using errcode='40001'; end if;
 end if;
 return jsonb_build_object('task_key',saved.task_key,'part',saved.part,'revision',saved.revision);
end
$$;

create function public.edit_task_with_daypart_v1(task_key_input text,changes jsonb,daypart text,expected_revision integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare caller uuid:=auth.uid();
declare original public.tracker_tasks;
declare submitted public.tracker_tasks;
declare saved daypart_private.task_dayparts_v1;
declare fingerprint text:=encode(sha256(convert_to(jsonb_build_object('edit',changes,'prior',expected_revision,'part',daypart)::text,'UTF8')),'hex');
begin
 if caller is null or not coalesce((select editable from daypart_private.task_daypart_trial_v1 where user_id=caller),false) then raise exception 'Time of day unavailable' using errcode='42501'; end if;
 if (daypart is not null and daypart not in ('morning','afternoon','evening','anytime')) or expected_revision is null or expected_revision<0 then raise exception 'Invalid time-of-day request' using errcode='22023'; end if;
 -- One owner/task lock serializes both initial and subsequent part edits; old-client PATCHes keep their original semantics.
 select t.* into original from public.tracker_tasks t where t.user_id=caller and t.task_key=task_key_input for update;
 if not found then raise exception 'Task unavailable' using errcode='42501'; end if;
 select p.* into saved from daypart_private.task_dayparts_v1 p where p.user_id=caller and p.task_key=task_key_input;
 if found and saved.last_request=fingerprint then
   return jsonb_build_object('task_key',saved.task_key,'part',saved.part,'revision',saved.revision);
 end if;
 if coalesce(saved.revision,0)<>expected_revision then raise exception 'Time-of-day edit conflict' using errcode='40001'; end if;
 submitted:=jsonb_populate_record(original,changes);
 -- Allowlisted same-fields update; no change to owner/key, absolute mapping, pause or archive.
 if changes<>'{}'::jsonb then
 update public.tracker_tasks set task=submitted.task,detail=submitted.detail,day_id=submitted.day_id,section=submitted.section,is_bonus=submitted.is_bonus,
  schedule_type=submitted.schedule_type,start_date=submitted.start_date,end_date=submitted.end_date,one_time_date=submitted.one_time_date,schedule_days=submitted.schedule_days,
  reminder_time=submitted.reminder_time,why_note=submitted.why_note,soft_label=submitted.soft_label,tiny_label=submitted.tiny_label,estimated_minutes=submitted.estimated_minutes,
  essential_on_low_capacity=submitted.essential_on_low_capacity,sort_order=submitted.sort_order where user_id=caller and task_key=task_key_input;
 end if;
 insert into daypart_private.task_dayparts_v1(user_id,task_key,part,revision,last_request) values(caller,task_key_input,daypart,expected_revision+1,fingerprint)
 on conflict(user_id,task_key) do update set part=excluded.part,revision=excluded.revision,last_request=excluded.last_request returning * into saved;
 return jsonb_build_object('task_key',saved.task_key,'part',saved.part,'revision',saved.revision);
end
$$;

revoke all on function public.read_task_dayparts_v1(),public.create_task_with_daypart_v1(jsonb,text),public.edit_task_with_daypart_v1(text,jsonb,text,integer) from public,anon;
grant execute on function public.read_task_dayparts_v1(),public.create_task_with_daypart_v1(jsonb,text),public.edit_task_with_daypart_v1(text,jsonb,text,integer) to authenticated;
