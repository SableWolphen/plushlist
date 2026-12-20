import { blocks, suggestedRoutine } from "../day-guide.mjs";
import { startFocusTimer } from "../focus-event.js";
import { nextLocalDate } from "../gentle-day.js";

const modes=["Plan my day","Overwhelmed","Low energy","Routines","Reschedule"];
export default function DayGuide({rows,today,dayType,completed,move,close,room,startHostRef}) {
  const [mode,choose]=React.useState(dayType==="rest"?"Routines":"Plan my day");
  const [minutes,setTime]=React.useState(15);
  const [evening,setEvening]=React.useState(new Date().getHours()>=17);
  const [confirm,ask]=React.useState("");
  const [pending,wait]=React.useState(false);
  const [message,say]=React.useState("");
  const dialog=React.useRef(null);
  React.useEffect(()=>{const el=dialog.current;el.showModal();return ()=>el.close()},[]);
  const plan=blocks(rows,minutes,mode,dayType,completed);
  const movable=rows.filter(r=>r.sourceTask?.schedule_type==="once"&&r.sourceTask.one_time_date===today);
  const routine=suggestedRoutine(rows,evening,dayType,completed);
  const tomorrowLabel=new Date(nextLocalDate(today)+"T12:00:00").toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"});
  async function reschedule(row) {
    wait(true);
    try {
      const ok=await move(row.key,today);
      say(ok ? row.label+" moved to tomorrow." : "Couldn’t verify the move. Refresh your list before trying again.");
    } catch {say("Check your connection and refresh your list.")}
    finally {wait(false);ask("");}
  }
  return <dialog aria-label="Help me decide" ref={dialog} className="pl-guide-sheet" onCancel={e=>{e.preventDefault();close()}}>
    <div className="pl-guide-head"><strong>Help me decide</strong><button type="button" onClick={close}>Close</button></div>
    <div className="pl-guide-options">{modes.map(m=><button type="button" disabled={pending} key={m} aria-pressed={m===mode} onClick={()=>{choose(m);ask("");say("")}}>{m}</button>)}</div>
    {mode==="Reschedule" ? <>
      <p>Only unfinished one-time tasks for today can move to tomorrow ({tomorrowLabel}).</p>
      {!movable.length&&<p>Nothing needs moving.</p>}
      {movable.map(row=><div className="pl-guide-item" key={row.key}><strong>{row.label}</strong>
        {confirm===row.key?<div className="pl-guide-options"><button type="button" disabled={pending} onClick={()=>reschedule(row)}>Confirm move</button><button type="button" disabled={pending} onClick={()=>ask("")}>Keep today</button></div>:<button type="button" disabled={pending} onClick={()=>ask(row.key)}>Move to tomorrow</button>}
      </div>)}
    </> : mode==="Routines" ? <>
      <div className="pl-guide-options">{["Morning","Evening"].map((m,i)=><button type="button" key={m} aria-pressed={evening===!!i} onClick={()=>setEvening(!!i)}>{m}</button>)}</div>
      <ol>{routine.map((item,i)=><li key={i}>{item}</li>)}</ol>
      {room&&<button type="button" onClick={()=>{close();room.open(evening?"Calm":"Room")}}>{evening?"Wind down with my plush":"Visit my plush"}</button>}
    </> : mode==="Low energy" && startHostRef ? <div ref={startHostRef} className="pl-guide-start-slot"/> : <>
      {mode!=="Low energy"&&<label>Time available <select value={minutes} onChange={e=>setTime(Number(e.target.value))}>{[5,10,15,20,30].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label>}
      <p>{mode==="Overwhelmed"?"Three priorities at most. One is enough.":mode==="Low energy"?"Just two minutes. Stop whenever you like.":"Start now and stop when the time is up. Longer tasks can continue later."}</p>
      {!plan.length&&<p>{dayType==="rest"?"Rest is the plan.":"You can stop here for today."}</p>}
      {plan.map(({row,start,end,steps})=><article className="pl-guide-item" key={row.key}>
        <small>Minutes {start}–{end}</small><strong>{row.label}</strong>
        <details><summary>Break it down</summary><ol>{steps.map((s,i)=><li key={i}>{s}</li>)}</ol></details>
        <button type="button" aria-label={`Focus for ${end-start} ${end-start===1?"minute":"minutes"}: ${row.label}`} onClick={()=>{close();startFocusTimer({minutes:end-start,taskLabel:row.label,step:steps[0],taskKey:row.key,date:today})}}>Focus for {end-start} {end-start===1?"minute":"minutes"}</button>
      </article>)}
    </>}
    <p role="status">{message}</p>
    <small>These suggestions are made on this device. A task moves only when you confirm.</small>
  </dialog>;
}
