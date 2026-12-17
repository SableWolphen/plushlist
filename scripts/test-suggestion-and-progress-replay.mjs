// Accepting a Guardian task suggestion adds one task however often it is
// tapped or retried. Private completion writes are exercised against a
// synthetic store with real CAS and ambiguous response behavior.
import assert from "node:assert/strict";
import fs from "node:fs";
import { suggestionTaskKey } from "../src/guardian-action-selection.mjs";


const app = fs.readFileSync(new URL("../src/app-source.jsx", import.meta.url), "utf8");
const between = (start, end) => {
  const from = app.indexOf(start);
  const to = app.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `found ${start}`);
  return app.slice(from, to);
};

// --- 5. Task suggestions ------------------------------------------------------
assert.equal(suggestionTaskKey("3f1c2a"), "suggestion-3f1c2a");
assert.equal(suggestionTaskKey("3f1c2a"), suggestionTaskKey("3f1c2a"), "same suggestion, same task key");
assert.notEqual(suggestionTaskKey("a"), suggestionTaskKey("b"));
assert.ok(suggestionTaskKey("x".repeat(500)).length <= 120, "fits the task_key length limit");

const decideSource = between("  // One decision per suggestion at a time", "  const removeSupportAdult");
function makeDecide({ tasks = [], insertError = null, existingRow = null, slowInsert = false } = {}) {
  const state = { tasks: [...tasks], inserts: [], updates: [], messages: [] };
  const supabase = {
    from(table) {
      return {
        insert: async (row) => {
          state.inserts.push(row);
          if (slowInsert) await new Promise((resolve) => setTimeout(resolve, 20));
          return { error: insertError };
        },
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existingRow, error: null }) }) }) }),
        update: (values) => ({ eq: () => ({ eq: async () => { state.updates.push({ table, values }); return { error: null }; } }) }),
      };
    },
  };
  const React = { useRef: (value) => ({ current: value }) };
  const factory = new Function("React", "user", "supabase", "trackerTasks", "setTrackerTasks", "taskSectionsForDay", "suggestionSectionsById", "taskIsOptional", "setSupportMessage", "setTaskSuggestions", "setSuggestionSectionsById", "suggestionTaskKey",
    `${decideSource}\nreturn decideTaskSuggestion;`);
  const decide = factory(React, { id: "owner-1" }, supabase, state.tasks,
    (update) => { state.tasks = typeof update === "function" ? update(state.tasks) : update; },
    () => ["Morning"], {}, () => false, (message) => state.messages.push(message), () => {}, () => {}, suggestionTaskKey);
  return { decide, state };
}
const suggestion = { id: "sugg-1", task: "Drink water", caregiver_name: "Sam", suggested_day_id: "mon" };
{
  const { decide, state } = makeDecide({ slowInsert: true });
  await Promise.all([decide(suggestion, "accepted"), decide(suggestion, "accepted")]);
  assert.equal(state.inserts.length, 1, "a double tap adds the task once");
  assert.equal(state.inserts[0].task_key, "suggestion-sugg-1");
  assert.equal(state.tasks.filter((task) => task.task_key === "suggestion-sugg-1").length, 1);
  // Once finished, the guard is released (a later decision is not blocked forever).
  await decide({ ...suggestion, id: "sugg-2" }, "declined");
  assert.equal(state.updates.length, 2);
}
{
  const { decide, state } = makeDecide({ tasks: [{ task_key: "suggestion-sugg-1", task: "Drink water" }] });
  await decide(suggestion, "accepted");
  assert.equal(state.inserts.length, 0, "a retry finds the task it already added");
  assert.equal(state.updates.length, 1, "and still marks the suggestion accepted");
}
{
  const existingRow = { task_key: "suggestion-sugg-1", task: "Drink water", day_id: "mon" };
  const { decide, state } = makeDecide({ insertError: { code: "23505" }, existingRow });
  await decide(suggestion, "accepted");
  assert.equal(state.tasks.filter((task) => task.task_key === "suggestion-sugg-1").length, 1, "a task added from another device is shown once");
  assert.equal(state.updates.length, 1);
  assert.match(state.messages.at(-1), /accepted/);
}
{
  const { decide, state } = makeDecide({ insertError: { code: "42501" } });
  await decide(suggestion, "accepted");
  assert.equal(state.updates.length, 0, "a real failure leaves the suggestion open");
  assert.match(state.messages.at(-1), /couldn't be added/);
}
console.log("Task suggestion double-tap and retry checks passed.");

import { clearProgressIntents,overlayProgressIntents, progressIntentKey, readProgressIntents, writeProgressIntent } from "../src/safe-progress-write.mjs";

const date="2026-12-17", account="fake-account";
const row=(keys,updated_at="2026-12-17T12:00:00.000Z")=>({completed_keys:keys,updated_at});
function clientWith(initial=null,{beforeWrite,missResponse,stopBeforeWrite}={}) {
  const api={row:initial,writes:[],reads:0};
  const client={from(table){
    assert.equal(table,"daily_progress");
    let kind="get",patch,filters={};
    const query={
      select(){return query;},
      abortSignal(signal){assert.ok(signal instanceof AbortSignal);return query;},
      eq(k,v){filters[k]=v;return query;},
      update(value){kind="update";patch=value;return query;},
      insert(value){kind="insert";patch=value;return query;},
      async maybeSingle(){
        if(kind==="insert"){assert.equal(patch.user_id,account);assert.equal(patch.progress_date,date);}
        else {assert.equal(filters.user_id,account);assert.equal(filters.progress_date,date);}
        if(kind==="get"){api.reads++;return {data:api.row,error:null};}
        beforeWrite?.(api);
        if(stopBeforeWrite)throw Error("Simulated disconnect");
        api.writes.push({kind,filters:{...filters},patch});
        if(kind==="update" && (filters.updated_at!==api.row?.updated_at || filters.completed_keys!==JSON.stringify(api.row?.completed_keys)))return {data:null,error:null};
        if(kind==="insert" && api.row)return {data:null,error:{code:"23505"}};
        api.row=row(patch.completed_keys,patch.updated_at);
        if(missResponse)throw Error("Response disappeared after commit");
        return {data:{updated_at:api.row.updated_at},error:null};
      }
    };
    return query;
  }};
  return {api,client};
}
const intent=(key,done)=>({id:"intent",order:12,progressDate:date,edits:[{key,done}]});
const run=(client,op,checkpoint=()=>true,current=()=>true)=>writeProgressIntent(client,account,op,{checkpoint,current});
{
  let raced=false;
  const {api,client}=clientWith(row(["water"]),{beforeWrite(state){if(!raced){raced=true;state.row=row(["water","walk"],"2026-12-17T12:01:00.000Z");}}});
  const result=await run(client,intent("teeth",true));
  assert.deepEqual(new Set(result.keys),new Set(["water","walk","teeth"]),"The losing CAS rereads and keeps the other device's independent check");
  assert.equal(api.reads,2);
  assert.equal(api.writes.length,2);
  assert.match(api.writes[0].filters.completed_keys,/water/);
  assert.deepEqual((await run(client,intent("teeth",true))).keys,result.keys);
  assert.equal(api.writes.length,2,"A known completed occurrence is not rewritten");
}
{
  const {api,client}=clientWith(row(["water","walk"]));
  const result=await run(client,intent("water",false));
  assert.deepEqual(result.keys,["walk"],"Undo unchecks only that occurrence");
  assert.deepEqual(api.row.completed_keys,["walk"]);
}
{
  let raced=false;
  const {client,api}=clientWith(null,{beforeWrite(state){if(!raced){raced=true;state.row=row(["walk"]);}}});
  assert.deepEqual((await run(client,intent("teeth",true))).keys,["walk","teeth"]);
  assert.deepEqual(api.writes.map(w=>w.kind),["insert","update"],"An insert losing the unique row race never upserts the other client");
}
{
  const {client,api}=clientWith(null);
  assert.deepEqual((await run(client,intent("water",false))).keys,[]);
  assert.equal(api.writes[0].kind,"insert","An empty dated row is still recorded so old progress cannot resurrect it");
}
{
  const {client}=clientWith(row(["water"]),{missResponse:true});
  let retained;
  await assert.rejects(run(client,intent("teeth",true),op=>{retained=op;return true;}),/Response disappeared/);
  assert.ok(Object.hasOwn(retained,"attempt"),"An uncertain write was checkpointed before dispatch");
  const retry=clientWith(row(["water"],"2026-12-17T12:02:00.000Z"));
  assert.equal(await run(retry.client,retained),"blocked","A delayed retry cannot reapply a check over a later Undo");
  assert.equal(retry.api.writes.length,0);
}
{
  let retained;
  const {client,api}=clientWith(row(["water"]),{stopBeforeWrite:true});
  await assert.rejects(run(client,intent("teeth",true),op=>{retained=op;return true;}),/disconnect/);
  assert.deepEqual(api.row.completed_keys,["water"]);
  const retry=clientWith(api.row);
  assert.deepEqual((await run(retry.client,retained)).keys,["water","teeth"],"An identical observed row permits safe retry after a disconnect");
}
{
  const {client,api}=clientWith(null);
  assert.equal(await run(client,intent("teeth",true),()=>false),"retry","No dispatch if writing the local operation checkpoint failed");
  assert.equal(api.writes.length,0);
  assert.equal(await run(client,intent("teeth",true),()=>true,()=>false),"retry","A switched account prevents any dispatch");
  assert.equal(api.reads,1);
}
{
  // Old queues contain replacement snapshots, not verified operation history.
  const oldKey="plushlist-pending-"+account,key=progressIntentKey(account,"intent"), other=progressIntentKey("other","secret");
  const legacy=JSON.stringify([{progressDate:date,completedKeys:["unverified"]}]);
  const items={[oldKey]:legacy,[key]:JSON.stringify(intent("teeth",true)),[other]:JSON.stringify({...intent("private",true),id:"secret"})};
  const storage={getItem:k=>items[k]??null,key:i=>Object.keys(items)[i],removeItem:k=>delete items[k],get length(){return Object.keys(items).length;}};
  const recovered=readProgressIntents(storage,account);
  assert.equal(recovered.legacy,true);
  assert.deepEqual(recovered.ops,[intent("teeth",true)],"Reload reads only the signed-in account's validated operations");
  assert.deepEqual(overlayProgressIntents(["walk"],date,recovered.ops),["walk","teeth"]);
  assert.equal(items[oldKey],legacy,"Legacy snapshots are not auto-converted, replayed or removed");
  clearProgressIntents(storage,account);
  assert.deepEqual(Object.keys(items),[other],"Deleting one account keeps the other account’s device data intact");
}
console.log("Completion intent replay: two writers, bounded conflict retries, insert races, per-task Undo, lost acknowledgement, storage and account guards passed.");
