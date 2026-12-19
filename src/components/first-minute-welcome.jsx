import { WelcomeSensory } from "./welcome-sensory.jsx";
import LivingPlush from "./living-plush.jsx";
import { DialogLayer } from "./dialog-layer.jsx";
import { FIRST_MINUTE_TASK } from "../first-minute.mjs";
import { insertTaskRowOnce } from "../task-add-once.mjs";

// A new starter never overwrites a different draft that already landed.
// On an uncertain response, check even if the next action was "Skip".
export async function saveFirstMinuteStarter(client,{owner,date,dayId,title,kind="regular",tinyLabel="",current}) {
  if (!current()) return {};
  const task=title?.trim().replace(/\s+/g," ").slice(0,140);
  const repeat=kind==="build";
  const tiny=String(tinyLabel||"").trim().slice(0,240)||null;
  const row=task ? {
    user_id:owner,task_key:FIRST_MINUTE_TASK,task,detail:repeat?"[[plushlist-habit:build]]":"",sort_order:0,is_bonus:false,
    section:repeat?"Every day":"My tasks",day_id:repeat?"daily":dayId,schedule_type:repeat?"weekly":"once",one_time_date:repeat?null:date,tiny_label:tiny,
  } : null;
  if (row) {
    const result=await insertTaskRowOnce(value=>client.from("tracker_tasks").insert(value),row);
    if (!current()) return {};
    if (result.ok && !result.alreadySaved) return {row};
  }
  const {data,error}=await client.from("tracker_tasks").select("*").eq("user_id",owner).eq("task_key",FIRST_MINUTE_TASK).maybeSingle();
  if (!current()) return {};
  if (error || (data && (data.user_id!==owner || data.task_key!==FIRST_MINUTE_TASK)))
    return {message:"Couldn’t check if your step saved. Please try again."};
  if (!data) return row ? {message:"Couldn’t save your step yet. Try again or skip for now."} : {};
  return {row:data,review:!row || data.task!==row.task || data.one_time_date!==row.one_time_date || data.schedule_type!==row.schedule_type || (data.tiny_label||null)!==row.tiny_label};
}

export function FirstMinuteWelcome({onFinish, existing, busy, message, sensoryPreferences}) {
  const [step, setStep] = React.useState("Drink a glass of water");
  const [kind,setKind]=React.useState("regular");
  const [tinyLabel,setTinyLabel]=React.useState("");
  const [sensory, setSensory] = React.useState({});
  const changeSensory = (key,value)=>setSensory(old=>({...old,[key]:value}));
  const submit = () => {
    if (!busy && (existing || step.trim())) onFinish({firstMinute:true,tasks:existing ? [] : [step],starterKind:kind,starterTiny:tinyLabel,sensory});
  };
  return <DialogLayer aria-labelledby="first-minute-title" className="pl-welcome pl-first-minute">
    <form onSubmit={event=>{event.preventDefault();submit();}}>
      <header className="pl-first-minute-brand">Plush<b>Life</b></header>
      <div className="pl-first-minute-hero">
        <div className="pl-first-minute-plush"><LivingPlush preview=""/></div>
        <small>Your first minute</small>
        <h2 id="first-minute-title" tabIndex="-1">Start with one small step</h2>
        <p>Pick something you can do today. Your plush will cheer when you check it off.</p>
      </div>
      <fieldset className="pl-first-minute-card" disabled={busy}>
        {existing ? <p>Your first step is saved: <strong>{existing.task}</strong>. You can edit it in Plan.</p>
          : <>
            <div className="pl-first-minute-kind" role="group" aria-label="What are you adding?">
              <button type="button" aria-pressed={kind==="regular"} onClick={()=>setKind("regular")}>Task</button>
              <button type="button" aria-pressed={kind==="build"} onClick={()=>setKind("build")}>Habit</button>
            </div>
            <label className="pl-first-minute-field"><span id="first-minute-step-label">Your first step</span>
            <input value={step} onChange={event=>setStep(event.target.value)} maxLength={140}
              aria-labelledby="first-minute-step-label" aria-describedby="first-minute-once" enterKeyHint="done"/>
            <small id="first-minute-once">{kind==="build" ? "Repeats daily. Change it any time in Plan." : "Today only. You can change the suggestion."}</small>
          </label>
          <label className="pl-first-minute-field">Tiny version (optional)
            <input value={tinyLabel} onChange={event=>setTinyLabel(event.target.value)} maxLength={240} placeholder="e.g. Take one sip"/>
          </label>
          </>}
        <WelcomeSensory preferences={sensoryPreferences} changes={sensory} onChange={changeSensory}/>
        <p className="pl-first-minute-status" role="status">{message}</p>
        <button type="submit" disabled={!existing&&!step.trim()}>{busy ? "Saving…" : existing ? "Go to Today" : "Add to Today"}</button>
        {!existing && <button type="button" className="pl-welcome-role" onClick={()=>onFinish({firstMinute:true,sensory})}>Skip for now</button>}
      </fieldset>
    </form>
  </DialogLayer>;
}
