import { HabitStudioContext, RoomContext } from './companion-contexts.js';
import { routineForToday, changeRoutine, undoRoutinePark } from '../habit-routine.mjs';

const kind = task => (window.PlushLifeSchedule.habitTypeForTask?.(task)||task?.habit_type||'regular')==='regular'?'Task':'Habit';

// Use the native top layer so the sheet cannot end up below Today’s fixed
// navigation; the rest of the page is inert while a routine step is open.
function RoutineDialog({titleId,busy,onBack,children}) {
  const dialog=React.useRef(null);
  React.useEffect(()=>{
    const node=dialog.current;
    if(!node)return;
    const previous=document.activeElement;
    if(typeof node.showModal!=='function') {
      // Bundled WebViews support a modal dialog. Fail safely back to Today
      // on an older browser; the already-saved routine stays available.
      onBack(true);return;
    }
    node.showModal();
    return ()=>{
      if(node.open)node.close();
      if(previous?.isConnected)previous.focus?.({preventScroll:true});
    };
  },[]);
  React.useEffect(()=>{
    if(!dialog.current)return;
    // Capacitor Back dispatches an Escape event at the document. An untrusted
    // key doesn't trigger native dialog cancel, so consume that bridge event
    // explicitly rather than navigating/arming app exit underneath the sheet.
    const nativeBack=event=>{
      if(event.target!==document||event.key!=='Escape'||!dialog.current?.open||event.defaultPrevented||event.plushlifeHandled)return;
      event.plushlifeHandled=true;
      event.preventDefault();
      if(!busy)onBack();
    };
    document.addEventListener('keydown',nativeBack,true);
    return ()=>document.removeEventListener('keydown',nativeBack,true);
  },[busy,onBack]);
  return <dialog ref={dialog} className="pl-next-routine pl-routine-sheet" aria-labelledby={titleId}
    onCancel={event=>{event.preventDefault();if(!busy)onBack();}}>
    {children}
  </dialog>;
}

