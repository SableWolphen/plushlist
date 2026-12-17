import { HabitStudioContext } from './companion-contexts.js';
import { routineForToday, changeRoutine } from '../habit-routine.mjs';

const kind = task => (window.PlushLifeSchedule.habitTypeForTask?.(task)||task?.habit_type||'regular')==='regular'?'Task':'Habit';

export function ToyboxRoutine({builder=false,rest=false,goToday}) {
  const studio=React.useContext(HabitStudioContext);
  const [pick,setPick]=React.useState('');
  const [busy,setBusy]=React.useState(false);
  const [note,setNote]=React.useState('');
  const lock=React.useRef(false);
  const lighterReceipt=React.useRef(null);
  const heading=React.useRef(null);
  const moveFocus=React.useRef(false);
  const resting=rest||studio?.restDates?.has?.(studio.date)||studio?.restDates?.includes?.(studio.date);
  const {current,available,keys,next}=routineForToday(studio?.state,studio?.date,studio?.rows);
  const step=next&&studio?.rows.find(row=>row?.key===next);
  const nextLabel=keys.slice(keys.indexOf(next)+1).filter(key=>!Object.hasOwn(current?.visits||{},key)).map(key=>studio?.rows.find(row=>row?.key===key)?.label).find(Boolean);
  const finished=!!current&&!next;
  const label=step?.sourceTask?.tiny_label||step?.sourceTask?.soft_label||'';
  React.useEffect(()=>{
    if(moveFocus.current&&heading.current){heading.current.focus();moveFocus.current=false;}
  },[next,current?.paused,finished]);
  if(!studio||(!builder&&(!studio.editableDay||resting||(!available.length&&!current))))return null;
  const order=studio.state.routine;
  const canStart=studio.editableDay&&!resting&&available.length>0;
  const transition=(action,key)=>studio.isCurrent()&&studio.update(state=>changeRoutine(state,studio.date,studio.rows,action,key,studio.done));
  const edit=(action,key,shift=0)=>{
    setNote('');
    return studio.update(state=>{
      const selected=state.routine,index=selected.indexOf(key);
      if(action==='add'&&!selected.includes(key)&&selected.length<8&&studio.tasks.some(t=>t.task_key===key))return {...state,routine:[...selected,key]};
      if(action==='remove'&&index>=0)return {...state,routine:selected.filter(item=>item!==key)};
      if(action==='move'&&index>=0&&index+shift>=0&&index+shift<selected.length){
        const reordered=[...selected];
        [reordered[index],reordered[index+shift]]=[reordered[index+shift],reordered[index]];
        return {...state,routine:reordered};
      }
      return null;
    });
  };
  const act=async(action,key)=>{
    if(lock.current||!studio.isCurrent())return;
    lock.current=true;setBusy(true);setNote('');
    try{
      let disposition=action, receipt=null;
      if(action==='done'){
        if(studio.done[key])disposition='already';
        else if(await studio.onToggle?.(key,studio.date,true)!==true){
          if(studio.isCurrent())setNote('That checkmark couldn’t be saved. Try again without losing your place.');
          return;
        }
      }
      if(action==='lighter'){
        receipt=studio.logLighter(key);
        if(!receipt){setNote('Couldn’t save the lighter step. You can try again or skip it.');return;}
      }
      if(action==='undo'&&current?.visits[key]==='lighter'&&!studio.undoEntry(lighterReceipt.current)){
        if(studio.isCurrent())setNote('The lighter log changed. Your newer progress stays.');
        return;
      }
      if(action==='undo'&&current?.visits[key]==='done'&&studio.done[key]&&await studio.onToggle?.(key,studio.date,false)!==true){
        if(studio.isCurrent())setNote('Couldn’t undo the checkmark. Nothing in this routine changed.');
        return;
      }
      if(!studio.isCurrent())return;
      moveFocus.current=true;
      if(!transition(disposition,key)){
        moveFocus.current=false;setNote('Couldn’t update the routine. Your saved steps are still in Today.');
        if(receipt)studio.undoEntry(receipt);
      } else if(receipt) lighterReceipt.current=receipt;
    }catch(_error){if(studio.isCurrent())setNote('Couldn’t update this step. You can retry without losing your place.');}
    finally{lock.current=false;if(studio.isCurrent())setBusy(false);}
  };
  if(builder){
    const choices=studio.tasks.filter(t=>!order.includes(t.task_key));
    return <details className="pl-next-routine">
      <summary>My routine{order.length>0&&` · ${order.length} ${order.length===1?'step':'steps'}`}</summary>
      <p>Choose up to eight tasks or habits. Today walks you through the ones due that day.</p>
      {!!order.length&&<ol aria-label="Routine order">{order.map((key,index)=>{
        const task=studio.tasks.find(t=>t.task_key===key);
        const title=task?.task||'Unavailable step';
        return <li key={key}><span>{title}{task&&<small>{kind(task)}</small>}</span><div>
          <button type="button" disabled={index===0} aria-label={`Move ${title} up`} onClick={()=>edit('move',key,-1)}>↑</button>
          <button type="button" disabled={index===order.length-1} aria-label={`Move ${title} down`} onClick={()=>edit('move',key,1)}>↓</button>
          <button type="button" aria-label={`Remove ${title} from routine`} onClick={()=>edit('remove',key)}>Remove</button>
        </div></li>;
      })}</ol>}
      {choices.length>0&&order.length<8?<form onSubmit={event=>{event.preventDefault();if(pick&&edit('add',pick))setPick('');}}>
        <label>Step to add<select value={pick} onChange={event=>setPick(event.target.value)}><option value="">Choose a task or habit</option>{choices.map(t=><option key={t.task_key} value={t.task_key}>{t.task} · {kind(t)}</option>)}</select></label>
        <button type="submit" disabled={!pick}>Add step</button>
      </form>:!order.length?<p>Add a task or habit first.</p>:null}
      {!!order.length&&<p>Only today’s scheduled steps join the run. Changes apply the next time you start.</p>}
      {resting&&<p>Today is for rest. You can still edit tomorrow’s routine.</p>}
      {goToday&&canStart&&!finished&&<button type="button" className="pl-next-primary" onClick={()=>{if(current||transition('start',''))goToday();}}>{current?'Continue on Today':'Start on Today'}</button>}
      {studio.message&&<p role="status">{studio.message}</p>}
    </details>;
  }
  return <section className="pl-next-routine pl-next-routine-today" aria-label="My routine">
    {!current?<><h3>My routine</h3><button type="button" className="pl-next-primary" onClick={()=>act('start','')}>Start my routine</button></>:finished?
      <><h3 tabIndex="-1" ref={heading}>Routine finished</h3><p>Skipped steps don’t carry over. Tomorrow starts fresh.</p></>:current.paused?
      <><h3 tabIndex="-1" ref={heading}>My routine is paused</h3><button type="button" className="pl-next-primary" onClick={()=>act('resume','')}>Resume my routine</button></>:
      <><p>My routine · Step {keys.indexOf(next)+1} of {keys.length}</p><h3 tabIndex="-1" ref={heading}>{step?.label}</h3>
      {nextLabel&&<p>Next: {nextLabel}</p>}
      <div className="pl-next-actions">
        <button type="button" className="pl-next-primary" disabled={busy} onClick={()=>act('done',next)}>{studio.done[next]?'Continue · already done':'Done · next step'}</button>
        {kind(step?.sourceTask)==='Habit'&&label&&<button type="button" disabled={busy} onClick={()=>act('lighter',next)}>{label} · lighter</button>}
        <button type="button" disabled={busy} onClick={()=>act('skip',next)}>Skip this step</button>
        <button type="button" disabled={busy} onClick={()=>act('pause','')}>Pause routine</button>
      </div></>}
    {current?.last&&(current.visits[current.last]!=='lighter'||lighterReceipt.current?.taskKey===current.last&&lighterReceipt.current?.date===studio.date)&&<button type="button" disabled={busy} onClick={()=>act('undo',current.last)}>Undo last routine step</button>}
    <p role="status" aria-live="polite">{note||studio.message}</p>
  </section>;
}
