import assert from "node:assert/strict";
import {preparePrivateExport} from "../src/private-data-export.mjs";
const A="9633fecd-997e-4de0-af2e-4150c726ba28", B="aa47e658-80fe-4c76-8e0d-c5353ba95d0f";
const makeDate=n=>new Date(Date.UTC(2025,0,n+1)).toISOString().slice(0,10);
const records={
  daily_progress:Array.from({length:441},(_,i)=>({user_id:A,progress_date:makeDate(i),updated_at:"2025-01-01T12:00:00Z",completed_keys:i===0?["a","a"]:["a","b"]})),
  rest_days:[{user_id:A,rest_date:makeDate(0),created_at:"2025-01-01T12:00:00Z"},{user_id:A,rest_date:makeDate(445),created_at:"2025-01-01T12:00:00Z"}],
  private_notes:[{user_id:A,note_date:makeDate(0),body:"Private own reflection",prompt:"prompt",updated_at:"2025-01-01T12:00:00Z",access_token:"forbidden-token"}],
  tracker_schedules:[{user_id:A,day_id:"mon",label:"Monday",wake:"",morning:"",work:"",workout:"",home:"",entries:[{time:"08:00",text:"Walk",secret:"forbidden-secret"}],updated_at:"2025-01-01T12:00:00Z"}],
  support_notes:[{user_id:B,body:"forbidden other-person note"}],
};
function reader({users=[A,A],mutate,strictAuth=false}={}){
  const seen=[];
  let authChecks=0;
  const client={
    auth:{async getUser() {const next=users[authChecks++];return {data:{user:typeof next==="object"?next:next?{id:next}:null}};}},
    from(table){
      if (strictAuth) assert.ok(authChecks>0);
      const request={table};
      const result={
        select(fields,opts){request.fields=fields;request.count=opts?.count;return result},
        eq(key,value){request.owner=[key,value];return result;},
        order(column,options){request.order=[column,options.ascending];return result;},
        range(first,last){request.first=first;request.last=last;return result;},
        abortSignal(signal){request.signal=signal;return result;},
        then(resolve){
          seen.push(request);
          const data=records[table]||[];
          const page={data:data.slice(request.first,request.last+1),count:data.length};
          resolve(mutate?.(page,request) ?? page);
        }
      };
      return result;
    }
  };
  return {client,seen,authCount:()=>authChecks};
}
const options={userId:A,now:()=>new Date("2026-12-17T09:00:00Z")};
const storageReads=[];
const storage={getItem(key){
  storageReads.push(key);
  if (key !== "plushlife:habit-studio:"+A+":v1") throw Error("wrong account key");
  return JSON.stringify({version:1,goals:{walk:{minimum:1,stretch:2,unit:"miles",direction:"at_least",weeklyTarget:3,weeklyMode:"calendar",weeklySince:makeDate(0),reason:"private detail intentionally omitted",access_token:"forbidden-local-token"}},
    logs:{[makeDate(0)]:{walk:{amount:0.5,unit:"miles",minimum:false,stretch:false,note:"omitted note",at:"2025-01-01T12:00:00Z"}},[makeDate(1)]:{walk:{amount:null,unit:"miles",lighter:true,minimum:false,stretch:false}}},
    reviews:{"2025-01-01":"omitted review"}});
}};
const normal=reader({strictAuth:true});
const json=await preparePrivateExport(normal.client,{...options,format:"json",includeHabits:true,storage,signal:new AbortController().signal});
const parsed=JSON.parse(json.content);
assert.equal(normal.authCount(),2);
assert.equal(parsed.export_manifest.owner_id,A);
assert.equal(parsed.daily_progress.length,441);
assert.equal(parsed.export_manifest.records.daily_progress,441);
assert.deepEqual(normal.seen.filter(q=>q.table==="daily_progress").map(q=>q.first),[0,200,400]);
for (const req of normal.seen) {
  assert.equal(req.count,"exact");assert.equal(req.order[1],true);assert.ok(req.signal);
  assert.deepEqual(req.owner,["user_id",A]);assert.ok(!req.fields.includes("*") && !req.fields.includes("token"));
  assert.ok(!/guardian|caregiver|support_|feedback|auth|payment/.test(req.table));
}
assert.deepEqual(storageReads,["plushlife:habit-studio:"+A+":v1"]);
assert.equal(parsed.on_device_habit_amounts.goals.walk.weeklyTarget,3);
assert.equal(parsed.on_device_habit_amounts.goals.walk.weeklyMode,"calendar");
assert.equal(parsed.on_device_habit_amounts.goals.walk.weeklySince,makeDate(0));
assert.equal(parsed.on_device_habit_amounts.amount_logs[makeDate(1)].walk.amount,null,"a lighter session without a reading is not zero");
assert.equal(parsed.on_device_habit_amounts.amount_logs[makeDate(1)].walk.lighter,true);
assert.equal(parsed.on_device_habit_amounts.amount_logs[makeDate(0)].walk.amount,0.5);
assert.deepEqual(parsed.schedules[0].entries,[{time:"08:00",text:"Walk"}]);
const routineStorage={getItem(){return JSON.stringify({version:1,goals:{},logs:{},routine:["walk"]});}};
const syncedRoutine=await preparePrivateExport(reader({mutate:(fallback,request)=>request.table==="tracker_tasks"?{
  ...fallback,count:1,data:[Object.fromEntries(request.fields.split(",").map(key=>[key,key==="user_id"?A:key==="task_key"?"walk":null]))],
}:fallback}).client,{...options,format:"json",includeHabits:true,storage:routineStorage});
assert.deepEqual(JSON.parse(syncedRoutine.content).on_device_habit_amounts.routine,["walk"]);
const unmatchedRoutine=await preparePrivateExport(reader().client,{...options,format:"json",includeHabits:true,storage:routineStorage});
assert.equal(JSON.parse(unmatchedRoutine.content).on_device_habit_amounts.routine,undefined,"an unsynced task reference is not exported");
assert.equal(parsed.on_device_habit_amounts.routine,undefined,"empty or absent routines do not alter older JSON shapes");
assert.ok(json.content.includes("Private own reflection"));
for (const needle of ["forbidden","omitted review","omitted note","private detail intentionally omitted",B]) assert.ok(!json.content.includes(needle),needle);
const csv=await preparePrivateExport(reader().client,{...options,format:"csv",includeHabits:true,storage:{getItem(){throw Error("CSV must never read habits")}}});
assert.ok(csv.content.startsWith("date,completed_steps,rest_day\r\n2025-01-01,1,yes\r\n"));
assert.ok(csv.content.endsWith(makeDate(445)+",0,yes\r\n"));
assert.ok(!/Private|walk|token/.test(csv.content));
assert.equal(csv.content.split("\r\n").filter(Boolean).length,443);

