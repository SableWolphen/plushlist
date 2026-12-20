import { deviceStorage } from '../private-save.js';
import { CozyComfortContext } from './cozy-space.jsx';
import { smallerStep, nextLocalDate, readGentleDay, saveGentleDay } from '../gentle-day.js';
import { startFocusTimer } from './focus-timer.jsx';

const button = {minHeight:44,padding:'8px 12px',borderRadius:14,border:'1px solid var(--pl-theme-line)',background:'var(--pl-theme-surface-2)',color:'var(--pl-theme-ink)',font:'inherit',fontSize:14,fontWeight:800,cursor:'pointer'};
const flex = {display:'flex',flexWrap:'wrap',gap:8,marginTop:8};
export const DayGuideStartContext=React.createContext(null);

export function DayGuideStartExtra({children}) {
  const host=React.useContext(DayGuideStartContext);
  return host?ReactDOM.createPortal(children,host):null;
}

const input = {width:'100%',boxSizing:'border-box',padding:10,minHeight:44,borderRadius:12,border:'1px solid var(--pl-theme-line)',background:'var(--pl-theme-surface)',color:'var(--pl-theme-ink)',font:'inherit'};

// "Reset my day" helps while there is still day left; "Evening closeout"
// fits once the day is winding down. They overlap in the late afternoon.
export const RESET_UNTIL_HOUR=18;
export const CLOSEOUT_FROM_HOUR=17;
export function dayToolsForHour(hour){
  const h=Number.isFinite(hour)?hour:new Date().getHours();
  const tools=[];
  if(h>=4&&h<RESET_UNTIL_HOUR)tools.push(["reset","Reset my day"]);
  if(h>=CLOSEOUT_FROM_HOUR||h<4)tools.push(["close","Evening closeout"]);
  return tools;
}

function useHour(fixed){
  const [hour,setHour]=React.useState(()=>Number.isFinite(fixed)?fixed:new Date().getHours());
  React.useEffect(()=>{
    if(Number.isFinite(fixed)){setHour(fixed);return;}
    const tick=()=>setHour(new Date().getHours());
    const id=setInterval(tick,60*1000);
    return ()=>clearInterval(id);
  },[fixed]);
  return hour;
}

