import {habitDiveChoices} from "../progress-member-model.mjs";
import {loadStoryRecords,STORY_WEEKS,summarizeStory} from "../progress-story-model.mjs";

const countLabel=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
const formatted=value=>new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));
const periodLabel=row=>formatted(row.start)+" – "+formatted(row.end);
const emptyMessage="Need 5 logged days per group.";
function DateEvidence({rows,label}){
  const [showAll,setShowAll]=React.useState(false);
  return <details className="pl-story-dates" onToggle={event=>{if(!event.currentTarget.open)setShowAll(false);}}>
    <summary aria-label={"See dates · "+label}>See dates <span aria-hidden="true">›</span></summary>
    <ul>{rows.slice(0,showAll?rows.length:5).map(row=>
      <li key={row.date}><time dateTime={row.date}>{formatted(row.date)}</time><span>{row.state||(row.checkmarks!=null?row.checkmarks+" "+(row.checkmarks===1?"checkmark":"checkmarks"):row.mood||(row.marked?"Checked":"No saved checkmark"))}</span></li>)}</ul>
    {rows.length>5&&<button type="button" aria-pressed={showAll} onClick={()=>setShowAll(old=>!old)}>{showAll?"Show fewer":"Show all "+rows.length+" dates"}</button>}
  </details>;
}
function ChecksByMood({rows}){
  const [selected,setSelected]=React.useState("");
  const max=Math.max(1,...rows.map(group=>group.typical));
  const choice=rows.find(group=>group.label===selected);
  return <section className="pl-felt-dive-section">
    <h3>Mood &amp; checkmarks</h3>
    <p className="pl-story-helper">Typical checkmarks on days with this mood.</p>
    {rows.length?<div className="pl-story-mood-bars">{rows.map(group=><button type="button" key={group.label}
      aria-expanded={choice?.label===group.label} onClick={()=>setSelected(current=>current===group.label?"":group.label)}>
      <strong>{group.label}</strong><span className="pl-story-bar" aria-hidden="true"><i style={{width:100*group.typical/max+"%"}}/></span><span aria-hidden="true">›</span>
    </button>)}<span className="pl-story-scale" aria-hidden="true"><small>Fewer</small><small>More</small></span></div>:<p>Need 3 days with both a mood and a saved checklist.</p>}
    {choice&&<div className="pl-story-snippet">
      <strong>{choice.label} · {countLabel.format(choice.typical)} typical checkmarks</strong>
      <p>{choice.days} logged days</p>
      <DateEvidence key={choice.label} rows={choice.dates} label={choice.label}/>
    </div>}
  </section>;
}

const slots=period=>{
  const daysByDate=new Map(period.rows.map(row=>[row.date,row]));
  const size=Math.round((Date.parse(period.end+"T00:00:00Z")-Date.parse(period.start+"T00:00:00Z"))/86400000)+1;
  return Array.from({length:size},(_,index)=>{
    const date=new Date(Date.parse(period.start+"T00:00:00Z")+index*86400000).toISOString().slice(0,10);
    const row=daysByDate.get(date);
    const type=!row?"untracked":row.rest?"rest":row.keys.size>0?"checked":row.record?"zero":"missing";
    const state=type==="untracked"?"Before you joined":type==="rest"?(row.keys.size?row.keys.size+" checked · Rest":"Rest"):
      type==="checked"?row.keys.size+" checked":type==="zero"?"0 checked, saved entry":"No entry";
    return {date,type,state,mood:row?.mood||""};
  });
};
function WeekDots({periods}){
  return <section className="pl-felt-dive-section">
    <h3>Week by week</h3>
    <div className="pl-story-pair pl-story-dot-pair">{periods.map((period,index)=>{
      const days=slots(period),label=index?"Recent":"Earlier";
      return <div className="pl-story-snippet" key={label}>
        <strong>{label}</strong><p className="pl-story-helper">{periodLabel(period)}</p>
        <div className="pl-story-dots" aria-hidden="true">{days.map(day=><i key={day.date} data-day={day.type}/>)}</div>
        <DateEvidence key={period.start} rows={days.slice().reverse()} label={label}/>
      </div>;
    })}</div>
    <div className="pl-story-legend" aria-label="Dot key">
      <span><i data-day="checked" aria-hidden="true"/>Checked</span><span><i data-day="rest" aria-hidden="true"/>Rest</span>
      <span><i data-day="zero" aria-hidden="true"/>Logged zero</span><span><i data-day="missing" aria-hidden="true"/>No entry</span>
    </div>
  </section>;
}

