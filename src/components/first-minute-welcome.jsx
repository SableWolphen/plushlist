import { WelcomeSensory } from "./welcome-sensory.jsx";
import LivingPlush from "./living-plush.jsx";
import { DialogLayer } from "./dialog-layer.jsx";
import { FIRST_MINUTE_TASK } from "../first-minute.mjs";
import { insertTaskRowOnce } from "../task-add-once.mjs";

// A new starter never overwrites a different draft that already landed.
// On an uncertain response, check even if the next action was "Skip".
export async function saveFirstMinuteStarter(client,{owner,date,dayId,title,current}) {
  if (!current()) return {};
  const task=title?.trim().replace(/\s+/g," ").slice(0,140);
  const row=task ? {
    user_id:owner,task_key:FIRST_MINUTE_TASK,task,detail:"",sort_order:0,is_bonus:false,
    section:"My tasks",day_id:dayId,schedule_type:"once",one_time_date:date,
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
  return {row:data,review:data.task!==task || data.one_time_date!==date};
}

export function FirstMinuteWelcome({onFinish, existing, busy, message, sensoryPreferences}) {
  const [step, setStep] = React.useState("Drink a glass of water");
  const [sensory, setSensory] = React.useState({});
  const changeSensory = (key,value)=>setSensory(old=>({...old,[key]:value}));
  const submit = () => {
    if (!busy && (existing || step.trim())) onFinish({firstMinute:true,tasks:existing ? [] : [step],sensory});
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
          : <label className="pl-first-minute-field">Your first step
            <input value={step} onChange={event=>setStep(event.target.value)} maxLength={140}
              aria-describedby="first-minute-once" enterKeyHint="done"/>
            <small id="first-minute-once">Today only. You can change the suggestion.</small>
          </label>}
        <WelcomeSensory preferences={sensoryPreferences} changes={sensory} onChange={changeSensory}/>
        <p className="pl-first-minute-status" role="status">{message}</p>
        <button type="submit" disabled={!existing&&!step.trim()}>{busy ? "Saving…" : existing ? "Go to Today" : "Add to Today"}</button>
        {!existing && <button type="button" className="pl-welcome-role" onClick={()=>onFinish({firstMinute:true,sensory})}>Skip for now</button>}
      </fieldset>
    </form>
  </DialogLayer>;
}
