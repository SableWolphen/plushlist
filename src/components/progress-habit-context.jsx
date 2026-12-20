import {habitContext,MIN_CONTEXT_DAYS} from "../progress-habit-context-model.mjs";
import {habitDiveChoices} from "../progress-member-model.mjs";
import {loadStoryRecords,STORY_WEEKS,summarizeStory} from "../progress-story-model.mjs";

const format=new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",timeZone:"UTC"});
const dateLabel=d=>format.format(new Date(d+"T00:00:00Z"));
const moods={happy:"🙂",tired:"😴",calm:"🍃",sad:"☁️"};
const contexts=[["mood","Mood"],["energy","Energy"],["pair","Other habits"]];

export function ProgressHabitContext({member,client,owner,today,joinedAt,tasks=[],onIntention,moodOptIn=false,onMoodAccess,permissionMessage}){
  const [habitKey,setHabit]=React.useState(""),[pairKey,setPair]=React.useState("");
  const [weeks,setWeeks]=React.useState(4),[mode,setMode]=React.useState("mood");
  const [first,setFirst]=React.useState(""),[second,setSecond]=React.useState("");
  const [payload,setPayload]=React.useState(null),[retry,setRetry]=React.useState(0);
  const [showAll,setShowAll]=React.useState(false);
  const checkInMode=mode!=="pair";
  const permitted=mode==="pair"||moodOptIn;
  const readCheckIns=moodOptIn&&checkInMode;
  const scope=JSON.stringify([owner,today,weeks,readCheckIns]);
  React.useEffect(()=>{
    if(!member||!owner||!client||!permitted)return;
    let current=true;
    loadStoryRecords(client,{owner,today,weeks,authorized:member,moodOptIn:readCheckIns,includeSessions:false})
      .then(data=>{if(current)setPayload({scope,data});})
      .catch(()=>{if(current)setPayload({scope,error:true});});
    return ()=>{current=false;};
  },[member,owner,client,today,weeks,permitted,readCheckIns,scope,retry]);
  if(!member||!owner||!client)return null;
  const habits=habitDiveChoices(tasks,owner,window.PlushLifeSchedule?.habitTypeForTask);
  const habit=habits.find(row=>row.key===habitKey)||habits[0];
  const other=habits.filter(row=>row.key!==habit?.key);
  const pair=other.find(row=>row.key===pairKey)||other[0];
  const stored=permitted&&payload?.scope===scope?payload:null;
  const recent=stored?.data?summarizeStory({owner,today,weeks,joinedOn:String(joinedAt||"").slice(0,10),...stored.data})?.periods[1]:null;
  const result=recent&&habit?habitContext({rows:recent.rows,habit:habit.key,mode,pair:pair?.key,first,second}):null;
  const label=mode==="mood"?"Mood":mode==="energy"?"Energy":"Other habits";
  const reading=habit&&/^read(?:ing)?\b/i.test(habit.label);
  const question=habit?reading?"When did I read more often?":"When did this habit show up?":"Pick a habit to compare";
  const suggestion=habit?reading?"On a harder day, try reading one page.":"On a harder day, try the Tiny version of “"+habit.label+"” if it fits.":"";
  const rotate=next=>{if(next===mode)return;setShowAll(false);if((next==="pair")!==(mode==="pair"))setPayload(null);setMode(next);};
  return <section className="pl-habit-context" role="region" aria-label="Mood and habit comparison">
    <style>{`
      .pl-habit-context{display:grid;gap:9px;min-width:0}
      .pl-habit-context h2,.pl-habit-context h3{margin:0 0 6px;overflow-wrap:anywhere}
      .pl-habit-context .phc-picker,.pl-habit-context .phc-dates{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
      .pl-habit-context label{display:grid;gap:3px;font-size:.76rem;font-weight:800;min-width:0}
      .pl-habit-context select{font:inherit;min-height:44px;min-width:0;width:100%;padding:5px 7px;border:1px solid var(--pl-theme-line);border-radius:10px;background:var(--pl-theme-surface-2);color:inherit}
      .pl-habit-context .phc-mode{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:8px}
      .pl-habit-context .phc-mode button{margin:0;padding:5px 2px;font-size:.74rem}
      .pl-habit-context .phc-line{display:grid;grid-template-columns:minmax(0,1fr) minmax(35px,1.25fr) minmax(0,.85fr);gap:6px;align-items:center;margin:6px 0;font-size:.79rem;overflow-wrap:anywhere}
      .pl-habit-context .phc-line b{text-align:right}
      .pl-habit-context .phc-bar{height:8px;border-radius:10px;border:1px solid var(--pl-theme-line);background:var(--pl-theme-surface-2);overflow:hidden}
      .pl-habit-context .phc-bar i{display:block;height:100%;background:var(--pl-theme-accent)}
      .pl-habit-context details{margin-top:8px;border-top:1px solid var(--pl-theme-line)}
      .pl-habit-context summary{min-height:44px;align-content:center;cursor:pointer;font-weight:850;font-size:.82rem}
      .pl-habit-context .phc-cohort{padding:6px;border:1px solid var(--pl-theme-line);border-radius:10px;background:var(--pl-theme-surface-2);min-width:0}
      .pl-habit-context .phc-cohort ul{list-style:none;padding:0;margin:0}.pl-habit-context .phc-cohort li{display:flex;gap:3px;justify-content:space-between;flex-wrap:wrap;border-top:1px solid var(--pl-theme-line);font-size:.73rem;padding:4px 0}
      .pl-habit-context .phc-signal{border-inline-start:3px solid var(--pl-theme-accent);padding-inline-start:6px;font-size:.83rem}
      @media(max-width:350px){.pl-habit-context .phc-picker{grid-template-columns:minmax(0,1fr)}}
      .pl-habit-context .phc-small{font-size:.75rem}.pl-habit-context .phc-heading{display:flex;justify-content:space-between;align-items:baseline;gap:5px}
    `}</style>
    <article className="pl-felt-dive-section">
      <h2>{question}</h2>
      <div className="phc-picker">
        <label>Habit<select value={habit?.key||""} disabled={!habit} onChange={e=>{setHabit(e.target.value);setShowAll(false);}}>
          {!habit&&<option value="">No active habits</option>}{habits.map(row=><option key={row.key} value={row.key}>{row.label}</option>)}
        </select></label>
        <label>Time range<select value={weeks} onChange={e=>{setPayload(null);setWeeks(Number(e.target.value));setShowAll(false);}}>
          {STORY_WEEKS.map(n=><option key={n} value={n}>Last {n} weeks</option>)}
        </select></label>
      </div>
      <div role="group" aria-label="Compare by" className="phc-mode">
        {contexts.map(([id,name])=><button type="button" key={id} aria-pressed={mode===id} onClick={()=>rotate(id)}>{name}</button>)}
      </div>
      {mode==="pair"&&pair&&<label>Compare with<select value={pair.key} onChange={e=>{setPair(e.target.value);setShowAll(false);}}>{other.map(row=><option key={row.key} value={row.key}>{row.label}</option>)}</select></label>}
    </article>
    {permissionMessage&&<p role="status">{permissionMessage}</p>}
    {!habit?<p>Add a habit to use this view.</p>:!permitted?<article className="pl-felt-dive-section"><h3>Use your check-ins?</h3><p>Optional. Remembered for your account on this device. Turn it off here anytime. No journal text.</p><button type="button" onClick={()=>onMoodAccess?.(true)}>Use my check-ins</button></article>:
    mode==="pair"&&!pair?<p>Add another habit to compare.</p>:!stored?<p role="status">Loading your comparison…</p>:stored.error||!result?<article className="pl-felt-dive-section"><p role="status">Couldn’t load your comparison.</p><button type="button" onClick={()=>{setPayload(null);setRetry(n=>n+1);}}>Try again</button></article>:<>
    <article className="pl-felt-dive-section">
      <div className="phc-heading"><h3>{habit.label} by {label.toLowerCase()}</h3>{result.ready&&<small>{result.total} matching days</small>}</div>
      {result.ready?result.groups.map(row=><div className="phc-line" key={row.key}>
        <strong>{moods[row.key]&&<span aria-hidden="true">{moods[row.key]} </span>}{row.label}</strong>
        <span className="phc-bar" aria-hidden="true"><i style={{width:100*row.marked/row.total+"%"}}/></span>
        <b>{row.marked} of {row.total} days</b>
      </div>):<p>Need {MIN_CONTEXT_DAYS} saved days in each group. No pattern yet.</p>}
      {result.lead&&<p className="phc-signal">{mode==="mood"?<>You checked off <b>{habit.label}</b> more often on days you logged <b>{result.lead.label}</b>.</>:<>You checked off <b>{habit.label}</b> more often in this group: <b>{result.lead.label}</b>.</>}</p>}
      {result.ready&&<details key={scope+mode+habit.key+result.groups.map(row=>row.key).join("|")} onToggle={e=>{if(!e.currentTarget.open)setShowAll(false);}}>
        <summary>See the matching dates</summary>
        <div className="phc-dates">{result.groups.map(row=><div className="phc-cohort" key={row.key}>
          <strong>{row.label} · {row.marked} of {row.total}</strong>
          <ul>{row.dates.slice(0,showAll?row.dates.length:3).map(day=><li key={day.date}><time dateTime={day.date}>{dateLabel(day.date)}</time><span>{day.marked?"✓ Checked":"○ No check"}</span></li>)}</ul>
        </div>)}</div>
        {result.groups.some(row=>row.dates.length>3)&&<button type="button" onClick={()=>setShowAll(v=>!v)}>{showAll?"Show fewer dates":"Show all "+result.total+" days"}</button>}
      </details>}
      <details>
        <summary>What am I seeing?</summary>
        <p className="phc-small">Complete weeks only. Days without a saved checklist and rest days aren’t counted. A saved zero counts as no check.</p>
        {mode==="mood"&&<p className="phc-small">A day needs a mood check-in to count here. The logs don’t say which came first or what caused the pattern.</p>}
        {mode==="energy"&&<p className="phc-small">Low includes Empty and Low. Higher includes Steady and High. Energy can be suggested from the mood check-in.</p>}
        {mode==="pair"&&<p className="phc-small">This shows checkmarks that happened on the same date, not whether one habit helped the other.</p>}
        {mode==="mood"&&result.choices.length>=2&&<div className="phc-picker">
          <label>First mood<select value={result.selected[0]||""} onChange={e=>{setFirst(e.target.value);setShowAll(false);}}>{result.choices.map(row=><option key={row.key} value={row.key} disabled={row.key===result.selected[1]}>{row.label}</option>)}</select></label>
          <label>Second mood<select value={result.selected[1]||""} onChange={e=>{setSecond(e.target.value);setShowAll(false);}}>{result.choices.map(row=><option key={row.key} value={row.key} disabled={row.key===result.selected[0]}>{row.label}</option>)}</select></label>
        </div>}
      </details>
    </article>
    {result.lead&&<article className="pl-felt-dive-section">
      <h3>One thing to try</h3><p>{suggestion}</p>
      {onIntention&&<button type="button" onClick={()=>onIntention(suggestion)}>Save as my intention</button>}
    </article>}
    </>}
    {readCheckIns&&<button type="button" onClick={()=>{setPayload(null);setShowAll(false);onMoodAccess?.(false);}}>Turn off check-in insights</button>}
  </section>;
}
