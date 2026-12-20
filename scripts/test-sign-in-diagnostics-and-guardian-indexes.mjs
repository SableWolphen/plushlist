import assert from "node:assert/strict";
import fs from "node:fs";
import {PGlite} from "@electric-sql/pglite";

// No network: this database starts empty and is destroyed after the checks.
const db=new PGlite();
const apply=name=>db.exec(fs.readFileSync(new URL("../supabase/migrations/"+name,import.meta.url),"utf8"));
const migration="20261220004421_bound_sign_in_diagnostics_and_index_guardian_foreign_keys.sql";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const owner=id(1),guardian=id(2),outsider=id(3);
const role=async(uid,email)=>{
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[uid||"",JSON.stringify(email?{email}:{})]);
  await db.exec(uid?"set role authenticated":"set role anon");
};
const count=async sql=>Number((await db.query("select count(*) as n from "+sql)).rows[0].n);
const policyShape=async()=>(await db.query(`select c.relname,p.polname,p.polcmd,p.polpermissive,p.polroles::text
   from pg_policy p join pg_class c on p.polrelid=c.oid where c.relname like 'together%' order by c.relname,p.polname`)).rows;
const qualifier=async()=>(await db.query(`select p.polname,pg_get_expr(p.polqual,p.polrelid) as visible,pg_get_expr(p.polwithcheck,p.polrelid) as checks
   from pg_policy p join pg_class c on p.polrelid=c.oid where c.relname like 'together%' order by c.relname,p.polname`)).rows;
