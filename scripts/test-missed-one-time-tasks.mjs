import assert from "node:assert/strict";
import { loadCompletedForCandidateDates, priorOneTimeTasks } from "../src/missed-one-time-tasks.mjs";
const one=(key,one_time_date,more={})=>({task_key:key,task:key,one_time_date,schedule_type:"once",...more});
const today="2026-12-19";
const tasks=[one("older","2026-12-16"),one("yesterday","2026-12-18"),
  one("archived","2026-12-18",{archived_at:"2026-12-19"}),one("weekly","2026-12-18",{schedule_type:"weekly"}),
  one("today",today),one("future","2026-12-20"),one("invalid","2026-02-31"),one("invalid2","")];
assert.deepEqual(priorOneTimeTasks(tasks,today).map(task=>task.task_key),["yesterday","older"]);
const calls=[];
const client={from(table){calls.push(table);return{select(){return{eq(field,owner){calls.push([field,owner]);return{in(field,dates){calls.push([field,dates]);return {data:[{progress_date:dates[0],completed_keys:["a"]}]};}};}};}};}};
const done=await loadCompletedForCandidateDates(client,"private-owner",["2026-12-18","2026-12-18"]);
assert.deepEqual(calls,["daily_progress",["user_id","private-owner"],["progress_date",["2026-12-18"]]]);
assert.equal(done.get("2026-12-18").has("a"),true);
await assert.rejects(()=>loadCompletedForCandidateDates(client,"",["2026-12-18"]));
await assert.rejects(()=>loadCompletedForCandidateDates(client,"owner",["2026-01-32"]));
console.log("Missed tasks only read verified dates for the owner, exclude archived/recurring/current/future tasks, and deduplicate requested dates.");
