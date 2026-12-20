// Import only the documented local Habit Studio portion of a private export.
// The JSON is intentionally unsigned: ownership of the destination is
// verified separately; no cloud content or entitlements are trusted here.
import {verifyExportOwner} from "./private-data-export.mjs";
import {HABIT_LOG_DATE_LIMIT} from "./habit-log-retention.mjs";
export const HABIT_TRANSFER_MAX_FILE = 18_000_000;
const MAX_CHARS = 6_000_000, MAX_GOALS = 250, MAX_PER_DATE = 250, MAX_ROUTINE = 8;
const OWNER = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const record = value => value && typeof value==="object" && !Array.isArray(value);
const own = (object,key) => Object.prototype.hasOwnProperty.call(object,key);
const date = s => typeof s==="string" && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s+"T00:00:00Z")) && new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
const keyOkay = key => typeof key==="string" && key===key.trim() && key.length>0 && key.length<=120 &&
  !/[\u0000-\u001f\u007f]/.test(key) && !["__proto__","prototype","constructor"].includes(key);
const amount = n => typeof n==="number" && Number.isFinite(n) && n>=0 && n<=100000;
const unit = (s,optional=false) => typeof s==="string" && s.length<=30 && (optional || !!s.trim());
function stop(code="invalid"){throw Object.assign(new Error(code),{code});}
function mapOf(value,limit,row){
  if(!record(value)||Object.keys(value).length>limit)stop();
  return Object.fromEntries(Object.entries(value).map(([k,v])=>{
    if(!keyOkay(k)||!record(v))stop();
    return [k,row(v)];
  }));
}
function goal(v){
  if(!amount(v.minimum)||!amount(v.stretch)||!unit(v.unit)||
    !["at_least","at_most"].includes(v.direction)||
    (v.direction==="at_most"?v.stretch>v.minimum:v.stretch<v.minimum)||
    (own(v,"weeklyTarget")&&(!Number.isInteger(v.weeklyTarget)||v.weeklyTarget<0||v.weeklyTarget>7))||
    (own(v,"weeklyMode")&&(v.weeklyMode!=="calendar"||!date(v.weeklySince)))||
    (own(v,"weeklySince")&&(v.weeklyMode!=="calendar"||!date(v.weeklySince))))stop();
  return {minimum:v.minimum,stretch:v.stretch,unit:v.unit,direction:v.direction,
    weeklyTarget:v.weeklyTarget??0,...(v.weeklyMode==="calendar"?{weeklyMode:"calendar",weeklySince:v.weeklySince}:{})};
}
function log(v){
  if((!amount(v.amount)&&!(v.amount===null&&v.lighter===true))||
    (own(v,"unit")&&!unit(v.unit,true))||
    ["minimum","stretch","lighter"].some(k=>own(v,k)&&typeof v[k]!=="boolean")||
    (own(v,"at")&&(typeof v.at!=="string"||v.at.length>40||(v.at&&!Number.isFinite(Date.parse(v.at))))))stop();
  return {amount:v.amount,unit:v.unit||"",minimum:v.minimum===true,stretch:v.stretch===true,
    ...(v.lighter===true?{lighter:true}:{}),at:v.at||""};
}
export function validatedExportRoutine(value){
  if(!Array.isArray(value)||value.length>MAX_ROUTINE||!value.every(keyOkay)||new Set(value).size!==value.length)stop();
  return value.slice();
}
export function parseHabitTransfer(text,userId){
  if(typeof text!=="string"||text.length>MAX_CHARS)stop("large");
  let input;
  try{input=JSON.parse(text);}catch{stop();}
  if(!OWNER.test(userId||"")||!record(input?.export_manifest)||input.export_manifest.version!==1)stop();
  if(input.export_manifest.owner_id!==userId)stop("account");
  const local=input.on_device_habit_amounts;
  if(input.export_manifest.on_device_habits!=="saved"||local?.status!=="saved")stop("missing");
  if(local.version!==1||!record(local.amount_logs)||Object.keys(local.amount_logs).length>HABIT_LOG_DATE_LIMIT)stop();
  const goals=mapOf(local.goals,MAX_GOALS,goal);
  const logs=Object.fromEntries(Object.entries(local.amount_logs).map(([day,values])=>{
    if(!date(day))stop();
    return [day,mapOf(values,MAX_PER_DATE,log)];
  }));
  const routine=own(local,"routine")?validatedExportRoutine(local.routine):[];
  if(routine.length){
    if(!Array.isArray(input.tasks)||input.tasks.length>20000)stop();
    const syncedTaskKeys=new Set(input.tasks.map(task=>task?.task_key));
    if(!routine.every(key=>syncedTaskKeys.has(key)))stop();
  }
  if(!Object.keys(goals).length&&!Object.values(logs).some(entries=>Object.keys(entries).length)&&!routine.length)stop("missing");
  return {goals,logs,routine};
}
const storageKey=userId=>"plushlife:habit-studio:"+userId+":v1";
function priorFrom(raw){
  if(raw===null)return {version:1,goals:{},logs:{},routine:[]};
  if(typeof raw!=="string"||raw.length>MAX_CHARS)stop("local");
  let prior;
  try{prior=JSON.parse(raw);}catch{stop("local");}
  if(!record(prior)||prior.version!==1||!record(prior.goals)||!record(prior.logs)||
      Object.values(prior.logs).some(v=>!record(v))||(own(prior,"routine")&&!Array.isArray(prior.routine)))stop("local");
  return prior;
}
function planWith(raw,transfer){
  const prior=priorFrom(raw),goals={...prior.goals},logs={...prior.logs};
  let goalCount=Object.keys(goals).length, dateCount=Object.keys(logs).length;
  const stats={goals:0,logs:0,routine:0,existing:0,full:0};
  for(const [key,v] of Object.entries(transfer.goals)){
    if(own(goals,key))stats.existing++;
    else if(goalCount>=MAX_GOALS)stats.full++;
    else{goals[key]=v;goalCount++;stats.goals++;}
  }
  for(const [day,newLogs] of Object.entries(transfer.logs).sort(([a],[b])=>b.localeCompare(a))){
    if(!Object.keys(newLogs).length)continue;
    if(!own(logs,day)&&dateCount>=HABIT_LOG_DATE_LIMIT){stats.full+=Object.keys(newLogs).length;continue;}
    const current={...(logs[day]||{})};
    let entries=Object.keys(current).length;
    for(const [key,v] of Object.entries(newLogs)){
      if(own(current,key))stats.existing++;
      else if(entries>=MAX_PER_DATE)stats.full++;
      else{current[key]=v;entries++;stats.logs++;}
    }
    if(!own(logs,day))dateCount++;
    logs[day]=current;
  }
  const keepRoutine=prior.routine?.length>0||!!prior.routineRun;
  if(transfer.routine.length){
    if(keepRoutine)stats.existing++;
    else stats.routine=1;
  }
  return {stats,next:{...prior,goals,logs,routine:stats.routine?transfer.routine:prior.routine||[]}};
}
function scoped(options){
  if(options.signal?.aborted||!options.active())stop("stopped");
}
function read(storage,key){
  try{if(!storage)stop("local");return storage.getItem(key);}catch{stop("local");}
}
export async function previewHabitTransfer(client, text, options){
  await verifyExportOwner(client,options);
  scoped(options);
  const key=storageKey(options.userId), transfer=parseHabitTransfer(text,options.userId), raw=read(options.storage,key);
  const {stats}=planWith(raw,transfer);
  // Kept in a component ref, never rendered or persisted before confirmation.
  return {owner:options.userId,raw,transfer,stats};
}
export async function commitHabitTransfer(client, preview, options){
  await verifyExportOwner(client,options);
  scoped(options);
  if(preview?.owner!==options.userId)stop("account");
  const key=storageKey(options.userId), raw=read(options.storage,key);
  if(raw!==preview.raw)stop("changed");
  const {next,stats}=planWith(raw,preview.transfer);
  if(!stats.goals&&!stats.logs&&!stats.routine)return stats;
  const value=JSON.stringify(next);
  if(value.length>MAX_CHARS)stop("large");
  // Recheck immediately before a single atomic storage write; don't delete
  // the old value or rewrite any other storage key on quotas/errors.
  scoped(options);
  if(read(options.storage,key)!==raw)stop("changed");
  try{options.storage.setItem(key,value);}catch{stop("local");}
  return stats;
}
