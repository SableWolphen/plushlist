import assert from "node:assert/strict";
import { completedWeekRange } from "../src/progress-member-model.mjs";
import { loadStoryRecords, summarizeStory } from "../src/progress-story-model.mjs";

import {habitContext} from "../src/progress-habit-context-model.mjs";

const owner="owner",other="other",today="2026-12-18",weeks=4;
const range=completedWeekRange(today,8);
const dates=range.blocks.flatMap(({start})=>Array.from({length:7},(_,i)=>new Date(Date.parse(start+"T00:00:00Z")+i*86400000).toISOString().slice(0,10)));
const history=dates.filter((_,i)=>i<12||i>=28&&i<42).map((date,i)=>({user_id:owner,progress_date:date,completed_keys:i%2===0?(i%4===0?["read","walk"]:["walk"]):["read"]}));
const checkIns=dates.slice(28,42).map((date,i)=>({user_id:owner,check_date:date,mood:i%2?"happy":"tired",energy:i<7?"low":"steady",capacity:i<7?"low":"medium"}));
const sessions=dates.slice(28,35).map(date=>({user_id:owner,check_date:date,session_kind:"care",completed_at:date+"T10:00:00Z",outcome:"helped"}));
const rest=[{user_id:owner,rest_date:dates[44]}];
const habits=[{key:"read",label:"Reading"},{key:"walk",label:"Walking"}];
const input={owner,today,weeks,history,rest,checkIns,sessions,habits,habit:"read",alongside:"walk"};
const s=summarizeStory(input);
assert.deepEqual(s.periods.map(x=>[x.days,x.active,x.rest,x.noProgress,x.checkIns]),[[28,12,0,16,0],[28,14,1,13,14]]);
assert.equal(s.compareAvailable,true);
assert.deepEqual(s.wellbeing.checksByMood.map(grp=>[grp.label,grp.days]),[["Happy",7],["Tired",7]]);
assert.ok(s.wellbeing.checksByMood.every(grp=>grp.dates.length===7&&grp.typical>=1));
const blank=history.map(row=>row.progress_date===dates[28]?{...row,completed_keys:[]}:row).filter(row=>row.progress_date!==dates[30]);
const exceptional=summarizeStory({...input,history:blank}).wellbeing.checksByMood.find(grp=>grp.label==="Tired");
assert.equal(exceptional.days,6);
assert.equal(exceptional.dates.find(row=>row.date===dates[28]).checkmarks,0);
assert.ok(!exceptional.dates.some(row=>row.date===dates[30]));
assert.deepEqual(summarizeStory({...input,checkIns:checkIns.slice(0,4)}).wellbeing.checksByMood,[]);
assert.equal(s.recap.end,range.end);
assert.equal(s.recap.loggedDays,0,"empty last week stays honest instead of borrowing older data");
const mostRecent=dates.slice(-7);
const weekBefore=dates.slice(-14,-7);
const recapHistory=[...weekBefore.slice(0,5).map(date=>({user_id:owner,progress_date:date,completed_keys:["walk"]})),
 ...mostRecent.slice(0,4).map((date,i)=>({user_id:owner,progress_date:date,completed_keys:i===0?["read","walk"]:["read"]}))];
const recap=summarizeStory({...input,history:recapHistory,rest:[]}).recap;
assert.deepEqual([recap.checkDays,recap.steady.label,recap.lighter.label,recap.lighter.previous,recap.lighter.recent],[4,"Reading","Walking",5,1]);
assert.equal(summarizeStory({...input,history:recapHistory.slice(-1),rest:[]}).recap.lighter,null,"sparse weeks get no negative interpretation");
assert.equal(s.wellbeing.moodDays,14);
assert.equal(s.wellbeing.energyDays,14);
assert.equal(s.wellbeing.capacityDays,14);
assert.deepEqual(s.wellbeing.energyComparison.map(x=>x.total),[7,7]);
assert.deepEqual(s.wellbeing.careComparison.map(x=>x.total),[7,7]);
assert.deepEqual(s.pairing.map(x=>x.total),[7,7]);
assert.equal(s.wellbeing.energyComparison.flatMap(group=>group.dates).length,14);
assert.equal(summarizeStory({...input,checkIns:checkIns.slice(0,3)}).wellbeing.energyComparison,null);
assert.equal(summarizeStory({...input,habits:[]}).pairing,null);
assert.equal(summarizeStory({...input,careType:"reset",sessions:null}).wellbeing.sessionsAvailable,false);
assert.equal(summarizeStory({...input,checkIns:null}).wellbeing,null);
assert.equal(summarizeStory({...input,joinedOn:dates[4]}).compareAvailable,false);
assert.equal(summarizeStory({...input,weeks:9}),null);
const polluted=summarizeStory({...input,history:[...history,{user_id:other,progress_date:dates[50],completed_keys:["read"]},{user_id:owner,progress_date:today,completed_keys:["read"]}],checkIns:[...checkIns,{user_id:other,check_date:dates[52],mood:"happy"}]});
assert.equal(polluted.wellbeing.moodDays,s.wellbeing.moodDays);
assert.equal(polluted.periods[1].active,s.periods[1].active);
assert.equal(summarizeStory({...input,sessions:sessions.map(x=>({...x,outcome:"skipped"}))}).wellbeing.careComparison,null);
for(const w of [4,8,12])assert.equal(summarizeStory({...input,weeks:w}).periods[1].days,w*7);

