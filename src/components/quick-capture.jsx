import { readQuickTaskPhrase } from "../quick-task-schedule.mjs";
import { timingSummary } from "../task-editor-model.mjs";
import { SmallerVersion, TaskTimingFields, TaskTypePicker } from "./task-timing-fields.jsx";

// Plain titles stay one tap to add. A sentence that mentions a schedule
// cannot save before review or an explicit choice in the manual schedule.
export function QuickCapture({compact=false,habit=false,selectedDate="",today="",isTomorrow=false,onQuickAdd,quickAddMessage,onCancel}) {
  const initialDay=isTomorrow?"tomorrow":selectedDate&&selectedDate!==today?"selected":"today";
  const initialTiming=()=>({repeat:habit?"daily":"once",day:initialDay,days:[],reminder:""});
  const [text,setText]=React.useState(""),[tiny,setTiny]=React.useState("");
  const [kind,setKind]=React.useState(habit?"build":"regular");
  const [timing,setTiming]=React.useState(initialTiming);
  const [busy,setBusy]=React.useState(false),saving=React.useRef(false);
  const [review,setReview]=React.useState(false),[timingOpen,setTimingOpen]=React.useState(false);
  const [manual,setManual]=React.useState(null);
  const [seed,setSeed]=React.useState(null),[suggestedTitle,setSuggestedTitle]=React.useState(null);
  const [result,setResult]=React.useState(""),[error,setError]=React.useState("");
  const reviewFocus=React.useRef(null),name=React.useRef(null),form=React.useRef(null);
  React.useEffect(()=>{
    const viewport=globalThis.window?.visualViewport;
    if(!viewport)return;
    const measure=()=>form.current?.style.setProperty("--pl-task-visible-height",viewport.height+"px");
    measure();viewport.addEventListener("resize",measure);
    return ()=>viewport.removeEventListener("resize",measure);
  },[]);
  const reading=readQuickTaskPhrase(text);
  const needsPreview=manual!==text&&reading.status!=="plain";
  const invalidHabit=kind!=="regular"&&reading.status==="preview"&&reading.repeat==="once";
  React.useEffect(()=>{if(review)reviewFocus.current?.focus();},[review]);

  function reset() {
    setText("");setTiny("");setManual(null);setReview(false);setSeed(null);setSuggestedTitle(null);setTimingOpen(false);
    setTiming(initialTiming());setKind(habit?"build":"regular");
  }
  const save=async()=>{
    if (!text.trim() || saving.current || timingOpen) return;
    if (needsPreview){setReview(true);reviewFocus.current?.focus();return;}
    saving.current=true;setBusy(true);setResult("");setError("");
    try {
      const when=timing.repeat==="once"?timing.day:"today";
      const ok=await onQuickAdd?.(text.trim(),when,{kind,repeat:timing.repeat,
        ...(timing.repeat==="custom"?{days:timing.days}:{}),
        ...(when==="selected"?{selectedDate}:{}),
        reminder:when==="someday"?"":timing.reminder,tinyLabel:tiny.trim()});
      if(ok){setResult(`Added “${text.trim()}” · ${timingSummary(timing,selectedDate)} ✓`);reset();}
      else setError(quickAddMessage||"Couldn’t save that yet. Your item is still here. Try again.");
    } catch {setError("Couldn’t save that yet. Your item is still here. Try again.");}
    finally {saving.current=false;setBusy(false);}
  };
  function changeKind(next){
    setKind(next);setReview(false);
    if (next!=="regular"&&timing.repeat==="once")setTiming({...timing,repeat:"daily",day:"today",days:[]});
  }
  function applyManual(value) {
    setTiming(value);
    const name=suggestedTitle===null?text:suggestedTitle;
    if(name!==text)setText(name);
    setManual(name);setSeed(null);setSuggestedTitle(null);setReview(false);setError("");
  }
  function editSchedule() {
    setSeed(reading.status==="preview"&&!invalidHabit?{...reading}:null);
    setSuggestedTitle(reading.status==="preview"&&!invalidHabit?reading.title:null);
    setTimingOpen(true);setReview(false);
  }
  const label=kind==="regular"?"Add task":"Add habit";
  return <div ref={form} className={`pl-toybox-capture pl-task-editor pl-task-capture-flow ${compact?"pl-quick-capture-compact":"pl-quick-capture"}`}>
    <div className="pl-task-add-scroll">
    <div className="pl-task-edit-head"><strong>Quick Add</strong></div>
    <label className="pl-task-title-field">{kind==="regular"?"Task name":"Habit name"}
      <input ref={name} value={text} disabled={busy||timingOpen} onChange={e=>{
        setText(e.target.value);setReview(false);setManual(null);setError("");setResult("");
      }} onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent?.isComposing){e.preventDefault();save();}}}
      maxLength={240} placeholder={kind==="regular"?"What needs doing?":"e.g. Walk after lunch"}
      enterKeyHint={needsPreview?"go":"done"} aria-label={kind==="regular"?"Quickly add a task":"Quickly add a habit"}/>
    </label>
    <TaskTypePicker kind={kind} onChange={changeKind} disabled={busy||timingOpen}/>
    <SmallerVersion tiny={tiny} onTiny={setTiny} disabled={busy||timingOpen}/>
    <TaskTimingFields value={timing} kind={kind} today={today} selectedDate={selectedDate} open={timingOpen} setOpen={setTimingOpen}
      disabled={busy} initialDraft={seed} onApply={applyManual} onCancelReview={()=>{setSeed(null);setSuggestedTitle(null);}}/>
    {review&&needsPreview&&<section className="pl-toybox-schedule-preview" aria-label="Quick add schedule preview" tabIndex={-1} ref={reviewFocus}>
      {reading.status==="preview"&&!invalidHabit?<><strong>Check the schedule</strong>
        <p>{reading.title} · {kind==="regular"?"Task":"Habit"}<br/>{timingSummary(reading,selectedDate)}</p>
        <button type="button" className="pl-task-primary" onClick={()=>{setTiming(reading);setText(reading.title);setManual(reading.title);setReview(false);name.current?.focus();}}>Use this schedule</button>
        <button type="button" onClick={editSchedule}>Change schedule</button>
      </>:<><strong>No schedule was saved</strong>
        <p>{invalidHabit?"Habits need a repeating schedule. Choose a repeat or change the type to Task.":"That wording isn’t clear. Keep your text and choose the schedule yourself."}</p>
        <button type="button" onClick={editSchedule}>{invalidHabit?"Choose a repeat":"Keep text and choose schedule"}</button>
      </>}
    </section>}
    {result&&<p role="status" aria-live="polite" className="pl-toybox-capture-result">{result}</p>}
    {error&&<p role="alert" className="pl-toybox-capture-result">{quickAddMessage||error}</p>}
    </div>
    <div className="pl-task-editor-actions">
      <button type="button" onClick={()=>{reset();setResult("");setError("");onCancel?.();}} disabled={busy}>Cancel</button>
      <button type="button" className="pl-task-primary" onClick={save} disabled={busy||!text.trim()||timingOpen}>{busy?"Saving…":needsPreview?"Preview":label}</button>
    </div>
    {!review&&!timingOpen&&<small className="pl-task-capture-tip">Tip: Try “Take out trash every Tuesday”.</small>}
  </div>;
}
