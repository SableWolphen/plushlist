import { habitWeekDates } from "../habit-studio-week.mjs";
import { shiftDate } from "../progress-glance-model.mjs";
import { HabitStudioContext } from "./companion-contexts.js";
import { progressWeek, configuredWeekGoals } from "../progress-week-model.mjs";

const DAY_SIGNS={done:"✓",rest:"—",empty:"·",ahead:"○",before:"▧"};
const GOAL_STATUS={done:"Goal met",partial:"Partial log",lighter:"Lighter version",rest:"Rest day",empty:"No entry"};
const dayFormat=(date,style)=>new Intl.DateTimeFormat(undefined,{...style,timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));
const weekday=date=>dayFormat(date,{weekday:"short"});
const calendarDate=date=>dayFormat(date,{weekday:"long",month:"long",day:"numeric"});
const briefDate=date=>dayFormat(date,{month:"short",day:"numeric"});
const rangeLabel=(from,to)=>briefDate(from)+" – "+briefDate(to);
const stepLabel=count=>count===1?"1 completed step":count+" completed steps";

function localDate(value) {
  if(typeof value==="string" && /^\d{4}-\d{2}-\d{2}$/.test(value))return value;
  const parsed=value?new Date(value):null;
  if(!parsed||!Number.isFinite(parsed.getTime()))return "";
  return [parsed.getFullYear(),String(parsed.getMonth()+1).padStart(2,"0"),String(parsed.getDate()).padStart(2,"0")].join("-");
}

function dayStatus(day) {
  if(day.kind==="rest")return "Rest day"+(day.done?" · "+stepLabel(day.done)+" kept in history":"");
  if(day.kind==="done")return stepLabel(day.done);
  if(day.kind==="ahead")return "Coming up";
  if(day.kind==="before")return "Before you joined";
  return "No completed step recorded";
}

function WeekGoal({goal}) {
  const extra=[goal.lighter?goal.lighter+(goal.lighter===1?" lighter day":" lighter days"):"",goal.partial?goal.partial+(goal.partial===1?" day with a partial log":" days with partial logs"):""].filter(Boolean);
  return <div className="pl-toy-week-goal">
    <div><strong>{goal.name}</strong><strong>{goal.done} of {goal.target}</strong></div>
    <p>{goal.done===1?"1 day met the saved goal":goal.done+" days met the saved goal"}. Rest days aren’t counted.</p>
    {extra.length>0&&<p>{extra.join(" · ")} kept separately.</p>}
    <details className="pl-toy-week-history"><summary>Goal details · {goal.name}</summary>
      <ul>{goal.days.map(day=><li key={day.date}><time dateTime={day.date}>{calendarDate(day.date)}</time><span>
        {GOAL_STATUS[day.status]}{day.date<goal.since?" · Before target started":""}
        {day.amount!=null?" · "+day.amount+(day.unit?" "+day.unit:"")+" logged":""}</span></li>)}</ul>
    </details>
  </div>;
}

