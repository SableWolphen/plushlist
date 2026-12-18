import { actualDate, editorReminderClock, taskEditorDateLabel, taskEditorDays, taskTimingProblem, timingSummary } from "../task-editor-model.mjs";

const {useEffect,useRef,useState}=React;
const DAYS=taskEditorDays.map(([id])=>id);
const weekdays=DAYS.slice(0,5);
const titleFor={schedule:"Schedule & reminder",days:"Choose repeating days",reminder:"Reminder",time:"Reminder"};
const isSomeday=value=>value.repeat==="someday" || (value.repeat==="once" && value.day==="someday");

function useNotificationStatus(read) {
  const [status,setStatus]=useState("");
  useEffect(()=>{
    let current=true;
    setStatus("");
    if (!read) return;
    const cap=globalThis.window?.Capacitor;
    if (!cap?.isNativePlatform?.()) {
      if (globalThis.Notification?.permission==="denied") setStatus("denied");
      return;
    }
    // Read status only. A task form never prompts for permission.
    const local=cap.Plugins?.LocalNotifications;
    if (local?.checkPermissions) Promise.resolve().then(()=>local.checkPermissions()).then(result=>{
      if (current && result?.display==="denied") setStatus("denied");
    }).catch(()=>{});
    return ()=>{current=false;};
  },[read]);
  return status;
}

export function TaskTypePicker({kind,onChange,disabled}) {
  const habit=kind!=="regular";
  return <div className="pl-task-type-controls">
    <div className="pl-task-segments" role="group" aria-label="Task or habit">
      <button type="button" aria-pressed={!habit} onClick={()=>onChange("regular")} disabled={disabled}>Task</button>
      <button type="button" aria-pressed={habit} onClick={()=>onChange(habit?kind:"build")} disabled={disabled}>Habit</button>
    </div>
    {habit&&<div className="pl-task-segments" role="group" aria-label="Habit goal">
      <button type="button" aria-pressed={kind==="build"} onClick={()=>onChange("build")} disabled={disabled}>Build a habit</button>
      <button type="button" aria-pressed={kind==="reduce"} onClick={()=>onChange("reduce")} disabled={disabled}>Cut back</button>
    </div>}
  </div>;
}
export function SmallerVersion({tiny="",soft="",onTiny,onSoft,disabled}) {
  return <details className="pl-task-fold">
    <summary><span>Smaller version</span><small>{tiny||soft?"For a low-energy day":"Optional · For a low-energy day"}</small></summary>
    <label>Default Tiny version<input aria-label="Tiny task version" maxLength={240} placeholder="e.g. Brush for 30 seconds"
      value={tiny} onChange={e=>onTiny(e.target.value)} disabled={disabled}/></label>
    {onSoft&&soft!==undefined&&<details className="pl-task-soft-option"><summary>Soft version · optional</summary><label>Soft version
      <input aria-label="Soft task version" maxLength={240} value={soft} onChange={e=>onSoft(e.target.value)} disabled={disabled}/>
    </label></details>}
    <p>Your repeat schedule stays the same.</p>
  </details>;
}

