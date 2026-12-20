import { applyEditorTiming, editorTimingFromTask, timingSummary } from "../task-editor-model.mjs";
import { readQuickTaskPhrase } from "../quick-task-schedule.mjs";
import { HabitEditGoal } from "./habit-studio.jsx";
import { SmallerVersion, TaskTimingFields, TaskTypePicker } from "./task-timing-fields.jsx";

export function TaskEditSheet({taskKey,draft,update,today,tomorrow,selectedDate,days,sections,sectionsForDay,busy,message,onClose,onSave}) {
  const {useEffect,useRef,useState}=React;
  const [timingOpen,setTimingOpen]=useState(false);
  const [natural,setNatural]=useState("");
  const [review,setReview]=useState(null);
  const dialog=useRef(null),titleRef=useRef(null);
  const kind=draft.habit_type||"regular";
  const timing=editorTimingFromTask(draft);

  useEffect(()=>{
    const node=dialog.current;
    const previous=document.activeElement;
    const viewport=window.visualViewport;
    if (!node) return;
    const fit=()=>{
      const height=viewport?.height||window.innerHeight;
      const width=viewport?.width||window.innerWidth;
      node.style.setProperty("--pl-task-visible-height", Math.floor(height)+"px");
      node.style.setProperty("--pl-task-visible-width", Math.floor(width)+"px");
      node.style.setProperty("--pl-task-visible-left", Math.max(0,viewport?.offsetLeft||0)+"px");
      node.style.setProperty("--pl-task-visible-top", Math.max(0,viewport?.offsetTop||0)+"px");
    };
    fit();
    viewport?.addEventListener("resize",fit);viewport?.addEventListener("scroll",fit);window.addEventListener("resize",fit);
    if (!node.open) node.showModal();
    titleRef.current?.focus({preventScroll:true});
    return ()=>{
      viewport?.removeEventListener("resize",fit);viewport?.removeEventListener("scroll",fit);window.removeEventListener("resize",fit);
      if(node.open)node.close();
      // Restore before the next keyboard action can move focus.
      if(previous?.isConnected)previous.focus({preventScroll:true});
    };
  },[]);

  const preview=()=>{
    const input=natural.trim();
    const parsed=input?readQuickTaskPhrase("Item "+input):{status:"plain"};
    if(parsed.status!=="preview" || parsed.title!=="Item" || (kind!=="regular"&&timing.repeat!=="once"&&parsed.repeat==="once")){
      setReview({recognized:false,summary:"This schedule isn’t clear or supported here. Your schedule didn’t change. You can choose a schedule below."});
      return;
    }
    const choice=parsed.repeat==="once"?{...parsed,day:"date",date:parsed.day==="tomorrow"?tomorrow:today}:parsed;
    const value={...choice,reminder:choice.reminder||timing.reminder};
    setReview({recognized:true,summary:timingSummary(value,selectedDate),value});
  };
  const applyPreview=value=>{
    const choice=review?.value;
    if(!choice) return value;
    setReview(null);
    return {...choice,reminder:choice.reminder||value.reminder||""};
  };
  const incompleteHabit=kind!=="regular"&&timing.repeat==="once"&&draft.entryKind!==kind;

  return <dialog className="pl-task-edit-dialog pl-task-editor" aria-labelledby="pl-task-edit-title" ref={dialog}
    onCancel={e=>{e.preventDefault();if(!busy)onClose();}} onKeyDown={e=>{if(e.key==="Escape"&&!e.defaultPrevented){e.preventDefault();e.stopPropagation();if(!busy)onClose();}}}>
    <div className="pl-task-edit-paper">
      <header className="pl-task-edit-head">
        <h2 id="pl-task-edit-title" ref={titleRef} tabIndex={-1} autoFocus>{kind==="regular"?"Edit task":"Edit habit"}</h2>
        <button type="button" className="pl-task-edit-close" aria-label="Close task editor" onClick={onClose} disabled={busy}>×</button>
      </header>
      <div className="pl-task-edit-scroll">
        <label className="pl-task-title-field">{kind==="regular"?"Task name":"Habit name"}
          <input value={draft.task||""} onChange={e=>update({task:e.target.value})} disabled={busy}
            maxLength={240} aria-label="Task name" enterKeyHint="done"/>
        </label>
        <TaskTypePicker kind={kind} onChange={next=>update({habit_type:next})} disabled={busy||timingOpen}/>
        <SmallerVersion tiny={draft.tiny_label||""} soft={draft.soft_label||""} onTiny={next=>update({tiny_label:next})}
          onSoft={next=>update({soft_label:next})} disabled={busy}/>
        <TaskTimingFields edit kind={kind} value={timing} today={today} tomorrow={tomorrow} selectedDate={selectedDate}
          open={timingOpen} setOpen={setTimingOpen} onApply={next=>update(row=>applyEditorTiming(row,next,today,selectedDate))}
          disabled={busy} naturalField={{value:natural,set:text=>{setNatural(text);setReview(null);}}} onReview={preview} review={review}
          onApplyReview={applyPreview} onCancelReview={()=>setReview(null)}/>
        {taskKey&&<HabitEditGoal taskKey={taskKey} allowNew={kind!=="regular"}/>}
        {incompleteHabit&&<p role="status">Habits need a repeating schedule. Choose one before saving this change.</p>}
        <details className="pl-task-fold">
          <summary><span>More options</span><small>List, group, why it matters and length</small></summary>
          <label>List<select aria-label="Choose task list" value={draft.day_id} onChange={e=>{
            const next=e.target.value;update(row=>({...row,day_id:next,section:sectionsForDay(next)[0]||row.section}));
          }} disabled={busy}><option value="daily">Every day</option>{days.map(d=><option key={d.id} value={d.id}>{d.title||d.label}</option>)}</select></label>
          <label>Group<select aria-label="Choose section" value={draft.section} onChange={e=>update({section:e.target.value})} disabled={busy}>
            {sections.map(section=><option key={section} value={section}>{section}</option>)}
            {draft.section&&draft.section!=="__custom__"&&!sections.includes(draft.section)&&<option value={draft.section}>{draft.section}</option>}
            <option value="__custom__">Create a custom section…</option>
          </select></label>
          {draft.section==="__custom__"&&<label>New section name<input maxLength={120} value={draft.custom_section||""}
            onChange={e=>update({custom_section:e.target.value})} disabled={busy}/></label>}
          <label>Why it matters · optional<input aria-label="Why this task matters" maxLength={300} value={draft.why_note||""} onChange={e=>update({why_note:e.target.value})} disabled={busy}/></label>
          <label>Minutes<input aria-label="Estimated minutes" type="number" min="1" max="1440" value={draft.estimated_minutes||""}
            onChange={e=>update({estimated_minutes:e.target.value})} disabled={busy}/></label>
          <label className="pl-task-check-label"><input type="checkbox" checked={!!draft.is_bonus} onChange={e=>update({is_bonus:e.target.checked})} disabled={busy}/> Optional / bonus task</label>
          <label className="pl-task-check-label"><input type="checkbox" checked={!!draft.essential_on_low_capacity}
            onChange={e=>update({essential_on_low_capacity:e.target.checked})} disabled={busy}/> Keep on Tiny and Recovery days</label>
        </details>
      </div>
      <footer className="pl-task-edit-footer">
        {message&&<div role="status" aria-live="polite">{message}</div>}
        <div className="pl-task-editor-actions">
          <button type="button" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="pl-task-primary" onClick={onSave} disabled={busy||timingOpen||incompleteHabit||!draft.task?.trim()}>{busy?"Saving…":"Save changes"}</button>
        </div>
      </footer>
    </div>
  </dialog>;
}
