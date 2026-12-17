// Civil calendar only: no time of day, DST, or timezone can shift a stored day.
export function habitCivilDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value ? value : '';
}

export function habitWeekDates(date) {
  if (!habitCivilDate(date)) return [];
  const first=new Date(date+'T00:00:00Z');
  first.setUTCDate(first.getUTCDate()-(first.getUTCDay()+6)%7);
  return Array.from({length:7},(_,i)=>{
    const day=new Date(first);
    day.setUTCDate(first.getUTCDate()+i);
    return day.toISOString().slice(0,10);
  });
}

const hasRest = (dates,date) => dates instanceof Set ? dates.has(date) : Array.isArray(dates) && dates.includes(date);
const explicitDone = (history,key,date) => Array.isArray(history) && history.some(row=>row?.progress_date===date&&row.completed_keys?.includes(key));
export function habitDayStatus(taskKey,state,history,date,restDates) {
  if (!habitCivilDate(date) || !taskKey) return 'empty';
  // Leave all saved logs intact; a selected rest day is simply neutral for the target.
  if (hasRest(restDates,date)) return 'rest';
  if (explicitDone(history,taskKey,date)) return 'done';
  const log=state?.logs?.[date]?.[taskKey];
  if (log?.minimum===true) return 'done';
  if (log?.lighter===true) return 'lighter';
  return log && Number.isFinite(log.amount) ? 'partial' : 'empty';
}

export function habitWeekTarget(taskKey,state,history,date,restDates) {
  const calendar=habitWeekDates(date), goal=state?.goals?.[taskKey];
  const from=calendar[0]||'', through=calendar.length ? date : '';
  const starts=habitCivilDate(goal?.weeklySince);
  const target=goal?.weeklyMode==='calendar' && starts && starts<=date && Number.isInteger(goal.weeklyTarget)
    && goal.weeklyTarget>=1 && goal.weeklyTarget<=7 ? goal.weeklyTarget : 0;
  const days=calendar.filter(day=>day<=through).map(day=>({date:day,status:habitDayStatus(taskKey,state,history,day,restDates)}));
  const totals={done:0,partial:0,lighter:0,rest:0};
  for (const day of days) {
    // Log history is still shown even if it predates the newly chosen quota.
    if (target && day.date<starts) continue;
    if (day.status!=='empty') totals[day.status]++;
  }
  return {from,through,days,target,...totals};
}
