import {habitCivilDate,habitWeekDates} from "./habit-studio-week.mjs";

export const PATTERN_WEEK_COUNTS=[2,4,8];
export const HABIT_DIVE_WEEK_COUNTS=[2,4,8,12];
const VALID_WINDOWS=[...PATTERN_WEEK_COUNTS,12,16,24];

const offset=(date,days)=>{
  const value=new Date(date+"T00:00:00Z");
  value.setUTCDate(value.getUTCDate()+days);
  return value.toISOString().slice(0,10);
};

export function completedWeekRange(today,total=8){
  if(!habitCivilDate(today)||!VALID_WINDOWS.includes(total))return null;
  const monday=habitWeekDates(today)[0];
  const start=offset(monday,-total*7);
  const end=offset(monday,-1);
  return {start,end,blocks:Array.from({length:total},(_,index)=>{
    const first=offset(start,index*7);
    return {start:first,end:offset(first,6)};
  })};
}

// Requests only begin in an opted-in, verified member view. The two queries
// are bounded to the same owner and date window; responses are checked again.
export async function loadMemberRecords(client,{owner,today,authorized,windowWeeks=8}={}){
  if(!authorized||!owner||!client)return null;
  const range=completedWeekRange(today,windowWeeks);
  const limit=windowWeeks*7;
  if(!range)return null;
  const query=(table,field,columns)=>client.from(table).select(columns).eq("user_id",owner)
    .gte(field,range.start).lte(field,range.end).order(field).limit(limit+1);
  const [done,rest]=await Promise.all([
    query("daily_progress","progress_date","user_id,progress_date,completed_keys"),
    query("rest_days","rest_date","user_id,rest_date")
  ]);
  const bounded=(result,field)=>!result.error&&Array.isArray(result.data)&&result.data.length<=limit&&
    result.data.every(row=>row?.user_id===owner&&habitCivilDate(row[field])&&row[field]>=range.start&&row[field]<=range.end);
  if(!bounded(done,"progress_date")||!bounded(rest,"rest_date")||done.data.some(row=>!Array.isArray(row.completed_keys)))throw Error("Unable to verify progress records");
  return {history:done.data,rest:rest.data};
}

const safeLabel=label=>typeof label==="string"?label.trim().replace(/\s+/g," ").slice(0,100):"";
export function summarizeMemberPatterns({today,count=2,owner,history=[],rest=[],tasks=[]}={}){
  const range=completedWeekRange(today,count);
  if(!owner||!range)return null;
  const owns=date=>habitCivilDate(date)&&date>=range.start&&date<=range.end;
  const eligibleRest=new Set(rest.filter(row=>row?.user_id===owner&&owns(row.rest_date)).map(row=>row.rest_date));
  const marks=new Map();
  for(const row of history){
    const date=row?.progress_date;
    if(row?.user_id!==owner||!owns(date)||eligibleRest.has(date)||!Array.isArray(row.completed_keys))continue;
    const keys=marks.get(date)||new Set();
    for(const key of row.completed_keys)if(typeof key==="string"&&key)keys.add(key);
    if(keys.size)marks.set(date,keys);
  }
  const activeTasks=new Map();
  for(const row of tasks){
    if(row?.user_id!==owner||row.archived_at||typeof row.task_key!=="string"||!row.task_key||!safeLabel(row.task))continue;
    activeTasks.set(row.task_key,safeLabel(row.task));
  }
  const instances=new Map();
  const blocks=range.blocks.map(({start,end},index)=>{
    let stepDays=0,restDays=0;
    for(let date=start;date<=end;date=offset(date,1)){
      if(eligibleRest.has(date))restDays++;
      const keys=marks.get(date);
      if(!keys?.size)continue;
      stepDays++;
      for(const key of keys) {
        if(!activeTasks.has(key))continue;
        const data=instances.get(key)||{key,label:activeTasks.get(key),days:0,weeks:new Set(),halves:[0,0]};
        data.days++;
        data.weeks.add(index);
        data.halves[index>=count/2?1:0]++;
        instances.set(key,data);
      }
    }
    return {start,end,stepDays,restDays};
  });
  const split=count/2;
  const grouping=(slice)=>({start:slice[0].start,end:slice[slice.length-1].end,
    stepDays:slice.reduce((n,week)=>n+week.stepDays,0),restDays:slice.reduce((n,week)=>n+week.restDays,0)});
  const earlier=grouping(blocks.slice(0,split)),recent=grouping(blocks.slice(split));
  const total=earlier.stepDays+recent.stepDays;
  // Averages, scheduled opportunities, actual completion times and whether an
  // individual logged the Tiny or full version are not available in these rows.
  const comparable=total>=8&&earlier.stepDays>=3&&recent.stepDays>=3&&blocks.filter(w=>w.stepDays>0).length>=2;
  const ordered=[...instances.values()].sort((a,b)=>b.days-a.days||(a.key<b.key?-1:a.key>b.key?1:0));
  const first=ordered[0],next=ordered[1];
  const repeated=comparable&&first&&first.days>=5&&first.weeks.size>=2&&first.halves.every(n=>n>=2)&&
    (!next||first.days-next.days>=2) ? {label:first.label,days:first.days} : null;
  return {range,blocks,earlier,recent,total,comparable,repeated};
}


