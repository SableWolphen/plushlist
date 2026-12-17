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
function reader({users=[A,A],mutate,strictAuth=false,taskKeys=[],daypartRpc}={}){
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
          const data=table==="tracker_tasks"?taskKeys.map(task_key=>Object.fromEntries(request.fields.split(",").map(field=>[field,field==="user_id"?A:field==="task_key"?task_key:null]))):records[table]||[];
          const page={data:data.slice(request.first,request.last+1),count:data.length};
          resolve(mutate?.(page,request) ?? page);
        }
      };
      return result;
    }
  };
  const calls=[];
  if (daypartRpc) client.rpc=(name,args)=>{
    const call={name,args};
    const request={
      abortSignal(signal){call.signal=signal;return request;},
      then(resolve){calls.push(call);resolve(daypartRpc(call));}
    };
    return request;
  };
  return {client,seen,calls,authCount:()=>authChecks};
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

const taskKeys=Array.from({length:201},(_,i)=>"own-"+String(i).padStart(3,"0"));
const group=(task_key,i=0)=>({task_key,part:i===0?"anytime":"morning"});
const reply=(items,next_after=null,owner=A)=>({status:200,data:{version:1,owner,items,next_after}});
const absent=()=>({status:404,error:{code:"PGRST202"}});
const unavailable=()=>({status:503,error:{code:"network"}});
const allowed=reader({taskKeys,daypartRpc:({name,args})=>{
  assert.equal(name,"export_task_dayparts_v1");
  if (args.after_key===null) return reply(taskKeys.slice(0,200).map(group),taskKeys[199]);
  assert.equal(args.after_key,taskKeys[199]);
  return reply([{...group(taskKeys[200],1),revision:9,retry_digest:"private-digest",deleted_at:"private-marker",note:"private-hidden-note"}]);
}});
const stageSignal=new AbortController().signal;
const included=await preparePrivateExport(allowed.client,{...options,format:"json",signal:stageSignal});
const v2=JSON.parse(included.content);
assert.equal(v2.export_manifest.version,2);
assert.equal(v2.export_manifest.records.task_dayparts,201);
assert.deepEqual(v2.task_dayparts[0],{task_key:taskKeys[0],part:"anytime"});
assert.deepEqual(v2.task_dayparts.at(-1),{task_key:taskKeys.at(-1),part:"morning"});
assert.ok(!/private-digest|private-marker|private-hidden-note|retry_digest|deleted_at/.test(JSON.stringify(v2.task_dayparts)));
assert.ok(allowed.calls.every(x=>x.signal===stageSignal&&x.args.page_limit===200));
assert.equal(allowed.authCount(),2);
const noCapability=reader({taskKeys,daypartRpc:absent});
const unchanged=await preparePrivateExport(reader({taskKeys}).client,{...options,format:"json"});
const legacy=await preparePrivateExport(noCapability.client,{...options,format:"json"});
assert.equal(legacy.content,unchanged.content,"an old deployment emits the exact v1 bytes");
assert.deepEqual(noCapability.calls.map(x=>x.name),["export_task_dayparts_v1","read_task_dayparts_v1"]);
assert.equal(JSON.parse(legacy.content).export_manifest.version,1);
assert.ok(!Object.hasOwn(JSON.parse(legacy.content),"task_dayparts"));
const enabledEmpty=await preparePrivateExport(reader({taskKeys,daypartRpc:()=>reply([])}).client,{...options,format:"json"});
assert.deepEqual(JSON.parse(enabledEmpty.content).task_dayparts,[]);
assert.equal(JSON.parse(enabledEmpty.content).export_manifest.version,2);
const skipDaypartCsv=reader({daypartRpc:()=>assert.fail("CSV cannot probe Dayparts")});
assert.equal((await preparePrivateExport(skipDaypartCsv.client,{...options,format:"csv"})).content,csv.content);
assert.equal(skipDaypartCsv.calls.length,0);
for (const daypartRpc of [
  unavailable,
  () => ({status:404,error:{code:"OTHER"}}),
  () => ({status:404,error:{code:"42883"}}), // stale PostgREST schema is not legacy capability absence
  ({name})=>name.startsWith("export")?absent():reply([]),
  ({name})=>name.startsWith("export")?absent():unavailable(),
  () => reply([group("an-orphan-task")]),
  () => reply([{task_key:taskKeys[0],part:null}]),
  () => reply([{task_key:taskKeys[0],part:"night"}]),
  () => reply([group(taskKeys[1]),group(taskKeys[0])]),
  () => reply([group(taskKeys[0]),group(taskKeys[0])]),
  () => reply([group(taskKeys[0])],taskKeys[0]),
  () => reply(taskKeys.slice(0,200).map(group)),
  ({args})=>args.after_key===null?reply(taskKeys.slice(0,200).map(group),taskKeys[199]):absent(),
  ({args})=>args.after_key===null?reply(taskKeys.slice(0,200).map(group),taskKeys[199]):reply([group(taskKeys[199])]),
  () => ({status:200,data:{owner:A,version:2,items:[],next_after:null}}),
]) await reject("incomplete",reader({taskKeys,daypartRpc}));
await reject("account",reader({taskKeys,daypartRpc:()=>reply([],null,B)}));
await reject("account",reader({taskKeys,daypartRpc:()=>reply([{...group(taskKeys[0]),user_id:B}])}));
await reject("account",reader({taskKeys,users:[A,B],daypartRpc:()=>reply([group(taskKeys[0])])}));
const stopped=new AbortController();
await reject("stopped",reader({taskKeys,daypartRpc:()=>{stopped.abort();return reply([]);}}),{signal:stopped.signal});
let stillOnline=true;
await reject("offline",reader({taskKeys,daypartRpc:()=>{stillOnline=false;return reply([]);}}),{online:()=>stillOnline});
console.log("JSON-only Daypart tests passed: byte-identical legacy and CSV, stable owner-scoped paging, explicit Anytime, no orphan/private metadata, and fail-closed errors, identity, and offline.");
