import {validDate} from "./companion-journey.mjs";

// Only keep daily high water marks, never task names, moods or journal text.
export function earn(previous, today, history, checks, reflections, done, checked, care=[]) {
  let days = previous;
  function credit(date, field, value) {
    if (!value || date>today || days[date]?.[field]>=value || !validDate(date)) return;
    if (days===previous) days={...previous};
    days[date]={...days[date],[field]:value};
  }
  for (const row of history) credit(row.progress_date, "steps", Math.min(5,new Set(row.completed_keys || []).size));
  for (const row of checks) credit(row.check_date, "hello", 1);
  for (const date of reflections) credit(date, "journal", 1);
  for(const session of care) if(session.completed_at) credit(session.check_date, "calm", 1);
  credit(today, "steps", Math.min(5,done.size));
  if (checked) credit(today, "hello", 1);
  return days;
}

// One reward loop (Dec 2026): everything earns stitches. Each badge is a
// milestone that adds BADGE_STITCHES once, so nothing earned elsewhere is lost.
export const BADGE_STITCHES = 15;

// Price the daily record once for both the wallet and its itemized receipt.
// Badges are lifetime credits: the account stores IDs, not award dates.
function dailyCredits(day, previous, date, weekDay) {
  if (!day) return {};
  const {steps=0,hello=0,journal=0,calm,adventure}=day;
  const returning=previous && Date.parse(date)-Date.parse(previous)>=3*86400000;
  return {day:20,steps:steps*10,hello:hello*5,journal:journal*10,calm:calm?5:0,
    adventure:adventure?5:0,returning:returning?10:0,week:weekDay===4?50:0};
}
const creditTotal = credits => Object.values(credits).reduce((sum,value)=>sum+value,0);

export function todayReceipt(days, today, stats) {
  const credits = dailyCredits(days[today], stats.dates[stats.dates.length-2], today, stats.week);
  return {credits, total:creditTotal(credits)};
}

export function score(days, today, badges = 0, includeReceipts = false) {
  const monday = new Date(today+"T12:00:00Z");
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay()+6)%7);
  const start = monday.toISOString().slice(0,10);
  const weeks = {};
  const activityReceipts=[];
  let earned=0, week=0, month=0, year=0;
  const dates=Object.keys(days).filter(d=>d<=today&&validDate(d)&&days[d]).sort();
  for (const [index,d] of dates.entries()) {
    const date=new Date(d+"T12:00:00Z");
    date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
    const key=date.toISOString().slice(0,10);
    weeks[key]=(weeks[key]||0)+1;
    const amount=creditTotal(dailyCredits(days[d],dates[index-1],d,weeks[key]));
    if(includeReceipts)activityReceipts.push({date:d,amount});
    earned+=amount;
    if(d>=start) week++;
    if(d.slice(0,7)===today.slice(0,7)) month++;
    if(d.slice(0,4)===today.slice(0,4)) year++;
  }
  earned += Math.max(0, Math.floor(Number(badges) || 0)) * BADGE_STITCHES;
  const level=1+Math.floor(dates.length/3);
  const title=[[100,"PlushLife Legend"],[50,"Cozy Family"],[30,"Forever Friends"],[20,"Best Buddies"],[15,"Little Explorers"],[10,"Cozy Companions"],[5,"Snuggle Buddies"],[1,"New Friends"]].find(([n])=>level>=n)[1];
  return {earned,week,month,year,level,title,dates,...(includeReceipts?{activityReceipts}:{})};
}

// A saved ownership flag is not a receipt: do not invent an earning event.
export function roomItemStory(saved, id, milestone) {
  if (saved?.owned?.includes(id)) return "Part of your collection.";
  return Number.isInteger(milestone) && milestone > 0 ? `Available through room level ${milestone}.` : null;
}
