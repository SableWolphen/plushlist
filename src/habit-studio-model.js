import { HABIT_LOG_DATE_LIMIT } from "./habit-log-retention.mjs";
import { habitCivilDate } from './habit-studio-week.mjs';
export { habitDayStatus, habitWeekTarget } from './habit-studio-week.mjs';
const text = (value, limit = 240) => typeof value === 'string' ? value.trim().slice(0,limit) : '';
export const routineKeys = value => Array.isArray(value) ? [...new Set(value.filter(key=>typeof key==='string'&&key.length>0&&key.length<=120))].slice(0,8) : [];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
export function shiftDate(date, days) {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate()+days);
  return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;
}
// Raw tracker tasks keep their habit type inside `detail`; the schedule helper reads it.
function habitTypeOf(task = {}) {
  const reader = typeof window !== 'undefined' ? window.PlushLifeSchedule?.habitTypeForTask : undefined;
  const fromDetail = typeof reader === 'function' ? reader(task) : '';
  return fromDetail && fromDetail !== 'regular' ? fromDetail : task.habit_type;
}
export function defaultGoal(task = {}) {
  const reduce = habitTypeOf(task || {}) === 'reduce';
  return {minimum:reduce?2:1,stretch:reduce?1:5,unit:'times',direction:reduce?'at_most':'at_least',cue:'',afterTask:'',reason:'',replacement:'',weeklyTarget:0};
}
export function validateGoal(goal, taskKey, goals = {}) {
  const weekly=Number(goal.weeklyTarget||0);
  if(!Number.isInteger(weekly)||weekly<0||weekly>7)return "Choose up to seven days.";
  const min=Number(goal.minimum), stretch=Number(goal.stretch);
  if(!Number.isFinite(min)||!Number.isFinite(stretch)||min<0||stretch<0||min>100000||stretch>100000)return 'Use goal amounts between 0 and 100,000.';
  if(goal.direction==='at_most'?stretch>min:stretch<min)return goal.direction==='at_most'?'A stretch limit should be no higher than your achievable limit.':'A stretch goal should be at least your minimum goal.';
  if(!text(goal.unit,30))return 'Choose a unit, such as pages, minutes, or cups.';
  const seen=new Set([taskKey]);let next=goal.afterTask;
  while(next){if(seen.has(next))return 'Choose an anchor that does not circle back to this habit.';seen.add(next);next=goals[next]?.afterTask;}
  return '';
}
export function goalResult(goal, amount) {
  const value=Number(amount);
  if(!Number.isFinite(value)||value<0)return {minimum:false,stretch:false};
  const below=goal.direction==='at_most';
  return {minimum:below?value<=goal.minimum:value>=goal.minimum,stretch:below?value<=goal.stretch:value>=goal.stretch};
}
export function normalizeStudio(value = {}) {
  const source=value&&typeof value==='object'?value:{};
  const goals=Object.fromEntries(Object.entries(source.goals || {}).slice(0,250).filter(([key,g])=>key&&g&&typeof g==='object').map(([key,g])=>[key.slice(0,120),{minimum:Math.max(0,Math.min(100000,Number(g.minimum)||0)),stretch:Math.max(0,Math.min(100000,Number(g.stretch)||0)),unit:text(g.unit,30)||'times',direction:g.direction==='at_most'?'at_most':'at_least',cue:text(g.cue),afterTask:text(g.afterTask,120),reason:text(g.reason),replacement:text(g.replacement,120),weeklyTarget:Number.isInteger(Number(g.weeklyTarget))&&g.weeklyTarget>=1&&g.weeklyTarget<=7?Number(g.weeklyTarget):0,...(g.weeklyMode==='calendar'&&habitCivilDate(g.weeklySince)?{weeklyMode:'calendar',weeklySince:g.weeklySince}:{}),created:text(g.created,10)}]));
  const logs=Object.fromEntries(Object.entries(source.logs || {}).filter(([date,items])=>datePattern.test(date)&&items&&typeof items==='object').sort(([a],[b])=>b.localeCompare(a)).slice(0,HABIT_LOG_DATE_LIMIT).map(([date,items])=>[date,Object.fromEntries(Object.entries(items).slice(0,250).filter(([,v])=>v&&typeof v==='object').map(([key,v])=>[key.slice(0,120),{amount:v.lighter===true&&v.amount==null?null:Number.isFinite(Number(v.amount))?Math.max(0,Math.min(100000,Number(v.amount))):0,minimum:v.minimum===true,stretch:v.stretch===true,unit:text(v.unit,30),...(v.lighter===true?{lighter:true}:{}),note:['timing','too_big','forgot','okay'].includes(v.note)?v.note:'',at:text(v.at,40)}]))]));
  const experiments=(Array.isArray(source.experiments)?source.experiments:[]).filter(e=>e&&datePattern.test(e.start)&&datePattern.test(e.end)).slice(0,60).map(e=>({id:text(e.id,100),taskKey:text(e.taskKey,120),change:text(e.change),start:e.start,end:e.end,status:['active','kept','stopped'].includes(e.status)?e.status:'active'}));
  return {version:1,goals,logs,experiments,reviews:Object.fromEntries(Object.entries(source.reviews || {}).slice(-60).filter(([key,v])=>datePattern.test(key)&&typeof v==='string').map(([key,v])=>[key,text(v,500)])),routine:routineKeys(source.routine),...(source.routineRun?{routineRun:normalizeRoutineRun(source.routineRun)}:{})};
}
function normalizeRoutineRun(value) {
  const date=habitCivilDate(value?.date), keys=routineKeys(value?.keys);
  if (!date || !keys.length) return null;
  const visits=Object.fromEntries(keys.flatMap(key=>{
    const status=value.visits?.[key];
    return ['done','already','skip','lighter'].includes(status) ? [[key,status]] : [];
  }));
  const last=Object.prototype.hasOwnProperty.call(visits,value.last) ? value.last : '';
  return {date,keys,visits,paused:value.paused===true,last};
}

