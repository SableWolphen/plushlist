import { habitCivilDate } from './habit-studio-week.mjs';
import { routineKeys } from './habit-studio-model.js';

// Recheck the step on each write; stale clicks cannot advance a different step.
export function routineForToday(state,date,rows=[]) {
  const run=state?.routineRun;
  const visible=new Set(rows.filter(Boolean).map(row=>row.key));
  const available=routineKeys(state?.routine).filter(key=>visible.has(key));
  const current=run?.date===date ? run : null;
  const keys=(current?.keys ?? available).filter(key=>visible.has(key));
  const next=current ? keys.find(key=>!Object.prototype.hasOwnProperty.call(current.visits,key)) || '' : keys[0] || '';
  return {current,available,keys,next};
}

export function changeRoutine(state,date,rows,action,stepKey='',done={}) {
  if (!habitCivilDate(date)) return null;
  const {current,keys,next,available}=routineForToday(state,date,rows);
  if (action==='start') {
    if (current || !available.length) return null;
    return {...state,routineRun:{date,keys:available,visits:{},paused:false,last:''}};
  }
  if (!current) return null;
  if (action==='pause' || action==='resume') {
    if (!next || current.paused===(action==='pause')) return null;
    return {...state,routineRun:{...current,paused:action==='pause'}};
  }
  if (action==='undo') {
    if (!stepKey || stepKey!==current.last) return null;
    const visits={...current.visits};
    delete visits[stepKey];
    return {...state,routineRun:{...current,visits,last:'',paused:false}};
  }
  if (action==='park') {
    if (!next || stepKey!==next || current.paused || !keys.some(key=>key!==next&&!Object.prototype.hasOwnProperty.call(current.visits,key))) return null;
    // A dated run can reorder its remaining steps without marking anything
    // done, skipped or rescheduled, or touching the reusable template.
    return {...state,routineRun:{...current,keys:[...current.keys.filter(key=>key!==stepKey),stepKey]}};
  }
  if (!next || stepKey!==next || current.paused || !['skip','done','already','lighter'].includes(action)) return null;
  const status=action==='done'&&done[stepKey]?'already':action;
  if (!keys.includes(stepKey)) return null;
  return {...state,routineRun:{...current,visits:{...current.visits,[stepKey]:status},last:stepKey}};
}


// Undo only this in-session reorder, never a newer save from another view.
export function undoRoutinePark(state,date,receipt) {
  const run=state?.routineRun;
  if(!receipt||run?.date!==date||receipt.before?.date!==date||JSON.stringify(run)!==JSON.stringify(receipt.after))return null;
  return {...state,routineRun:receipt.before};
}
