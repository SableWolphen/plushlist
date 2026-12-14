import { HabitStudioContext } from './habit-studio.jsx';
import { ThemeScene } from './theme-world.jsx';
import { defaultGoal, habitPattern, weeklyHabitReview, experimentComparison, returnMilestones, shiftDate, goalResult } from '../habit-studio-model.js';
import { smallerStep } from '../gentle-day.js';
import { startFocusTimer } from './focus-timer.jsx';

// "2026-12-10" -> "Dec 10", read at local noon so the day never shifts.
function prettyDay(value) {
  const day = new Date(`${String(value || '').slice(0, 10)}T12:00:00`);
  return Number.isNaN(day.getTime()) ? String(value || '') : day.toLocaleDateString(undefined, {month:'short', day:'numeric'});
}

function GoalCard({task,studio}) {
  const key=task.task_key, saved=studio.state.goals[key];
  const [draft,setDraft]=React.useState(saved||defaultGoal(task));
  const log=studio.state.logs[studio.date]?.[key];
  const [amount,setAmount]=React.useState(log?.amount ?? '');
  const [note,setNote]=React.useState(log?.note || 'okay');
  React.useEffect(()=>setDraft(saved||defaultGoal(task)),[saved,task.task_key]);
  React.useEffect(()=>{setAmount(log?.amount ?? '');setNote(log?.note || 'okay');},[studio.date,log]);
  const goal=saved||defaultGoal(task), achieved=!!log?.minimum;
  const pattern=habitPattern(key,studio.state,studio.history,studio.date);
  const available=studio.editableDay&&studio.rows.some(row=>row.key===key);
  const field=(name,value)=>setDraft({...draft,[name]:value});
  const anchor=studio.tasks.find(t=>t.task_key===goal.afterTask);
  return <article className="pl-studio-card">
    <div className="pl-studio-card-head"><h3>{task.task}</h3><span className={`pl-studio-pill ${achieved?'is-achieved':''}`}>{studio.done[key]?'Done today':log?.stretch?'Stretch reached':achieved?'Goal reached':saved?'My goal':'Make it yours'}</span></div>
    {saved&&<><p className="pl-studio-goal">{goal.direction==='at_most'?'Up to':'Minimum'} <strong>{goal.minimum} {goal.unit}</strong><span>Stretch {goal.stretch} {goal.unit} · optional</span></p>{(goal.cue||anchor)&&<p className="pl-studio-cue">{goal.cue || `After ${anchor.task}`}{anchor&&studio.done[anchor.task_key]?' · Your anchor is done':''}</p>}</>}
    {!!goal.weeklyTarget&&<div><progress value={Math.min(pattern.days,goal.weeklyTarget)} max={goal.weeklyTarget} aria-label="My flexible weekly goal"/><p>{pattern.days} of {goal.weeklyTarget} days in the last week. Any days count.</p></div>}
    {goal.replacement&&<p>Instead, try {goal.replacement}</p>}
    {(pattern.period||pattern.smaller)&&<div className="pl-studio-actions">
      {pattern.smaller&&<><p>You marked this too big more than once this week.</p>
        <button type="button" onClick={()=>studio.beginExperiment(key,"Try just the first step before deciding how much to do.")}>Try a smaller start for 7 days</button></>}
      {pattern.period&&<><p>You logged your goal {pattern.matching} times in the {pattern.period} in the past four weeks.</p>
        <button type="button" onClick={()=>studio.beginExperiment(key,"Try starting in the "+pattern.period+".")}>Try that time for 7 days</button></>}
    </div>}
    {available&&<div className="pl-studio-actions"><button type="button" onClick={()=>startFocusTimer({minutes:2,taskKey:key,date:studio.date,taskLabel:task.task,step:smallerStep({label:task.task,sourceTask:task})})}>Do it with me</button>{saved&&<button type="button" disabled={!achieved||!!studio.done[key]} onClick={()=>studio.onToggle?.(key,studio.date)}>{studio.done[key]?'✓ Habit done':'Mark habit done'}</button>}</div>}
    {saved&&available&&<details className="pl-studio-fold"><summary>Log my amount</summary><label>What I did today<input type="number" min="0" max="100000" step="any" value={amount} onChange={event=>setAmount(event.target.value)} placeholder={`Amount in ${goal.unit}`}/></label><label>How did it fit?<select value={note} onChange={event=>setNote(event.target.value)}>{[['okay','It felt manageable'],['timing','The timing got in the way'],['too_big','It felt too big'],['forgot','I forgot']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><button type="button" onClick={()=>studio.logGoal(key,amount,note)}>Save today’s amount</button><p className="pl-studio-muted">Reaching your achievable goal is enough. You choose when to mark the habit done.</p></details>}
    <details className="pl-studio-fold"><summary>{saved?'Shape my goal & anchor':'Choose my goal & anchor'}</summary><p>Make success possible on a difficult day. Your stretch goal is always optional.</p><label>How I count progress<select value={draft.direction} onChange={event=>field('direction',event.target.value)}><option value="at_least">Build up · at least this much</option><option value="at_most">Cut back · no more than this much</option></select></label><div className="pl-studio-input-pair"><label>{draft.direction==='at_most'?'Achievable limit':'Minimum goal'}<input type="number" min="0" max="100000" step="any" value={draft.minimum} onChange={event=>field('minimum',event.target.value)}/></label><label>Stretch goal<input type="number" min="0" max="100000" step="any" value={draft.stretch} onChange={event=>field('stretch',event.target.value)}/></label></div><label>Unit<input value={draft.unit} maxLength={30} onChange={event=>field('unit',event.target.value)} placeholder="Pages, minutes, cups…"/></label><label>After something I already do<select value={draft.afterTask} onChange={event=>field('afterTask',event.target.value)}><option value="">Choose an existing routine · optional</option>{studio.tasks.filter(t=>t.task_key!==key).map(t=><option key={t.task_key} value={t.task_key}>{t.task}</option>)}</select></label><label>Or a moment in my day<input value={draft.cue} maxLength={240} onChange={event=>field('cue',event.target.value)} placeholder="After brushing my teeth…"/></label><label>Flexible goal for the last 7 days<select value={draft.weeklyTarget||0} onChange={event=>field('weeklyTarget',Number(event.target.value))}>
      <option value="0">No weekly target</option>{[1,2,3,4,5,6,7].map(n=><option key={n} value={n}>{n} {n===1?'day':'days'}</option>)}
    </select></label><p>Counts checkmarks and logged minimums. Your schedule stays the same.</p>
    <label>Something to do instead · optional<input maxLength={120} value={draft.replacement||''} placeholder="Doodle instead of scrolling" onChange={event=>field('replacement',event.target.value)}/></label>
    <label>Why this matters to me<input value={draft.reason} maxLength={240} onChange={event=>field('reason',event.target.value)} placeholder="A little more energy for things I enjoy"/></label><button type="button" className="pl-studio-primary" onClick={()=>studio.saveGoal(key,draft)}>Save my little plan</button></details>
  </article>;
}

function WeeklyReview({studio}) {
  const through=shiftDate(studio.date,-1);
  const review=weeklyHabitReview(studio.tasks,studio.state,studio.history,through,studio.scheduled);
  const [reflection,setReflection]=React.useState(studio.state.reviews[through] || '');
  const milestones=returnMilestones(studio.history);
  return <><div className="pl-studio-mini-stats"><div><strong>{milestones.careDays}</strong><span>days with a caring step</span></div><div><strong>{milestones.returns}</strong><span>returns after a break</span></div></div><p className="pl-studio-muted">The seven days ending {prettyDay(through)}. Only scheduled days with saved observations count. Missing records are unknown, and today still has room to unfold.</p>{review.length?review.map(row=><article key={row.task.task_key} className="pl-studio-card"><h3>{row.task.task}</h3><p>{row.observations.length?`${row.done} successes across ${row.observations.length} observed scheduled days`:'Your plan is ready; observations will appear as you use it.'}{row.stretch>0?` · ${row.stretch} stretch goals`:''}</p><p className="pl-studio-cue">{row.suggestion}</p><button type="button" onClick={()=>{window.dispatchEvent(new CustomEvent('plushlife:studio-tab',{detail:{tab:'plan',taskKey:row.task.task_key}}));}}>Adjust this habit</button></article>):<div className="pl-studio-empty">Your first little review will grow from real saved days.</div>}<article className="pl-studio-card"><h3>One adjustment is plenty</h3><label>What would make next week easier?<textarea value={reflection} maxLength={500} onChange={event=>setReflection(event.target.value)} placeholder="Keep my reading goal small and try it after dinner."/></label><button type="button" className="pl-studio-primary" onClick={()=>studio.save({...studio.state,reviews:{...studio.state.reviews,[through]:reflection}})}>Keep my weekly note</button></article><p className="pl-studio-muted">Your progress survives interruptions. {milestones.next?`Your next milestone is ${milestones.next} days with care.`:'Every return belongs in your story.'}</p></>;
}

function Experiments({studio}) {
  const [key,setKey]=React.useState(studio.tasks[0]?.task_key || '');
  const [kind,setKind]=React.useState('anchor');
  const [change,setChange]=React.useState('');
  return <><article className="pl-studio-card"><h3>Try one change</h3><p>A seven-day experiment helps you learn what fits. Decide what to change, then save that adjustment in your plan or reminder settings.</p><label>Habit<select value={key} onChange={event=>setKey(event.target.value)}><option value="">Choose a habit</option>{studio.tasks.map(task=><option key={task.task_key} value={task.task_key}>{task.task}</option>)}</select></label><div className="pl-studio-actions" role="group" aria-label="Experiment type">{[['anchor','Different anchor'],['goal','Smaller goal'],['reminder','Different reminder']].map(([value,label])=><button type="button" key={value} aria-pressed={kind===value} onClick={()=>setKind(value)}>{label}</button>)}</div><label>What I’m trying<input value={change} maxLength={240} onChange={event=>setChange(event.target.value)} placeholder={kind==='anchor'?'Read after dinner instead of before bed':kind==='goal'?'One page is enough for this week':'Try one reminder at 7:30 p.m.'}/></label><button type="button" className="pl-studio-primary" disabled={!key||!change.trim()} onClick={()=>{if(studio.beginExperiment(key,change))setChange('');}}>Start my seven days</button></article>{studio.state.experiments.map(experiment=>{const task=studio.tasks.find(t=>t.task_key===experiment.taskKey);if(!task)return null;const comparison=experimentComparison(experiment,task,studio.state,studio.history,studio.date,studio.scheduled);return <article className="pl-studio-card" key={experiment.id}><div className="pl-studio-card-head"><h3>{task.task}</h3><span className="pl-studio-pill">{experiment.status==='active'?'Trying it':experiment.status==='kept'?'Keeping it':'Finished'}</span></div><p>{experiment.change}</p><p className="pl-studio-muted">{prettyDay(experiment.start)} → {prettyDay(experiment.end)}</p><div className="pl-studio-mini-stats"><div><strong>{comparison.beforeRate===null?'—':`${comparison.beforeRate}%`}</strong><span>Before · {comparison.before} observed days</span></div><div><strong>{comparison.afterRate===null?'—':`${comparison.afterRate}%`}</strong><span>During · {comparison.after} observed days</span></div></div><p>{comparison.ready?comparison.delta>0?`Success was ${comparison.delta} percentage points higher during this trial. You decide whether it felt better.`:comparison.delta===0?'Success stayed about the same. Your comfort and effort still matter.':'Success was lower during this trial. Try a different adjustment if that suits you.':'Keep collecting: comparisons need three observed days before and during, plus a completed trial. Results describe your records; they do not prove the change caused them.'}</p>{experiment.status==='active'&&<div className="pl-studio-actions"><button type="button" onClick={()=>studio.save({...studio.state,experiments:studio.state.experiments.map(e=>e.id===experiment.id?{...e,status:'kept'}:e)})}>Keep this change</button><button type="button" onClick={()=>studio.save({...studio.state,experiments:studio.state.experiments.map(e=>e.id===experiment.id?{...e,status:'stopped'}:e)})}>Finish this trial</button></div>}</article>})}</>;
}

const starters={
  Morning:["Notice one sound around you.","Choose one thing that could make today easier.","Set out the first thing you need to get started."],
  Evening:["Put one thing back in its place.","Think of a moment worth keeping, however small.","Pick one thing that can wait until tomorrow."]
};
function GuidedRoutine(){
  const [name,select]=React.useState(null);
  const [part,setPart]=React.useState(0);
  const [paused,pause]=React.useState(false);
  if(!name)return <article className="pl-studio-card"><h3>A little company</h3>
    <p>Try three steps without changing your plan.</p><div className="pl-studio-actions">
      {Object.keys(starters).map(key=><button type="button" key={key} onClick={()=>{select(key);pause(false);setPart(0)}}>{key} routine</button>)}
    </div></article>;
  const steps=starters[name];
  return <article className="pl-studio-card" aria-live="polite">
    <h3>{name} routine</h3>
    {part===steps.length?<p>That’s a good place to stop.</p>:paused?
      <button type="button" onClick={()=>pause(false)}>Continue routine</button>:
      <><small>Step {part+1} of {steps.length}</small><p>{steps[part]}</p>
      <div className="pl-studio-actions">
        <button type="button" onClick={()=>startFocusTimer({minutes:2,step:steps[part]})}>Give me 2 minutes</button>
        <button type="button" onClick={()=>setPart(part+1)}>Next or skip</button>
        <button type="button" onClick={()=>pause(true)}>Pause routine</button>
      </div></>}
    <button type="button" onClick={()=>select(null)}>Back to choices</button>
  </article>;
}

function TogetherRoutine({studio}) {
  const [running,setRunning]=React.useState(false);
  const [index,setIndex]=React.useState(0);
  const [visited,setVisited]=React.useState([]);
  const selected=studio.state.routine;
  const runnable=selected.map(key=>studio.rows.find(row=>row.key===key)).filter(Boolean);
  const step=runnable[index];
  const goal=step&&studio.state.goals[step.key];
  const stepText=goal?`${goal.direction==='at_most'?'Up to':'Try'} ${goal.minimum} ${goal.unit}. The stretch goal is optional.`:step?smallerStep(step):'';
  const advance=()=>{setVisited([...visited,step?.key]);setIndex(i=>i+1);};
  return <><GuidedRoutine/><article className="pl-studio-card"><h3>Build a “do it with me” routine</h3><p>Choose up to eight steps. Your plush keeps you company in this order, and you can pause or skip whenever you want.</p>{studio.tasks.map(task=><label className="pl-studio-check" key={task.task_key}><input type="checkbox" checked={selected.includes(task.task_key)} disabled={running||(!selected.includes(task.task_key)&&selected.length>=8)} onChange={event=>studio.save({...studio.state,routine:event.target.checked?[...selected,task.task_key]:selected.filter(key=>key!==task.task_key)})}/>{task.task}</label>)}{selected.length>1&&<ol className="pl-routine-order">{selected.map((key,i)=>{const task=studio.tasks.find(t=>t.task_key===key);if(!task)return null;return <li key={key}><span>{task.task}</span><button type="button" disabled={running||i===0} aria-label={`Move ${task.task} earlier`} onClick={()=>{const next=[...selected];[next[i-1],next[i]]=[next[i],next[i-1]];studio.save({...studio.state,routine:next});}}>↑</button></li>;})}</ol>}<button type="button" className="pl-studio-primary" disabled={!runnable.length||!studio.editableDay} onClick={()=>{setIndex(0);setVisited([]);setRunning(true);}}>Start together · {runnable.length} steps today</button><p className="pl-studio-muted">Only steps scheduled for today join this session. Your saved order stays yours.</p></article>{running&&<article className="pl-studio-card pl-routine-session" aria-live="polite"><div className="pl-routine-plush"><ThemeScene focus decorative mood={step ? "neutral" : "happy"} /></div>{step?<><p className="pl-studio-muted">Step {index+1} of {runnable.length}</p><progress value={index} max={runnable.length} aria-label="Routine steps visited"/><h3>{step.label}</h3><p>{stepText}</p><div className="pl-studio-actions"><button type="button" onClick={()=>startFocusTimer({minutes:2,taskKey:step.key,date:studio.date,taskLabel:step.label,step:stepText})}>Keep me company · 2 minutes</button><button type="button" className="pl-studio-primary" onClick={()=>{if(!studio.done[step.key])studio.onToggle?.(step.key,studio.date);advance();}}>I’ve done my step</button><button type="button" onClick={advance}>Skip this step</button><button type="button" onClick={()=>setRunning(false)}>Pause here</button></div></>:<><h3>Time together</h3><p>You made room for {visited.length} steps. Skipped steps remain available in your list.</p><button type="button" onClick={()=>setRunning(false)}>Back to my routines</button></>}</article>}</>;
}

export function HabitStudioCore({initialTab='plan'}) {
  const studio=React.useContext(HabitStudioContext);
  const [tab,setTab]=React.useState(initialTab);
  const [search,setSearch]=React.useState('');
  React.useEffect(()=>{const change=event=>{setTab(event.detail?.tab || 'plan');if(event.detail?.taskKey){const task=studio?.tasks.find(t=>t.task_key===event.detail.taskKey);setSearch(task?.task || '');}};window.addEventListener('plushlife:studio-tab',change);return()=>window.removeEventListener('plushlife:studio-tab',change);},[studio?.tasks]);
  if(!studio)return <p>Your habit tools will open after your account is ready.</p>;
  const tabs=[['plan','My plans'],['week','My week'],['try','Try a change'],['together','Together']];
  const visible=studio.tasks.filter(task=>String(task.task).toLowerCase().includes(search.toLowerCase()));
  return <section className="pl-habit-studio" aria-label="My Habit Studio"><header className="pl-studio-heading"><span className="pl-studio-eyebrow">A little growth, at your pace</span><h2>My Habit Studio</h2><p>Make routines fit the life you’re actually living.</p></header><div className="pl-studio-tabs" role="group" aria-label="Habit Studio views">{tabs.map(([value,label])=><button type="button" key={value} aria-pressed={tab===value} onClick={()=>{setTab(value);setSearch('');}}>{label}</button>)}</div>{!studio.editableDay&&<p role="status">You’re viewing another date. Plans can be edited here; log progress and run routines from Today.</p>}<div className="pl-studio-content">{tab==='plan'&&<><label className="pl-studio-search">Find a routine<input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search my habits and tasks"/></label>{visible.length?visible.map(task=><GoalCard key={task.task_key} task={task} studio={studio}/>):<div className="pl-studio-empty">{studio.tasks.length?'No routines match that search.':'Add a little task first, then shape its goal here.'}</div>}</>}{tab==='week'&&<WeeklyReview key={studio.date} studio={studio}/>} {tab==='try'&&<Experiments studio={studio}/>} {tab==='together'&&<TogetherRoutine studio={studio}/>}</div>{studio.message&&<p className="pl-studio-status" role="status" aria-live="polite">{studio.message}</p>}<p className="pl-studio-footnote">Goals, routine anchors, trials, and notes save on this device. Habit completion uses your existing synced task list.</p></section>;
}
