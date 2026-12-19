import {habitDiveChoices} from "../progress-member-model.mjs";
import {loadStoryRecords,STORY_WEEKS,summarizeStory} from "../progress-story-model.mjs";

const formatted=value=>new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));
const periodLabel=row=>formatted(row.start)+" – "+formatted(row.end);
const emptyMessage="At least five logged days in each group are needed before comparing them.";
function DateEvidence({rows,label}){
  return <details className="pl-story-dates"><summary>See dates · {label}</summary><ul>{rows.map(row=>
    <li key={row.date}><time dateTime={row.date}>{formatted(row.date)}</time><span>{row.mood||(row.marked?"Checked":"No saved checkmark")}</span></li>)}</ul></details>;
}
function CountPair({groups,labels,habitLabel}){
  if(!groups)return <p>{emptyMessage}</p>;
  return <div className="pl-story-pair">{groups.map((group,i)=><div key={labels[i]} className="pl-story-snippet">
    <strong>{labels[i]}</strong>
    <p><b>{group.marked} of {group.total}</b> days had a checkmark for {habitLabel}.</p>
    <DateEvidence rows={group.dates} label={labels[i]}/>
  </div>)}</div>;
}
const metrics=[["active","Days with a checkmark"],["rest","Recorded rest days"],["noProgress","Days with no progress entry"]];
const careChoices=[["reset","Completed Reset"],["rest","Marked Rest"],["habit","Checked selected habit"]];
const feelingsChoices=[["moods","Mood","moodDays"],["energy","Energy","energyDays"],["capacity","Capacity","capacityDays"]];