const moodDots={happy:"☀",calm:"✦",okay:"●",tired:"☾",stressed:"≈",anxious:"∿",sad:"♢",angry:"!",lonely:"◇",overwhelmed:"✷",numb:"–",sick:"+"};
function LastWeekRecap({recap,onIntention,moodOptIn}){
  const [experiment,setExperiment]=React.useState(false);
  const pattern=moodOptIn?recap.pattern:null;
  const experimentHabit=recap.lighter?.label||pattern?.label||recap.steady?.label;
  const days=slots(recap).map(day=>{
    const mood=day.mood.charAt(0).toUpperCase()+day.mood.slice(1);
    return {...day,state:moodOptIn&&mood?day.state+" · "+mood:day.state};
  });
  return <section className="pl-felt-dive-section">
    <h2>Here’s your week</h2>
    <p className="pl-story-helper">{periodLabel(recap)} · Last completed week</p>
    <div className="pl-story-dots pl-week-recap-dots" aria-hidden="true">{days.map((day,index)=><span key={day.date}>
      <small>{"MTWTFSS"[index]}</small><i data-day={day.type}/>{moodOptIn&&<small className="pl-week-recap-mood">{moodDots[day.mood]||"·"}</small>}
    </span>)}</div>
    <div className="pl-story-legend" aria-label="Weekly dot key">
      <span><i data-day="checked" aria-hidden="true"/>Checked</span><span><i data-day="rest" aria-hidden="true"/>Rest</span>
      <span><i data-day="zero" aria-hidden="true"/>Logged zero</span><span><i data-day="missing" aria-hidden="true"/>No entry</span>
    </div>
    <DateEvidence rows={days} label="Last completed week"/>
    {pattern?<div className="pl-story-recap"><div>
      <strong>{pattern.label} was checked more often on days marked {pattern.higher.mood}.</strong>
      <p>{pattern.higher.marked} of {pattern.higher.dates.length} {pattern.higher.mood} days vs. {pattern.lower.marked} of {pattern.lower.dates.length} {pattern.lower.mood} days with saved checklists. This doesn’t tell us why.</p>
      <DateEvidence rows={[...pattern.higher.dates,...pattern.lower.dates].sort((a,b)=>a.date.localeCompare(b.date))} label="Mood comparison"/>
    </div></div>:recap.steady?<p>{recap.steady.label} showed up on {recap.steady.recent} days.</p>:
      <p>{recap.restDays?"You made room for rest.":recap.loggedDays?"No clear pattern this week.":"No checklist or Rest entries this week."}</p>}
    {experimentHabit&&<div className="pl-story-recap"><div><strong>Try next</strong><p>Keep “{experimentHabit}” small.</p>
      <button type="button" aria-expanded={experiment} onClick={()=>setExperiment(value=>!value)}>Try a Tiny version</button>
      {experiment&&<><p>Choose a smaller version of “{experimentHabit}” to try once. Nothing in your plan changes here.</p>
        {onIntention&&<button type="button" onClick={onIntention}>Set an intention</button>}</>}
    </div></div>}
  </section>;
}
function CountPair({groups,labels,habitLabel}){
  if(!groups)return <p>{emptyMessage}</p>;
  return <div className="pl-story-pair">{groups.map((group,i)=><div key={labels[i]} className="pl-story-snippet">
    <strong className="pl-story-cohort">{labels[i]}</strong>
    <div className="pl-story-count" aria-label={group.marked+" of "+group.total+" days checked for "+habitLabel}>{group.marked}<small> / {group.total}</small></div>
    <div className="pl-story-bar" aria-hidden="true"><i style={{width:100*group.marked/group.total+"%"}}/></div>
    <DateEvidence rows={group.dates} label={labels[i]}/>
  </div>)}</div>;
}
const metrics=[["active","✓ Checkmark days"],["rest","☾ Rest days"],["noProgress","○ No progress entry"]];
const careChoices=[["reset","Completed Reset"],["rest","Marked Rest"],["habit","Checked selected habit"]];
const feelingsChoices=[["moods","Mood","moodDays"],["energy","Energy","energyDays"],["capacity","Capacity","capacityDays"]];

