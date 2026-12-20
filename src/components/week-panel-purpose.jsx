import { PersonalScheduleDay } from "./personal-schedule-display.jsx";
import { HabitTypeIcon } from "./shared.jsx";

const card = { borderRadius: 14, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", boxShadow: "0 3px 10px rgba(151,112,173,.05)" };
const labels = [[0, "Month"], [1, "Week"], [2, "Day"]];
const dateLabel = (date, options) => new Date(date + "T12:00:00Z").toLocaleDateString(undefined, {...options, timeZone:"UTC"});
const fullDate = date => dateLabel(date, {weekday:"long",month:"long",day:"numeric",year:"numeric"});
const shortDate = date => dateLabel(date, {month:"short",day:"numeric"});

function Tabs({ weekCardIndex, setWeekCardIndex, id }) {
  return <div role="tablist" aria-label="Calendar view" style={{ display:"grid", gridTemplateColumns:"repeat(3,minmax(0,1fr))", gap:4, padding:4, borderRadius:12, background:"var(--pl-theme-surface)", marginBottom:9 }}>
    {labels.map(([index,label]) => <button key={index} id={id+"-"+index} type="button" role="tab" tabIndex={weekCardIndex===index?0:-1} aria-controls={id+"-panel"} aria-selected={weekCardIndex===index} onClick={()=>setWeekCardIndex(index)} onKeyDown={(event)=>{
      const destination = event.key==="ArrowRight" ? (index+1)%3 : event.key==="ArrowLeft" ? (index+2)%3 : event.key==="Home" ? 0 : event.key==="End" ? 2 : null;
      if (destination===null) return;
      event.preventDefault();
      setWeekCardIndex(destination);
      event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[destination]?.focus();
    }} style={{ minHeight:44, minWidth:0, padding:"7px 4px", borderRadius:9, border:weekCardIndex===index?"2px solid var(--pl-theme-accent)":"1px solid transparent", background:weekCardIndex===index?"var(--pl-theme-surface)":"transparent", color:"var(--pl-theme-ink)", fontWeight:900, fontSize:12, cursor:"pointer" }}>{label}</button>)}
  </div>;
}

function moodFor(date, dailyCheckInHistory, CHECKIN_MOODS) {
  const checkIn = dailyCheckInHistory.find((entry)=>entry.check_date===date) || null;
  const mood = CHECKIN_MOODS.find(([value])=>value===checkIn?.mood) || null;
  return { checkIn, emoji:mood?.[1] || null, label:mood?.[2] || null };
}

function PlanDates({month, dates, blanks = 0, props, onOpenDate}) {
  const { taskIsScheduledForDate } = window.PlushLifeSchedule;
  return <div className="pl-calendar-plan-grid">
    {month && ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(label=><strong key={label} aria-hidden="true" style={{fontSize:11,textAlign:"center"}}>{label}</strong>)}
    {Array.from({length:blanks},(_,i)=><span key={"blank-"+i} aria-hidden="true"/>)}
    {dates.map(date=>{
      const count = props.trackerTasks.filter(task=>!task.archived_at && taskIsScheduledForDate(task,date) && !props.isTaskPausedOnDate(task,date)).length + props.scheduleForDate(date).length;
      const today = date === props.period.date;
      const selected = date === props.dayViewDate;
      return <button key={date} className="pl-calendar-day" type="button" aria-label={`Open ${fullDate(date)}, ${count===0 ? "nothing planned" : `${count} planned ${count===1?"item":"items"}`}`} aria-current={today?"date":undefined} aria-pressed={selected} onClick={()=>onOpenDate(date)} style={{minWidth:0,minHeight:52,padding:"5px 2px",borderRadius:9,border:selected?"2px solid var(--pl-theme-accent)":"1px solid var(--pl-theme-line)",background:selected?"var(--pl-theme-ink)":today?"var(--pl-theme-surface-2)":"var(--pl-theme-surface)",color:selected?"var(--pl-theme-surface)":"var(--pl-theme-ink)",cursor:"pointer",fontWeight:800}}>
        {!month && <span aria-hidden="true" style={{display:"block",fontSize:11}}>{dateLabel(date,{weekday:"short"})}</span>}
        <span className="pl-calendar-day-number" aria-hidden="true">{Number(date.slice(8,10))}</span>
        <span aria-hidden="true" className="pl-calendar-marker">{count || "—"}</span>
      </button>;
    })}
  </div>;
}

function PlanRange({ props, month, shownMonth, setShownMonth, onOpenDate }) {
  const { offsetDate } = window.PlushLifeSchedule;
  const weekStart = offsetDate(props.period.weekStart, props.calendarWeekOffset * 7);
  const first = month ? shownMonth + "-01" : weekStart;
  const periodName = month ? "month" : "week";
  const days = month ? window.PlushLifeSchedule.daysInCalendarMonth(shownMonth) : 7;
  const dates = Array.from({length:days},(_,i)=>offsetDate(first,i));
  const isCurrent = month ? shownMonth===props.period.date.slice(0,7) : props.calendarWeekOffset===0;
  const move = by => month ? setShownMonth(window.PlushLifeSchedule.monthKeyOffset(shownMonth+"-01",by)) : props.setCalendarWeekOffset(offset=>offset+by);
  return <section aria-label={month?"Monthly schedule":"Weekly schedule"} style={{...card,padding:"12px 13px"}}>
    <h2 style={{margin:0,fontSize:16}}>{month?"Monthly schedule":"Weekly schedule"}</h2>
    <div style={{marginTop:3,fontSize:12}}>Small numbers show how many items are planned. Pick a date to see them.</div>
    <div className="pl-calendar-date-controls" style={{display:"flex",justifyContent:"space-between",gap:6,alignItems:"center",marginTop:8}}>
      <button type="button" className="pl-calendar-arrow" aria-label={`Previous ${periodName}`} onClick={()=>move(-1)}>‹</button>
      <strong aria-live="polite" style={{textAlign:"center",fontSize:13}}>{month ? dateLabel(first,{month:"long",year:"numeric"}) : isCurrent ? "This week" : `${shortDate(first)} – ${shortDate(dates[dates.length-1])}`}</strong>
      <button type="button" className="pl-calendar-arrow" aria-label={`Next ${periodName}`} onClick={()=>move(1)}>›</button>
    </div>
    <PlanDates month={month} dates={dates} blanks={month?(new Date(first+"T12:00:00Z").getUTCDay()+6)%7:0} props={props} onOpenDate={onOpenDate}/>
    {!isCurrent && <button type="button" className="pl-calendar-reset" onClick={()=>month?setShownMonth(props.period.date.slice(0,7)):props.setCalendarWeekOffset(0)}>Back to this {periodName}</button>}
  </section>;
}
function DayPurpose(props) {
  const { offsetDate, taskIsScheduledForDate, taskIsOptional } = window.PlushLifeSchedule;
  const date=props.dayViewDate; const future=date>props.period.date; const pct=future?null:props.dayCompletionPct(date); const {checkIn,label:moodLabel,emoji}=moodFor(date,props.dailyCheckInHistory,props.CHECKIN_MOODS);
  const tasks=props.trackerTasks.filter((task)=>!task.archived_at&&taskIsScheduledForDate(task,date));
  const completed=props.longHistoryByDate.get(date)||new Set(); const isToday=date===props.period.date;
  const doneCount=tasks.filter((task)=>isToday?!!props.done[task.task_key]:completed.has(task.task_key)).length;
  const reflection=props.reflectionHistory.find((entry)=>entry.note_date===date)||null;
  const unfinished=!future&&!isToday?tasks.filter((task)=>!props.isTaskPausedOnDate(task,date)&&!completed.has(task.task_key)):[];
  const supports=[moodLabel?`${emoji||""} ${moodLabel}`:null,checkIn?.energy?`⚡ ${checkIn.energy} energy`:null,checkIn?.day_type?`🫶 ${checkIn.day_type} day`:null].filter(Boolean);
  return <>
    <section style={{...card,padding:"12px 13px"}}>
      <div style={{fontSize:12,letterSpacing:".13em",fontWeight:900,color:"var(--pl-theme-ink)"}}>Schedule for this day</div><div style={{marginTop:3,fontSize:12,color:"var(--pl-theme-ink)"}}>See the timed schedule and the tasks planned for this date.</div>
      <div style={{display:"flex",alignItems:"center",gap:6,marginTop:9,flexWrap:"wrap"}} className="pl-calendar-date-controls"><button type="button" className="pl-calendar-arrow" aria-label="Previous day" onClick={()=>{const d=offsetDate(date,-1);props.onChangeDate(d);}}>‹</button><input type="date" aria-label="Schedule date" value={date} onChange={(e)=>{const d=e.target.value||props.period.date;props.onChangeDate(d);}}/><button type="button" className="pl-calendar-arrow" aria-label="Next day" onClick={()=>{const d=offsetDate(date,1);props.onChangeDate(d);}}>›</button>{date!==props.period.date&&<button type="button" onClick={()=>{props.onChangeDate(props.period.date);}}>Today</button>}</div>
      <div style={{marginTop:8,fontSize:13,fontWeight:900,color:"var(--pl-theme-ink)"}}>{new Date(`${date}T12:00:00`).toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})}</div>
      <PersonalScheduleDay entries={props.personalSchedule} weekday={props.scheduleWeekday} onEdit={props.onEditPersonalSchedule}/>
    </section>

    <section style={{...card,marginTop:9,padding:"11px 12px"}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><strong style={{fontSize:12,color:"var(--pl-theme-ink)"}}>📋 Tasks for this day</strong><span style={{fontSize:12,color:"var(--pl-theme-ink)"}}>{tasks.length} scheduled</span></div><div style={{display:"grid",gap:5,marginTop:8}}>{tasks.length?tasks.map((task)=>{const paused=props.isTaskPausedOnDate(task,date);const isDone=!future&&(isToday?!!props.done[task.task_key]:completed.has(task.task_key));const status=paused?"⏸ Paused":future?"Planned":isDone?"✓ Done":"Open";return <label className="pl-day-task-row" key={task.task_key} style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",alignItems:"center",gap:10,padding:"8px 10px",borderRadius:9,background:"var(--pl-theme-surface)",border:"1px solid var(--pl-theme-line)",fontSize:12,color:"var(--pl-theme-ink)"}}><span className="pl-day-task-main">{!future&&!paused&&<input type="checkbox" aria-label={`Mark ${task.task} complete on ${date}`} checked={isDone} onChange={()=>props.toggle(task.task_key,date)}/>}<span className="pl-day-task-label"><HabitTypeIcon task={task}/>{taskIsOptional(task)?"⭐ ":""}{task.task || "Untitled task"}</span></span><strong className="pl-day-task-status" style={{fontSize:12,color:"var(--pl-theme-ink)"}}>{status}</strong></label>;}) : <div style={{fontSize:12,color:"var(--pl-theme-ink)"}}>Nothing scheduled for this day.</div>}</div>{unfinished.length>0&&<button type="button" onClick={()=>props.markPastTasksDone(date,unfinished.map((task)=>task.task_key))} style={{marginTop:8,width:"100%",minHeight:44,borderRadius:10,border:"1px solid var(--pl-theme-line)",background:"var(--pl-theme-surface)",color:"var(--pl-theme-ink)",fontWeight:900}}>✓ Mark {unfinished.length} remaining as done</button>}</section>

    {!future && (pct!==null || checkIn || reflection) && <details className="pl-calendar-history">
      <summary>Check-in &amp; journal for this day</summary>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6,marginTop:8}}><div style={{padding:8,borderRadius:10,background:"var(--pl-theme-surface)",textAlign:"center"}}><strong style={{display:"block",fontSize:15,color:"var(--pl-theme-ink)"}}>{pct==null?"—":`${pct}%`}</strong><span style={{fontSize:12,color:"var(--pl-theme-ink)"}}>completion</span></div><div style={{padding:8,borderRadius:10,background:"var(--pl-theme-surface)",textAlign:"center"}}><strong style={{display:"block",fontSize:15,color:"var(--pl-theme-ink)"}}>{doneCount}/{tasks.length}</strong><span style={{fontSize:12,color:"var(--pl-theme-ink)"}}>tasks</span></div><div style={{padding:8,borderRadius:10,background:"var(--pl-theme-surface)",textAlign:"center"}}><strong style={{display:"block",fontSize:15}}>{emoji||"—"}</strong><span style={{fontSize:12,color:"var(--pl-theme-ink)"}}>check-in</span></div></div>
      {supports.length>0&&<div style={{display:"flex",gap:5,flexWrap:"wrap",marginTop:8}}>{supports.map((item)=><span key={item} style={{padding:"4px 7px",borderRadius:999,background:"var(--pl-theme-surface)",fontSize:12,color:"var(--pl-theme-ink)"}}>{item}</span>)}</div>}
    {reflection && <button type="button" onClick={()=>props.setReflectionViewerDate(date)} style={{...card,marginTop:9,width:"100%",padding:"10px 11px",textAlign:"left",cursor:"pointer"}}><div style={{fontSize:12,fontWeight:900,color:"var(--pl-theme-ink)"}}>📖 PlushJournal from this day</div><div style={{marginTop:4,fontSize:12,lineHeight:1.4,color:"var(--pl-theme-ink)"}}>{reflection.body.length>150?`${reflection.body.slice(0,150).trim()}…`:reflection.body}</div></button>}
    {checkIn && <button type="button" onClick={()=>props.setCheckInViewerDate(date)} style={{...card,marginTop:7,width:"100%",padding:"10px 11px",textAlign:"left",cursor:"pointer",background:"var(--pl-theme-surface)",borderColor:"var(--pl-theme-line)"}}><div style={{fontSize:12,fontWeight:900,color:"var(--pl-theme-ink)"}}>{emoji||"🙂"} Check-in from this day</div><div style={{marginTop:4,fontSize:12,lineHeight:1.4,color:"var(--pl-theme-ink)"}}>{[moodLabel,checkIn.energy?`${checkIn.energy} energy`:null,checkIn.day_type?`${checkIn.day_type} day`:null].filter(Boolean).join(" · ")}</div></button>}

    </details>}
  </>;
}


export function PurposeCalendarViews(props) {
  const id = React.useId();
  const panel = React.useRef(null);
  const focusDay = React.useRef(false);
  const [shownMonth, setShownMonth] = React.useState(()=>props.dayViewDate.slice(0,7));
  React.useEffect(()=>{
    setShownMonth(props.dayViewDate.slice(0,7));
  },[props.dayViewDate]);
  React.useEffect(()=>{
    if (props.weekCardIndex===2 && focusDay.current) {
      focusDay.current=false;
      panel.current?.focus();
    }
  },[props.weekCardIndex]);
  if (!props.open) return null;
  const changeDate = date => {
    props.setDayViewDate(date);
    props.setSelectedProgressDate(date);
    props.setReflectionCalendarMonth(date.slice(0,7));
    const weekDelta = Math.floor((Date.parse(date+"T12:00:00Z") - Date.parse(props.period.weekStart+"T12:00:00Z")) / (7*864e5));
    if (Number.isFinite(weekDelta)) props.setCalendarWeekOffset(weekDelta);
  };
  const openDate = date => {
    changeDate(date);
    focusDay.current=true;
    props.setWeekCardIndex(2);
  };
  return <>
    <style>{`
      #main-content#main-content .pl-calendar-date-controls>.pl-calendar-arrow{
        width:44px;height:44px;min-height:44px;flex:none;padding:0;display:grid;place-items:center;
        border:1px solid var(--pl-theme-line);border-radius:12px;background:var(--pl-theme-surface-2);
        color:var(--pl-theme-ink);font:900 20px/1 Nunito,system-ui,sans-serif;cursor:pointer
      }
      #main-content#main-content .pl-calendar-date-controls>.pl-calendar-arrow:focus-visible{
        outline:2px solid var(--pl-theme-accent);outline-offset:2px
      }
    `}</style>
    <Tabs weekCardIndex={props.weekCardIndex} setWeekCardIndex={props.setWeekCardIndex} id={id}/>
    <div ref={panel} tabIndex={-1} id={id+"-panel"} role="tabpanel" aria-labelledby={id+"-"+props.weekCardIndex} style={{touchAction:"pan-y"}} onTouchStart={event=>{
      event.stopPropagation();
      props.weekSwipeStartX.current=event.touches[0]?.clientX ?? null;
      props.weekSwipeStartY.current=event.touches[0]?.clientY ?? null;
    }} onTouchEnd={event=>{
      event.stopPropagation();
      const x=props.weekSwipeStartX.current, y=props.weekSwipeStartY.current, touch=event.changedTouches[0];
      props.weekSwipeStartX.current=null;
      props.weekSwipeStartY.current=null;
      if(x===null||y===null||!touch) return;
      const dx=touch.clientX-x, dy=touch.clientY-y;
      if(Math.abs(dx)>=45&&Math.abs(dx)>=Math.abs(dy)*1.5) props.setWeekCardIndex(index=>(index+(dx<0?1:2))%3);
    }}>
      {props.weekCardIndex===2 ? <DayPurpose {...props} onChangeDate={changeDate}/> :
        <PlanRange props={props} month={props.weekCardIndex===0} shownMonth={shownMonth} setShownMonth={setShownMonth} onOpenDate={openDate}/>}
    </div>
  </>;
}