const tableRows={daily_progress:history,rest_days:rest,daily_check_ins:checkIns,care_session_logs:sessions};
function stub(rows=tableRows){
  const requests=[];
  const client={from(table){
    const q={table};requests.push(q);
    return {select(columns){q.columns=columns;return this;},eq(field,value){q.eq=[field,value];return this;},
      gte(field,value){q.gte=[field,value];return this;},lte(field,value){q.lte=[field,value];return this;},order(){return this;},
      limit(value){q.limit=value;return Promise.resolve({data:rows[table],error:null});}};
  }};
  return {client,requests};
}
let f=stub();
assert.equal(await loadStoryRecords(f.client,{owner,today,weeks,authorized:false,moodOptIn:true}),null);
assert.equal(f.requests.length,0);
await loadStoryRecords(f.client,{owner,today,weeks,authorized:true});
assert.deepEqual(f.requests.map(x=>x.table),["daily_progress","rest_days"]);
f=stub();
await loadStoryRecords(f.client,{owner,today,weeks,authorized:true,moodOptIn:true});
assert.deepEqual(f.requests.map(x=>x.table),["daily_progress","rest_days","daily_check_ins","care_session_logs"]);
const noCare=stub();
await loadStoryRecords(noCare.client,{owner,today,weeks,authorized:true,moodOptIn:true,includeSessions:false});
assert.deepEqual(noCare.requests.map(x=>x.table),["daily_progress","rest_days","daily_check_ins"]);
const contextRows=dates.slice(28,43).map((date,i)=>({date,mood:i<8?"happy":"tired",
 energy:i<8?"steady":"low",record:true,rest:false,keys:new Set(i<6||i>=8&&i<11?["read"]:[])}));
const focus=habitContext({rows:contextRows,habit:"read"});
assert.equal(focus.ready,true);
assert.deepEqual(focus.groups.map(g=>[g.label,g.marked,g.total]),[["Happy",6,8],["Tired",3,7]]);
assert.equal(focus.lead.label,"Happy");
assert.ok(focus.groups[0].dates.some(row=>!row.marked),"explicitly logged zero stays in the denominator");
assert.equal(habitContext({rows:contextRows.map((row,i)=>({...row,rest:i<4})),habit:"read"}).ready,false,"rest is excluded and sparse groups are withheld");
assert.equal(habitContext({rows:contextRows.map((row,i)=>({...row,record:i>=4})),habit:"read"}).ready,false,"missing days aren't zeros");
assert.equal(habitContext({rows:contextRows,habit:"read",mode:"pair",pair:"read"}).ready,false,"cannot pair a habit with itself");
assert.deepEqual(habitContext({rows:contextRows,habit:"read",mode:"energy"}).groups.map(g=>[g.marked,g.total]),[[3,7],[6,8]]);
assert.equal(habitContext({rows:contextRows,habit:"read",first:"tired",second:"happy"}).groups[0].label,"Tired");
assert.equal(habitContext({rows:contextRows,habit:"read",first:"happy",second:"happy"}).groups.length,2);

for(const q of f.requests){assert.deepEqual(q.eq,["user_id",owner]);assert.equal(q.gte[1],range.start);assert.equal(q.lte[1],range.end);assert.ok(!/note|text|journal|reflection/i.test(q.columns));}
await assert.rejects(loadStoryRecords(stub({...tableRows,daily_check_ins:[...checkIns,{...checkIns[0],user_id:other}]}).client,{owner,today,weeks,authorized:true,moodOptIn:true}));
const partial=await loadStoryRecords(stub({...tableRows,care_session_logs:[{...sessions[0],user_id:other}]}).client,{owner,today,weeks,authorized:true,moodOptIn:true});
assert.equal(partial.sessions,null);
console.log("Plus My Story: equal ranges, source coverage, cohort threshold, opted-in private reads, no journal access, and owner/date validation.");

// Weekly story uses only verified per-day records within the same completed week.
const weekCheckIns=mostRecent.slice(0,6).map((date,i)=>({user_id:owner,check_date:date,mood:i<3?"calm":"tired"}));
const weekLogs=mostRecent.slice(0,6).map((date,i)=>({user_id:owner,progress_date:date,completed_keys:i<3?["read"]:[]}));
const weeklyInput={...input,history:weekLogs,checkIns:weekCheckIns,rest:[]};
const weekly=summarizeStory(weeklyInput).recap;
assert.equal(weekly.pattern.label,"Reading");
assert.deepEqual([weekly.pattern.higher.mood,weekly.pattern.higher.marked,weekly.pattern.lower.mood,weekly.pattern.lower.marked],["Calm",3,"Tired",0]);
assert.deepEqual(weekly.pattern.higher.dates.map(day=>day.date),mostRecent.slice(0,3));
assert.equal(summarizeStory({...weeklyInput,checkIns:null}).recap.pattern,null);
assert.equal(summarizeStory({...weeklyInput,history:weekLogs.slice(0,5)}).recap.pattern,null);
assert.equal(summarizeStory({...weeklyInput,rest:[{user_id:owner,rest_date:mostRecent[0]}]}).recap.pattern,null);
assert.equal(summarizeStory({...weeklyInput,checkIns:weekCheckIns.map(row=>({...row,user_id:other}))}).recap.pattern,null);
