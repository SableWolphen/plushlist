import { habitCivilDate, habitWeekDates, habitWeekTarget } from "./habit-studio-week.mjs";

export function progressWeek({today, anchor=today, history=[], weekDays=[], restDates=[], joinedAt="", todayKeys}={}) {
  if(!habitCivilDate(today))return null;
  const current=habitWeekDates(today)[0];
  const mapped=new Map();
  for(const row of history) {
    const date=habitCivilDate(row?.progress_date);
    if(!date || date>today || !Array.isArray(row.completed_keys))continue;
    const keys=mapped.get(date)||new Set();
    for(const key of row.completed_keys)if(typeof key==="string"&&key)keys.add(key);
    mapped.set(date,keys);
  }
  if(Array.isArray(todayKeys))mapped.set(today,new Set(todayKeys.filter(key=>typeof key==="string"&&key)));
  const fallback=new Map();
  const rest=new Set(restDates instanceof Set?restDates:Array.isArray(restDates)?restDates:[]);
  for(const row of weekDays) {
    const date=habitCivilDate(row?.date);
    if(!date||date>today)continue;
    if(Number.isSafeInteger(row.done)&&row.done>=0)fallback.set(date,row.done);
    if(row.rest===true)rest.add(date);
  }
  const joined=habitCivilDate(joinedAt);
  const inAccount=date=>habitCivilDate(date)&&date<=today&&(!joined||date>=joined);
  const savedWeeks=new Set([current]);
  for(const date of [...mapped.keys(),...fallback.keys(),...rest]) {
    if(inAccount(date)&&((mapped.get(date)?.size??fallback.get(date)??0)>0||rest.has(date)))savedWeeks.add(habitWeekDates(date)[0]);
  }
  const weeks=[...savedWeeks].sort().reverse();
  const requested=habitWeekDates(anchor)[0];
  const from=weeks.includes(requested)?requested:current;
  const dates=habitWeekDates(from);
  const days=dates.map(date=>{
    if(joined&&date<joined)return {date,done:0,kind:"before"};
    if(date>today)return {date,done:0,kind:"ahead"};
    const done=mapped.get(date)?.size??fallback.get(date)??0;
    return {date,done,kind:rest.has(date)?"rest":done?"done":"empty"};
  });
  return {
    today,from,to:dates[6],weeks,weeksEnd:Object.fromEntries(weeks.map(start=>[start,habitWeekDates(start)[6]])),current:current===from,days,rest,
    doneDays:days.filter(entry=>entry.done>0).length,
    doneSteps:days.reduce((total,entry)=>total+entry.done,0),
    restDays:days.filter(entry=>entry.kind==="rest").length,
    history:[...mapped].filter(([date])=>inAccount(date)).map(([progress_date,keys])=>({progress_date,completed_keys:[...keys]}))
  };
}

export function configuredWeekGoals(studio,week) {
  if(!week?.current||!studio?.state?.goals||!Array.isArray(studio.tasks))return [];
  const enabled=studio.tasks.filter(task=>task?.task_key&&task.task&&studio.state.goals[task.task_key]?.weeklyMode==="calendar");
  const seen=new Set();
  const found=[];
  for(const task of enabled) {
    if(seen.has(task.task_key))continue;
    seen.add(task.task_key);
    const current=habitWeekTarget(task.task_key,studio.state,week.history,week.today,week.rest);
    if(current.target>0)found.push({key:task.task_key,name:task.task,...current,
      since:studio.state.goals[task.task_key].weeklySince,
      days:current.days.map(day=>{
        const log=studio.state.logs?.[day.date]?.[task.task_key];
        return Number.isFinite(log?.amount)?{...day,amount:log.amount,unit:log.unit}:day;
      })});
  }
  return found;
}