export function ToyboxRoutine({builder=false,rest=false,goToday}) {
  const studio=React.useContext(HabitStudioContext);
  const room=React.useContext(RoomContext);
  const [pick,setPick]=React.useState('');
  const [busy,setBusy]=React.useState(false);
  const [note,setNote]=React.useState('');
  const [parkReceipt,setParkReceipt]=React.useState(null);
  const [openDate,setOpenDate]=React.useState('');
  const titleId=React.useId();
  const lock=React.useRef(false);
  const lighterReceipt=React.useRef(null);
  const heading=React.useRef(null);
  const moveFocus=React.useRef(false);
  const resting=rest||studio?.restDates?.has?.(studio.date)||studio?.restDates?.includes?.(studio.date);
  const {current,available,keys,next}=routineForToday(studio?.state,studio?.date,studio?.rows);
  const step=next&&studio?.rows.find(row=>row?.key===next);
  const nextLabel=keys.slice(keys.indexOf(next)+1).filter(key=>!Object.prototype.hasOwnProperty.call(current?.visits||{},key)).map(key=>studio?.rows.find(row=>row?.key===key)?.label).find(Boolean);
  const finished=!!current&&!next;
  const label=step?.sourceTask?.tiny_label||step?.sourceTask?.soft_label||'';
  React.useEffect(()=>{
    if(moveFocus.current&&heading.current){heading.current.focus();moveFocus.current=false;}
  },[next,current?.paused,finished,openDate]);
  React.useEffect(()=>{setOpenDate('');setNote('');setParkReceipt(null);},[studio?.date,studio?.editableDay,resting]);
  React.useEffect(()=>{
    if(!builder&&studio?.editableDay&&!resting&&current&&studio.consumeRoutineView?.())setOpenDate(studio.date);
  },[builder,studio?.date,studio?.editableDay,resting,!!current]);
  if(!studio||(!builder&&(!studio.editableDay||resting||(!available.length&&!keys.length&&!Object.keys(current?.visits||{}).length))))return null;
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
      if(action==='park'){
        let change;
        moveFocus.current=true;
        const success=studio.update(state=>{
          const nextValue=changeRoutine(state,studio.date,studio.rows,'park',key);
          if(nextValue)change={before:state.routineRun,after:nextValue.routineRun};
          return nextValue;
        });
        if(success){setParkReceipt(change);setNote('This step moved to the end of today’s routine.');return true;}
        moveFocus.current=false;setNote('Couldn’t park this step. Its place is unchanged.');return;
      }
      if(action==='undo-park'){
        moveFocus.current=true;
        const success=studio.update(state=>undoRoutinePark(state,studio.date,parkReceipt));
        setParkReceipt(null);
        if(success){setNote('Step moved back.');return true;}
        moveFocus.current=false;setNote('The routine changed. Its newer order is unchanged.');return;
      }
      setParkReceipt(null);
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
      } else {
        if(receipt)lighterReceipt.current=receipt;
        return true;
      }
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
      {goToday&&canStart&&!finished&&<button type="button" className="pl-next-primary" onClick={()=>{if(current||transition('start','')){studio.requestRoutineView();goToday();}}}>{current?'Continue on Today':'Start on Today'}</button>}
      {studio.message&&<p role="status">{studio.message}</p>}
    </details>;
  }
  const open=openDate===studio.date;
  const back=(unsupported=false)=>{moveFocus.current=false;setOpenDate('');setNote(unsupported===true?'Update your browser or Android System WebView to open the routine. Your place is saved.':'');};
  const launch=async()=>{
    if(lock.current||!studio.isCurrent())return;
    if((current&&!current.paused)||await act(current?'resume':'start','')===true)setOpenDate(studio.date);
  };
  const result=Object.values(current?.visits||{});
  const summaries=[['done','done'],['skip','skipped'],['lighter','lighter'],['already','already done']]
    .map(([value,copy])=>[result.filter(visit=>visit===value).length,copy])
    .filter(([count])=>count>0).map(([count,copy])=>`${count} ${copy}`);
  const stepNumber=keys.indexOf(next)+1;
  const kicker=finished?'Finished for today':current?.paused?'Paused · Your place is saved':current?`Step ${stepNumber} of ${keys.length}`:`${available.length} ${available.length===1?'step':'steps'} today`;
  const launchLabel=finished?'View my routine result':!current?'Start my routine':current.paused?'Resume my routine':'Continue my routine';
  return <>
    <button type="button" className="pl-routine-shortcut" aria-label={launchLabel} aria-haspopup="dialog" disabled={busy} onClick={launch}>
      <span aria-hidden="true" className="pl-routine-shortcut-icon">✿</span><span><strong>My routine</strong><small>{kicker}</small></span>
      <span className="pl-routine-shortcut-action">{finished?'View result':!current?'Start':current.paused?'Resume':'Continue'}</span>
    </button>
    {!open&&note&&<p className="pl-routine-note" role="status">{note}</p>}
    {open&&current&&<RoutineDialog titleId={titleId} busy={busy} onBack={back}>
        <div className="pl-routine-handle" aria-hidden="true" />
        <p className="pl-routine-kicker">My routine · {kicker}</p>
        {finished?
          <><h3 id={titleId} tabIndex="-1" ref={heading}>Routine finished</h3>
            <p>{summaries.length?summaries.join(' · '):'No steps left for today.'}</p>
            {room?.receipt?.total>0&&<p className="pl-routine-reward">Earned today: {room.receipt.total} Stitches</p>}
            <p className="pl-routine-note">Skipped steps don’t carry over. Tomorrow starts fresh.</p></>:
          current.paused?
          <><h3 id={titleId} tabIndex="-1" ref={heading}>My routine is paused</h3>
            <p>Next step: {step?.label}</p>
            <button type="button" className="pl-next-primary" disabled={busy} onClick={()=>act('resume','')}>Resume my routine</button></>:
          <><div className="pl-routine-step"><h3 id={titleId} tabIndex="-1" ref={heading}>{step?.label}</h3>
            {nextLabel&&<p>Next: {nextLabel}</p>}</div>
            <button type="button" className="pl-next-primary" disabled={busy} onClick={()=>act('done',next)}>{studio.done[next]?(nextLabel?'Continue · already done':'Finish · already done'):(nextLabel?'Done · next step':'Done · finish routine')}</button>
            <div className="pl-next-actions">
              {kind(step?.sourceTask)==='Habit'&&label&&<button type="button" disabled={busy} onClick={()=>act('lighter',next)}>{label} · lighter</button>}
              {nextLabel&&<button type="button" disabled={busy} onClick={()=>act('park',next)}>Park for later</button>}
              <button type="button" disabled={busy} onClick={()=>act('skip',next)}>Skip this step</button>
              <button type="button" disabled={busy} onClick={()=>act('pause','')}>Pause routine</button>
            </div></>}
        {!finished&&!current.paused&&parkReceipt&&<button type="button" disabled={busy} onClick={()=>act('undo-park','')}>Undo park</button>}
        {current.last&&(current.visits[current.last]!=='lighter'||lighterReceipt.current?.taskKey===current.last&&lighterReceipt.current?.date===studio.date)&&<button type="button" disabled={busy} onClick={()=>act('undo',current.last)}>Undo last routine step</button>}
        <button type="button" disabled={busy} onClick={back}>Back to Today</button>
        <p role="status" className="pl-routine-note" aria-live="polite">{note||studio.message}</p>
    </RoutineDialog>}
  </>;
}