async function reject(code,r,extra={}){
  await assert.rejects(preparePrivateExport(r.client,{...options,format:"json",...extra}),e=>e.code===code);
}
await reject("incomplete",reader({mutate:(r,q)=>q.table==="daily_progress"&&q.first===200?{...r,count:440}:r}));
await reject("incomplete",reader({mutate:(r,q)=>q.table==="daily_progress"&&q.first===200?{...r,data:r.data.slice(1)}:r}));
await reject("incomplete",reader({mutate:(r,q)=>q.table==="daily_progress"&&q.first===200?{...r,error:{message:"permission denied"}}:r}));
await reject("incomplete",reader({mutate:(r,q)=>q.table==="daily_progress"&&q.first===200?{...r,data:records.daily_progress.slice(0,200)}:r}));
await reject("incomplete",reader({mutate:(r,q)=>q.table==="daily_progress"?{...r,count:null}:r}));
await reject("account",reader({mutate:(r,q)=>q.table==="daily_progress"?{...r,data:r.data.map(row=>({...row,user_id:B}))}:r}));
await reject("account",reader({users:[{id:A,is_anonymous:true}]}));
await reject("account",reader({users:[B]}));
await reject("account",reader({users:[A,B]}),{includeHabits:true,storage:{getItem(){assert.fail("Read on-device data after identity changed");}}});
await reject("offline",reader(),{online:()=>false});
await reject("local",reader(),{includeHabits:true,storage:{getItem(){return "{not valid"}}});
await reject("local",reader(),{includeHabits:true,storage:{getItem(){return JSON.stringify({version:1,goals:{},logs:{[makeDate(0)]:{walk:{amount:null,lighter:false}}}})}}});
await reject("local",reader(),{includeHabits:true,storage:{getItem(){return JSON.stringify({version:3,goals:{},logs:{}})}}});
const missing=await preparePrivateExport(reader().client,{...options,format:"json",includeHabits:true,storage:{getItem:()=>null}});
assert.equal(missing.noLocal,true);
assert.equal(JSON.parse(missing.content).on_device_habit_amounts.status,"no_records");
console.log("Private export passed: exact paging and incomplete checks, owner and guest isolation, explicit local source and exclusions, and bounded daily CSV.");
