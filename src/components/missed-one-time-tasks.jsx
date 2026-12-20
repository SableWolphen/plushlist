import { loadCompletedForCandidateDates, priorOneTimeTasks } from "../missed-one-time-tasks.mjs";

const labelDate=date=>new Date(date+"T12:00:00Z").toLocaleDateString(undefined,{month:"long",day:"numeric",year:"numeric",timeZone:"UTC"});
export function MissedOneTimeTasks({client,owner,tasks,today,editTask}) {
  const candidates=priorOneTimeTasks(tasks,today);
  const dateKey=[...new Set(candidates.map(task=>task.one_time_date))].sort().join(",");
  const [open,setOpen]=React.useState(false);
  const [retry,setRetry]=React.useState(0);
  const [result,setResult]=React.useState(null);
  React.useEffect(()=>{
    if(!open||!dateKey||!owner)return;
    let live=true;
    setResult(null);
    loadCompletedForCandidateDates(client,owner,dateKey.split(",")).then(completed=>{
      if(live)setResult({owner,dateKey,completed});
    }).catch(()=>{
      if(live)setResult({owner,dateKey,failed:true});
    });
    return ()=>{live=false;};
  },[client,owner,dateKey,open,retry]);
  if(!candidates.length)return null;
  const current=result?.owner===owner&&result?.dateKey===dateKey?result:null;
  const missed=current?.completed?candidates.filter(task=>!current.completed.get(task.one_time_date)?.has(task.task_key)):[];
  return <details className="pl-design-card pl-plan-more pl-missed-tasks" open={open} onToggle={event=>{
    const next=event.currentTarget.open;
    if(!next)setResult(null);
    setOpen(next);
  }}>
    <summary>Missed one-time tasks</summary>
    {open&&<div aria-label="Missed one-time tasks" role="region">
      <p>Still need one of these? Pick it to edit its date. Nothing moves automatically.</p>
      {!current?<p role="status">Checking your saved completions…</p>:current.failed?
        <p role="status">Couldn’t check what’s already done. <button type="button" onClick={()=>setRetry(value=>value+1)}>Try again</button></p>:
        !missed.length?<p>Nothing to revisit.</p>:<ul>{missed.map(task=><li key={task.task_key}>
          <button type="button" onClick={()=>editTask(task)} aria-label={"Edit "+(task.task || "Untitled task")}>
            <strong>{task.task || "Untitled task"}</strong><small>Originally {labelDate(task.one_time_date)}</small>
          </button>
        </li>)}</ul>}
    </div>}
  </details>;
}