export function ProgressPlusStory({member,client,owner,today,joinedAt,tasks=[],onOpenHistory}){
  const [weeks,setWeeks]=React.useState(4);
  const [moodOptIn,setMoodOptIn]=React.useState(false);
  const [feelings,setFeelings]=React.useState("moods");
  const [careType,setCareType]=React.useState("reset");
  const [habitChoice,setHabitChoice]=React.useState("");
  const [alongsideChoice,setAlongsideChoice]=React.useState("");
  const [payload,setPayload]=React.useState(null);
  const [retry,setRetry]=React.useState(0);
  const scope=JSON.stringify([owner,today,weeks,moodOptIn]);
  React.useEffect(()=>{
    if(!member||!owner||!client)return;
    let alive=true;
    loadStoryRecords(client,{owner,today,weeks,authorized:member,moodOptIn})
      .then(data=>{if(alive)setPayload({scope,data});})
      .catch(()=>{if(alive)setPayload({scope,error:true});});
    return ()=>{alive=false;};
  },[member,client,owner,today,weeks,moodOptIn,scope,retry]);
  if(!member||!owner||!client)return null;
  const stored=payload?.scope===scope?payload:null;
  const habits=habitDiveChoices(tasks,owner,window.PlushLifeSchedule?.habitTypeForTask);
  const habit=habits.find(item=>item.key===habitChoice)||habits[0];
  const others=habits.filter(item=>item.key!==habit?.key);
  const alongside=others.find(item=>item.key===alongsideChoice)||others[0];
  const model=stored?.data?summarizeStory({owner,today,weeks,joinedOn:String(joinedAt||"").slice(0,10),...stored.data,
    habits,habit:habit?.key,alongside:alongside?.key,careType}):null;
  const wellbeing=model?.wellbeing;
  const selectedMetric=feelingsChoices.find(option=>option[0]===feelings)||feelingsChoices[0];
  const changeMoodAccess=enabled=>{setPayload(null);setMoodOptIn(enabled);};
  return <div className="pl-plus-story" aria-label="My Story analytics" role="region">
    <style>{`
      .pl-plus-story{display:grid;gap:10px;min-width:0}
      .pl-plus-story h2,.pl-plus-story h3,.pl-plus-story p{margin:0}
      .pl-plus-story h2{font-size:1.18rem}
      .pl-plus-story h3{font-size:1.04rem;margin-bottom:3px}
      .pl-plus-story p{margin:.25em 0 .4em}
      .pl-plus-story .pl-story-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:7px;margin-top:7px}
      .pl-plus-story .pl-story-snippet{padding:8px;border:1px solid var(--pl-theme-line);border-radius:11px;background:var(--pl-theme-surface-2);overflow-wrap:anywhere}
      .pl-plus-story .pl-story-kicker{font-size:.69rem;text-transform:uppercase;letter-spacing:.08em;font-weight:800}
      .pl-plus-story .pl-story-grid{display:grid;grid-template-columns:minmax(0,1fr) repeat(2,minmax(0,1fr));align-items:baseline;gap:6px;padding:7px 0;border-block-end:1px solid var(--pl-theme-line);font-size:.86rem}
      .pl-plus-story .pl-story-grid > :not(:first-child){text-align:end}
      .pl-plus-story .pl-story-picks{display:grid;gap:6px;margin:7px 0}
      .pl-plus-story label{display:grid;gap:3px;font-weight:750}
      .pl-plus-story select{font:inherit;font-weight:400;min-height:44px;color:var(--pl-theme-ink);border:1px solid var(--pl-theme-line);border-radius:10px;background:var(--pl-theme-surface);padding:4px 7px;width:100%}
      .pl-plus-story .pl-story-dates>summary{min-height:44px;align-content:center;cursor:pointer;font-weight:750;font-size:.78rem}
      .pl-plus-story ul{list-style:none;padding:0;margin:3px 0 0}
      .pl-plus-story li{display:flex;gap:6px;justify-content:space-between;padding:4px 0;font-size:.8rem;border-block-end:1px solid var(--pl-theme-line)}
      .pl-plus-story ol{padding-inline-start:1.15em}
      .pl-plus-story .pl-story-compare{display:flex;gap:4px}
      .pl-plus-story .pl-story-compare button{flex:1;margin:3px 0;padding:5px 4px;white-space:normal;min-width:0}
    `}</style>
    <section className="pl-felt-dive-section">
      <small className="pl-story-kicker">My Story · Plus</small>
      <h2>What changed?</h2>
      <p>Compare complete weeks side by side. This week isn’t included.</p>
      <div role="group" aria-label="My Story date range" className="pl-story-compare">
        {STORY_WEEKS.map(value=><button key={value} type="button" aria-pressed={weeks===value} onClick={()=>{if(value!==weeks){setPayload(null);setWeeks(value);}}}>{value} weeks</button>)}
      </div>
    </section>
    {!stored?<><p role="status">Checking your saved records…</p>{moodOptIn&&<button type="button" onClick={()=>changeMoodAccess(false)}>Turn off mood &amp; energy analysis</button>}</>:stored.error||!model?
      <section className="pl-felt-dive-section"><p role="status">We couldn’t verify the records for this range.</p><button type="button" onClick={()=>{setPayload(null);setRetry(old=>old+1);}}>Try loading again</button>
      {moodOptIn&&<button type="button" onClick={()=>changeMoodAccess(false)}>Turn off mood &amp; energy analysis</button>}</section>:<>
    <section className="pl-felt-dive-section">
      <div className="pl-story-grid"><strong>Recorded days</strong>{model.periods.map((period,i)=><span key={period.start}><strong>{i?"Recent":"Earlier"}</strong><br/>{periodLabel(period)}</span>)}</div>
      {(moodOptIn?[...metrics,["checkIns","Saved check-ins"],["noCheckIns","Days without check-ins"]]:metrics).map(([key,name])=>
        <div className="pl-story-grid" key={key}><span>{name}</span>{model.periods.map(period=><strong key={period.start}>{period.days?period[key]:"–"}</strong>)}</div>)}
      <p>Rest and checkmarks can happen on the same day. No entry doesn’t mean no effort.</p>
      {model.compareAvailable?<><h3>Biggest habit changes</h3>{model.best.length?<ul>{model.best.map(item=><li key={item.key}><span>{item.label}</span><strong>{item.earlier} → {item.recent} checked days</strong></li>)}</ul>:<p>No saved checkmarks for active habits in these weeks.</p>}</>:
        <p>More recorded days are needed to call out changes between the two periods.</p>}
    </section>
    <section className="pl-felt-dive-section">
      <h3>What happens together?</h3>
      <p>Compare checkmarks on the same dates. Only recent non-rest days with a saved checkmark count here.</p>
      {habit?<label>Choose a habit<select value={habit.key} onChange={event=>setHabitChoice(event.target.value)}>{habits.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>:<p>Add an active habit to explore this view.</p>}
      {habit&&alongside?<div className="pl-story-picks"><label>Compare alongside<select value={alongside.key} onChange={event=>setAlongsideChoice(event.target.value)}>{others.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        <CountPair groups={model.pairing} labels={["With “"+alongside.label+"” checked","Without “"+alongside.label+"” checked"]} habitLabel={habit.label}/></div>:habit?<p>Add a second active habit to compare.</p>:null}
      <p>These are matching dates, not evidence that one habit led to another.</p>
    </section>
    <section className="pl-felt-dive-section">
      <h3>Mood, energy &amp; capacity</h3>
      {moodOptIn?<><p>Using your check-in choices for this visit. Journal text is not used.</p><button type="button" onClick={()=>changeMoodAccess(false)}>Turn off mood &amp; energy analysis</button></>:<>
        <p>Optional. Compare your check-in choices with recorded activity. This doesn’t share anything or read journal text.</p>
        <button type="button" onClick={()=>changeMoodAccess(true)}>Use my check-ins this visit</button>
      </>}
      {wellbeing&&<><div role="group" aria-label="Check-in metric" className="pl-story-compare">{feelingsChoices.map(([key,name])=>
        <button key={key} type="button" aria-pressed={feelings===key} onClick={()=>setFeelings(key)}>{name}</button>)}</div>
        <p>{wellbeing[selectedMetric[2]]} of {model.periods[1].days} recent days included {selectedMetric[1].toLowerCase()}.</p>
        {wellbeing[feelings].length?<ul>{wellbeing[feelings].map(item=><li key={item.label}><span>{item.label}</span><strong>{item.count} {item.count===1?"day":"days"}</strong></li>)}</ul>:<p>Nothing logged for this choice yet.</p>}</>}
    </section>
    {wellbeing&&<>
      <section className="pl-felt-dive-section">
        <h3>Habits by energy</h3>
        <p>Same dates with an energy check-in and a saved checkmark. Rest days are excluded.</p>
        {habit?<><label>Habit for energy comparison<select value={habit.key} onChange={event=>setHabitChoice(event.target.value)}>{habits.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <CountPair groups={wellbeing.energyComparison} labels={["Empty or low energy","Steady or high energy"]} habitLabel={habit.label}/></>:<p>Add an active habit to explore this view.</p>}
      </section>
      <section className="pl-felt-dive-section">
        <h3>Care and mood side by side</h3>
        <p>Only dates with a mood entry are included. This doesn’t tell us what caused a mood or how it changed.</p>
        <label>Compare by<select value={careType} onChange={event=>setCareType(event.target.value)}>{careChoices.filter(([key])=>key!=="habit"||!!habit).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
        {careType==="reset"&&!wellbeing.sessionsAvailable?<p>Reset history couldn’t be verified for this range. Try Rest or a checked habit instead.</p>:wellbeing.careComparison?
          <div className="pl-story-pair">{wellbeing.careComparison.map((group,i)=>{
            const detail=i?"Without this record":"With this record";
            return <div className="pl-story-snippet" key={detail}><strong>{detail} · {group.total} days</strong>
              <ul>{group.values.map(item=><li key={item.label}><span>{item.label}</span><b>{item.count}</b></li>)}</ul>
              <DateEvidence rows={group.dates} label={detail}/></div>;
          })}</div>:<p>{emptyMessage}</p>}
      </section>
    </>}
    </>}
    {onOpenHistory&&<button type="button" onClick={onOpenHistory}>See my free history</button>}
  </div>;
}
