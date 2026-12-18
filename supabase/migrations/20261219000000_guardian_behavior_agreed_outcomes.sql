-- Issue #402: the evaluator may attach a reward or correction to a score, but
-- only one drawn from terms both people already accepted in the agreement.
-- Nothing is applied automatically; the outcome is a record, never an action.
-- Reviews stay append-only, so every re-score keeps the prior value as history.
alter table public.guardian_behavior_reviews
  add column outcome text not null default 'none' check (outcome in ('none','reward','correction'));

drop function public.guardian_behavior_action(uuid,text,uuid,text,integer,text);
create function public.guardian_behavior_action(p_agreement_id uuid,p_action text,p_event_id uuid default null,p_body text default null,p_score integer default null,p_reason text default '',p_outcome text default 'none')
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.guardian_agreements; e public.guardian_behavior_events; result uuid; chosen text:=coalesce(p_outcome,'none');
begin
 a:=guardian_private.lock_agreement(p_agreement_id);
 if a.status<>'accepted' then raise exception 'Agreement not accepted'; end if;
 if p_action='log' then
   if p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then raise exception 'Invalid event'; end if;
   insert into public.guardian_behavior_events(agreement_id,author_user_id,body) values(a.id,auth.uid(),p_body) returning id into result;
 elsif p_action='score' then
   if a.mode<>'accountability' or auth.uid()<>a.guardian_user_id then raise exception 'Only the mutually accepted Guardian evaluator may score'; end if;
   if p_score is null or p_score not between -10 and 10 or char_length(coalesce(p_reason,''))>1000 then raise exception 'Invalid score'; end if;
   if chosen not in ('none','reward','correction') then raise exception 'Invalid outcome'; end if;
   if chosen='reward' and btrim(a.rewards)='' then raise exception 'No reward was agreed'; end if;
   if chosen='correction' and btrim(a.consequences)='' then raise exception 'No correction was agreed'; end if;
   select * into e from public.guardian_behavior_events where id=p_event_id and agreement_id=a.id for update;
   if e.id is null then raise exception 'Event unavailable'; end if;
   insert into public.guardian_behavior_reviews(event_id,actor_user_id,score,reason,outcome) values(e.id,auth.uid(),p_score,coalesce(p_reason,''),chosen) returning id into result;
 else raise exception 'Unknown action'; end if;
 return result;
end;
$$;
revoke all on function public.guardian_behavior_action(uuid,text,uuid,text,integer,text,text) from public,anon;
grant execute on function public.guardian_behavior_action(uuid,text,uuid,text,integer,text,text) to authenticated;
