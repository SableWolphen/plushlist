import { HabitStudioContext } from './companion-contexts.js';

export function ToyboxHabitAmount({taskKey}) {
  const studio=React.useContext(HabitStudioContext), goal=studio?.state.goals[taskKey];
  const log=studio?.state.logs[studio.date]?.[taskKey];
  const task=studio?.tasks.find(t=>t.task_key===taskKey);
  const [value,setValue]=React.useState(log?.unit===goal?.unit?log?.amount??'':'');
  const [receipt,setReceipt]=React.useState(null);
  const [status,setStatus]=React.useState('');
  const open=React.useRef(null);
  const amount=React.useRef(null);
  React.useEffect(()=>{setValue(log?.unit===goal?.unit?log?.amount??'':'');},[log?.unit,log?.amount,goal?.unit,studio?.date]);
  if(!goal||!studio.editableDay)return null;
  const smaller=task?.tiny_label||task?.soft_label;
  const unit=goal.unit;
  const save=(entry,action)=>{
    if(!entry){setStatus('Couldn’t save that here. Check the amount and try again.');return;}
    setReceipt(entry);
    setStatus(action==='lighter'?'Saved the lighter version. Not marked done.':entry.entry.minimum?'Amount saved. Target met; checkmark unchanged.':'Partial amount saved. Not marked done.');
  };
  return <details ref={open} className="pl-next-amount">
    <summary>Log amount{log?.lighter&&log.amount==null?' · lighter saved':log?.amount!=null?` · ${log.amount} ${log.unit}`:''}</summary>
    <form onSubmit={event=>{event.preventDefault();save(studio.logGoal(taskKey,value),'amount');}}>
      <label>Amount in {unit}<input ref={amount} type="number" inputMode="decimal" min="0" max="100000" step="any" required value={value} onChange={event=>setValue(event.target.value)}/></label>
      <p>{goal.direction==='at_most'?'Limit':'Goal'}: {goal.minimum} {unit}. A smaller amount can still be logged.</p>
      {log?.unit&&log.unit!==unit&&<p>The previous amount is saved in {log.unit}; it won’t be converted.</p>}
      <div className="pl-next-actions"><button type="submit" className="pl-next-primary">Save amount</button>
      {smaller&&<button type="button" onClick={()=>save(studio.logLighter(taskKey),'lighter')}>Log lighter: {smaller}</button>}</div>
    </form>
    {receipt&&<button type="button" onClick={()=>{const changed=studio.undoEntry(receipt);setReceipt(null);setStatus(changed?'Latest log undone.':'This log changed since saving. The newer entry stays.');amount.current?.focus();}}>Undo this log</button>}
    <p role="status" aria-live="polite">{status}</p>
    <p>Private on this device. Not shared with a Guardian.</p>
  </details>;
}
