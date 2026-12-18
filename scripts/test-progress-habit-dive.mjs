import assert from "node:assert/strict";
import {completedWeekRange,habitDiveChoices,summarizeHabitDive,loadMemberRecords} from "../src/progress-member-model.mjs";

const today="2027-01-04",owner="a";
const habit={task_key:"read",task:" Read  a book ",user_id:owner,kind:"build"};
assert.deepEqual(habitDiveChoices([
  habit,{...habit,task_key:"x",user_id:"b"},{...habit,task_key:"y",kind:"regular"},
  {...habit,task_key:"z",archived_at:"2026-08-01"}
],owner,row=>row.kind),[{key:"read",label:"Read a book"}]);
assert.equal(completedWeekRange(today,24).end,"2027-01-03");
const {blocks}=completedWeekRange(today,4);
const oneDay=(user_id,progress_date,completed_keys)=>({user_id,progress_date,completed_keys});
const summary=summarizeHabitDive({today,owner,key:"read",count:2,history:[
  oneDay(owner,blocks[0].start,["read","read"]),
  oneDay(owner,blocks[0].start,["x"]),
  oneDay(owner,blocks[1].start,["other"]),
  oneDay("b",blocks[1].end,["read"]),
  oneDay(owner,blocks[2].start,["read"]),
  oneDay(owner,blocks[3].end,[]),
  oneDay(owner,today,["read"]),
],rest:[{user_id:owner,rest_date:blocks[2].start}]});
assert.equal(summary.previous.habitDays,1);
assert.equal(summary.previous.recordedDays,2);
assert.equal(summary.current.recordedDays,0);
assert.equal(summary.current.restDays,1);
assert.equal(summary.comparable,false);
const history=completedWeekRange(today,24).blocks.map(b=>oneDay(owner,b.start,["read"]));
const long=summarizeHabitDive({today,owner,key:"read",count:12,history});
assert.equal(long.comparable,true);
assert.equal(long.previous.habitDays,12);
assert.equal(long.current.habitDays,12);
assert.equal(long.current.weeks.length,12);
assert.equal(summarizeHabitDive({today,owner,key:"read",count:12,history:history.slice(-12)}).comparable,false);

const queries=[];
const fake={from(table){
  let q={table};queries.push(q);
  Object.assign(q,{select(){return this;},eq(key,val){assert.equal(key,"user_id");assert.equal(val,owner);return this;},
    gte(key,val){this.start=val;return this;},lte(key,val){this.end=val;return this;},order(){return this;},limit(val){this.max=val;return Promise.resolve({data:[]});}});
  return q;
}};
assert.equal(await loadMemberRecords(fake,{owner,today,windowWeeks:24,authorized:false}),null);
assert.equal(queries.length,0);
await loadMemberRecords(fake,{owner,today,windowWeeks:24,authorized:true});
assert.equal(queries.length,2);
assert.ok(queries.every(q=>q.max===169&&q.start===completedWeekRange(today,24).start&&q.end==="2027-01-03"));
console.log("Habit Deep Dive: explicit owned habits, equal complete periods, rest/no-entry, owner filters, and bounds passed.");
