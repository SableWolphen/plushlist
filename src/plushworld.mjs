// All unlocks use personal activity. A missed date never removes anything.
import { isRainyDayArt } from "./rainy-day-preview.mjs";
import { validDate } from "./companion-journey.mjs";

export function dayGoal(rows, done, mode) {
  const required = rows.filter(r => r?.key && r.label && !r.isBonus && !r.sourceTask?.archived_at);
  const size = { rest: 0, tiny: 1, soft: 2, recovery: 2 }[mode] ?? required.length;
  const total = Math.min(size, required.length);
  const completed = Math.min(total, required.filter(r => done[r.key]).length);
  return { total, completed, available: required.length, reached: total > 0 && completed === total };
}

// Local activity through the deployment day remains eligible. Update this once
// to the actual rollout date; never advance it after the retirement ships.
export const QUILT_CUTOVER_DAY = "2026-12-17";

export function ownedBlankets(saved) {
  const patches=Object.keys(saved.patches || {}).map(Number).filter(index=>
    Number.isSafeInteger(index) && index>=0 && [0,1,2].includes(saved.patches[index]));
  return [...new Set(patches)].sort((a,b)=>b-a);
}

export function quiltKeepsakes(dates, saved, cutover=QUILT_CUTOVER_DAY) {
  const days=new Set(dates.filter(date=>validDate(date)&&date<=cutover)).size;
  return {eligible:Math.floor(days/6), patches:ownedBlankets(saved), partial:days%6};
}

export function claimQuilt(saved,index,pattern,eligible) {
  if (!Number.isSafeInteger(index) || index<0 || index>=eligible || ![0,1,2].includes(pattern) ||
      saved.patches?.[index]!=null) return saved;
  return {...saved,patches:{...saved.patches,[index]:pattern}};
}

// A separate earned day may come from a partial start, rest or a guided session.
// Only local day totals and fixed catalog IDs go into the account's room record.
export function recordFocus(saved, today, seconds, id) {
  if (!validDate(today) || !Number.isFinite(seconds) || seconds < 1 || !id) return {};
  const last = saved.recentFocus || [];
  if (last.includes(id)) return {};
  const row = saved.days[today] || {};
  return {days:{...saved.days,[today]:{...row,focus:(row.focus||0)+Math.min(1500,Math.floor(seconds))}},
    recentFocus:[...last.slice(-39),id]};
}

export function careStep(old,today,id,step,length) {
  const course=old.courses?.[id]||{count:0};
  if(course.count!==step || step>=length || !validDate(today))return {};
  return {courses:{...old.courses,[id]:{count:step+1,date:today}},activeCourse:id,
    days:{...old.days,[today]:{...old.days[today],calm:1}}};
}

export function rateCare(old,today,id,answer) {
  if(!validDate(today)||!['yes','no','skip'].includes(answer))return {};
  const key=today+'/'+id;
  if(answer==='skip'||old.helpfulness?.[key])return {};
  const map={...old.helpfulness,[key]:answer};
  const limited=Object.fromEntries(Object.entries(map).sort(([a],[b])=>b.localeCompare(a)).slice(0,180));
  return {helpfulness:limited};
}

export function worldSummary(saved,dates) {
  const rows=dates.map(d=>saved.days[d]||{});
  const ratings=Object.values(saved.helpfulness||{}).filter(v=>v==='yes'||v==='no');
  return {
    focus:rows.reduce((sum,d)=>sum+(d.focus||0),0),
    returns:dates.filter((day,n)=>n && Date.parse(day)-Date.parse(dates[n-1])>=3*86400000).length,
    pauses:rows.filter(d=>d.calm).length,
    yes:ratings.filter(answer=>answer==='yes').length, answers:ratings.length
  };
}

// Keep invalid and future saves intact. Never replace unreadable JSON with an empty shop.
export function roomLoad(storage,key) {
  const empty={days:{},owned:[],layout:{}};
  try {
    if(!key)throw Error();
    const raw=storage.getItem(key);
    if(raw===null)return {value:empty};
    const saved=JSON.parse(raw);
    const record=v=>v && typeof v==='object' && !Array.isArray(v);
    if(!record(saved?.days)||!record(saved.layout)||!Array.isArray(saved.owned) ||
      (saved.spent!=null && (!Number.isSafeInteger(saved.spent)||saved.spent<0)) ||
      ['recentFocus','claimedQuests'].some(k=>saved[k]!=null&&!Array.isArray(saved[k])))throw Error();
    return {value:saved,raw};
  } catch {return {value:empty,blocked:true};}
}

export function roomPurchase(saved,earned,id,cost,date) {
  if(!id||isRainyDayArt(id)||!Number.isSafeInteger(cost)||cost<1||!Number.isFinite(earned)||
    saved.owned.includes(id)||earned-(saved.spent||0)<cost)return saved;
  const purchaseLog=Array.isArray(saved.purchaseLog)?saved.purchaseLog:[];
  const receipt=date&&validDate(date)?{purchaseLog:[...purchaseLog,{date,id,cost}]}:{};
  return {...saved,...receipt,owned:[...saved.owned,id],spent:(saved.spent||0)+cost,goal:saved.goal===id?null:saved.goal};
}

export const trails=[
  { id:'cottage', title:'Cozy Cottage', hint:'Bring your room to life', scene:'peach' },
  { id:'garden', title:'Growing Garden', hint:'Grow a habit', scene:'garden' },
  { id:'forest', title:'Focus Forest', hint:'Start a timer', scene:'mint' },
  { id:'dream', title:'Sleep sounds', hint:'Play quiet sounds', scene:'night' },
  { id:'beach', title:'Serenity Beach', hint:'Take a pause', scene:'ocean' },
  { id:'library', title:'Memory Library', hint:'Letters and reflections', scene:'lavender' },
  { id:'camp', title:'Adventure Camp', hint:'Quests and friends', scene:'autumn' },
  { id:'park', title:'Together Park', hint:'With a human Guardian', scene:'blossom' }
];

export function missionList(saved, dates) {
  const summary=worldSummary(saved,dates);
  const stepDays=dates.filter(d=>saved.days[d]?.steps).length;
  const notes=dates.filter(d=>saved.days[d]?.journal).length;
  return [
    ['nest','Build a nest',stepDays,3,'Take a step on three days','today','Robin','🐦'],
    ['firefly','Light the trail',summary.focus,300,'Focus for five minutes in total','forest','Glow','🐝'],
    ['shell','Collect shells',summary.pauses,2,'Take two days to unwind','beach','Pearl','🦦'],
    ['post','Deliver the mail',notes,2,'Reflect on two days','library','Inky','🐙'],
    ['tent','Camp together',dates.length,7,'Show up on seven days','today','Maple','🦔'],
    ['cloud','Count clouds',dates.length,15,'Show up on fifteen days','today','Nimbus','🐑']
  ].map(([id,title,value,target,description,route,name,art])=>({id,title,value,target,description,route,name,art}));
}
