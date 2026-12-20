import { deviceStorage } from '../private-save.js';
import { readStudio, updateStudio, defaultGoal, validateGoal, goalResult, shiftDate } from '../habit-studio-model.js';
import { SafePanelRegion } from "./shared.jsx";
import { HabitStudioContext } from "./companion-contexts.js";
export { HabitStudioContext };
const Routine=React.lazy(()=>import('./toybox-routine.jsx').then(module=>({default:module.ToyboxRoutine})));
const Amount=React.lazy(()=>import('./toybox-habit-amount.jsx').then(module=>({default:module.ToyboxHabitAmount})));
export function HabitRoutineEntry(props) {
  const studio=React.useContext(HabitStudioContext);
  if(!studio||(!props.builder&&(!studio.editableDay||props.rest||(!studio.state.routine.length&&studio.state.routineRun?.date!==studio.date))))return null;
  return <SafePanelRegion label="My routine"><React.Suspense fallback={null}><Routine {...props}/></React.Suspense></SafePanelRegion>;
}
export function useHabitRoutineFocus(date,rows,rest) {
  const studio=React.useContext(HabitStudioContext), run=studio?.state.routineRun;
  return studio?.editableDay&&!rest&&!!run&&run.date===date&&!run.paused&&
    run.keys.some(key=>!Object.prototype.hasOwnProperty.call(run.visits,key)&&rows.some(row=>row?.key===key));
}
export function HabitAmountEntry({taskKey}) {
  const studio=React.useContext(HabitStudioContext);
  return studio?.editableDay&&studio.state.goals[taskKey]
    ? <SafePanelRegion label="Log amount"><React.Suspense fallback={null}><Amount key={studio.date} taskKey={taskKey}/></React.Suspense></SafePanelRegion> : null;
}
const EditorGoal=React.lazy(()=>import('./habit-studio-core.jsx').then(module=>({default:module.HabitEditorGoal})));
export function HabitEditGoal({taskKey,allowNew=true}) {
  const studio=React.useContext(HabitStudioContext);
  if(!allowNew&&!studio?.state.goals[taskKey])return null;
  return <SafePanelRegion label="Goal or cue"><React.Suspense fallback={<small role="status">Opening goal or cue…</small>}><EditorGoal taskKey={taskKey}/></React.Suspense></SafePanelRegion>;
}
const Core=React.lazy(()=>import('./habit-studio-core.jsx').then(module=>({default:module.HabitStudioCore})));
export function HabitStudioProvider({userId,tasks=[],rows=[],done={},history=[],restDates=[],date,editableDay=true,onToggle,children}) {
  const key=`plushlife:habit-studio:${userId}:v1`;
  const [state,setState]=React.useState(()=>readStudio(deviceStorage(),key));
  const [message,setMessage]=React.useState('');
  const routineView=React.useRef('');
  const latest=React.useRef({key,date,editableDay});
  latest.current={key,date,editableDay};
  const mounted=React.useRef(true);
  React.useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const isCurrent=()=>mounted.current&&latest.current.key===key&&latest.current.date===date&&latest.current.editableDay;
  // A Plan button may explicitly request Today’s sheet. This is UI only:
  // it cannot survive reload, cross an account/date, or start another run.
  const requestRoutineView=()=>{if(isCurrent())routineView.current=date;};
  const consumeRoutineView=()=>{
    const requested=routineView.current;
    routineView.current='';
    return requested===date&&isCurrent();
  };
  React.useEffect(()=>{if(routineView.current!==date||!editableDay)routineView.current='';},[date,editableDay]);
  const update=change=>{
    if(!mounted.current||latest.current.key!==key)return false;
    let checked=false,accepted=false;
    const clean=updateStudio(deviceStorage(),key,value=>{checked=true;const next=change(value);accepted=!!next;return next;});
    if(!clean){if(!checked||accepted)setMessage('Couldn’t save on this device. Your previous choices are safe.');return false;}
    setState(clean);setMessage('Saved on this device only.');return true;
  };
  React.useEffect(()=>{
    const refresh=event=>{if(event.key===key)setState(readStudio(deviceStorage(),key));};
    const imported=event=>{if(event.detail?.owner===userId)setState(readStudio(deviceStorage(),key));};
    setState(readStudio(deviceStorage(),key));setMessage('');
    window.addEventListener('storage',refresh);
    window.addEventListener('plushlife:habit-transfer',imported);
    return()=>{window.removeEventListener('storage',refresh);window.removeEventListener('plushlife:habit-transfer',imported);};
  },[key,userId]);
  const active=tasks.filter(task=>!task.archived_at);
  const saveGoal=(taskKey,value)=>update(current=>{
    const error=validateGoal(value,taskKey,current.goals);
    if(error){setMessage(error);return null;}
    const old=current.goals[taskKey],goal={...value,created:old?.created||date};
    if(goal.weeklyMode==='calendar'&&Number(goal.weeklyTarget)>0){
      goal.weeklySince=old?.weeklyMode==='calendar'&&Number(old.weeklyTarget)===Number(goal.weeklyTarget)?old?.weeklySince||date:date;
    }else{
      delete goal.weeklySince;
      delete goal.weeklyMode;
    }
    return {...current,goals:{...current.goals,[taskKey]:goal}};
  });
  const updateEntry=(taskKey,build)=>{
    if(!isCurrent()||!rows.some(row=>row?.key===taskKey)){setMessage('Log progress from today’s scheduled list.');return null;}
    let receipt;
    const saved=update(current=>{
      const before=current.logs[date]?.[taskKey],goal=current.goals[taskKey]||defaultGoal(active.find(t=>t.task_key===taskKey));
      const entry=build(goal,before);
      if(!entry)return null;
      receipt={before,entry,date,taskKey};
      return {...current,logs:{...current.logs,[date]:{...current.logs[date],[taskKey]:entry}}};
    });
    return saved?receipt:null;
  };
  const logGoal=(taskKey,amount,note='')=>{
    if((typeof amount!=='number'&&typeof amount!=='string')||String(amount).trim()===''||!Number.isFinite(Number(amount))||Number(amount)<0||Number(amount)>100000){
      setMessage('Enter an amount between 0 and 100,000.');return null;
    }
    return updateEntry(taskKey,goal=>({amount:Number(amount),...goalResult(goal,Number(amount)),unit:goal.unit,note,at:new Date().toISOString()}));
  };
  const logLighter=(taskKey)=>updateEntry(taskKey,(_goal,before)=>({
    amount:before?.amount??null,minimum:before?.minimum===true,stretch:before?.stretch===true,
    unit:before?.unit||'',note:before?.note||'',lighter:true,at:new Date().toISOString()
  }));
  const undoEntry=receipt=>receipt?.date===date&&isCurrent()&&update(current=>{
    const day={...current.logs[date]},latest=day[receipt.taskKey];
    if(!latest||latest.at!==receipt.entry.at||
      ['amount','minimum','stretch','unit','note','lighter'].some(field=>(latest[field]||false)!==(receipt.entry[field]||false)))return null;
    if(receipt.before)day[receipt.taskKey]=receipt.before;else delete day[receipt.taskKey];
    return {...current,logs:{...current.logs,[date]:day}};
  });
  const beginExperiment=(taskKey,change)=>{if(!change.trim()){setMessage('Choose one change to try.');return false;}return update(current=>{
    if(current.experiments.some(e=>e.taskKey===taskKey&&e.status==='active')){setMessage('Finish or stop the current experiment for this habit first.');return null;}
    return {...current,experiments:[{id:crypto.randomUUID(),taskKey,change:change.trim(),start:date,end:shiftDate(date,6),status:'active'},...current.experiments]};
  });};
  const scheduled=(task,date)=>window.PlushLifeSchedule.taskIsScheduledForDate(task,date)&&!(task.paused_since&&date>=task.paused_since&&(!task.paused_until||date<=task.paused_until));
  const currentHistory=!editableDay?history:[...history.filter(h=>h.progress_date!==date),{progress_date:date,completed_keys:Object.keys(done).filter(key=>done[key])}];
  const value={state,message,update,saveGoal,logGoal,logLighter,undoEntry,beginExperiment,tasks:active,rows,done,history:currentHistory,restDates,date,editableDay,scheduled,onToggle,isCurrent,requestRoutineView,consumeRoutineView};
  return <HabitStudioContext.Provider value={value}>{children}</HabitStudioContext.Provider>;
}
export function HabitStudio({initialTab='plan',compact=false,plan=false,toolsOnly=false,onEditHabit}) {
  const [open,setOpen]=React.useState(!compact);
  if(compact&&!open)return <button type="button" className="pl-studio-door" onClick={()=>setOpen(true)}><span>{toolsOnly?'Habit tools':plan?'Habit goals':'🌱 My Habit Studio'}</span><small>{toolsOnly?'Weekly notes and small experiments':plan?'Amounts and days per week':'Small goals, weekly reviews & routines'}</small><span aria-hidden="true">›</span></button>;
  return <SafePanelRegion label="Habit goals"><React.Suspense fallback={<div role="status" className="pl-studio-loading">Opening your little routines…</div>}><Core initialTab={toolsOnly?"week":initialTab} plan={plan} toolsOnly={toolsOnly} onEditHabit={onEditHabit}/></React.Suspense></SafePanelRegion>;
}
export function HabitGoalCaption({taskKey,fallbackGoal,compact=false}) {
  const studio=React.useContext(HabitStudioContext);const goal=studio?.state.goals[taskKey];
  if(!goal){
    if(!fallbackGoal || fallbackGoal.target == null || !Number.isFinite(Number(fallbackGoal.target)))return null;
    return <small className="pl-goal-caption">Goal: {fallbackGoal.target} {fallbackGoal.unit}{fallbackGoal.value != null && Number.isFinite(Number(fallbackGoal.value)) ? ` · Progress: ${fallbackGoal.value}` : ''}</small>;
  }
  const anchor=studio.tasks.find(task=>task.task_key===goal.afterTask)?.task;
  const log=studio.editableDay !== false ? studio.state.logs[studio.date]?.[taskKey] : null;
  if(compact)return <small className="pl-goal-caption">{goal.direction==='at_most'?'Limit':'Goal'}: {goal.minimum} {goal.unit}{goal.cue?` · ${goal.cue}`:anchor?` · After ${anchor}`:''}</small>;
  return <small className="pl-goal-caption">{goal.direction==='at_most'?'Limit':'Goal'}: {goal.minimum} {goal.unit}{log?.amount != null && Number.isFinite(Number(log.amount)) ? ` · Logged: ${log.amount} ${log.unit}` : log?.lighter?' · Lighter saved':''}{goal.cue?` · ${goal.cue}`:anchor?` · After ${anchor}`:''}{goal.replacement?' · Try '+goal.replacement:''}{goal.weeklyTarget?` · ${goal.weeklyTarget} days ${goal.weeklyMode==='calendar'?'a week':'in 7 days'}`:''}</small>;
}