export function WeekSummary({tasks=[],weekDays,history,restDates,joinedAt,today}) {
  const studio=React.useContext(HabitStudioContext);
  const [query,setQuery]=React.useState("");
  const [anchor,setAnchor]=React.useState("");
  const [offline,setOffline]=React.useState(()=>typeof navigator!=="undefined"&&navigator.onLine===false);
  React.useEffect(()=>{
    const refresh=()=>setOffline(navigator.onLine===false);
    window.addEventListener("online",refresh);window.addEventListener("offline",refresh);
    return ()=>{window.removeEventListener("online",refresh);window.removeEventListener("offline",refresh);};
  },[]);
  const todayKeys=studio?.date===today && studio?.done!=null?Object.keys(studio.done).filter(key=>studio.done[key]):undefined;
  const week=progressWeek({today,anchor:anchor||today,weekDays,history,restDates,joinedAt:localDate(joinedAt),todayKeys});
  if(!week)return null;
  const goals=configuredWeekGoals(studio,week);
  const names=new Map((tasks||[]).map(task=>[task.task_key,task.task]));
  const term=query.trim().toLocaleLowerCase();
  const completed=new Map(week.history.map(row=>[row.progress_date,row.completed_keys.map(key=>names.get(key)).filter(Boolean)]));
  const shownDays=term
    ? [...completed].filter(([date,labels])=>[date,calendarDate(date),...labels].some(label=>label.toLocaleLowerCase().includes(term)))
      .sort(([a],[b])=>b.localeCompare(a)).map(([date])=>({date}))
    : week.days.filter(day=>day.kind!=="ahead"&&day.kind!=="before");
  const index=week.weeks.indexOf(week.from);
  const hadCare=week.doneDays>0||week.restDays>0;
  return <section className="pl-toy-week" aria-label="Weekly progress">
    <header>
      <h2>{week.current?"This week":week.from===shiftDate(habitWeekDates(today)[0],-7)?"Last week":"Earlier week"}</h2>
      <p className="pl-toy-week-range" aria-live="polite">{rangeLabel(week.from,week.to)}</p>
    </header>
    {week.weeks.length>1&&<div className="pl-week-browse">
      <button type="button" aria-label="Previous week" disabled={index<0||index>=week.weeks.length-1} onClick={()=>{setQuery("");setAnchor(week.weeks[index+1]);}}>‹</button>
      <label>Week to view <select value={week.from} onChange={event=>{setQuery("");setAnchor(event.target.value);}}>
        {week.weeks.map((from,index)=><option key={from} value={from}>{index===0?"This week · ":""}{rangeLabel(from,week.weeksEnd[from])}</option>)}
      </select></label>
      <button type="button" aria-label="Next week" disabled={index<=0} onClick={()=>{setQuery("");setAnchor(week.weeks[index-1]);}}>›</button>
    </div>}
    {offline&&<p className="pl-toy-week-range" role="status">Offline · showing records available on this device.</p>}
    {hadCare?<><ol className="pl-toy-week-days" aria-label="Week at a glance">
      {week.days.map(day=><li key={day.date} data-kind={day.kind} aria-current={day.date===today?"date":undefined}>
        <time dateTime={day.date}><span className="pl-toy-week-sr">{calendarDate(day.date)}: {dayStatus(day)}</span>
          <small aria-hidden="true">{weekday(day.date)}</small><b aria-hidden="true">{DAY_SIGNS[day.kind]}</b>
        </time>
      </li>)}
    </ol>
    <p className="pl-toy-week-legend"><span>✓ Completed step</span><span>— Rest</span><span>· No entry</span><span>○ Future</span><span>▧ Before you joined</span></p>
    <div className="pl-toy-week-metrics">
      {week.doneDays>0&&<div><strong>{week.doneDays} {week.doneDays===1?"day":"days"}</strong><span>With a completed step · {stepLabel(week.doneSteps)}</span></div>}
      {week.restDays>0&&<div><strong>{week.restDays} {week.restDays===1?"rest day":"rest days"}</strong><span>Rest is shown separately.</span></div>}
    </div></>:<p className="pl-toy-week-empty">{week.current?"Nothing recorded yet. Your completed steps and rest days will show up here.":"No steps or rest days are recorded for this week."}</p>}
    {goals.map(goal=><WeekGoal key={goal.key} goal={goal}/>)}
    {completed.size>0&&<input type="search" className="pl-history-search" aria-label="Search saved activity" placeholder="Search saved tasks or dates" value={query} onChange={event=>setQuery(event.target.value)}/>}
    {(hadCare||term)&&<section className="pl-toy-week-history">
      <h3>{term?"Matching days":"Daily activity"}</h3>
      {term&&!shownDays.length&&<p role="status">No matching activity saved.</p>}
      <ul>{shownDays.map(day=><li key={day.date}>
        <time dateTime={day.date}>{calendarDate(day.date)}</time>
        {!term&&<span>{dayStatus(day)}</span>}
        {!!completed.get(day.date)?.length&&<small style={{width:"100%",overflowWrap:"anywhere"}}>{completed.get(day.date).join(" · ")}</small>}
      </li>)}</ul>
    </section>}
  </section>;
}
