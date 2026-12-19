import { WorkspaceNavigation } from "./workspace-navigation.jsx";
import { ProgressHabitDive } from "./progress-habit-dive.jsx";
import {habitWeekDates} from "../habit-studio-week.mjs";
import {loadMemberRecords,loadProgressMonths,monthDeepDive,PATTERN_WEEK_COUNTS,summarizeMemberPatterns} from "../progress-member-model.mjs";

const displayDate=value=>new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));
const displayMonth=value=>new Intl.DateTimeFormat(undefined,{month:"short",timeZone:"UTC"}).format(new Date(value+"-01T00:00:00Z"));
const dates=({start,end})=>displayDate(start)+" – "+displayDate(end);
const numberOfDays=(n,word)=>n+" "+word+(n===1?" day":" days");

export function ProgressPlusMember({member,client,owner,today,tasks,onOpenHistory,onBack,onSeasonalSet,onDraft,canDraft,currentIntention="",renderTool}) {
  const [tool,setTool]=React.useState("habits");
  const [pane,setPane]=React.useState("start");
  const [count,setCount]=React.useState(2);
  const [loaded,setLoaded]=React.useState(null);
  const [retry,setRetry]=React.useState(0);
  const [range,setRange]=React.useState("month");
  const [monthRecords,setMonthRecords]=React.useState(null);
  const [monthRetry,setMonthRetry]=React.useState(0);

  const title=React.useRef(null);
  React.useEffect(()=>{title.current?.focus();},[]);
  const active=member&&pane!=="start"&&pane!=="deep-dive";
  const scope=owner+"|"+today;
  // Nothing beyond the free app is read until this owner opens the analysis.
  React.useEffect(()=>{
    if(!active)return;
    let alive=true;
    loadMemberRecords(client,{owner,today,authorized:member})
      .then(data=>{if(alive)setLoaded({scope,data});})
      .catch(()=>{if(alive)setLoaded({scope,error:true});});
    return ()=>{alive=false;};
  },[active,client,owner,today,retry]);
  React.useEffect(()=>{
    if(!member)return;
    let alive=true;
    loadProgressMonths(client,{owner,today,authorized:member})
      .then(data=>{if(alive)setMonthRecords({scope,data});})
      .catch(()=>{if(alive)setMonthRecords({scope,error:true});});
    return ()=>{alive=false;};
  },[member,client,owner,today,scope,monthRetry]);
  if(!member)return null;
  const stored=monthRecords?.scope===scope?monthRecords:null;
  const monthly=stored?.data?monthDeepDive({owner,today,...stored.data,tasks,habitType:window.PlushLifeSchedule?.habitTypeForTask,compare:range==="five-months"}):null;
  const available=loaded?.scope===scope?loaded:null;
  const model=available?.data?summarizeMemberPatterns({today,owner,count:pane==="comparison"?count:2,...available.data,tasks}):null;
  const repeated=model?.repeated;
  const week=habitWeekDates(today);
  const note=repeated&&week.length===7?("For "+dates({start:week[0],end:week[6]})+
    ": When I choose to do “"+repeated.label+"”, I can try pairing it with a cue that already happens. I can keep what feels helpful."):"";
  const reviewExistingIntention=()=>{if(canDraft&&note)onDraft?.();};
  return <section className="pl-notebook-plus pl-notebook-member pl-felt-dive-page" aria-label="PlushLife Plus insights">
    <button type="button" className="pl-felt-back" onClick={onBack}>‹ Progress</button>
    <header className="pl-felt-dive-heading"><h1 ref={title} tabIndex={-1}>Deep Dive</h1><span className="pl-felt-plus-patch">Plus</span></header>
    <WorkspaceNavigation label="Deep Dive tools" items={[["story","My story"],["context","Mood & habits"],["habits","Trends"]]} value={tool}
      onChange={section=>{if(section===tool)return;setTool(section);setPane("start");setCount(2);}}/>
    {tool==="habits"&&(pane==="start"||pane==="comparison")&&<div role="group" aria-label="Trend period" className="pl-felt-dive-range">
      <button type="button" aria-pressed={pane==="start"} onClick={()=>setPane("start")}>Months</button>
      <button type="button" aria-pressed={pane==="comparison"} onClick={()=>setPane("comparison")}>Weeks</button>
    </div>}
    {tool!=="habits"?<>
      <React.Suspense fallback={<p role="status">Opening this part of Deep Dive…</p>}>{renderTool?.(tool)}</React.Suspense>
      <button type="button" onClick={onOpenHistory}>See my activity history</button>
    </>:pane==="start"?<>
      <button type="button" onClick={()=>setTool("story")}>See your weekly recap</button>
      {!stored?<p role="status">Loading your saved checkmarks…</p>:
        stored.error||!monthly?<p role="status">Couldn’t verify your saved checkmarks. <button type="button" onClick={()=>{setMonthRecords(null);setMonthRetry(value=>value+1);}}>Try again</button></p>:null}
      <article className="pl-felt-dive-section">
        <h2>Month to month</h2>
        {monthly&&monthly.months.some(item=>item.days>0)?
          <ul className="pl-felt-month-bars" aria-label="Days with a saved checkmark by month">
            {monthly.months.map(({month,days},i)=><li key={month} data-current={i===4}>
              <strong>{days||"–"}</strong><i style={{height:(days/31*64)+"px"}} aria-hidden="true"/>
              <span>{displayMonth(month)}</span>
            </li>)}
          </ul>:<p>{monthly?"No saved checkmarks in these months yet.":"See days with a saved checkmark across five months."}</p>}
        <small>Days with a saved checkmark. The current month is still in progress.</small>
      </article>
      <article className="pl-felt-dive-section">
        <h2>Habit trends</h2>
        <div role="group" aria-label="Habit trend range" className="pl-felt-dive-range">
          <button type="button" aria-pressed={range==="month"} onClick={()=>setRange("month")}>This month</button>
          <button type="button" aria-pressed={range==="five-months"} onClick={()=>setRange("five-months")}>Last 5 months</button>
        </div>
        {monthly?.habits.length>0?<ul className="pl-felt-habit-bars">
          {monthly.habits.slice(0,5).map(habit=><li key={habit.key}>
            <span>{habit.label}</span><strong>{habit.days} {habit.days===1?"day":"days"}</strong>
            <i aria-hidden="true" style={{width:(habit.days/monthly.habits[0].days*100)+"%"}}/>
          </li>)}
        </ul>:<p>{monthly?"No checkmarks for active habits in this range yet.":"See which habits you checked off most often."}</p>}
        <button type="button" onClick={()=>{setLoaded(null);setPane("deep-dive");}}>Open Habit Deep Dive</button>
      </article>
      <article className="pl-felt-dive-section">
        <h2>Time of day</h2>
        <p>Based on your habits’ current reminder times, not when you checked them off.</p>
        {monthly?.times.some(item=>item.count>0)?<ul className="pl-felt-habit-bars">
          {monthly.times.map(item=><li key={item.label}><span>{item.label}</span><strong>{item.count}</strong>
            <i aria-hidden="true" style={{width:(item.count/Math.max(...monthly.times.map(entry=>entry.count))*100)+"%"}}/></li>)}
        </ul>:monthly?<p>No timed habits with saved checkmarks in this range yet.</p>:null}
      </article>
      <button type="button" onClick={()=>setPane("weekly")}>Open What helped?</button>
      <MoreHabitPatterns renderTool={renderTool}/>
      <MoreHabitPatterns renderTool={renderTool} view="areas" label="Care areas"/>
      <button type="button" onClick={onOpenHistory}>See my activity history</button>
      {onSeasonalSet&&<button type="button" onClick={onSeasonalSet}>See the seasonal set</button>}
    </>:pane==="deep-dive"?<ProgressHabitDive member={member} client={client} owner={owner} today={today} tasks={tasks} onOpenHistory={onOpenHistory} onDraft={onDraft} canDraft={canDraft} currentIntention={currentIntention} onBack={()=>setPane("start")}/>:<>
      <div className="pl-member-header">
        <small>PLUS · PRIVATE ON YOUR ACCOUNT</small>
        <h3>{pane==="comparison"?"Compare weeks":pane==="review"?"Review a weekly cue":pane==="kept"?"All stays as it was":"What helped?"}</h3>
      </div>
      {!available?<p role="status">Loading comparable weeks…</p>:available.error||!model?
        <><p role="status">We couldn’t verify enough saved records to show this view right now. Your history hasn’t changed.</p><button type="button" onClick={()=>{setLoaded(null);setRetry(v=>v+1);}}>Try again</button></>:
        pane==="kept"?<>
          <p>Your plan, reminders, and history were left alone. Leaving an idea unused is always okay.</p>
          <button type="button" onClick={onOpenHistory}>See my activity history</button>
          <button type="button" onClick={()=>setPane("comparison")}>Look at another range</button>
        </>:pane==="review"&&repeated&&note?<>
          <p>One optional note for {dates({start:week[0],end:week[6]})}. Nothing has changed yet.</p>
          <p><strong>Your saved weekly intention</strong></p>
          {canDraft?<blockquote>{currentIntention||"You haven’t saved one for this week."}</blockquote>:<p role="status">Your current intention is not loaded yet.</p>}
          <label>Suggested wording<textarea readOnly value={note} rows={3}/></label>
          <p>Copy the suggestion if you want it. The editor will open with your current wording unchanged. Only you can write or save it, and this won’t move a task or change reminders.</p>
          <button type="button" disabled={!canDraft} onClick={reviewExistingIntention}>Open my intention unchanged</button>
          <button type="button" onClick={()=>setPane("kept")}>Keep my routine</button>
        </>:pane==="comparison"?<>
          <p>Compare complete weeks, not scores. Current partial week isn’t included.</p>
          <div role="group" aria-label="Week range" className="pl-member-range">
            {PATTERN_WEEK_COUNTS.map(value=><button key={value} type="button" aria-pressed={count===value} onClick={()=>setCount(value)}>{value} weeks</button>)}
          </div>
          {model.comparable?<div>
            <p>Days with a checked step, shown separately from rest.</p>
            <div className="pl-member-pair">
            {[[model.earlier,"Earlier"],[model.recent,"More recent"]].map(([block,label])=><article key={label}>
              <strong>{label}</strong><small>{dates(block)}</small>
              <p>{numberOfDays(block.stepDays,"recorded step")} · {numberOfDays(block.restDays,"rest")}</p>
            </article>)}
            </div>
            <details><summary>Show each week</summary>
              <ol>{model.blocks.map(block=><li key={block.start}><span>{dates(block)}</span> {numberOfDays(block.stepDays,"recorded step")} · {numberOfDays(block.restDays,"rest")}</li>)}</ol>
            </details>
          </div>:<p>Nothing to compare yet. A few recorded days don’t tell a weekly story.</p>}
          <p><strong>Tiny vs. full:</strong> Not available. Saved checkmarks don’t distinguish versions.</p>
          <button type="button" onClick={()=>setPane("weekly")}>Back to What helped?</button>
        </>:<>
          <p>{dates(model.range)} · last 2 complete weeks</p>
          {repeated?<><h4>{repeated.label} showed up often</h4>
            <p>This was checked off on {repeated.days} of {model.total} days with a recorded step.</p>
            <p>Rest and days with no checks aren’t included. The records don’t say when or why the step happened. If it feels useful, you could try pairing it with something you already do.</p>
            <button type="button" onClick={()=>setPane("review")}>Review a weekly cue</button>
            <button type="button" onClick={()=>setPane("kept")}>Keep my routine</button>
          </>:<>
            <h4>{model.comparable?"No clear recurring step":"Nothing to compare yet"}</h4>
            <p>{model.comparable?"The recorded steps don’t point clearly to one thing to try.":"There aren’t enough comparable recorded days to suggest a change."} Just use PlushLife as usual.</p>
          </>}
          <button type="button" onClick={()=>setPane("comparison")}>Compare weeks</button>
        </>}
      {pane!=="kept"&&<button type="button" onClick={onOpenHistory}>See my activity history</button>}
      <button type="button" onClick={()=>{setPane("start");setCount(2);setLoaded(null);}}>Back to trends</button>
    </>}
  </section>;
}


// Keep the earlier rhythm tools available without duplicating the new overview by default.
function MoreHabitPatterns({renderTool,view="habits",label="More habit patterns"}) {
  const [opened,setOpened]=React.useState(false);
  return <details className="pl-felt-dive-section" onToggle={event=>{if(event.currentTarget.open)setOpened(true);}}>
    <summary>{label}</summary>
    {opened&&<React.Suspense fallback={<p role="status">Opening {label.toLowerCase()}…</p>}>{renderTool?.(view)}</React.Suspense>}
  </details>;
}