// Only explicit active habits appear; completion records themselves do not
// tell us whether an activity is a habit, or whether it was due that day.
export function habitDiveChoices(tasks,owner,readHabitType){
  if(!owner||typeof readHabitType!=="function")return [];
  const choices=new Map();
  for(const row of Array.isArray(tasks)?tasks:[]){
    if(row?.user_id!==owner||row.archived_at||typeof row.task_key!=="string"||!row.task_key||!safeLabel(row.task))continue;
    const kind=readHabitType(row);
    if(kind&&kind!=="regular")choices.set(row.task_key,{key:row.task_key,label:safeLabel(row.task)});
  }
  return [...choices.values()].sort((a,b)=>a.label.localeCompare(b.label)||a.key.localeCompare(b.key));
}

export function summarizeHabitDive({today,owner,count=2,key,history=[],rest=[]}={}){
  if(!owner||!key||!HABIT_DIVE_WEEK_COUNTS.includes(count))return null;
  const range=completedWeekRange(today,count*2);
  if(!range)return null;
  const valid=date=>habitCivilDate(date)&&date>=range.start&&date<=range.end;
  const restDays=new Set(rest.filter(row=>row?.user_id===owner&&valid(row.rest_date)).map(row=>row.rest_date));
  const logged=new Map();
  for(const row of history){
    const date=row?.progress_date;
    if(row?.user_id!==owner||!valid(date)||restDays.has(date)||!Array.isArray(row.completed_keys))continue;
    const keys=row.completed_keys.filter(value=>typeof value==="string"&&value.length);
    if(keys.length)logged.set(date,!!logged.get(date)||keys.includes(key));
  }
  const period=blocks=>{
    const start=blocks[0].start,end=blocks[blocks.length-1].end;
    let habitDays=0,recordedDays=0,rest=0,activeWeeks=0;
    const weeks=blocks.map(block=>{
      let habit=0,recorded=0;
      for(let date=block.start;date<=block.end;date=offset(date,1)){
        if(restDays.has(date))rest++;
        if(logged.has(date))recorded++;
        if(logged.get(date))habit++;
      }
      habitDays+=habit;
      recordedDays+=recorded;
      if(recorded)activeWeeks++;
      return {...block,habitDays:habit,recordedDays:recorded};
    });
    return {start,end,habitDays,recordedDays,activeWeeks,restDays:rest,weeks};
  };
  const previous=period(range.blocks.slice(0,count));
  const current=period(range.blocks.slice(count));
  const comparable=[previous,current].every(group=>group.recordedDays>=Math.max(3,Math.ceil(count/2))&&group.activeWeeks>=Math.ceil(count/2));
  // The longer view requires observations in at least half of each 12-week
  // period, not merely an account old enough to have those dates.
  return {previous,current,comparable};
}
