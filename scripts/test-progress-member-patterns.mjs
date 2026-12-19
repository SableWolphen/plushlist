import assert from "node:assert/strict";
import {completedWeekRange,loadMemberRecords,summarizeMemberPatterns} from "../src/progress-member-model.mjs";

const owner="test-account-a", intruder="test-account-b", today="2026-12-18";
assert.deepEqual(completedWeekRange(today,2),{
  start:"2026-11-30",end:"2026-12-13",blocks:[{start:"2026-11-30",end:"2026-12-06"},{start:"2026-12-07",end:"2026-12-13"}]
});
assert.equal(completedWeekRange("2026-02-29"),null);
assert.equal(completedWeekRange(today,6),null);
assert.equal(completedWeekRange("2027-01-02",8).start,"2026-11-02");
const days=["2026-11-30","2026-12-01","2026-12-02","2026-12-03","2026-12-07","2026-12-08","2026-12-09","2026-12-10","2026-12-11"];
const history=days.map((d,i)=>({user_id:owner,progress_date:d,completed_keys:i===4||i===5?["walk"]:["read","read"]}));
const tasks=[{user_id:owner,task_key:"read",task:"  Read   a page "},{user_id:owner,task_key:"walk",task:"Walk"},
 {user_id:intruder,task_key:"other",task:"Different profile"}];
const inputs={today,count:2,owner,history,tasks,rest:[{user_id:owner,rest_date:"2026-12-11"},{user_id:intruder,rest_date:"2026-12-08"}]};
const model=summarizeMemberPatterns({...inputs,history:[...history,
  {user_id:owner,progress_date:"2026-12-17",completed_keys:["walk"]},
  {user_id:intruder,progress_date:"2026-12-12",completed_keys:["other"]},
  {user_id:owner,progress_date:"2026-12-05",completed_keys:[]}
]});
assert.equal(model.total,8);
assert.deepEqual(model.repeated,{label:"Read a page",days:6});
assert.deepEqual([model.earlier.stepDays,model.recent.stepDays,model.recent.restDays],[4,4,1]);
assert.equal(summarizeMemberPatterns({...inputs,history:history.slice(0,7)}).comparable,false);
assert.equal(summarizeMemberPatterns({...inputs,history:history.map(row=>({...row,completed_keys:["read","walk"]}))}).repeated,null,"a tie is not a pattern suggestion");
assert.equal(summarizeMemberPatterns({...inputs,tasks:tasks.map(task=>({...task,archived_at:"2026-12-17"}))}).repeated,null);
const calls=[];
const fixture={from(table){calls.push(["from",table]);const endpoint={select(...args){calls.push(["select",...args]);return endpoint;},eq(...args){calls.push(["eq",...args]);return endpoint;},gte(...args){calls.push(["gte",...args]);return endpoint;},lte(...args){calls.push(["lte",...args]);return endpoint;},order(...args){calls.push(["order",...args]);return endpoint;},limit(...args){calls.push(["limit",...args]);return Promise.resolve({data:table==="daily_progress"?history:[]});}};return endpoint;}};
assert.equal(await loadMemberRecords(fixture,{authorized:false,owner,today}),null);
assert.deepEqual(calls,[],"without entitlement no personal analytics request runs");
assert.equal((await loadMemberRecords(fixture,{authorized:true,owner,today})).history.length,history.length);
assert.deepEqual(calls.filter(x=>x[0]==="eq"),[["eq","user_id",owner],["eq","user_id",owner]]);
assert.deepEqual(calls.filter(x=>x[0]==="limit"),[["limit",57],["limit",57]]);
const bad={from(){const endpoint={select(){return endpoint;},eq(){return endpoint;},gte(){return endpoint;},lte(){return endpoint;},order(){return endpoint;},limit(){return Promise.resolve({data:[{...history[0],user_id:intruder}]});}};return endpoint;}};
await assert.rejects(loadMemberRecords(bad,{authorized:true,owner,today}),/verify/);
console.log("Progress Plus: complete civil weeks, owner-only bounded reads, suppress sparse/tied/retired records, exclude rest and no entry.");

const {recentProgressMonths,monthDeepDive,loadProgressMonths}=await import("../src/progress-member-model.mjs");
assert.deepEqual(recentProgressMonths("2026-02-05"),["2025-10","2025-11","2025-12","2026-01","2026-02"]);
assert.deepEqual(recentProgressMonths("2026-02-30"),[]);
const monthlyInput={owner:"a",today:"2026-02-05",habitType:row=>row.detail,
  history:[
    {user_id:"a",progress_date:"2026-01-03",completed_keys:["morning"]},
    {user_id:"a",progress_date:"2026-02-02",completed_keys:["morning","morning","evening"]},
    {user_id:"a",progress_date:"2026-02-02",completed_keys:["morning"]},
    {user_id:"a",progress_date:"2026-02-03",completed_keys:["morning"]},
    {user_id:"a",progress_date:"2026-02-09",completed_keys:["morning"]},
    {user_id:"b",progress_date:"2026-02-04",completed_keys:["morning"]}
  ],
  rest:[{user_id:"a",rest_date:"2026-02-03"}],
  tasks:[
    {user_id:"a",task_key:"morning",task:"Read",detail:"build",reminder_time:"07:00"},
    {user_id:"a",task_key:"evening",task:"Stretch",detail:"build",reminder_time:"20:15:00"},
    {user_id:"b",task_key:"morning",task:"Private",detail:"build",reminder_time:"12:00"}
  ]};
const ownMonths=monthDeepDive(monthlyInput);
assert.deepEqual(ownMonths.months.map(x=>x.days),[0,0,0,1,1]);
assert.deepEqual(ownMonths.habits.map(x=>[x.label,x.days]),[["Read",1],["Stretch",1]]);
assert.deepEqual(ownMonths.times.map(x=>x.count),[1,0,1]);
assert.deepEqual(monthDeepDive({...monthlyInput,compare:true}).times.map(x=>x.count),[2,0,1]);
assert.equal(await loadProgressMonths({from(){throw Error("unauthorized read");}},{owner:"a",today:"2026-02-05",authorized:false}),null);
