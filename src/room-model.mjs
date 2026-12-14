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

export function score(days, today, badges = 0) {
  const monday = new Date(today+"T12:00:00Z");
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay()+6)%7);
  const start = monday.toISOString().slice(0,10);
  const weeks = {};
  let earned=0, week=0, month=0, year=0;
  const dates=Object.keys(days).filter(d=>d<=today&&validDate(d)&&days[d]).sort();
  for (const [index,d] of dates.entries()) {
    const {steps=0,hello=0,journal=0}=days[d];
    const returning=index>0 && Date.parse(d)-Date.parse(dates[index-1])>=3*86400000;
    earned += steps*10+hello*5+journal*10+20+(days[d].calm?5:0)+(days[d].adventure?5:0)+(returning?10:0);
    const date=new Date(d+"T12:00:00Z");
    date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
    const key=date.toISOString().slice(0,10);
    weeks[key]=(weeks[key]||0)+1;
    if(weeks[key]===4) earned+=50;
    if(d>=start) week++;
    if(d.slice(0,7)===today.slice(0,7)) month++;
    if(d.slice(0,4)===today.slice(0,4)) year++;
  }
  earned += Math.max(0, Math.floor(Number(badges) || 0)) * BADGE_STITCHES;
  const level=1+Math.floor(dates.length/3);
  const title=[[100,"PlushLife Legend"],[50,"Cozy Family"],[30,"Forever Friends"],[20,"Best Buddies"],[15,"Little Explorers"],[10,"Cozy Companions"],[5,"Snuggle Buddies"],[1,"New Friends"]].find(([n])=>level>=n)[1];
  return {earned,week,month,year,level,title,dates};
}