export function TaskTimingFields({value,kind,selectedDate="",today="",tomorrow="",edit=false,open,setOpen,onApply,initialDraft,
  disabled=false,naturalField,onReview=null,review=null,onApplyReview=null,onCancelReview=null}) {
  const [valueIn,setValueIn]=useState(null),[pane,setPane]=useState("schedule"),[scratch,setScratch]=useState(null),[error,setError]=useState("");
  const summaryRef=useRef(null),heading=useRef(null),beforeTime=useRef(""),summaryId=React.useId();
  const state=valueIn||initialDraft||value;
  const noReminder=isSomeday(state);
  const permission=useNotificationStatus(open && (pane==="time" || (pane==="reminder" && !!state.reminder)));
  useEffect(()=>{
    if (!open) {setValueIn(null);setPane("schedule");setScratch(null);setError("");}
  },[open]);
  useEffect(()=>{if(open)heading.current?.focus();},[open,pane]);
  const change=(fields)=>{setValueIn({...state,...fields});setError("");};
  const close=()=>{setOpen(false);onCancelReview?.();requestAnimationFrame(()=>summaryRef.current?.focus());};
  const back=()=>{
    setError("");
    if(pane==="schedule"){close();return;}
    setPane(pane==="time"?"reminder":"schedule");setScratch(pane==="time"?beforeTime.current:null);
  };
  const apply=()=>{
    const issue=taskTimingProblem(state);
    if(issue){setError(issue);return;}
    const clean=isSomeday(state)?{...state,reminder:""}:state;
    onApply(clean);
    setOpen(false);
    requestAnimationFrame(()=>summaryRef.current?.focus());
  };
  const timed = (name, title) => {
    if (edit) {
      const date=name==="selected"?selectedDate:name==="tomorrow"?tomorrow:today;
      if (!actualDate(date))return null;
      return <button key={name} type="button" className="pl-task-choice" aria-pressed={state.date===date}
        onClick={()=>change({repeat:"once",day:"date",date})}>{title}{name==="selected"&&<small>{taskEditorDateLabel(date)}</small>}</button>;
    }
    return <button key={name} type="button" className="pl-task-choice" aria-pressed={state.day===name}
      onClick={()=>change({day:name, ...(name==="someday"?{reminder:""}:{})})}>{title}
      {name==="selected"&&<small>{taskEditorDateLabel(selectedDate)}</small>}{name==="someday"&&<small>No reminder while unscheduled</small>}</button>;
  };
  // The editor preserves a legacy single occurrence on a habit until the
  // user chooses another schedule. New habits cannot choose Just once.
  const mayChooseOnce=kind==="regular" || (edit && value.repeat==="once");
  const repeat=state.repeat!=="once"&&state.repeat!=="someday";
  function chooseDays(){setScratch(state.repeat==="custom"?(state.days||[]).slice():[]);setPane("days");setError("");}
  return <div className="pl-task-timing" onKeyDown={e=>{if(open&&e.key==="Escape"){e.preventDefault();e.stopPropagation();back();}}}>
    <button ref={summaryRef} type="button" className="pl-task-fold pl-task-fold-button" aria-label="Schedule & reminder" aria-describedby={summaryId} aria-expanded={open} onClick={()=>open?close():setOpen(true)} disabled={disabled}>
      <span>Schedule &amp; reminder</span><small id={summaryId}>{timingSummary(value,selectedDate)}</small>
    </button>
    {open&&<section className="pl-task-timing-body" aria-label={titleFor[pane]}>
      <h3 ref={heading} tabIndex={-1}>{titleFor[pane]}</h3>
      {pane==="schedule"&&<>
        {state.repeat==="someday" ? <p>Someday items don’t send reminders. Resume it from Plan before setting a date.</p> : <>
          {naturalField&&<details className="pl-task-natural"><summary>Describe a schedule · optional</summary>
            <label>Schedule in everyday language<input aria-label="Schedule in everyday language" value={naturalField.value}
              onChange={e=>naturalField.set(e.target.value)} maxLength={240} placeholder="e.g. Weekdays at 8 PM"/></label>
            <button type="button" onClick={onReview}>Preview schedule</button>
            {review&&<div role="status"><p>{review.summary}</p>{review.recognized&&<button type="button" onClick={()=>{setValueIn(onApplyReview(state));setError("");}}>Use this preview</button>}</div>}
          </details>}
          <div className="pl-task-segments pl-timing-modes" role="group" aria-label="Schedule type">
            {mayChooseOnce&&<button type="button" aria-pressed={state.repeat==="once"} onClick={()=>change(edit?{repeat:"once",day:"date",date:state.date||selectedDate||today}:{repeat:"once",day:state.day||"today"})}>Just once</button>}
            <button type="button" aria-pressed={repeat&&state.repeat!=="range"} onClick={()=>{if(!repeat||state.repeat==="range")change({repeat:"daily",day:"today",days:[]});}}>Repeating</button>
            {edit&&<button type="button" aria-pressed={state.repeat==="range"} onClick={()=>change({repeat:"range",day:"today",start:state.start||"",end:state.end||""})}>Date range</button>}
          </div>
          {state.repeat==="once"&&<>
            {selectedDate&&timed("selected","Selected day in Plan")}{timed("today","Today")}{timed("tomorrow","Tomorrow")}
            {edit?<label>Another date<input type="date" aria-label="Task date" value={state.date||""} onChange={e=>change({day:"date",date:e.target.value})}/></label>:timed("someday","Someday")}
          </>}
          {state.repeat==="range"&&<div className="pl-task-dates">
            <label>Starts<input type="date" value={state.start||""} onChange={e=>change({start:e.target.value})}/></label>
            <label>Ends<input type="date" value={state.end||""} onChange={e=>change({end:e.target.value})}/></label>
          </div>}
          {repeat&&state.repeat!=="range"&&<>
            <button type="button" className="pl-task-choice" aria-pressed={state.repeat==="daily"} onClick={()=>change({repeat:"daily",days:[]})}>Every day</button>
            <button type="button" className="pl-task-choice" aria-pressed={state.repeat==="weekdays"} onClick={()=>change({repeat:"weekdays",days:weekdays})}>Weekdays</button>
            <button type="button" className="pl-task-choice" aria-pressed={state.repeat==="custom"} onClick={chooseDays}>Pick days
              <small>{state.repeat==="custom"&&state.days?.length?timingSummary({...state,reminder:""}).split(" · ")[0]:"Choose individual days, including weekends"}</small></button>
          </>}
          {!noReminder&&<button type="button" className="pl-task-choice" onClick={()=>{setScratch(state.reminder||"");setPane("reminder");setError("");}}>Reminder<small>{state.reminder?timingSummary(state).split(" · ").at(-1):"Off"}</small></button>}
        </>}
        <div className="pl-task-pane-actions"><button type="button" onClick={back}>Back</button>
          <button className="pl-task-primary" type="button" onClick={apply}>Use this schedule</button></div>
      </>}
      {pane==="days"&&<>
        <p>Select the days you want.</p>
        <div className="pl-task-day-grid" role="group" aria-label="Repeating days">{taskEditorDays.map(([id,label])=><button type="button" key={id}
          aria-label={label} aria-pressed={(scratch||[]).includes(id)} onClick={()=>{setScratch(a=>a.includes(id)?a.filter(x=>x!==id):[...a,id]);setError("");}}>{label.slice(0,3)}</button>)}</div>
        <p aria-live="polite">{timingSummary({repeat:"custom",days:scratch||[],reminder:""})}</p>
        <div className="pl-task-pane-actions"><button type="button" onClick={back}>Back</button><button type="button" className="pl-task-primary" onClick={()=>{
          if (!scratch?.length){setError("Pick at least one repeating day.");return;}
          change({repeat:"custom",days:DAYS.filter(id=>scratch.includes(id))});setPane("schedule");setScratch(null);
        }}>Use these days</button></div>
      </>}
      {pane==="reminder"&&<>
        <button type="button" className="pl-task-choice" aria-pressed={!scratch} onClick={()=>setScratch("")}>No reminder<small>Keep the schedule without a notification</small></button>
        <button type="button" className="pl-task-choice" onClick={()=>{beforeTime.current=scratch||"";setScratch(editorReminderClock(scratch));setPane("time");}}>Set a time<small>Only on scheduled days</small></button>
        <p>Schedule unchanged · {timingSummary({...state,reminder:""}).split(" · ")[0]}</p>
        {permission==="denied"&&<p>Notifications are blocked on this device. You can turn them on in Settings.</p>}
        <div className="pl-task-pane-actions"><button type="button" onClick={back}>Back</button><button type="button" className="pl-task-primary" onClick={()=>{change({reminder:scratch||""});setPane("schedule");setScratch(null);}}>{scratch?"Use this reminder":"Keep reminder off"}</button></div>
      </>}
      {pane==="time"&&<>
        <p>Only on the days this item is scheduled.</p>
        <label>Time<input type="time" aria-label={edit?"Task reminder time":"Reminder time"} value={scratch||""}
          onChange={e=>{setScratch(e.target.value);setError("");}}/></label>
        {permission==="denied"&&<p>Notifications are blocked on this device. You can turn them on in Settings.</p>}
        <button type="button" onClick={()=>{change({reminder:""});setPane("schedule");setScratch(null);}}>Turn reminder off</button>
        <div className="pl-task-pane-actions"><button type="button" onClick={back}>Back</button><button type="button" className="pl-task-primary" onClick={()=>{
          if(!editorReminderClock(scratch)){setError("Choose a time for the reminder.");return;}
          change({reminder:editorReminderClock(scratch)});setPane("schedule");setScratch(null);
        }}>Use this time</button></div>
      </>}
      {error&&<p role="alert">{error}</p>}
    </section>}
  </div>;
}
