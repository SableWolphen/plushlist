import { isProgressCheckIn } from "./progress-glance-model.mjs";
import { habitCivilDate } from "./habit-studio-week.mjs";
import { completedWeekRange, loadMemberRecords } from "./progress-member-model.mjs";

export const STORY_WEEKS=[4,8,12];
const moods=["happy","calm","okay","tired","stressed","anxious","sad","angry","lonely","overwhelmed","numb","sick"];
const energy={empty:"Empty",low:"Low",steady:"Steady",high:"High"};
const capacity={very_low:"Very low",low:"Low",usual:"Usual",medium:"Medium",high:"High"};
const minGroup=5;
const asDay=(date,delta=0)=>new Date(Date.parse(date+"T00:00:00Z")+delta*86_400_000).toISOString().slice(0,10);
const label=v=>v.charAt(0).toUpperCase()+v.slice(1);
const owns=(row,owner,field,range)=>row?.user_id===owner&&habitCivilDate(row[field])&&row[field]>=range.start&&row[field]<=range.end;

export async function loadStoryRecords(client,{owner,today,weeks,authorized,moodOptIn=false,includeSessions=true}={}){
  if(!authorized||!owner||!client||!STORY_WEEKS.includes(weeks))return null;
  const range=completedWeekRange(today,weeks*2);
  if(!range)return null;
  const progress=loadMemberRecords(client,{owner,today,authorized,windowWeeks:weeks*2});
  if(!moodOptIn)return {...await progress,checkIns:null,sessions:null};
  const query=(table,columns)=>client.from(table).select(columns).eq("user_id",owner)
    .gte("check_date",range.start).lte("check_date",range.end).order("check_date");
  const [records,checks,sessions]=await Promise.all([
    progress,
    query("daily_check_ins","user_id,check_date,mood,energy,capacity").limit(weeks*14+1),
    includeSessions?query("care_session_logs","user_id,check_date,session_kind,completed_at,outcome").limit(901).then(result=>result,()=>null):null
  ]);
  const valid=(result,limit)=>!!result&&!result.error&&Array.isArray(result.data)&&result.data.length<=limit&&
    result.data.every(row=>owns(row,owner,"check_date",range));
  if(!valid(checks,weeks*14)||new Set(checks.data.map(row=>row.check_date)).size!==checks.data.length)throw Error("Could not verify check-ins");
  return {...records,checkIns:checks.data,sessions:valid(sessions,900)?sessions.data:null};
}

const sameDayGroups=(rows,getGroup,isMarked)=>{
  const all=[rows.filter(getGroup),rows.filter(row=>!getGroup(row))];
  if(all.some(g=>g.length<minGroup))return null;
  return all.map(group=>({
    total:group.length,marked:group.filter(isMarked).length,
    dates:group.map(row=>({date:row.date,marked:isMarked(row)})).reverse()
  }));
};
const breakdown=(rows,getKey,keys)=>keys.map(key=>({label:label(key),count:rows.filter(row=>getKey(row)===key).length})).filter(item=>item.count);
function checksByMood(rows){
  return moods.map(mood=>{
    const observed=rows.filter(row=>row.mood===mood&&row.record);
    if(observed.length<3)return null;
    const dates=observed.map(row=>({date:row.date,checkmarks:row.keys.size})).reverse();
    const counts=dates.map(row=>row.checkmarks).sort((a,b)=>a-b);
    const middle=Math.floor(counts.length/2);
    const typical=counts.length%2?counts[middle]:(counts[middle-1]+counts[middle])/2;
    return {label:label(mood),days:observed.length,typical,dates};
  }).filter(Boolean);
}
function compareMood(rows,condition){
  const left=rows.filter(row=>row.mood&&condition(row)),right=rows.filter(row=>row.mood&&!condition(row));
  if(left.length<minGroup||right.length<minGroup)return null;
  return [left,right].map(group=>({
    total:group.length,
    values:breakdown(group,row=>row.mood,moods),
    dates:group.map(row=>({date:row.date,mood:label(row.mood)})).reverse()
  }));
}

// Compare only days with both a recorded checklist and a mood, never Rest.
function weeklyMoodPattern(rows,habits){
  const groups=moods.map(mood=>({mood,rows:rows.filter(row=>row.mood===mood&&row.record&&!row.rest)})).filter(group=>group.rows.length>=3);
  if(groups.length!==2)return null;
  const comparisons=habits.map(habit=>{
    const cohorts=groups.map(group=>{
      const dates=group.rows.map(row=>({date:row.date,marked:row.keys.has(habit.key),state:label(group.mood)+(row.keys.has(habit.key)?" · Checked":" · Not checked")}));
      return {mood:label(group.mood),dates,marked:dates.filter(date=>date.marked).length};
    }).sort((a,b)=>b.marked/b.dates.length-a.marked/a.dates.length);
    const [higher,lower]=cohorts;
    return {label:habit.label,higher,lower,gap:higher.marked/higher.dates.length-lower.marked/lower.dates.length};
  }).filter(item=>item.higher.marked>=2&&item.gap>=1/3);
  return comparisons.sort((a,b)=>b.gap-a.gap||a.label.localeCompare(b.label))[0]||null;
}