export function GentleDayTools({userId,date,rows=[],viewDone={},dailyCheckIn={},onDayType,onReset,onOpenComfort,onSupport,hour}) {
  const cozy = React.useContext(CozyComfortContext);
  const startHost=React.useContext(DayGuideStartContext);
  const key = `plushlife:gentle-tools:${userId}:${date}`;
  const [state,setState] = React.useState({});
  const [message,setMessage] = React.useState('');
  const [mode,setMode]=React.useState(null);
  const [busy,setBusy] = React.useState(false);
  const clock=useHour(hour);
  // Keep a section that is already open, even if the hour changes under it.
  const tools=dayToolsForHour(clock);
  const shownTools=mode&&!tools.some(([id])=>id===mode)?[...tools,mode==="reset"?["reset","Reset my day"]:["close","Evening closeout"]]:tools;
  React.useEffect(()=>{setState(readGentleDay(deviceStorage(),key));setMessage('');},[key]);
  const save = next => {
    if (!saveGentleDay(deviceStorage(),key,next)) {setMessage('Couldn’t save on this device. Please try again.');return false;}
    setState(next);setMessage('Saved.');return true;
  };
  const chooseDay = async type => {
    setBusy(true);
    try {const okay=await onDayType?.(type);setMessage(okay===true?'Your day is ready. Choose one small step.':'Couldn’t change your day. Please try again.');}
    catch(_){setMessage('Couldn’t change your day. Please try again.');}finally{setBusy(false);}
  };
  const unfinished=rows.filter(row=>!viewDone[row.key]&&!row.isBonus);
  const selected=unfinished.find(row=>row.key===state.task) || unfinished[0];
  const progress=state.progress || {};
  const tomorrowKey=`plushlife:gentle-tools:${userId}:${nextLocalDate(date)}`;
  const carry = () => {
    const next=readGentleDay(deviceStorage(),tomorrowKey);
    const labels=unfinished.filter(row=>(state.carry || []).includes(row.key)).map(row=>row.label);
    if(!saveGentleDay(deviceStorage(),tomorrowKey,{...next,intentions:labels.slice(0,12)})){setMessage('Couldn’t save tomorrow’s intentions. Please try again.');return;}
    setMessage('Your choices are saved as tomorrow’s intentions. Your task schedule stays as you set it.');
  };
  const keepWin = async () => {
    if(!cozy || cozy.status!=='ready' || !state.win?.trim()) return;
    setBusy(true);
    try {const okay=await cozy.save({...cozy.profile,memories:[{id:crypto.randomUUID(),text:state.win.trim(),date:new Date().toISOString()},...cozy.profile.memories].slice(0,60)});if(okay)save({...state,win:''});else setMessage('Couldn’t keep this win. Your text is still here.');}
    catch(_){setMessage('Couldn’t keep this win. Your text is still here.');}finally{setBusy(false);}
  };
  return <div className="pl-gentle-tools">
    {!!state.intentions?.length&&<section><h3>A starting point from yesterday</h3><ul>{state.intentions.map((text,i)=><li key={i}>{text}</li>)}</ul><button type="button" style={button} onClick={()=>save({...state,intentions:[]})}>Let these go</button></section>}
    {startHost&&ReactDOM.createPortal(<section className="pl-start-step"><h3>One small step</h3>{selected?<><label style={{display:'grid',gap:6}}>Pick one little thing<select style={input} value={selected.key} onChange={e=>save({...state,task:e.target.value})}>{unfinished.map(row=><option key={row.key} value={row.key}>{row.label}</option>)}</select></label><p>{smallerStep(selected)}</p>{cozy?.profile?.fields?.comfort_item&&<p>Keep {cozy.profile.fields.comfort_item} close while you start.</p>}<div style={flex}><button type="button" style={button} onClick={()=>startFocusTimer({minutes:2,taskLabel:selected.label,step:smallerStep(selected)})}>Try two minutes</button>{[['started','I started'],['partial','I did some']].map(([value,label])=><button key={value} type="button" style={button} aria-pressed={progress[selected.key]===value} onClick={()=>save({...state,progress:{...progress,[selected.key]:progress[selected.key]===value?undefined:value}})}>{label}</button>)}</div><p className="pl-muted-note">Small steps count here. Mark the task done when it meets your own goal.</p></>:<p>You have room to breathe. Rest or visit your comforts.</p>}{message&&<p role="status">{message}</p>}</section>,startHost)}
    {shownTools.length>0&&<div role="group" aria-label="Daily tools" style={{display:"grid",gridTemplateColumns:shownTools.length>1?"1fr 1fr":"1fr",gap:8}}>
      {shownTools.map(([id,label])=>
        <button type="button" key={id} style={button} aria-pressed={mode===id} onClick={()=>{setMode(mode===id?null:id);setMessage("");}}>{label}</button>)}
    </div>}
    {mode==="reset"&&<section><h3>My day got interrupted</h3><p>Keep your progress and choose a way forward.</p><div style={flex}><button type="button" style={button} disabled={busy||cozy?.status!=='ready'} onClick={async()=>{setBusy(true);try{const okay=await onReset?.(cozy.profile);setMessage(okay?'Your essentials are ready for a softer day.':'Couldn’t start your reset. Please try again.');}catch(_){setMessage('Couldn’t start your reset. Please try again.');}finally{setBusy(false);}}}>Keep my essentials</button><button type="button" style={button} disabled={busy} onClick={()=>chooseDay('soft')}>Start fresh from now</button>{onOpenComfort && <button type="button" style={button} onClick={onOpenComfort}>What would help right now?</button>}{onSupport && <button type="button" style={button} onClick={onSupport}>Ask my Guardian</button>}</div></section>}
    {mode==="close"&&<section aria-label="Evening closeout"><label style={{display:'grid',gap:6}}>Something that counted today<textarea style={input} maxLength={500} value={state.win || ''} onChange={e=>setState({...state,win:e.target.value})} placeholder="Starting, resting, or asking for help all count."/></label><div style={flex}><button type="button" style={button} onClick={()=>save(state)}>Save my closeout</button><button type="button" style={button} disabled={busy||cozy?.status!=='ready'||!state.win?.trim()} onClick={keepWin}>Keep in my scrapbook</button></div>{!!unfinished.length&&<details><summary>Choose tomorrow’s starting points</summary><p>Save intentions here; edit a task’s date in Tasks when you want to reschedule it.</p>{unfinished.map(row=><label key={row.key} style={{display:'flex',alignItems:'center',gap:8,minHeight:44}}><input type="checkbox" checked={(state.carry || []).includes(row.key)} onChange={e=>setState({...state,carry:e.target.checked?[...(state.carry || []),row.key]:(state.carry || []).filter(k=>k!==row.key)})}/>{row.label}</label>)}<button type="button" style={button} onClick={carry}>Keep for tomorrow</button></details>}</section>}
    {message&&<p role="status" aria-live="polite">{message}</p>}
  </div>;
}
