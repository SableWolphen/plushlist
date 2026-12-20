import { HABIT_DIVE_WEEK_COUNTS,habitDiveChoices,loadMemberRecords,summarizeHabitDive } from "../progress-member-model.mjs";

const labelDate=value=>new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));
const periodLabel=({start,end})=>labelDate(start)+" – "+labelDate(end);

export function ProgressHabitDive({member,client,owner,today,tasks,onOpenHistory,onDraft,canDraft,currentIntention="",onBack}){
  const [key,setKey]=React.useState("");
  const [count,setCount]=React.useState(2);
  const [records,setRecords]=React.useState(null);
  const [retry,setRetry]=React.useState(0);
  const [note,setNote]=React.useState("");
  const [showPrompt,setShowPrompt]=React.useState(false);
  const choices=habitDiveChoices(tasks,owner,window.PlushLifeSchedule?.habitTypeForTask);
  const selection=choices.find(item=>item.key===key);
  const selected=!!selection;
  React.useEffect(()=>{
    if(!member||!selected)return;
    let alive=true;
    loadMemberRecords(client,{owner,today,authorized:member,windowWeeks:24})
      .then(data=>{if(alive)setRecords({owner,today,data});})
      .catch(()=>{if(alive)setRecords({owner,today,error:true});});
    return ()=>{alive=false;};
  },[member,client,owner,today,selected,retry]);
  if(!member)return null;
  const available=records?.owner===owner&&records.today===today?records:null;
  const summary=weeks=>selection&&available?.data?summarizeHabitDive({today,owner,count:weeks,key:selection.key,firstPossible:selection.firstPossible,...available.data}):null;
  const longest=summary(12)?.comparable;
  const active=count===12&&!longest?8:count;
  const current=summary(active);
  const chosenNote=note.trim();
  const draft=selection&&chosenNote?"When I choose to work on “"+selection.label+"”, I can try one small step. What I want to remember from my note: “"+chosenNote+"”":"";
  return <div aria-label="Habit Deep Dive" role="region" className="pl-habit-dive">
    <small>PLUS · PRIVATE ON YOUR ACCOUNT</small>
    <h3>Habit Deep Dive</h3>
    <p>Choose a habit and look back at your saved checkmarks. No grades or streaks.</p>
    {choices.length?<label>Choose a habit
      <select value={key} onChange={e=>{setKey(e.target.value);setShowPrompt(false);setNote("");}}>
        <option value="">Select a habit</option>{choices.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
    </label>:<p>No saved habits to choose yet. Your history is still available.</p>}
    {selection&&(!available?<p role="status">Loading complete weeks…</p>:available.error||!current?
      <><p role="status">Couldn’t verify comparable records. Your history wasn’t changed.</p><button type="button" onClick={()=>{setRecords(null);setRetry(v=>v+1);}}>Try again</button></>:
      <>
        <div role="group" aria-label="Habit comparison range">
          {HABIT_DIVE_WEEK_COUNTS.map(weeks=><button key={weeks} type="button" disabled={weeks===12&&!longest} aria-pressed={active===weeks}
            onClick={()=>setCount(weeks)}>{weeks} weeks</button>)}
        </div>
        {!longest&&<p>12 weeks is available once the habit existed through both 12-week periods and each has at least six weeks with saved steps.</p>}
        <p>Last {active} complete weeks vs. the {active} complete weeks before them. This week isn’t included.</p>
        <div className="pl-member-pair">
          {[[current.current,"Most recent"],[current.previous,"Previous"]].map(([block,title])=><article key={title}>
            <strong>{title}</strong><small>{periodLabel(block)}</small>
            {block.outside?<p>{current.began?"Before this habit started.":"Not enough history to tell when this habit started."}</p>:<>
              {block.partial&&<p>Only dates after this habit started are shown.</p>}
              <p>{block.habitDays} {block.habitDays===1?"day":"days"} checked for this habit</p>
              <p>{block.recordedDays} {block.recordedDays===1?"day":"days"} with a saved step · {block.restDays} rest</p>
            </>}
          </article>)}
        </div>
        <p>These are counts of recorded days, not a completion rate. No-entry and rest days aren’t counted as misses. The records don’t say when this habit was due.</p>
        {!current.comparable&&<p role="status">{current.fullPeriods?"Too few recorded weeks for a reliable comparison. Check off this habit as you go, or try a shorter range.":"This habit didn’t have a saved starting point across both periods. Try a shorter range or come back after more check-offs."}</p>}
        <details><summary>Show the weekly counts</summary>
          <ul>{[...current.previous.weeks,...current.current.weeks].map(block=><li key={block.start}>{periodLabel(block)}: {block.beforeHabit?"Outside this habit’s recorded dates":`${block.habitDays} habit ${block.habitDays===1?"day":"days"} · ${block.recordedDays} days with checks`}</li>)}</ul>
        </details>
        <details><summary>Time of day and Tiny versions</summary><p>Past checkmarks record a date, not a time of day or which version you did. These patterns aren’t available yet.</p></details>
        <button type="button" aria-expanded={showPrompt} onClick={()=>{if(showPrompt)setNote("");setShowPrompt(v=>!v);}}>Reflect with a note</button>
        {showPrompt&&<section aria-label="Optional reflection note">
          <p>Pick a note yourself and paste just the part you want to reflect on. Your journal isn’t read by this tool. This draft isn’t saved.</p>
          <label>Note you chose<textarea value={note} maxLength={600} rows={3} onChange={e=>setNote(e.target.value)}/></label>
          {draft&&<>
            <label>Optional intention template<textarea readOnly value={draft} rows={3}/></label>
            <p>Look at your note: What one small cue could you add to the template? Copy or adapt it yourself if it helps.</p>
            {canDraft?<p><strong>Current saved intention:</strong> {currentIntention||"No intention saved for this week."}</p>:<p role="status">Current intention isn’t available yet.</p>}
            <button type="button" disabled={!canDraft} onClick={()=>onDraft?.()}>Open current intention unchanged</button>
          </>}
          <button type="button" onClick={()=>{setNote("");setShowPrompt(false);}}>Keep everything as it is</button>
        </section>}
      </>)}
    <button type="button" onClick={onOpenHistory}>See my activity history</button>
    <button type="button" onClick={onBack}>Back to My Progress</button>
  </div>;
}
