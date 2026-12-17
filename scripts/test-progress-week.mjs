import assert from "node:assert/strict";
import { progressWeek, configuredWeekGoals } from "../src/progress-week-model.mjs";

const history = [
  {progress_date:"2026-10-19",completed_keys:["old"]},
  {progress_date:"2026-10-26",completed_keys:["walk","walk","teeth"]},
  {progress_date:"2026-10-26",completed_keys:["walk","water"]},
  {progress_date:"2026-10-27",completed_keys:["walk"]},
  {progress_date:"2026-10-28",completed_keys:["walk"]},
  {progress_date:"2026-10-30",completed_keys:["stale-tick"]},
  {progress_date:"2026-10-31",completed_keys:["future"]},
  {progress_date:"2026-10-99",completed_keys:["bad-date"]}
];
const today="2026-10-30", restDates=["2026-10-27"];
const metadata={today,history,restDates,todayKeys:[]};
const week=progressWeek(metadata);
assert.equal(week.from,"2026-10-26");
assert.equal(week.to,"2026-11-01");
assert.deepEqual(week.days.map(d=>d.kind),["done","rest","done","empty","empty","ahead","ahead"]);
assert.equal(week.days[0].done,3,"Only unique actual day/task pairs count");
assert.equal(week.days[1].done,1,"A real completed step remains visible on a rest day");
assert.equal(week.days[4].done,0,"A current undo supersedes stale history");
assert.equal(week.doneSteps,5);
assert.equal(week.doneDays,3);
assert.equal(week.restDays,1);
assert.deepEqual(week.weeks,["2026-10-26","2026-10-19"]);
const goal={weeklyTarget:3,weeklyMode:"calendar",weeklySince:"2026-10-26"};
const studio={tasks:[{task:"Walk",task_key:"walk"}],state:{goals:{walk:goal},logs:{
  "2026-10-26":{walk:{amount:100,unit:"min",minimum:true}},
  "2026-10-27":{walk:{amount:10,unit:"min",minimum:true}},
  "2026-10-29":{walk:{amount:3.5,unit:"min",minimum:false}},
  "2026-10-30":{walk:{amount:5,unit:"min",minimum:false,lighter:true}},
  "2026-10-31":{walk:{amount:10,unit:"min",minimum:true}}
}}};
const [row]=configuredWeekGoals(studio,week);
assert.deepEqual([row.done,row.target,row.partial,row.lighter,row.rest],[2,3,1,1,1]);
assert.deepEqual(row.days.map(d=>d.status),["done","rest","done","partial","lighter"]);
assert.equal(row.days[3].amount,3.5,"A real fractional amount is displayed, not credited as half a day");
const old=progressWeek({...metadata,anchor:"2026-10-22"});
assert.equal(old.current,false);
assert.equal(old.doneSteps,1);
assert.equal(configuredWeekGoals(studio,old).length,0,"No current threshold backfilled into older weeks");
assert.equal(configuredWeekGoals({...studio,state:{...studio.state,goals:{walk:{weeklyTarget:3}}}},week).length,0,"Legacy rolling targets stay separate");
const joined=progressWeek({...metadata,joinedAt:"2026-10-28"});
assert.deepEqual(joined.days.map(d=>d.kind),["before","before","done","empty","empty","ahead","ahead"]);
assert.equal(joined.doneSteps,1);
assert.equal(joined.restDays,0);
assert.equal(progressWeek({today,history:[],weekDays:[{date:today,done:2}]}).doneSteps,2);
assert.equal(progressWeek({today}).doneDays,0);
assert.equal(progressWeek({today:"2026-02-30"}),null);
console.log("Weekly Progress counts deduplicated saved activity, respects rest and today’s Undo, and does not reconstruct past targets.");