function weeklyRecap(dates,range,habits){
  const [previous,current]=range.blocks.slice(-2);
  const rowsFor=period=>[...dates.values()].filter(row=>row.date>=period.start&&row.date<=period.end);
  const before=rowsFor(previous),now=rowsFor(current);
  const logged=rows=>rows.filter(row=>row.keys.size||row.record||row.rest).length;
  const checkDays=now.filter(row=>row.keys.size).length;
  const restDays=now.filter(row=>row.rest).length;
  const comparisons=habits.map(habit=>({label:habit.label,
    previous:before.filter(row=>row.keys.has(habit.key)).length,
    recent:now.filter(row=>row.keys.has(habit.key)).length}));
  const steady=comparisons.filter(habit=>habit.recent>=2).sort((a,b)=>b.recent-a.recent||a.label.localeCompare(b.label))[0]||null;
  const lighter=logged(now)>=4&&logged(before)>=4?comparisons.filter(habit=>habit.previous-habit.recent>=2)
    .sort((a,b)=>(b.previous-b.recent)-(a.previous-a.recent)||a.label.localeCompare(b.label))[0]||null:null;
  return {...current,rows:now,pattern:weeklyMoodPattern(now,habits),checkDays,restDays,loggedDays:logged(now),steady,lighter};
}

export function summarizeStory({owner,today,weeks,joinedOn,history=[],rest=[],checkIns=null,sessions=null,habits=[],habit="",alongside="",careType="reset"}={}){
  if(!owner||!STORY_WEEKS.includes(weeks))return null;
  const range=completedWeekRange(today,2*weeks);
  if(!range)return null;
  const trackMood=Array.isArray(checkIns);
  const dates=new Map(),restSet=new Set(rest.filter(row=>owns(row,owner,"rest_date",range)).map(row=>row.rest_date));
  const checkMap=new Map((checkIns||[]).filter(row=>owns(row,owner,"check_date",range)&&isProgressCheckIn(row)).map(row=>[row.check_date,row]));
  const resetSet=new Set((sessions||[]).filter(row=>owns(row,owner,"check_date",range)&&row.session_kind==="care"&&
    !!row.completed_at&&row.outcome!=="skipped").map(row=>row.check_date));
  const marks=new Map();
  for(const row of history){
    if(!owns(row,owner,"progress_date",range)||!Array.isArray(row.completed_keys))continue;
    if(!marks.has(row.progress_date))marks.set(row.progress_date,new Set());
    for(const key of row.completed_keys)if(typeof key==="string"&&key)marks.get(row.progress_date).add(key);
  }
  for(let date=range.start;date<=range.end;date=asDay(date,1)){
    if(habitCivilDate(joinedOn)&&date<joinedOn)continue;
    const check=checkMap.get(date);
    const keys=marks.get(date)||new Set();
    dates.set(date,{date,keys,rest:restSet.has(date),reset:resetSet.has(date),record:marks.has(date),
      check:!!check,mood:moods.includes(check?.mood)?check.mood:"",
      energy:Object.prototype.hasOwnProperty.call(energy,check?.energy)?check.energy:"",
      capacity:Object.prototype.hasOwnProperty.call(capacity,check?.capacity)?check.capacity:""});
  }
  const periods=[range.blocks.slice(0,weeks),range.blocks.slice(weeks)].map(block=>{
    const start=block[0].start,end=block[block.length-1].end;
    const rows=[...dates.values()].filter(row=>row.date>=start&&row.date<=end);
    return {start,end,rows,days:rows.length,active:rows.filter(row=>row.keys.size>0).length,
      rest:rows.filter(row=>row.rest).length,noProgress:rows.filter(row=>!row.record&&!row.rest).length,
      checkIns:rows.filter(row=>row.check).length,noCheckIns:rows.filter(row=>!row.check).length};
  });
  const rows=periods[1].rows;
  const pairEligible=rows.filter(row=>row.keys.size>0&&!row.rest);
  const best=habits.map(item=>{
    const [earlier,recent]=periods.map(period=>period.rows.filter(row=>row.keys.has(item.key)).length);
    return {...item,earlier,recent,delta:recent-earlier};
  }).filter(item=>item.earlier||item.recent).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||b.recent-a.recent||a.label.localeCompare(b.label)).slice(0,4);
  const hasHabit=habits.some(item=>item.key===habit);
  const hasPair=habits.some(item=>item.key===alongside)&&habit!==alongside;
  const compareAvailable=periods.every(period=>period.days===weeks*7&&period.active>=minGroup);
  return {
    periods,best,compareAvailable,recap:weeklyRecap(dates,range,habits),
    pairing:hasHabit&&hasPair?sameDayGroups(pairEligible,row=>row.keys.has(alongside),row=>row.keys.has(habit)):null,
    wellbeing:!trackMood?null:{
      moods:breakdown(rows,row=>row.mood,moods),energy:breakdown(rows,row=>row.energy,Object.keys(energy)),
      capacity:breakdown(rows,row=>row.capacity,Object.keys(capacity)),
      checksByMood:checksByMood(rows),
      moodDays:rows.filter(row=>row.mood).length,energyDays:rows.filter(row=>row.energy).length,
      capacityDays:rows.filter(row=>row.capacity).length,
      energyComparison:hasHabit?sameDayGroups(pairEligible.filter(row=>row.energy),row=>row.energy==="empty"||row.energy==="low",row=>row.keys.has(habit)):null,
      careComparison:careType==="reset"&&!Array.isArray(sessions)?null:compareMood(rows,
        row=>careType==="rest"?row.rest:careType==="habit"?row.keys.has(habit):row.reset),
      sessionsAvailable:Array.isArray(sessions)
    }
  };
}