export function ProgressPlusStory({member,client,owner,today,joinedAt,tasks=[],onOpenHistory,onIntention,moodOptIn=false,onMoodAccess,permissionMessage}){
  const [weeks,setWeeks]=React.useState(4);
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
  const changeMoodAccess=enabled=>{setPayload(null);onMoodAccess?.(enabled);};
  return <div className="pl-plus-story" aria-label="My Story analytics" role="region">
    <style>{`
      .pl-plus-story{display:grid;gap:10px;min-width:0}
      .pl-plus-story h2,.pl-plus-story h3,.pl-plus-story p{margin:0}
      .pl-plus-story h2{font-size:1.18rem}
      .pl-plus-story h3{font-size:1.04rem;margin-bottom:3px}
      .pl-plus-story p{margin:.25em 0 .4em}
      .pl-plus-story .pl-story-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:7px;margin-top:7px}
      .pl-plus-story .pl-story-snippet{padding:8px;border:1px solid var(--pl-theme-line);border-radius:11px;background:var(--pl-theme-surface-2);overflow-wrap:anywhere}
      .pl-plus-story .pl-story-count{font-size:clamp(1.2rem,5vw,1.75rem);font-weight:850;line-height:1.1;margin:6px 0}
      .pl-plus-story .pl-story-count small{font-size:.76em}
      .pl-plus-story .pl-story-mood-bars button{margin:2px 0;width:100%;display:grid;grid-template-columns:minmax(56px,30%) minmax(0,1fr) 10px;gap:8px;align-items:center;text-align:start;font-size:.84rem}
      .pl-plus-story .pl-story-mood-bars button[aria-expanded="true"]{border-color:var(--pl-theme-accent);outline:1px solid var(--pl-theme-accent);outline-offset:-2px}
      .pl-plus-story .pl-story-scale{display:flex;justify-content:space-between;margin:4px 20px 7px 34%;font-size:.8rem}
      .pl-plus-story .pl-story-dot-pair{grid-template-columns:repeat(2,minmax(0,1fr))}
      .pl-plus-story .pl-story-dots{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px 1px;justify-items:center;padding:5px 0}
      .pl-plus-story [data-day]{width:9px;height:9px;display:inline-block;border-radius:50%;border:1px solid var(--pl-theme-ink)}
      .pl-plus-story [data-day="checked"]{background:var(--pl-theme-accent)}
      .pl-plus-story [data-day="rest"]{border-radius:2px;background:var(--pl-theme-surface)}
      .pl-plus-story [data-day="missing"]{border-style:dashed}
      .pl-plus-story [data-day="zero"]{border-style:solid;background:none}
      .pl-plus-story [data-day="untracked"]{visibility:hidden}
      .pl-plus-story .pl-story-legend{display:flex;flex-wrap:wrap;gap:5px 10px;margin-top:6px;font-size:.72rem}
      .pl-plus-story .pl-story-legend span{display:inline-flex;align-items:center;gap:4px}
      .pl-plus-story .pl-week-recap-dots span{display:grid;gap:4px;justify-items:center}
      .pl-plus-story .pl-story-recap{display:grid;gap:5px}
      .pl-plus-story .pl-story-recap div{border-block-start:1px solid var(--pl-theme-line);padding-top:5px}
      .pl-plus-story .pl-story-recap strong{font-size:.83rem}
      .pl-plus-story .pl-story-cohort{font-size:.8rem;line-height:1.2;display:block}
      .pl-plus-story .pl-story-bar{height:6px;border-radius:4px;background:var(--pl-theme-surface);border:1px solid var(--pl-theme-line);overflow:hidden}
      .pl-plus-story .pl-story-bar i{height:100%;display:block;background:var(--pl-theme-accent)}
      .pl-plus-story .pl-story-helper{font-size:.82rem}
      .pl-plus-story .pl-story-dates>summary,.pl-plus-story .pl-story-method>summary{list-style:none}
      .pl-plus-story .pl-story-dates>summary::-webkit-details-marker,.pl-plus-story .pl-story-method>summary::-webkit-details-marker{display:none}
      .pl-plus-story .pl-story-method{font-size:.8rem}
      .pl-plus-story .pl-story-method>summary{font-weight:750;min-height:44px;align-content:center;cursor:pointer}
      .pl-plus-story .pl-story-method ul{margin-bottom:7px}
      .pl-plus-story .pl-story-method li{display:list-item}
      .pl-plus-story .pl-story-method[open]>summary span,.pl-plus-story .pl-story-dates[open]>summary span{display:inline-block;transform:rotate(90deg)}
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
    {!stored?<><p role="status">Loading your story…</p>{moodOptIn&&<button type="button" onClick={()=>changeMoodAccess(false)}>Turn off check-in analysis</button>}</>:stored.error||!model?
      <section className="pl-felt-dive-section"><p role="status">Couldn’t load this range.</p><button type="button" onClick={()=>{setPayload(null);setRetry(old=>old+1);}}>Try loading again</button>
      {moodOptIn&&<button type="button" onClick={()=>changeMoodAccess(false)}>Turn off check-in analysis</button>}</section>:<>
    <LastWeekRecap key={scope} recap={model.recap} onIntention={onIntention} moodOptIn={moodOptIn}/>
    <section className="pl-felt-dive-section">
      <h2>Compare weeks</h2>
      <div role="group" aria-label="My Story date range" className="pl-story-compare">
        {STORY_WEEKS.map(value=><button key={value} type="button" aria-pressed={weeks===value} onClick={()=>{if(value!==weeks){setPayload(null);setWeeks(value);}}}>{value} weeks</button>)}
      </div>
    </section>
    <WeekDots periods={model.periods}/>
    <section className="pl-felt-dive-section">
      <h3>By the numbers</h3>
      <div className="pl-story-grid"><strong>Days</strong>{model.periods.map((period,i)=><span key={period.start}><strong>{i?"Recent":"Earlier"}</strong><br/>{periodLabel(period)}</span>)}</div>
      {(moodOptIn?[...metrics,["checkIns","Saved check-ins"],["noCheckIns","Days without check-ins"]]:metrics).map(([key,name])=>
        <div className="pl-story-grid" key={key}><span>{name}</span>{model.periods.map(period=><strong key={period.start}>{period.days?period[key]:"–"}</strong>)}</div>)}
      {model.compareAvailable?<><h3>Biggest habit changes</h3>{model.best.length?<ul>{model.best.map(item=><li key={item.key}><span>{item.label}</span><strong>{item.earlier} → {item.recent} checked days</strong></li>)}</ul>:<p>No saved checkmarks for active habits in these weeks.</p>}</>:
        <p>Not enough logged days to compare yet.</p>}
    </section>
    {habit&&alongside&&<section className="pl-felt-dive-section">
      <h3>Habit pairs</h3>
      <p className="pl-story-helper">Checkmarks on the same day.</p>
      {habit?<label>Choose a habit<select value={habit.key} onChange={event=>setHabitChoice(event.target.value)}>{habits.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>:<p>Add an active habit to explore this view.</p>}
      {habit&&alongside?<div className="pl-story-picks"><label>Compare alongside<select value={alongside.key} onChange={event=>setAlongsideChoice(event.target.value)}>{others.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        <CountPair groups={model.pairing} labels={["With paired habit","Without paired habit"]} habitLabel={habit.label}/></div>:habit?<p>Add a second active habit to compare.</p>:null}
    </section>}
    <section className="pl-felt-dive-section">
      <h3>Mood, energy &amp; capacity</h3>
      {permissionMessage&&<p role="status">{permissionMessage}</p>}
      {moodOptIn?<><p className="pl-story-helper">Private · Remembered on this device</p><button type="button" onClick={()=>changeMoodAccess(false)}>Turn off check-in analysis</button></>:<>
        <p className="pl-story-helper">Optional. Uses check-ins and saved Reset dates, never journal text. Remembered on this device.</p>
        <button type="button" onClick={()=>changeMoodAccess(true)}>Use my check-ins</button>
      </>}
      {wellbeing&&<><div role="group" aria-label="Check-in metric" className="pl-story-compare">{feelingsChoices.map(([key,name])=>
        <button key={key} type="button" aria-pressed={feelings===key} onClick={()=>setFeelings(key)}>{name}</button>)}</div>
        <p className="pl-story-helper">{wellbeing[selectedMetric[2]]} / {model.periods[1].days} days with {selectedMetric[1].toLowerCase()} logged</p>
        {wellbeing[feelings].length?<ul>{wellbeing[feelings].map(item=><li key={item.label}><span>{item.label}</span><strong>{item.count} {item.count===1?"day":"days"}</strong></li>)}</ul>:<p>Nothing logged for this choice yet.</p>}</>}
    </section>
    {wellbeing&&<>
      <ChecksByMood rows={wellbeing.checksByMood}/>
      <section className="pl-felt-dive-section">
        <h3>Habits by energy</h3>
        <p className="pl-story-helper">Checked days / logged days</p>
        {habit?<><label>Habit for energy comparison<select value={habit.key} onChange={event=>setHabitChoice(event.target.value)}>{habits.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <CountPair groups={wellbeing.energyComparison} labels={["Low energy","Higher energy"]} habitLabel={habit.label}/></>:<p>Add an active habit to explore this view.</p>}
      </section>
      <section className="pl-felt-dive-section">
        <h3>Care and mood side by side</h3>
        <p className="pl-story-helper">Same-day logs, not cause and effect.</p>
        <label>Compare by<select value={careType} onChange={event=>setCareType(event.target.value)}>{careChoices.filter(([key])=>key!=="habit"||!!habit).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
        {careType==="reset"&&!wellbeing.sessionsAvailable?<p>Reset history couldn’t be verified for this range. Try Rest or a checked habit instead.</p>:wellbeing.careComparison?
          <div className="pl-story-pair">{wellbeing.careComparison.map((group,i)=>{
            const detail=i?"Not logged":"Logged";
            return <div className="pl-story-snippet" key={detail}><strong>{detail} · {group.total} days</strong>
              <ul>{group.values.map(item=><li key={item.label}><span>{item.label}</span><b>{item.count}</b></li>)}</ul>
              <DateEvidence rows={group.dates} label={detail}/></div>;
          })}</div>:<p>{emptyMessage}</p>}
      </section>
    </>}
    <details className="pl-story-method pl-felt-dive-section">
      <summary>How counts work <span aria-hidden="true">›</span></summary>
      <ul>
        <li>Complete weeks only. Days before you joined don’t count.</li>
        <li>Rest can overlap with checkmarks. No entry does not mean you skipped.</li>
        <li>Habit pairs and energy use days with a saved checkmark, excluding rest.</li>
        <li>Mood bars show the middle daily checkmark count on days with a mood and checklist record. A saved zero counts; missing days don’t.</li>
        <li>Low combines empty and low; higher combines steady and high.</li>
        <li>Care and mood uses days with a mood check-in. Same-day patterns don’t show cause or change.</li>
      </ul>
    </details>
    </>}
    {onOpenHistory&&<button type="button" onClick={onOpenHistory}>See my activity history</button>}
  </div>;
}
