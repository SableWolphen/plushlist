import { ProgressHabitDive } from "./progress-habit-dive.jsx";
import {habitWeekDates} from "../habit-studio-week.mjs";
import {loadMemberRecords,PATTERN_WEEK_COUNTS,summarizeMemberPatterns} from "../progress-member-model.mjs";

const displayDate=value=>new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));
const dates=({start,end})=>displayDate(start)+" – "+displayDate(end);
const numberOfDays=(n,word)=>n+" "+word+(n===1?" day":" days");

export function ProgressPlusMember({member,client,owner,today,tasks,onOpenHistory,onSeasonalSet,onDraft,canDraft,currentIntention=""}) {
  const [pane,setPane]=React.useState("start");
  const [count,setCount]=React.useState(2);
  const [loaded,setLoaded]=React.useState(null);
  const [retry,setRetry]=React.useState(0);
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
  if(!member)return null;
  const available=loaded?.scope===scope?loaded:null;
  const model=available?.data?summarizeMemberPatterns({today,owner,count:pane==="comparison"?count:2,...available.data,tasks}):null;
  const repeated=model?.repeated;
  const week=habitWeekDates(today);
  const note=repeated&&week.length===7?("For "+dates({start:week[0],end:week[6]})+
    ": When I choose to do “"+repeated.label+"”, I can try pairing it with a cue that already happens. I can keep what feels helpful."):"";
  const reviewExistingIntention=()=>{if(canDraft&&note)onDraft?.();};
  return <section className="pl-notebook-plus pl-notebook-member" aria-label="PlushLife Plus insights">
    {pane==="start"?<div>
      <small>PLUSH­LIFE PLUS</small>
      <h3>Deeper patterns</h3>
      <p>One useful observation, when there’s enough to compare.</p>
      <button type="button" onClick={()=>setPane("weekly")}>Open What helped?</button>
      <button type="button" onClick={()=>{setLoaded(null);setPane("deep-dive");}}>Open Habit Deep Dive</button>
      {onSeasonalSet&&<button type="button" onClick={onSeasonalSet}>See the seasonal set</button>}
    </div>:pane==="deep-dive"?<ProgressHabitDive member={member} client={client} owner={owner} today={today} tasks={tasks} onOpenHistory={onOpenHistory} onDraft={onDraft} canDraft={canDraft} currentIntention={currentIntention} onBack={()=>setPane("start")}/>:<>
      <div className="pl-member-header">
        <small>PLUS · PRIVATE ON YOUR ACCOUNT</small>
        <h3>{pane==="comparison"?"Compare weeks":pane==="review"?"Review a weekly cue":pane==="kept"?"All stays as it was":"What helped?"}</h3>
      </div>
      {!available?<p role="status">Loading comparable weeks…</p>:available.error||!model?
        <><p role="status">We couldn’t verify enough saved records to show this view right now. Your history hasn’t changed.</p><button type="button" onClick={()=>{setLoaded(null);setRetry(v=>v+1);}}>Try again</button></>:
        pane==="kept"?<>
          <p>Your plan, reminders, and history were left alone. Leaving an idea unused is always okay.</p>
          <button type="button" onClick={onOpenHistory}>See my free history</button>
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
      {pane!=="kept"&&<button type="button" onClick={onOpenHistory}>See my free history</button>}
      <button type="button" onClick={()=>{setPane("start");setCount(2);setLoaded(null);}}>Back to My Progress</button>
    </>}
  </section>;
}
