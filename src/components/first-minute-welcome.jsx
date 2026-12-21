import { WelcomeSensory } from "./welcome-sensory.jsx";
import LivingPlush from "./living-plush.jsx";
import { DialogLayer } from "./dialog-layer.jsx";
import { FIRST_MINUTE_TASK, FIRST_MINUTE_ROUTINE, isFirstMinuteRoutine } from "../first-minute.mjs";
import { taskEditorKinds } from "../task-editor-model.mjs";
import { insertTaskRowOnce } from "../task-add-once.mjs";

// The preset and custom entry share a primary-key slot. The preset is one
// atomic insert: concurrent offers or a lost reply cannot stack both choices.
export async function saveFirstMinuteStarter(client,{owner,date,dayId,title,kind="regular",tinyLabel="",routine=false,current}) {
  if (!current()) return {};
  const task=title?.trim().replace(/\s+/g," ").slice(0,140);
  const repeat=kind==="build"||kind==="reduce";
  const tiny=String(tinyLabel||"").trim().slice(0,240)||null;
  const requested=routine ? FIRST_MINUTE_ROUTINE.map(({key,group,title,tiny},index)=>({
    user_id:owner,task_key:key,task:title,detail:"[[plushlist-habit:build]]",sort_order:index,is_bonus:false,
    section:group,day_id:"daily",schedule_type:"weekly",one_time_date:null,tiny_label:tiny,
  })) : task ? [{
    user_id:owner,task_key:FIRST_MINUTE_TASK,task,detail:repeat?`[[plushlist-habit:${kind}]]`:"",sort_order:0,is_bonus:false,
    section:repeat?"Every day":"My tasks",day_id:repeat?"daily":dayId,schedule_type:repeat?"weekly":"once",one_time_date:repeat?null:date,tiny_label:tiny,
  }] : [];
  if (requested.length) {
    const result=await insertTaskRowOnce(value=>client.from("tracker_tasks").insert(value),routine?requested:requested[0]);
    if (!current()) return {};
    if (result.ok && !result.alreadySaved) return {rows:requested};
  }
  // Check the shared slot first, even on Skip after an uncertain response.
  const read=key=>client.from("tracker_tasks").select("*").eq("user_id",owner).eq("task_key",key).maybeSingle();
  const valid=(response,key)=>!response.error&&(!response.data||(response.data.user_id===owner&&response.data.task_key===key));
  const first=await read(FIRST_MINUTE_TASK);
  if (!current()) return {};
  if (!valid(first,FIRST_MINUTE_TASK)) return {message:"Couldn’t check if your step saved. Please try again."};
  if (!first.data) return requested.length ? {message:"Couldn’t save your step yet. Try again or skip for now."} : {};
  const secondary=await Promise.all(FIRST_MINUTE_ROUTINE.slice(1).map(entry=>read(entry.key)));
  if (!current()) return {};
  if (secondary.some((response,index)=>!valid(response,FIRST_MINUTE_ROUTINE[index+1].key)))
    return {message:"Couldn’t check if your step saved. Please try again."};
  const rows=[first.data,...secondary.map(response=>response.data).filter(Boolean)];
  const review=rows.length!==requested.length || rows.some((row,index)=>{
    const expected=requested[index];
    return !expected || row.task_key!==expected.task_key || row.task!==expected.task || row.one_time_date!==expected.one_time_date ||
      row.schedule_type!==expected.schedule_type || (row.detail||"")!==expected.detail || (row.tiny_label||null)!==expected.tiny_label;
  });
  return {rows,review};
}

export function FirstMinuteWelcome({onFinish, existing=[], busy, message, sensoryPreferences}) {
  const [custom,setCustom]=React.useState(false);
  const hasExisting=existing.length>0;
  const [stepDraft, setStepDraft] = React.useState(null);
  const [kind,setKind]=React.useState("regular");
  const step=stepDraft??(kind==="reduce"?"Drink less soda":"Drink a glass of water");
  const [tinyLabel,setTinyLabel]=React.useState("");
  const [sensory, setSensory] = React.useState({});
  const changeSensory = (key,value)=>setSensory(old=>({...old,[key]:value}));
  const submit = () => {
    if (!busy && (hasExisting || !custom || step.trim())) onFinish({firstMinute:true,tasks:!hasExisting&&custom?[step]:[],starterRoutine:!hasExisting&&!custom,starterKind:kind,starterTiny:tinyLabel,sensory});
  };
  return <DialogLayer aria-labelledby="first-minute-title" className="pl-welcome pl-first-minute">
    <form onSubmit={event=>{event.preventDefault();submit();}}>
      <header className="pl-first-minute-header">
        <span className="pl-first-minute-brand">Plush<b>Life</b></span>
        {!hasExisting && <button type="button" className="pl-welcome-role" disabled={busy} onClick={()=>onFinish({firstMinute:true,sensory})}>Skip for now</button>}
      </header>
      <div className="pl-first-minute-hero">
        <div className="pl-first-minute-plush"><LivingPlush preview=""/></div>
        <div className="pl-first-minute-intro">
          <small>Your first minute</small>
          <h2 id="first-minute-title" tabIndex="-1">Start with one small step</h2>
          <p>Choose a starter or skip to Today. Your plush will cheer for your first checkmark.</p>
        </div>
      </div>
      <fieldset className="pl-first-minute-card" disabled={busy}>
        {hasExisting ? <p>{isFirstMinuteRoutine(existing) ? "Your starter routine is saved." : <>Your first step is saved: <strong>{existing[0].task}</strong>.</>} You can edit it in Plan.</p>
          : !custom ? <>
            <ul className="pl-first-minute-routine" aria-label="Starter routine">
              {FIRST_MINUTE_ROUTINE.map(({key,icon,group,title})=><li key={key}><span aria-hidden="true">{icon}</span><div><small>{group}</small><strong>{title}</strong></div></li>)}
            </ul>
            <small className="pl-first-minute-routine-note">Repeats daily. Edit anytime in Plan. No reminders added.</small>
          </> : <>
            <div className="pl-first-minute-kind" role="group" aria-label="What are you adding?">
              {taskEditorKinds.map(([value,label])=><button key={value} type="button" aria-pressed={kind===value} onClick={()=>setKind(value)}>{label}</button>)}
            </div>
            <label className="pl-first-minute-field"><span id="first-minute-step-label">Your first step</span>
            <input value={step} onChange={event=>setStepDraft(event.target.value)} maxLength={140}
              aria-labelledby="first-minute-step-label" aria-describedby="first-minute-once" enterKeyHint="done"/>
            <small id="first-minute-once">{kind==="regular" ? "Today only. You can change the suggestion." : "Repeats daily. Change it any time in Plan."}</small>
          </label>
          <label className="pl-first-minute-field">Tiny version (optional)
            <input value={tinyLabel} onChange={event=>setTinyLabel(event.target.value)} maxLength={240} placeholder={kind==="reduce"?"e.g. Swap the next soda":"e.g. Take one sip"}/>
          </label>
          </>}
        <WelcomeSensory preferences={sensoryPreferences} changes={sensory} onChange={changeSensory}/>
        <p className="pl-first-minute-status" role="status">{message}</p>
        <button type="submit" disabled={!hasExisting&&custom&&!step.trim()}>{busy ? "Saving…" : hasExisting ? "Go to Today" : custom ? "Add to Today" : "Use this routine"}</button>
        {!hasExisting && <button type="button" className="pl-welcome-role" onClick={()=>setCustom(value=>!value)}>{custom?"See starter routine":"Start with one step instead"}</button>}
      </fieldset>
    </form>
  </DialogLayer>;
}
