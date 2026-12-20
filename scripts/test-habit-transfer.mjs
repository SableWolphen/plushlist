import assert from "node:assert/strict";
import {parseHabitTransfer,previewHabitTransfer,commitHabitTransfer} from "../src/habit-transfer.mjs";
import {HABIT_LOG_DATE_LIMIT} from "../src/habit-log-retention.mjs";

const A="00000000-0000-4000-8000-000000000111", B="00000000-0000-4000-8000-000000000112";
const key="plushlife:habit-studio:"+A+":v1";
const original={version:1,goals:{walk:{minimum:5,cue:"keep this cue"}},
  logs:{"2026-01-01":{walk:{amount:5,note:"keep advice"}}},routine:["walk"],
  routineRun:{date:"2026-01-01",keys:["walk"],visits:{walk:"done"}},reviews:{"2025-11-01":"local"}};
const copy={export_manifest:{version:1,owner_id:A,on_device_habits:"saved"},
  tasks:[{task_key:"walk"},{task_key:"read"}],room:{balance:999},entitlements:[{active:true}],
  on_device_habit_amounts:{status:"saved",version:1,goals:{
    walk:{minimum:1,stretch:2,unit:"miles",direction:"at_least"},
    read:{minimum:1,stretch:3,unit:"pages",direction:"at_least",replacement:"must not import",premium:true}},
    amount_logs:{"2026-01-01":{walk:{amount:100},read:{amount:2}},
      "2026-01-02":{read:{amount:null,lighter:true,minimum:false,stretch:false}}},
    routine:["read"]}};
function harness(seed=original,users=[A,A]){
  const storage=new Map([[key,seed===null?null:JSON.stringify(seed)],["unrelated","keep"]]);
  let auth=0,writes=0,active=true,offline=false;
  const client={auth:{async getUser(){const id=users[auth++];return {data:{user:id?{id}:null}};}},
    from(){assert.fail("imports must not query or write the database");}};
  const options={userId:A,active:()=>active,online:()=>!offline,storage:{
    getItem(id){assert.equal(id,key);return storage.get(id)??null;},
    setItem(id,value){assert.equal(id,key);writes++;storage.set(id,value);},
  }};
  return {client,options,storage,auth:()=>auth,writes:()=>writes,setActive:v=>active=v,setOffline:v=>offline=v};
}
const json=JSON.stringify(copy);
const reject=(fn,code)=>assert.throws(fn,e=>e.code===code);
reject(()=>parseHabitTransfer(json,B),"account");
reject(()=>parseHabitTransfer("not-json",A),"invalid");
reject(()=>parseHabitTransfer(" ".repeat(6_000_001),A),"large");
for(const mutate of [
  c=>c.on_device_habit_amounts.goals.read.minimum=100001,
  c=>c.on_device_habit_amounts.goals.read.weeklyTarget=8,
  c=>c.on_device_habit_amounts.goals.read.weeklyMode="calendar",
  c=>c.on_device_habit_amounts.amount_logs["2026-01-02"].read.lighter=false,
  c=>c.on_device_habit_amounts.amount_logs["2026-02-30"]={read:{amount:1}},
  c=>c.on_device_habit_amounts.routine=["not-owned-by-account-in-copy"],
  c=>Object.defineProperty(c.on_device_habit_amounts.goals,"__proto__",{enumerable:true,value:{minimum:1,stretch:1,unit:"cup",direction:"at_least"}}),
]){
  const bad=structuredClone(copy);mutate(bad);reject(()=>parseHabitTransfer(JSON.stringify(bad),A),"invalid");
}
const missing={...copy,on_device_habit_amounts:{status:"no_records"}};
reject(()=>parseHabitTransfer(JSON.stringify(missing),A),"missing");
const h=harness();
const preview=await previewHabitTransfer(h.client,json,h.options);
assert.deepEqual(preview.stats,{goals:1,logs:2,routine:0,existing:3,full:0});
assert.equal(h.writes(),0);
assert.equal(h.auth(),1);
assert.deepEqual(await commitHabitTransfer(h.client,preview,h.options),preview.stats);
const next=JSON.parse(h.storage.get(key));
for(const field of ["reviews","routine","routineRun"])assert.deepEqual(next[field],original[field]);
assert.deepEqual(next.goals.walk,original.goals.walk);
assert.deepEqual(next.logs["2026-01-01"].walk,original.logs["2026-01-01"].walk);
assert.equal(next.logs["2026-01-02"].read.amount,null);
assert.equal(next.goals.read.premium,undefined);
assert.equal(next.entitlements,undefined);
assert.equal(next.room,undefined);
assert.equal(h.storage.get("unrelated"),"keep");
assert.equal(h.writes(),1);
assert.equal(h.auth(),2);

const empty=harness(null,[A,A,A,A]);
const e=await previewHabitTransfer(empty.client,json,empty.options);
assert.equal(e.stats.routine,1);
await commitHabitTransfer(empty.client,e,empty.options);
assert.deepEqual(JSON.parse(empty.storage.get(key)).routine,["read"]);
const again=await previewHabitTransfer(empty.client,json,empty.options);
assert.equal(again.stats.logs+again.stats.goals+again.stats.routine,0);
await commitHabitTransfer(empty.client,again,empty.options);
assert.equal(empty.writes(),1,"reimport is idempotent");

for(const reason of ["account","changed","stopped","offline","local"]){
  const t=harness(original,reason==="account"?[A,B]:[A,A]);
  const p=await previewHabitTransfer(t.client,json,t.options);
  if(reason==="changed")t.storage.set(key,JSON.stringify({...original,newer:true}));
  if(reason==="stopped")t.setActive(false);
  if(reason==="offline")t.setOffline(true);
  if(reason==="local")t.options.storage.setItem=()=>{throw Error("quota")};
  const before=t.storage.get(key);
  await assert.rejects(commitHabitTransfer(t.client,p,t.options),e=>e.code===reason);
  assert.equal(t.writes(),0);
  assert.equal(t.storage.get(key),before);
}
const populated={version:1,goals:{},logs:Object.fromEntries(Array.from({length:HABIT_LOG_DATE_LIMIT},(_,i)=>
  [new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),{walk:{amount:1}}])),routine:[]};
const full=harness(populated);
const f=await previewHabitTransfer(full.client,json,full.options);
assert.equal(f.stats.logs,0);
assert.equal(f.stats.full,3);
await commitHabitTransfer(full.client,f,full.options);
assert.deepEqual(JSON.parse(full.storage.get(key)).logs,populated.logs,"newer source dates do not evict destination history");
console.log("Habit Studio transfer: same account, explicit commit, merge-only retention, repeat safety, and malformed or stale preview rejection.");
