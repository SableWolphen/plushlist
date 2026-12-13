import { QuickCapture } from "./quick-capture.jsx";
import { useGuardianState } from "./plush-guardian.jsx";
import { ThemeScene, ThemeWorldContext, DesignIcon } from "./theme-world.jsx";
import { buildCozyDayPlan, weeklyCozyStory } from "../cozy-day-plan.mjs";
import { isWeeklyStoryDay } from "../daily-return.mjs";
import { themeAtmosphere } from "../theme-atmosphere.js";
import { HabitTypeIcon, habitTypeForRow } from "./shared.jsx";
import { HabitGoalCaption } from "./habit-studio.jsx";
import { startFocusTimer } from "./focus-timer.jsx";
import { SeeYouTomorrow } from "./see-you-tomorrow.jsx";

// Today's quick feelings row. Values are the check-in moods, so a tap saves the same check-in.
export const TODAY_MOODS = [["happy","Happy","😊"],["calm","Cozy","😌"],["sad","Sad","😢"],["tired","Sleepy","😴"],["stressed","Stressed","😣"]];
export const STORYBOOK_MOODS = [
  ["happy","Happy","🥰"],["calm","Calm","😌"],["okay","Okay","🙂"],["tired","Tired","😴"],["stressed","Stressed","🥺"]
];
const THEME_COPY = {
  none:{tag:"",detail:"Your space, at your own pace.",ending:"A little care counts.",symbol:""},
  baby:{tag:"Nursery",greeting:"A softer, brighter day awaits",detail:"One little step at a time. Your plush is cheering for you.",ending:"Little things deserve big hugs.",symbol:"🍼"},
  "baby-night":{tag:"Nursery",greeting:"A softer, brighter day awaits",detail:"One little step at a time. Your plush is cheering for you.",ending:"Little things deserve big hugs.",symbol:"🌙"},
  dino:{tag:"Dino adventure",greeting:"Small steps, big adventures",detail:"One little stomp at a time. Your plush is exploring with you.",ending:"Every little stomp counts.",symbol:"🦕"},
  soft:{tag:"Lavender",greeting:"A kinder, brighter you",detail:"Your little steps make room for a softer tomorrow.",ending:"Even quiet progress counts.",symbol:"💜"},
  meadow:{tag:"Mint",greeting:"You're doing great!",detail:"A fresh and cozy day, at your own pace.",ending:"You're enough, just as you are.",symbol:"🌿"},
  strawberry:{tag:"Strawberry",greeting:"A sweeter, brighter day",detail:"Every tiny win is worth celebrating.",ending:"Small steps lead to lovely days.",symbol:"🍓"},
  twilight:{tag:"Cozy night",greeting:"You made it through today",detail:"Rest counts too. You don't have to finish everything.",ending:"You did enough for today.",symbol:"🌙"},
  pink:{tag:"Pink petals",greeting:"A little kindness blooms",detail:"Grow gently and celebrate the little things.",ending:"You deserve kindness, too.",symbol:"🌸"},
  peach:{tag:"Peach",greeting:"A warm little moment",detail:"Take things in your own sweet time.",ending:"Little moments add up.",symbol:"🍑"},
  "soft-light":{tag:"Cloud",greeting:"A little breathing room",detail:"Your cozy corner is waiting.",ending:"Gentle progress is still progress.",symbol:"☁️"},
  garden:{tag:"Garden",greeting:"Give yourself room to grow",detail:"One little seed of progress today.",ending:"You're growing at your own pace.",symbol:"🌱"},
  ocean:{tag:"Ocean",greeting:"A breezy, easy day",detail:"One gentle wave at a time.",ending:"Little waves add up.",symbol:"🐚"},
  autumn:{tag:"Autumn",greeting:"A cozy, golden day",detail:"Warm socks, one small thing at a time.",ending:"Cozy little steps count.",symbol:"🍁"},
  snow:{tag:"Snow day",greeting:"A snug little day",detail:"Bundle up. Just one small thing at a time.",ending:"Every snug step counts.",symbol:"❄️"},
  galaxy:{tag:"Galaxy",greeting:"Your sky is full of stars",detail:"Every small step is a new star.",ending:"Look how bright your sky is.",symbol:"🪐"},
  lemonade:{tag:"Lemonade",greeting:"A bright, sunny day",detail:"Squeeze in one bright little thing.",ending:"Sunny little steps add up.",symbol:"🍋"}
};
export const storybookTheme = world => THEME_COPY[world] || THEME_COPY.none;
export function homeTaskPriority(row, nowMinutes = 12*60) {
  const task = row?.sourceTask || {};
  let score = task.essential || task.is_essential || task.essential_on_low_capacity ? 100 : 0;
  const clock = /^([01]\d|2[0-3]):([0-5]\d)/.exec(String(task.reminder_time || ""));
  if (clock) {
    const minutes = Number(clock[1])*60 + Number(clock[2]);
    const diff = minutes - nowMinutes;
    if (diff >= -120 && diff <= 120) score += 55 - Math.floor(Math.abs(diff) / 10);
  }
  const estimated = Number(task.estimated_minutes);
  if (Number.isFinite(estimated) && estimated > 0 && estimated <= 10) score += 8;
  if (habitTypeForRow(row) !== "regular") score += 3;
  return score;
}
export function storybookRows(rows=[],viewDone={},limit=3,nowMinutes = 12*60, includeCompleted = false, lingerKeys = []) {
  const active = rows.filter(row=>row && row.key && row.label && !row.isBonus && !row.sourceTask?.archived_at);
  // A task ticked a moment ago stays in its spot briefly, so the next task
  // doesn't slide under the same finger and there is time to undo.
  const lingering = new Set(lingerKeys || []);
  const pending = active.filter(row=>!viewDone[row.key] || lingering.has(row.key));
  const pool = includeCompleted ? active : pending.length ? pending : active;
  return pool.map((row,index)=>({row,index,score:homeTaskPriority(row,nowMinutes)}))
    .sort((a,b)=>(includeCompleted ? Number(!!viewDone[a.row.key])-Number(!!viewDone[b.row.key]) : 0) || b.score-a.score || a.index-b.index)
    .slice(0,limit).map(({row})=>({key:row.key,label:String(row.label),done:!!viewDone[row.key],habitType:habitTypeForRow(row),sourceTask:row.sourceTask,goal:row.goal}));
}
export function storybookGreeting(hour = new Date().getHours(), name = "") {
  // Greet people by the name they gave in onboarding; "Cozy" is only the fallback.
  const who = String(name || "").trim().replace(/\s+/g, " ").slice(0, 40) || "Cozy";
  const greeting = hour < 12 ? "Good morning, Cozy!" : hour < 18 ? "Good afternoon, Cozy!" : "Good evening, Cozy!";
  return greeting.replace("Cozy!", () => `${who}!`);
}
export function StorybookHome({userId,world="soft",rows=[],viewDone={},period,pct=0,toggle,openTaskManager,openDailyCheckIn,openTodayJournal,goToDashboard,setSettingsOpen,selectedOutfit,darkMode=false,syncStatus,online,tomorrowPreviewRows=[],tomorrowDateString="",dayType="full",weeklyHistory=[],dailyCheckInHistory=[], onQuickAdd, quickAddMessage, onEditTask, schedulePreview, scheduleNext=null, displayName="", selectDayType, nextStepTask=null, nextStepHint=null, pickEasierSuggestion, returnHook=null, lingerKeys=[], weeklyKickoffShowing=false, dayChosen=false, moreForToday=null, mood="", onMood, onOpenRewards}) {
  const companion=useGuardianState(userId);
  // Ignore a second tap that lands within a moment of the first, so one
  // double-tap can't finish two tasks or finish and undo the same one.
  const lastTapRef=React.useRef(0);
  const tapToggle=(row)=>{
    const now=Date.now();
    if (!row?.key || now-lastTapRef.current < 450) return;
    lastTapRef.current=now;
    toggle?.(row.key);
  };
  const [expanded, setExpanded] = React.useState(false);
  const [simpleToday, setSimpleToday] = React.useState(() => {
    try { return window.localStorage.getItem(`plushlife:today-simple:${userId || "guest"}`) !== "false"; }
    catch (_error) { return true; }
  });
  React.useEffect(() => {
    try { document.documentElement.dataset.plushGentle = simpleToday ? "true" : "false"; }
    catch (_error) { /* Optional presentation preference. */ }
  }, [simpleToday]);
  React.useEffect(() => {
    try { setSimpleToday(window.localStorage.getItem(`plushlife:today-simple:${userId || "guest"}`) !== "false"); }
    catch (_error) { setSimpleToday(true); }
  }, [userId]);
  const toggleSimpleToday = () => {
    setSimpleToday(value => {
      const next = !value;
      try { window.localStorage.setItem(`plushlife:today-simple:${userId || "guest"}`, String(next)); }
      catch (_error) { /* The view remains usable when storage is blocked. */ }
      return next;
    });
    setExpanded(false);
  };
  const [dayBusy, setDayBusy] = React.useState(false);
  const [moodBusy, setMoodBusy] = React.useState(false);
  const pickMood = async (value) => {
    if (moodBusy || typeof onMood !== "function") return;
    setMoodBusy(true);
    try { await onMood(value); } catch (_error) { /* The check-in keeps its last saved feeling. */ } finally { setMoodBusy(false); }
  };
  const rowTime = (row) => {
    const clock = String(row?.sourceTask?.reminder_time || "").slice(0, 5);
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(clock) ? (window.PlushLifeSchedule?.formatTime12?.(clock) || clock) : "";
  };
  const [dayMessage, setDayMessage] = React.useState("");
  // Once today's energy is picked, the picker folds into one quiet line.
  const [dayPickerOpen, setDayPickerOpen] = React.useState(false);
  const [dayPicked, setDayPicked] = React.useState(false);
  React.useEffect(() => { setDayPicked(false); }, [userId, period?.date]);
  React.useEffect(() => { setExpanded(false); setDayMessage(""); setDayPickerOpen(false); }, [userId, period?.date, dayType]);
  const cardStyle=id=>({order:(companion.home.order.indexOf(id)+1)*10,display:companion.home.hidden.includes(id)?"none":undefined});
  const context=React.useContext(ThemeWorldContext);
  const nursery=world === "baby" || world === "baby-night";
  const caregiver=context.voice === "fatherly" ? "Daddy" : "Mommy";
  const copy=nursery ? {...storybookTheme(world),tag:caregiver+" Mode",detail:`${caregiver}’s here, ${caregiver === "Mommy" ? "sweetheart" : "kiddo"}. One little job at a time.`,ending:`${caregiver}’s proud of your little steps.`} : storybookTheme(world);
  const atmosphere=nursery ? {...themeAtmosphere(world),heading:`${caregiver}’s little plan`,hint:`We can do your little jobs together, ${caregiver === "Mommy" ? "sweetheart" : "kiddo"}.`} : themeAtmosphere(world);
  const now=new Date();
  const previewSize = dayType === "rest" ? 0 : simpleToday && !expanded ? 1 : dayType === "tiny" ? 1 : ["soft","recovery"].includes(dayType) ? 2 : 3;
  // "Next up" is the smart next step when it is still open, else the top unfinished task.
  const pendingRows=storybookRows(rows,viewDone,1,now.getHours()*60+now.getMinutes());
  const smartNext=nextStepTask && nextStepTask.key && !viewDone[nextStepTask.key] ? {key:nextStepTask.key,label:String(nextStepTask.label || "")} : null;
  const next=dayType === "rest" ? null : smartNext || (pendingRows[0] && !pendingRows[0].done ? pendingRows[0] : null);
  // The Next up card already counts as one of today's suggestions, so the short
  // list underneath never shows that same task a second time.
  const listSize = next && !expanded ? Math.max(0, previewSize - 1) : previewSize;
  const visible=storybookRows(rows,viewDone,dayType === "rest" ? 0 : expanded ? rows.length : listSize + (next ? 1 : 0),now.getHours()*60+now.getMinutes(),expanded && dayType !== "rest",lingerKeys)
    .filter(row=>expanded || !next || row.key !== next.key).slice(0, expanded ? rows.length : listSize);
  const weekStory=weeklyCozyStory({history:weeklyHistory,checkIns:dailyCheckInHistory,today:period?.date || ""});
  const hasWeeklyStory=weekStory && (weekStory.stepCount > 0 || weekStory.checkIns > 0);
  // On Mondays the "A new week begins" card already sits above Today, so the
  // weekly story waits in "Coming up" until that card is closed.
  const weekStoryOnToday=hasWeeklyStory && isWeeklyStoryDay(period?.date || "") && !weeklyKickoffShowing;
  const completed=rows.filter(row=>row && row.key && row.label && !row.isBonus && !row.sourceTask?.archived_at && viewDone[row.key]).length;
  const total=rows.filter(row=>row && row.key && row.label && !row.isBonus && !row.sourceTask?.archived_at).length;
  const progress=total?Math.round(completed/total*100):0;
  // An achievable optional daily goal, not a streak or a new reward currency.
  const adventureTarget=dayType === "rest" ? 0 : Math.min(total,dayType === "tiny" ? 1 : ["soft","recovery"].includes(dayType) ? 2 : 3);
  const adventureDone=Math.min(completed,adventureTarget);
  const adventureComplete=adventureTarget>0 && adventureDone===adventureTarget;
  const habitCount=rows.filter(row=>row && row.key && row.label && !row.isBonus && !row.sourceTask?.archived_at && habitTypeForRow(row)!=="regular").length;
  const dayLabel=period?.date && /^\d{4}-\d{2}-\d{2}$/.test(period.date)
    ? new Date(period.date+"T12:00:00").toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})
    : "Today";
  const focus=()=>{
    try{sessionStorage.setItem("plushlife:focus-open:v1","1");}catch(_error){}
    window.dispatchEvent(new Event("plushlife:focus-one-step"));
  };
  const longDate=period?.date && /^\d{4}-\d{2}-\d{2}$/.test(period.date)
    ? new Date(period.date+"T12:00:00").toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"})
    : "Today";
  const smallerText=next && nextStepHint && nextStepHint.key === next.key ? nextStepHint.text : "";
  const chooseDay=async(value)=>{
    if (dayBusy || typeof selectDayType !== "function") return;
    // Tapping the day that is already set just confirms it and folds the picker.
    if (value === dayType || (value === "soft" && dayType === "recovery")) { setDayPicked(true); setDayPickerOpen(false); setDayMessage(""); return; }
    setDayBusy(true); setDayMessage("");
    try { const saved=await selectDayType(value); if (saved === false) setDayMessage("Couldn’t save that. Your day is unchanged."); else setDayPicked(true); }
    catch(_error){ setDayMessage("Couldn’t save that. Your day is unchanged."); }
    finally { setDayBusy(false); }
  };
  const dayNames={tiny:"Tiny",soft:"Soft",recovery:"Soft",full:"Full",rest:"Rest"};
  const showDayPicker=!(dayChosen || dayPicked) || dayPickerOpen || !!dayMessage;
  const actionsOrder=Math.max(cardStyle("tasks").order, cardStyle("shortcuts").order);
  const kindnessHidden=companion.home.hidden.includes("kindness");
  return <div className={darkMode ? "pl-storybook pl-storybook-dark pl2-storybook pl3-home" : "pl-storybook pl2-storybook pl3-home"} data-storybook-world={world}>

    <header className="pl-storybook-banner">
      {atmosphere.scene && <div className="pl-storybook-sky" aria-hidden="true"><img src={`./assets/worlds/${atmosphere.scene}.svg`} alt="" width="640" height="240" /></div>}
      <div className="pl-storybook-mascot" role="img" aria-label="Your PlushLife plush"><ThemeScene decorative focus outfit={selectedOutfit} mood={total > 0 && completed === total ? "happy" : "neutral"} /></div>
      <div className="pl-storybook-greeting"><p className={nursery ? "pl-storybook-small pl-nursery-mode-label" : "pl-storybook-small"}>{nursery ? `${copy.symbol} ${copy.tag}` : <button type="button" className="pl-storybook-date-link" onClick={()=>goToDashboard?.("week")} aria-label={`Open calendar, ${dayLabel}`}>{longDate}</button>}</p><h1>{nursery ? storybookGreeting().replace("Cozy!",caregiver === "Mommy" ? "sweetheart!" : "kiddo!") : storybookGreeting(undefined, displayName)}</h1>{!nursery && <p className="pl-mockup-subtitle">Let’s make today a good day.</p>}</div>
      <button type="button" className="pl-storybook-settings" aria-label="Open settings" onClick={()=>setSettingsOpen?.(true)}>⚙</button>
      {dayType !== "rest" && total > 0 && <div className="pl3-ring-card" role="status">
        <span className="pl3-ring" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48"><circle className="pl3-ring-track" cx="24" cy="24" r="20" /><circle className="pl3-ring-fill" cx="24" cy="24" r="20" strokeDasharray={`${(progress/100*125.66).toFixed(1)} 125.66`} transform="rotate(-90 24 24)" /></svg><b>{completed}/{total}</b></span>
        <span className="pl3-ring-copy"><strong>{completed === total ? "All done for today" : completed === 0 ? "Ready when you are" : `${total-completed} left for today`}</strong><small>One small thing at a time.</small></span>
      </div>}
      {(online===false || syncStatus==="error" || syncStatus==="syncing") && <span className="pl-companion-sync" role="status">{online===false?"Offline · changes will sync later":syncStatus==="error"?"Sync needs attention":"Saving…"}</span>}
    </header>
    {typeof onMood === "function" && <section className="pl-mockup-moods" aria-label="How are you feeling today?">
      <h2>How are you feeling today?</h2>
      <div className="pl-mockup-mood-row">{TODAY_MOODS.map(([value,label,emoji])=><button key={value} type="button" aria-pressed={mood === value} disabled={moodBusy} onClick={()=>pickMood(value)}><span aria-hidden="true">{emoji}</span><b>{label}</b></button>)}</div>
    </section>}
    {typeof selectDayType === "function" && !showDayPicker && <section className="pl3-energy pl3-energy-chosen" aria-label="Today's energy">
      <p>Today feels <strong>{dayNames[dayType] || "Full"}</strong></p>
      <button type="button" className="pl3-energy-change" aria-expanded="false" onClick={()=>setDayPickerOpen(true)}>Change</button>
    </section>}
    {typeof selectDayType === "function" && showDayPicker && <section className="pl3-energy" aria-label="How much do you have today?">
      <p>How much do you have today?</p>
      <div className="pl3-energy-options">{[["tiny","Tiny"],["soft","Soft"],["full","Full"],["rest","Rest"]].map(([value,label])=><button key={value} type="button" aria-pressed={(dayType === "recovery" ? "soft" : dayType) === value} disabled={dayBusy} onClick={()=>chooseDay(value)}>{label}</button>)}</div>
      {dayMessage && <p className="pl3-energy-message" role="status">{dayMessage}</p>}
    </section>}
    {next && <section className="pl3-next" aria-label="Next up">
      <p className="pl3-next-label">NEXT UP</p>
      <h2>{next.label}</h2>
      {smallerText && <p className="pl3-next-smaller"><strong>Smaller step:</strong> {smallerText}</p>}
      <div className="pl3-next-actions">
        <button type="button" className="pl3-next-done" onClick={()=>tapToggle(next)}>✓ Mark as done</button>
        {typeof pickEasierSuggestion === "function" && !smallerText && <button type="button" className="pl3-next-smaller-button" onClick={()=>pickEasierSuggestion(next.key)}>Make it easier</button>}
        {smallerText && <button type="button" className="pl3-next-smaller-button" onClick={()=>startFocusTimer({minutes:2,taskLabel:next.label,step:smallerText})}>Try 2 minutes</button>}
      </div>
    </section>}
    <section style={cardStyle("tasks")} className="pl-storybook-today" aria-label="Today's checklist">
      <div className="pl3-list-head">
        <h2>{dayType === "rest" ? "Today is for rest" : completed === total && total ? "Today · all done" : "Today’s little steps"}</h2>
        <div className="pl3-list-tools">
          {dayType !== "rest" && total > 0 && <span className="pl3-count" aria-label={`${completed} of ${total} done`}>{completed} of {total}</span>}
        </div>
      </div>
      {dayType === "rest" ? <p className="pl3-list-note">Your tasks are safe. You can come back when you are ready.</p> : dayType === "tiny" ? <p className="pl3-list-note">One small step is enough for today.</p> : ["soft","recovery"].includes(dayType) ? <p className="pl3-list-note">{previewSize === 1 ? "One gentle step at a time." : "Just two gentle steps to focus on."}</p> : null}
      {total > 0 && completed === total && <div className="pl-storybook-world-win" role="status"><span aria-hidden="true">{atmosphere.check}</span> {atmosphere.celebrate || "Your little wins are worth celebrating."}</div>}
      {dayType !== "rest" && total > 0 && <div className="pl-storybook-progress" role="progressbar" aria-label="Today's tasks completed" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div style={{width:progress+"%"}} /></div>}
      {visible.length ? <ul className="pl-storybook-list">{visible.map(row=><li key={row.key} data-habit-kind={row.habitType}><button className="pl-storybook-check" type="button" aria-label={"Done: "+row.label} aria-pressed={row.done} onClick={()=>tapToggle(row)}><span aria-hidden="true">{row.done?"✓":""}</span></button><span className="pl-storybook-task-copy"><HabitTypeIcon task={row.sourceTask} habitType={row.habitType}/><span className={row.done?"pl-storybook-complete":""}>{row.label}</span>{row.done && <span className="pl-storybook-world-motif" aria-hidden="true">{atmosphere.check}</span>}{row.habitType!=="regular" && <HabitGoalCaption taskKey={row.key} fallbackGoal={row.goal}/>}</span>{rowTime(row) && <span className="pl-mockup-row-time">{rowTime(row)}</span>}<button type="button" className="pl-storybook-detail" aria-label={"Edit "+row.label} onClick={()=>row.sourceTask && onEditTask ? onEditTask(row.sourceTask) : openTaskManager?.(period?.date)}>›</button></li>)}</ul> : dayType === "rest" ? <div className="pl-storybook-empty"><p>💜 Your little jobs can wait. Rest counts.</p></div> : total > 0 ? null : <div className="pl-storybook-empty"><p>A fresh page, just for you. 🌷</p><p>Tap Add a task to add your first little thing.</p></div>}
      {dayType !== "rest" && (expanded || total>visible.length) && <button type="button" className="pl-storybook-more" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded ? "Show fewer tasks" : `Show all ${total} tasks here${habitCount ? ` · ${habitCount} ${habitCount === 1 ? "habit" : "habits"}` : ""}`}</button>}
      <details className="pl-storybook-capture" key={`${userId}:${period?.date}`}><summary>＋ Add a task</summary><QuickCapture compact onQuickAdd={onQuickAdd} quickAddMessage={quickAddMessage} /></details>
    </section>
    {adventureTarget>0 && <section className="pl-storybook-today" style={{order:cardStyle("tasks").order + 1}} aria-label="Daily adventure">
      <div className="pl3-list-head"><h2>🧸 Daily adventure</h2><span className="pl3-count">{adventureDone} of {adventureTarget}</span></div>
      <p className="pl3-list-note">{adventureComplete ? "Adventure complete! Enjoy your little win." : "Try a few little steps today, at your own pace."}</p>
      <div className="pl-storybook-progress" role="progressbar" aria-label="Daily adventure progress" aria-valuenow={adventureDone} aria-valuemin={0} aria-valuemax={adventureTarget}><div style={{width:(adventureDone/adventureTarget*100)+"%"}}/></div>
      {adventureComplete && typeof onOpenRewards==="function" && <button type="button" className="pl-storybook-more" onClick={onOpenRewards}>Visit my rewards ›</button>}
      {!adventureComplete && next && <button type="button" className="pl-storybook-more" onClick={focus}>Try one little step ›</button>}
      <p className="pl3-list-note">Optional. Missing a day never takes away what you've earned.</p>
    </section>}
    <nav className="pl-mockup-comfort-row" style={{order:cardStyle("tasks").order + 1}} aria-label="Comfort and rewards">
      <button type="button" className="pl-mockup-comfort" onClick={()=>{window.__plushlifeOpenCozySpace=true;goToDashboard?.("care");}}><DesignIcon name="care"/><strong>Comfort me</strong><small>A moment for you</small></button>
      {typeof onOpenRewards === "function" && <button type="button" className="pl-mockup-rewards" onClick={()=>onOpenRewards()}><DesignIcon name="gift"/><strong>My rewards</strong><small>Celebrate your wins</small></button>}
    </nav>
    {returnHook && dayType !== "rest" && <SeeYouTomorrow style={{order:cardStyle("tasks").order + 2}} completed={completed} total={total} reward={returnHook.reward} tomorrowFirst={tomorrowPreviewRows[0]?.label || ""} offerReminder={!nursery && !!returnHook.offerReminder} suggestedTime={returnHook.suggestedTime} onEnableReminder={nursery ? undefined : returnHook.onEnableReminder} onDismissReminder={returnHook.onDismissReminder} />}
    {schedulePreview && <details className="pl-storybook-schedule" style={{order:actionsOrder + 1}}><summary>Today’s schedule{scheduleNext && <span className="pl-storybook-schedule-next"> · Next {window.PlushLifeSchedule?.formatTime12?.(scheduleNext.time) || scheduleNext.time} {scheduleNext.text}</span>}</summary>{schedulePreview}</details>}
    <nav style={cardStyle("shortcuts")} className="pl-storybook-doors" aria-label="Your everyday actions">
      <button type="button" className="pl-storybook-door pl-door-checkin" onClick={()=>openDailyCheckIn?.()}><span className="pl-storybook-door-emoji" aria-hidden="true">💗</span><strong>Check in</strong></button>
      <button type="button" className="pl-storybook-door pl-door-journal" onClick={()=>openTodayJournal?.()}><span className="pl-storybook-door-emoji" aria-hidden="true">📝</span><strong>Journal</strong></button>
      <button type="button" className="pl-storybook-door pl-door-guardian" onClick={()=>goToDashboard?.("guardian")}><span className="pl-storybook-door-emoji" aria-hidden="true">🧸</span><strong>Guardian</strong></button>
      <button type="button" className="pl-storybook-door pl-door-focus" onClick={focus}><span className="pl-storybook-door-emoji" aria-hidden="true">⏱</span><strong>Focus</strong></button>
    </nav>
    {world === "baby-night" && <button type="button" className="pl-storybook-bedtime" onClick={()=>goToDashboard?.("guardian")}>🌙 Ready for my bedtime routine? <span aria-hidden="true">›</span></button>}
    {weekStoryOnToday && <section className="pl-storybook-week pl3-week-today" style={{order:cardStyle("tasks").order + 3}} aria-label="Your week">
        <h3>📖 Your week · {weekStory.caringDays} caring {weekStory.caringDays===1?"day":"days"}</h3>
        <div className="pl-storybook-week-body">
          <strong>{weekStory.heading}</strong>
          <p>{weekStory.line}</p>
          <button type="button" onClick={()=>goToDashboard?.("progress")}>See my progress ›</button>
        </div>
      </section>}
    {(tomorrowPreviewRows.length > 0 || (hasWeeklyStory && !weekStoryOnToday)) && <details className="pl-storybook-lookahead" style={{order:actionsOrder + 2}}>
      <summary>Coming up <span>Tomorrow and your week</span></summary>
      {tomorrowPreviewRows.length > 0 && <section className="pl-storybook-tomorrow">
        <h3>Tomorrow</h3>
        <ul>{tomorrowPreviewRows.map(row=><li key={row.key}>{row.label}</li>)}</ul>
        <button type="button" onClick={()=>openTaskManager?.(tomorrowDateString)}>View tomorrow's tasks ›</button>
      </section>}
      {hasWeeklyStory && !weekStoryOnToday && <section className="pl-storybook-week">
        <h3>📖 Your week · {weekStory.caringDays} caring {weekStory.caringDays===1?"day":"days"}</h3>
        <div className="pl-storybook-week-body">
          <strong>{weekStory.heading}</strong>
          <p>{weekStory.line}</p>
          <button type="button" onClick={()=>goToDashboard?.("progress")}>See my progress ›</button>
        </div>
      </section>}
    </details>}


    {moreForToday && <div className="pl-storybook-more-for-today" style={{order:actionsOrder + 3}}>{moreForToday}</div>}
    <footer className="pl-storybook-simplicity pl-storybook-footer" style={{order:(companion.home.order.length + 3)*10}}>
      {!kindnessHidden && <p className="pl-storybook-kind-note">{copy.ending} ♡</p>}
      <button type="button" aria-pressed={simpleToday} onClick={toggleSimpleToday}>{simpleToday ? "Show a little more on Today" : "Keep Today simple"}</button>
    </footer>
  </div>;
}
