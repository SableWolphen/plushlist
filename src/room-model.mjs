// Only keep daily high water marks, never task names, moods or journal text.
export function earn(previous, today, history, checks, reflections, done, checked) {
  const days = {...previous};
  function credit(date, field, value) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > today || !value) return;
    const row = days[date] = {...days[date]};
    row[field] = Math.max(row[field] || 0, value);
  }
  for (const row of history) credit(row.progress_date, "steps", Math.min(5,new Set(row.completed_keys || []).size));
  for (const row of checks) credit(row.check_date, "hello", 1);
  for (const date of reflections) credit(date, "journal", 1);
  credit(today, "steps", Math.min(5,done.size));
  if (checked) credit(today, "hello", 1);
  return days;
}

export function score(days, today) {
  const monday = new Date(today+"T12:00:00Z");
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay()+6)%7);
  const start = monday.toISOString().slice(0,10);
  const weeks = {};
  let earned=0, week=0, month=0, year=0;
  const dates=Object.keys(days).filter(d=>d<=today).sort();
  for (const d of dates) {
    const {steps=0,hello=0,journal=0}=days[d];
    earned += steps*10+hello*5+journal*10+20;
    const date=new Date(d+"T12:00:00Z");
    date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
    const key=date.toISOString().slice(0,10);
    weeks[key]=(weeks[key]||0)+1;
    if(weeks[key]===4) earned+=50;
    if(d>=start) week++;
    if(d.slice(0,7)===today.slice(0,7)) month++;
    if(d.slice(0,4)===today.slice(0,4)) year++;
  }
  const level=1+Math.floor(dates.length/3);
  const title=[[100,"PlushLife Legend"],[50,"Cozy Family"],[30,"Forever Friends"],[20,"Best Buddies"],[15,"Little Explorers"],[10,"Cozy Companions"],[5,"Snuggle Buddies"],[1,"New Friends"]].find(([n])=>level>=n)[1];
  return {earned,week,month,year,level,title,dates};
}