export function updateStudio(storage,key,change) {
  if (!storage) return null;
  try {
    const raw=storage.getItem(key);
    const prior=raw==null ? {} : JSON.parse(raw);
    if (!prior || typeof prior!=='object' || Array.isArray(prior) || (prior.version!=null && prior.version!==1)) return null;
    const latest=normalizeStudio(prior), next=change(latest);
    if (!next) return null;
    const clean=normalizeStudio(next);
    storage.setItem(key,JSON.stringify(clean));
    return clean;
  } catch (_) { return null; }
}

export function readStudio(storage, key) {
  try{return normalizeStudio(JSON.parse(storage?.getItem(key)||'{}'));}catch(_){return normalizeStudio();}
}
export function writeStudio(storage,key,value) {
  return updateStudio(storage,key,()=>value);
}
export function habitObservations(task, state, history, from, to, scheduled) {
  const map=new Map(history.filter(h=>datePattern.test(h.progress_date)).map(h=>[h.progress_date,new Set(h.completed_keys || [])]));
  const observations=[];
  for(let date=from,guard=0;date<=to&&guard<400;date=shiftDate(date,1),guard++){
    if(!scheduled(task,date))continue;
    const log=state.logs[date]?.[task.task_key];
    if(!map.has(date)&&!log)continue;
    observations.push({date,done:!!map.get(date)?.has(task.task_key)||log?.minimum===true,stretch:log?.stretch===true,note:log?.note||'',amount:log?.amount});
  }
  return observations;
}
export function weeklyHabitReview(tasks,state,history,date,scheduled) {
  const from=shiftDate(date,-6);
  return tasks.filter(t=>!t.archived_at).map(task=>{
    const observations=habitObservations(task,state,history,from,date,scheduled);
    const done=observations.filter(o=>o.done).length;
    const timing=observations.filter(o=>o.note==='timing').length, big=observations.filter(o=>o.note==='too_big').length;
    const suggestion=timing?'Try a different routine anchor.':big?'Try a smaller achievable goal.':observations.length>=3&&done<observations.length/2?'Try one smaller step for seven days.':observations.length>=3&&done>=observations.length*.75?'This is fitting your observed days. Keep it gentle.':'A few more observed days will help.';
    return {task,observations,done,stretch:observations.filter(o=>o.stretch).length,suggestion,rate:observations.length?Math.round(done/observations.length*100):null};
  }).filter(row=>row.observations.length||state.goals[row.task.task_key]);
}
export function experimentComparison(experiment,task,state,history,today,scheduled) {
  const before=habitObservations(task,state,history,shiftDate(experiment.start,-7),shiftDate(experiment.start,-1),scheduled);
  const after=habitObservations(task,state,history,experiment.start,experiment.end<today?experiment.end:today,scheduled);
  const rate=items=>items.length?Math.round(items.filter(o=>o.done).length/items.length*100):null;
  const ready=today>experiment.end&&before.length>=3&&after.length>=3;
  return {before:before.length,after:after.length,beforeRate:rate(before),afterRate:rate(after),ready,delta:ready?rate(after)-rate(before):null};
}
export function returnMilestones(history) {
  const dates=[...new Set(history.filter(h=>h.completed_keys?.length).map(h=>h.progress_date))].sort();
  let returns=0;for(let i=1;i<dates.length;i++)if(shiftDate(dates[i-1],1)<dates[i])returns++;
  return {careDays:dates.length,returns,next:[1,3,7,14,30,60,100,365].find(n=>n>dates.length)||null};
}

// Count each local date once, whether checked off, logged at minimum or both.
export function habitPattern(key,state,history,date) {
  const from=shiftDate(date,-6), earliest=shiftDate(date,-27);
  const days=new Set((history||[]).filter(row=>row.progress_date>=from&&row.progress_date<=date&&
    row.completed_keys?.includes(key)).map(row=>row.progress_date));
  const hours=[0,0,0,0];
  let large=0;
  for(const [day,logs] of Object.entries(state.logs)) {
    const log=logs[key];
    if(day>date||day<earliest||!log)continue;
    if(day>=from && log.note==="too_big")large++;
    if(!log.minimum)continue;
    if(day>=from)days.add(day);
    const hour=new Date(log.at).getHours();
    if(Number.isFinite(hour))hours[hour<6?0:hour<12?1:hour<18?2:3]++;
  }
  const best=Math.max(...hours);
  const period=best>=3 && best*2>hours.reduce((sum,n)=>sum+n,0)
    ? ["early morning","morning","afternoon","evening"][hours.indexOf(best)] : null;
  return {days:days.size,period,matching:best,smaller:large>=2};
}