const insertItem=`insert into public.together_items(caregiver_link_id,owner_user_id,created_by_user_id,created_by_role,kind,body) values ($1,$2,$3,$4,'activity','Test')`;
const exercise=async()=>{
  const results=[];
  for(const [uid,email] of [[owner,"owner@example.invalid"],[guardian,"GUARDIAN@example.invalid"],[outsider,"outsider@example.invalid"]]){
    await role(uid,email);
    results.push([await count("public.together_items"),await count("public.together_item_participation")]);
  }
  await role("",null);
  await assert.rejects(count("public.together_items"),/permission denied/);
  await role(guardian,"guardian@example.invalid");
  for(const link of [id(12),id(13),id(14)]) await assert.rejects(db.query(insertItem,[link,owner,guardian,"guardian"]),/row-level security/);
  await assert.rejects(db.query(insertItem,[id(11),owner,outsider,"guardian"]),/row-level security/);
  await role(outsider,"outsider@example.invalid");
  await assert.rejects(db.query(insertItem,[id(11),owner,outsider,"guardian"]),/row-level security/);
  await role(guardian,"guardian@example.invalid");
  await db.exec("begin");
  await db.query(insertItem,[id(11),owner,guardian,"guardian"]);
  assert.equal(await count("public.together_items"),2);
  await db.exec("rollback;reset role");
  return results;
};
try {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key,email text unique);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
    grant usage on schema auth to authenticated,anon;
    create table public.caregiver_links(id uuid primary key,owner_user_id uuid not null references auth.users(id),caregiver_email text not null,active boolean not null default true,accepted_at timestamptz);
    grant select on public.caregiver_links to authenticated;
  `);
  for(const [uid,email] of [[owner,'owner'],[guardian,'guardian'],[outsider,'outsider']]){
    await db.query("insert into auth.users values($1,$2)",[uid,email+"@example.invalid"]);
  }
  for(const [n,active,accepted] of [[11,true,true],[12,true,false],[13,false,true],[14,true,true]]){
    await db.query("insert into public.caregiver_links values($1,$2,'guardian@example.invalid',$3,case when $4 then now() end)",[id(n),owner,active,accepted]);
  }
  for(const sql of [
    "20261001170000_add_together_items.sql","20261001171000_add_together_participation.sql","20261001172000_add_together_permission.sql",
    "20261107134243_guardian_agreements.sql","20261107190000_guardian_mood_edit.sql","20261107191000_guardian_behavior_notebooks.sql",
    "20261107192000_guardian_task_recurrence.sql","20261219000134_guardian_behavior_agreed_outcomes.sql","20261211150000_sign_in_failures.sql",
  ]) await apply(sql);
  await db.query("update public.caregiver_links set can_use_together=true where id<>$1",[id(14)]);
  // An existing differently named leading B-tree should not be duplicated.
  await db.exec("create index existing_timer_coverage on public.together_items(timer_started_by,created_at)");
  for(let n=11;n<=14;n++){
    await db.query(`insert into public.together_items(id,caregiver_link_id,owner_user_id,created_by_user_id,created_by_role,kind,body) values ($1,$2,$3,$3,'cozy','activity','Test')`,[id(n+50),id(n),owner]);
    await db.query("insert into public.together_item_participation(item_id,occurrence_date,role,user_id) values($1,current_date,'cozy',$2)",[id(n+50),owner]);
  }

  const shape=await policyShape(),before=await qualifier();
  const grants=await exercise();
  assert.deepEqual(grants,[[4,4],[1,1],[0,0]]);
  await apply(migration);
  assert.deepEqual(await policyShape(),shape,"policy commands, roles and mode do not change");
  assert.deepEqual(await exercise(),grants,"owners, invited Guardians and outsiders retain exact visibility");
  const after=await qualifier();
  assert.equal(after.filter((p,i)=>p.visible!==before[i].visible||p.checks!==before[i].checks).length,4);
  await role(owner,"owner@example.invalid");
  const plan=(await db.query("explain (format json) select * from public.together_items")).rows;
  assert.match(JSON.stringify(plan),/InitPlan/);
  await db.exec("reset role");

  const names=(await db.query("select indexname from pg_indexes where schemaname='public' and indexname like '%_fk_idx' order by indexname")).rows.map(row=>row.indexname);
  assert.ok(names.includes("guardian_agreements_caregiver_link_id_fk_idx"),"partial live-agreement uniqueness does not cover deleted/revoked rows");
  assert.ok(names.includes("together_items_owner_user_id_fk_idx"));
  assert.ok(names.includes("together_item_participation_user_id_fk_idx"));
  assert.ok(!names.includes("together_items_timer_started_by_fk_idx"),"existing full leading coverage is reused");
  assert.ok(!names.includes("guardian_notebook_revisions_notebook_id_fk_idx"),"existing leading primary key is reused");
  await apply(migration);
  assert.deepEqual(await qualifier(),after,"repeat migration does not add nested initplans");
  assert.deepEqual((await db.query("select indexname from pg_indexes where schemaname='public' and indexname like '%_fk_idx' order by indexname")).rows.map(row=>row.indexname),names);

  await db.exec(`insert into public.sign_in_failures(created_at,stage,error_code,platform)
      select now()-interval '2 hours','password','sentinel','web' from generate_series(1,4);
    insert into public.sign_in_failures(created_at,stage,error_code,platform)
      select now()-interval '91 days','password','expired','web' from generate_series(1,101);`);
  await role("",null);
  await assert.rejects(count("public.sign_in_failures"),/permission denied/);
  await assert.rejects(db.exec("insert into public.sign_in_failures(stage,error_code,platform) values('password','direct','web')"),/permission denied/);
  await db.exec("select public.report_sign_in_failure('not-a-stage','ignored','web')");
  await db.exec("select public.report_sign_in_failure('password',repeat(' ',80)||'never-stored','web'); reset role");
  const [{error_code}]=(await db.query("select error_code from public.sign_in_failures order by created_at desc limit 1")).rows;
  assert.equal(error_code,"unknown");
  assert.equal(await count("public.sign_in_failures where error_code='expired'"),1,"cleanup has a bounded batch");
  await db.exec(`insert into public.sign_in_failures(stage,error_code,platform)
    select 'password','fixture','web' from generate_series(1,298);`);
  await role(guardian,"guardian@example.invalid");
  await db.exec("select public.report_sign_in_failure('password','invalid_credentials','android')");
  await role("",null);
  await db.exec("select public.report_sign_in_failure('google_start','at_capacity','web'); reset role");
  assert.equal(await count("public.sign_in_failures where created_at>now()-interval '1 hour'"),300);
  assert.equal(await count("public.sign_in_failures where error_code='at_capacity'"),0);
  assert.equal(await count("public.sign_in_failures where error_code='expired'"),0);
  console.log(`Local Postgres: unchanged Together consent/role matrix, 4 initplanned policies, ${names.length} verified missing FK indexes, and bounded sign-in diagnostics passed.`);
} finally {
  await db.close();
}
