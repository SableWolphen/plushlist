const DayGuide=React.lazy(()=>import("./day-guide.jsx"));
import { dayGoal } from "../plushworld.mjs";
import { RoomLink, RoomContext } from "./room-context.jsx";
import { QuickCapture } from "./quick-capture.jsx";
import { useGuardianState } from "../hooks/use-companion-state.js";
import { ThemeScene, ThemeWorldContext, DesignIcon } from "./theme-world.jsx";
import { buildCozyDayPlan, weeklyCozyStory } from "../cozy-day-plan.mjs";
import { isWeeklyStoryDay } from "../daily-return.mjs";
import { themeAtmosphere } from "../theme-atmosphere.js";
import { HabitTypeIcon, habitTypeForRow } from "./shared.jsx";
import { HabitGoalCaption, HabitRoutineEntry, HabitAmountEntry, useHabitRoutineFocus } from "./habit-studio.jsx";
import { startFocusTimer } from "./focus-timer.jsx";
import { StopQuestion, GuardianNudge } from "./gentle-asks.jsx";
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
// This tiny vector stays with the app bundle, including offline. It is only
// the default light scene; a chosen world and night mode keep their own art.
function ToyboxGarden() {
  return <svg viewBox="0 0 640 210" preserveAspectRatio="none" focusable="false" aria-hidden="true">
    <rect width="640" height="210" rx="16" fill="#d9efda" />
    <circle cx="505" cy="41" r="37" fill="#ffde88" />
    <path d="M0 135q130-54 270 4 110 43 213-9 82-43 157-1v81H0z" fill="#acd4ac"/>
    <path d="M0 165q134-34 265 11 157 47 258-6 68-23 117-12v52H0z" fill="#81b894"/>
    <path d="M382 59q11-17 28-11 10-19 29-11 7 3 10 10 15-3 21 12zm157 38q9-15 18-10 6-12 19-8 5 1 8 7 11-2 17 11z" fill="#fff9e4"/>
    <path d="M442 196v-28m32 27 6-30m112 28-2-30" stroke="#447c65" strokeWidth="4" strokeLinecap="round"/>
    <circle cx="442" cy="169" r="7" fill="#fff1bf"/><circle cx="480" cy="165" r="6" fill="#f4c3cd"/><circle cx="590" cy="163" r="7" fill="#fff1bf"/>
    <path d="M557 45q2 10 12 12-10 2-12 12-2-10-12-12 10-2 12-12Z" fill="#fffbe6"/>
    <path d="M12 10h616v188H12z" fill="none" stroke="#fff9e6" strokeWidth="2" strokeDasharray="5 5"/>
  </svg>;
}
const TodayFriend=React.lazy(()=>import("./companion-today.jsx").then(m=>({default:m.TodayFriend})));
const GreetingLine=React.lazy(()=>import("./companion-today.jsx").then(m=>({default:m.GreetingLine})));
export function StorybookHome({firstMinuteSupport,onDismissFirstMinuteSupport,moveTaskToTomorrow,reward,userId,world="soft",rows=[],viewDone={},period,pct=0,toggle,openTaskManager,openDailyCheckIn,openTodayJournal,goToDashboard,setSettingsOpen,selectedOutfit,darkMode=false,syncStatus,online,tomorrowPreviewRows=[],tomorrowDateString="",dayType="full",weeklyHistory=[],dailyCheckInHistory=[], onQuickAdd, quickAddMessage, onEditTask, schedulePreview, scheduleNext=null, displayName="", selectDayType, nextStepTask=null, nextStepHint=null, pickEasierSuggestion, returnHook=null, lingerKeys=[], weeklyKickoffShowing=false, dayChosen=false, moreForToday=null, mood="", onMood, onOpenRewards, onSendFeedback, hasGuardian=false, onOpenGuardian}) {
  const companion=useGuardianState(userId);
  const routineIsNext=useHabitRoutineFocus(period?.date,rows,dayType==="rest");
  const room=React.useContext(RoomContext);
  const showFirstMinuteSupport = firstMinuteSupport && dayType!=="rest" &&
    typeof onOpenGuardian==="function" && viewDone[firstMinuteSupport] === true;
  const [guiding,setGuiding]=React.useState(false);
  // Ignore a second tap that lands within a moment of the first, so one
  // double-tap can't finish two tasks or finish and undo the same one.
  const [recent,setRecent]=React.useState(null);
  const completionFocusRef = React.useRef(null);
  React.useEffect(()=>{
    if(!recent)return;
    let timeout;
    const expire = () => {
      // Never pull the sole keyboard Undo out from under its focused user.
      if (completionFocusRef.current?.contains(document.activeElement)) timeout = setTimeout(expire, 1000);
      else setRecent(null);
    };
    timeout = setTimeout(expire, 8000);
    return ()=>clearTimeout(timeout);
  },[recent]);
  const undoRow=recent && recent.user===userId && recent.date===period?.date && viewDone[recent.key] && rows.find(row=>row.key===recent.key);
  const lastTapRef=React.useRef({ key: "", at: 0 });
  const tapToggle=(row,event)=>{
    const now=Date.now();
    if (!row?.key || (row.key === lastTapRef.current.key && now-lastTapRef.current.at < 450 && (!row.done || event?.detail > 1))) return;
    lastTapRef.current={key:row.key,at:now};
    setRecent(row.done?null:{key:row.key,user:userId,date:period?.date});
    toggle?.(row.key,period?.date,!row.done,true);
  };
  // Skip rotates suggestions only. The plan, completion history and reminders stay intact.
  const [skipped, setSkipped] = React.useState([]);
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
  React.useEffect(() => { setExpanded(false); setSkipped([]); setDayMessage(""); setDayPickerOpen(false); }, [userId, period?.date, dayType]);
  const cardStyle=id=>({order:(companion.home.order.indexOf(id)+1)*10,display:companion.home.hidden.includes(id)?"none":undefined});
  const context=React.useContext(ThemeWorldContext);
  const nursery=world === "baby" || world === "baby-night";
  const toyboxGarden = !darkMode && (world === "none" || !world);
  const caregiver=context.voice === "fatherly" ? "Daddy" : "Mommy";
  const copy=nursery ? {...storybookTheme(world),tag:caregiver+" Mode",detail:`${caregiver}’s here, ${caregiver === "Mommy" ? "sweetheart" : "kiddo"}. One little job at a time.`,ending:`${caregiver}’s proud of your little steps.`} : storybookTheme(world);
  const atmosphere=nursery ? {...themeAtmosphere(world),heading:`${caregiver}’s little plan`,hint:`We can do your little jobs together, ${caregiver === "Mommy" ? "sweetheart" : "kiddo"}.`} : themeAtmosphere(world);
  const now=new Date();
  // Simple Today leads with the recommended task. All tasks remain available for undo.
  const shortDay = dayType === "tiny" || ["soft","recovery"].includes(dayType);
  const previewSize = dayType === "rest" ? 0 : dayType === "tiny" ? 1 : ["soft","recovery"].includes(dayType) ? 2 : expanded ? Math.max(rows.length, 8) : 8;
  // "Next up" is the smart next step when it is still open, else the top unfinished task.
  const {completed,total,available,reached}=dayGoal(rows,viewDone,dayType);
  const nowMinutes=now.getHours()*60+now.getMinutes();
  const ordered=storybookRows(rows,viewDone,rows.length,nowMinutes,true,lingerKeys);
  const pending=ordered.filter(r=>!r.done);
  const smart=pending.find(r=>r.key===nextStepTask?.key);
  const suggested = smart ? [smart, ...pending.filter(row => row !== smart)] : pending;
  const byKey = new Map(pending.map(row => [row.key, row]));
  const skippedKeys = new Set(skipped);
  const queue = [...suggested.filter(row => !skippedKeys.has(row.key)), ...skipped.map(key => byKey.get(key)).filter(Boolean)];
  const next=dayType==="rest" || (shortDay && reached) ? null : queue[0];
  const skipNext = () => setSkipped([...skipped.filter(key => byKey.has(key) && key !== next.key), next.key]);
  const all=next && (shortDay || skipped.length || ordered.indexOf(next)>=previewSize) && !expanded ?
    [next,...ordered.filter(row=>row.key!==next.key)]:ordered;
  // Keep finished rows in the short plan for Undo. Never replace a completed
  // one-step day with an unending queue of new obligations.
  const doneRows=ordered.filter(row=>row.done);
  const pinnedDone = simpleToday && !expanded && undoRow ? doneRows.find(row => row.key === undoRow.key) : null;
  const visible=dayType==="rest"?[]:pinnedDone?[pinnedDone]:expanded?all:simpleToday && next ? [next] : shortDay?
    [...all.filter(r=>!r.done).slice(0,total-completed),...doneRows.slice(0,completed)]:
    simpleToday ? (next ? [next] : doneRows.slice(0,1)) : all.slice(0,previewSize);
  const weekStory=weeklyCozyStory({history:weeklyHistory,checkIns:dailyCheckInHistory,today:period?.date || ""});
  const hasWeeklyStory=weekStory && (weekStory.stepCount > 0 || weekStory.checkIns > 0);
  // The weekly story waits for the Monday dialog to close.
  const weekStoryOnToday=hasWeeklyStory && isWeeklyStoryDay(period?.date || "") && !weeklyKickoffShowing;
  const progress=total?Math.round(completed/total*100):0;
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
    if (value === dayType || (value === "soft" && dayType === "recovery")) { if (value==="rest") room?.rest(); setDayPicked(true); setDayPickerOpen(false); setDayMessage(""); return; }
    setDayBusy(true); setDayMessage("");
    try { const saved=await selectDayType(value); if (saved === false) setDayMessage("Couldn’t save that. Your day is unchanged."); else {setDayPicked(true);if(value==="rest")room?.rest();} }
    catch(_error){ setDayMessage("Couldn’t save that. Your day is unchanged."); }
    finally { setDayBusy(false); }
  };
  const dayNames={tiny:"Tiny",soft:"Soft",recovery:"Soft",full:"Full",rest:"Rest"};
  const showDayPicker=!(dayChosen || dayPicked) || dayPickerOpen || !!dayMessage;
  const actionsOrder=Math.max(cardStyle("tasks").order, cardStyle("shortcuts").order);
  const kindnessHidden=companion.home.hidden.includes("kindness");
  return <div className={darkMode ? "pl-storybook pl-storybook-dark pl2-storybook pl3-home" : "pl-storybook pl2-storybook pl3-home"} data-storybook-world={world} data-toybox-home="true" data-toybox-garden={toyboxGarden || undefined}>

    <header className="pl-storybook-banner">
      <div className="pl-storybook-sky" aria-hidden="true">{toyboxGarden ? <ToyboxGarden/> : <img src={`./assets/worlds/${atmosphere.scene || (darkMode?"night":"cloud")}.svg`} alt="" width="640" height="240" />}</div>
      <div className="pl-storybook-greeting"><p className={nursery ? "pl-storybook-small pl-nursery-mode-label" : "pl-storybook-small"}>{nursery ? `${copy.symbol} ${copy.tag}` : <button type="button" className="pl-storybook-date-link" onClick={()=>goToDashboard?.("week")} aria-label={`Open calendar, ${dayLabel}`}>{longDate}</button>}</p><h1>{nursery ? storybookGreeting().replace("Cozy!",caregiver === "Mommy" ? "sweetheart!" : "kiddo!") : displayName ? <>Today, {displayName} <span aria-hidden="true">♡</span></> : "Today"}</h1>{!nursery && <p className="pl-mockup-subtitle">{room?<React.Suspense fallback="Let’s make today a good day."><GreetingLine rest={dayType==="rest"}/></React.Suspense>:"Let’s make today a good day."}</p>}</div>
      <button type="button" className="pl-storybook-mascot" aria-label="Open My Plush" style={{cursor:"pointer",padding:0,border:0,pointerEvents:"auto"}} onClick={()=>room?room.open("Room"):onOpenRewards?.()}><React.Suspense fallback={<ThemeScene decorative focus outfit={selectedOutfit} mood={total > 0 && completed === total ? "happy" : "neutral"} />}><TodayFriend complete={total > 0 && completed===total} outfit={selectedOutfit} rest={dayType==="rest"}/></React.Suspense>{room&&<span className="rh-today-plush-label" aria-hidden="true">My Plush ›</span>}</button>
      <button type="button" className="pl-storybook-settings" aria-label="Open settings" onClick={()=>setSettingsOpen?.(true)}><DesignIcon name="gear"/></button>
      {!simpleToday && dayType !== "rest" && total > 0 && <div className="pl3-ring-card" role="status">
        <span className="pl3-ring" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48"><circle className="pl3-ring-track" cx="24" cy="24" r="20" /><circle className="pl3-ring-fill" cx="24" cy="24" r="20" strokeDasharray={`${(progress/100*125.66).toFixed(1)} 125.66`} transform="rotate(-90 24 24)" /></svg><b>{completed}/{total}</b></span>
        <span className="pl3-ring-copy"><strong>{completed === total ? "Your plan is complete" : completed === 0 ? "Ready when you are" : `${total-completed} left for today`}</strong><small>One small thing at a time.</small></span>
      </div>}
      {(online===false || syncStatus==="error" || syncStatus==="syncing") && <span className="pl-companion-sync" role="status">{online===false?"Offline · changes will sync later":syncStatus==="error"?"Sync needs attention":"Saving…"}</span>}
    </header>
    {!simpleToday && reward}
    {!simpleToday && <div className="tr-tools"><RoomLink open={onOpenRewards} />
      {room&&<button type="button" className="tr-help" onClick={()=>room.open("Calm")}>I need help</button>}
    </div>}
    <section style={cardStyle("tasks")} className="pl-storybook-today" aria-label="Today's checklist">
      <div className="pl3-list-head">
        <h2>{dayType === "rest" ? "Today is for rest" : reached ? (shortDay ? dayNames[dayType]+" Day complete" : "Today · all done") : "Today’s little steps"}</h2>
        <div className="pl3-list-tools">
          {dayType !== "rest" && total > 0 && <span className="pl3-count" aria-label={`${completed} of ${total} done`}>{completed} of {total}</span>}
        </div>
      </div>
      {dayType === "rest" ? <p className="pl3-list-note">Your tasks are safe. You can come back when you are ready.</p> : shortDay && reached ? <p className="pl3-list-note">That’s enough for today. Your full list is still in Plan.</p> : dayType === "tiny" ? <p className="pl3-list-note">One small step is enough for today.</p> : total && ["soft","recovery"].includes(dayType) ? <p className="pl3-list-note">{total === 1 ? "One gentle step at a time." : "Just two gentle steps to focus on."}</p> : null}
      {total > 0 && completed === total && <div className="pl-storybook-world-win" role="status"><span aria-hidden="true">{atmosphere.check}</span> {atmosphere.celebrate || "Your little wins are worth celebrating."}</div>}
      {dayType !== "rest" && total > 0 && <div className="pl-storybook-progress" role="progressbar" aria-label="Today's tasks completed" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div style={{width:progress+"%"}} /></div>}
      {visible.length ? <ul className="pl-storybook-list" aria-live={expanded ? "off" : "polite"}>
        {visible.map(row => {
          const isNext = !routineIsNext && !!next && row.key === next.key && !row.done;
          const isPinned = row.key === pinnedDone?.key;
          const front = isNext || isPinned;
          const check = <button className="pl-storybook-check" type="button" aria-label={(row.done ? "Undo: " : "Done: ")+row.label} aria-pressed={row.done} onClick={event => tapToggle(row,event)}>
            <span aria-hidden="true">{isPinned ? "Undo" : row.done ? "✓" : ""}</span>
          </button>;
          return <li key={row.key} data-habit-kind={row.habitType} className={front ? "pl3-row-next" : undefined}>
            <span className={front ? (isPinned ? "pl-toybox-complete-action pl-finish-line" : "pl-toybox-complete-action") : "pl-toybox-row-check"}
              ref={isPinned ? completionFocusRef : null}>{check}</span>
            <span className="pl-storybook-task-copy">
              <span className={row.done ? "pl-storybook-complete" : "pl-storybook-task-title"}>{row.label}</span>
              {isNext && <span className="pl3-row-next-label">Next up</span>}
              <HabitTypeIcon task={row.sourceTask} habitType={row.habitType}/>
              {row.done && <span className="pl-storybook-world-motif" aria-hidden="true">{atmosphere.check}</span>}
              {row.habitType !== "regular" && <HabitGoalCaption taskKey={row.key} fallbackGoal={row.goal}/>}
              {isNext && smallerText && <span className="pl3-next-smaller"><strong>Smaller step:</strong> {smallerText}</span>}
            </span>
            {rowTime(row) && <span className="pl-mockup-row-time">{rowTime(row)}</span>}
            <button type="button" className="pl-storybook-detail" aria-label={"Edit "+row.label} onClick={() => row.sourceTask && onEditTask ? onEditTask(row.sourceTask) : openTaskManager?.(period?.date)}>›</button>
            {row.habitType!=="regular"&&dayType!=="rest"&&<HabitAmountEntry taskKey={row.key} />}
          </li>;
        })}
      </ul> : dayType === "rest" ? <div className="pl-storybook-empty"><p>💜 Your little jobs can wait. Rest counts.</p></div> :
        total > 0 ? null : <p className="pl3-list-note">Nothing planned yet. Add one task or leave today open.</p>}
      {undoRow && !pinnedDone && <div className="pl-finish-line">
        <span>✓ {undoRow.label}</span>
        <button type="button" onClick={()=>{setRecent(null);toggle?.(undoRow.key)}}>Undo</button>
      </div>}
      {showFirstMinuteSupport && <aside className="pl3-ask pl-first-minute-support" aria-label="Optional Guardian support">
        <h2>Want someone in your corner?</h2>
        <p>A Guardian is a real person you trust. Nothing is shared unless you choose to share it.</p>
        <div className="pl3-ask-actions">
          <button type="button" className="pl3-ask-yes" onClick={()=>{onDismissFirstMinuteSupport?.();onOpenGuardian();}}>Explore Guardian</button>
          <button type="button" className="pl3-ask-skip" onClick={onDismissFirstMinuteSupport}>Not now</button>
        </div>
      </aside>}
      <div className="pl-today-toolbar">
        {!routineIsNext && visible.includes(next) && <>
          <button type="button" className="pl3-next-smaller-button pw-focus-start" onClick={() => startFocusTimer({minutes:2,taskLabel:next.label,step:smallerText,taskKey:next.key,date:period?.date})}>2 min timer</button>
          {!expanded && simpleToday && pending.length > 1
            ? <button type="button" className="pl3-next-smaller-button" onClick={skipNext}>Skip for now</button>
            : typeof pickEasierSuggestion === "function" && !smallerText && <button type="button" className="pl3-next-smaller-button" onClick={() => pickEasierSuggestion(next.key)}>Make it easier</button>}
        </>}
        <details className="pl-storybook-capture" open={dayType !== "rest" && available === 0} key={`${userId}:${period?.date}`}><summary onClick={event=>{
          const details=event.currentTarget.parentElement;
          if(!details.open){
            event.preventDefault();
            details.open=true;
            details.querySelector("input")?.focus();
          }
        }}>＋ Quick add</summary><QuickCapture compact onQuickAdd={onQuickAdd} quickAddMessage={quickAddMessage} /></details>
      </div>
      <div className="pl-today-list-links">
        <button type="button" className="pl-guide-launch" onClick={()=>setGuiding(true)}><span aria-hidden="true">✦ </span>Help me decide</button>
        {dayType !== "rest" && (expanded || available>visible.length) && <button type="button" className="pl-storybook-more" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded ? "Show fewer tasks" : `Show all ${available} tasks here${habitCount ? ` · ${habitCount} ${habitCount === 1 ? "habit" : "habits"}` : ""}`}</button>}
      </div>
      {dayType !== "rest" && reached && completed > 0 && tomorrowDateString && openTaskManager &&
        <button type="button" className="pl3-tomorrow-link" onClick={() => openTaskManager(tomorrowDateString)}>
          {tomorrowPreviewRows.length ? "View tomorrow’s plan" : "Plan for tomorrow"} ›
          <small>{tomorrowPreviewRows.length ? tomorrowPreviewRows[0].label : "Tomorrow is open. Add a step if you like."}</small>
        </button>}

      <HabitRoutineEntry rest={dayType==="rest"} />
      {guiding&&<React.Suspense fallback={<p role="status">Opening your plan…</p>}><DayGuide key={userId+period.date} today={period.date} room={room} rows={queue} dayType={dayType} completed={completed} move={moveTaskToTomorrow} close={()=>setGuiding(false)}/></React.Suspense>}
    </section>
    <details key={userId+":"+period?.date+":"+simpleToday} className="pl-quick-check" open={!simpleToday} style={{order:cardStyle("tasks").order+1}}>
      <summary>Check in · {TODAY_MOODS.find(([id])=>id===mood)?.[1] || "Mood & energy"}{mood || dayChosen || dayPicked ? " · "+(dayNames[dayType] || "Full")+" day" : ""}</summary>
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
    </details>
    {simpleToday && <RoomLink open={onOpenRewards} style={{order:cardStyle("tasks").order+1}}/>}
    {reward && <div style={{order:actionsOrder+6}}>{reward}</div>}
    <details className="pl-extra-today" key={"tools:"+userId+period?.date+simpleToday} open={!simpleToday} style={{order:actionsOrder+5}}>
      <summary>More for today · PlushWorld &amp; tools</summary>
    {room && <div className="pw-today" style={{order:cardStyle("tasks").order + 1}}>
      <button type="button" className="pw-door" onClick={()=>room.open("World")}>
        <span aria-hidden="true">🗺️</span>
        <span><strong>Explore PlushWorld</strong><small>Find stories, little adventures and quiet places</small></span><b aria-hidden="true">›</b>
      </button>
      {room.failed&&<small role="alert">Your room could not save. Previous items are safe. Check storage or reopen this account.</small>}
    </div>}
    {room && <div style={{order:cardStyle("tasks").order + 1}}><StopQuestion userId={userId} accountStart={room.accountStart} today={room.today} onSend={onSendFeedback}/><GuardianNudge userId={userId} caringDays={room.stats?.dates?.length || 0} hasGuardian={hasGuardian} onInvite={onOpenGuardian} accountStart={room.accountStart} today={room.today}/></div>}
    {simpleToday && <button type="button" className="pl3-moment-link" style={{order:cardStyle("tasks").order + 1}} onClick={()=>{window.__plushlifeOpenCozySpace=true;goToDashboard?.("care");}}><DesignIcon name="care"/><strong>Need a moment?</strong><small>Breathe · Comfort</small><span aria-hidden="true">›</span></button>}
    {!simpleToday && <nav className="pl-mockup-comfort-row" style={{order:cardStyle("tasks").order + 1}} aria-label="Comfort and rewards">
      <button type="button" className="pl-mockup-comfort" onClick={()=>{window.__plushlifeOpenCozySpace=true;goToDashboard?.("care");}}><DesignIcon name="care"/><strong>Comfort me</strong><small>A moment for you</small></button>
      {typeof onOpenRewards === "function" && <button type="button" className="pl-mockup-rewards" onClick={()=>room?room.open("Room"):onOpenRewards()}><DesignIcon name="gift"/><strong>My Plush</strong><small>Dress up and decorate</small></button>}
    </nav>}
    {/* Usage data (Dec 2026): almost nobody had reminders on, so the gentle reminder offer appears right after the first tick. */}{returnHook && dayType !== "rest" && (!simpleToday || completed > 0) && <SeeYouTomorrow style={{order:cardStyle("tasks").order + 2}} completed={completed} total={total} reward={returnHook.reward} tomorrowFirst={tomorrowPreviewRows[0]?.label || ""} offerReminder={!nursery && !!returnHook.offerReminder} suggestedTime={returnHook.suggestedTime} onEnableReminder={nursery ? undefined : returnHook.onEnableReminder} onDismissReminder={returnHook.onDismissReminder} />}
    {schedulePreview && <details className="pl-storybook-schedule" style={{order:actionsOrder + 1}}><summary>Today’s schedule{scheduleNext && <span className="pl-storybook-schedule-next"> · Next {window.PlushLifeSchedule?.formatTime12?.(scheduleNext.time) || scheduleNext.time} {scheduleNext.text}</span>}</summary>{schedulePreview}</details>}
    {!simpleToday && <nav style={cardStyle("shortcuts")} className="pl-storybook-doors" aria-label="Your everyday actions">
      <button type="button" className="pl-storybook-door pl-door-checkin" onClick={()=>openDailyCheckIn?.()}><span className="pl-storybook-door-emoji" aria-hidden="true">💗</span><strong>Check in</strong></button>
      <button type="button" className="pl-storybook-door pl-door-journal" onClick={()=>openTodayJournal?.()}><span className="pl-storybook-door-emoji" aria-hidden="true">📝</span><strong>Journal</strong></button>
      <button type="button" className="pl-storybook-door pl-door-guardian" onClick={()=>goToDashboard?.("guardian")}><span className="pl-storybook-door-emoji" aria-hidden="true">🧸</span><strong>Guardian</strong></button>
      <button type="button" className="pl-storybook-door pl-door-focus" onClick={focus}><span className="pl-storybook-door-emoji" aria-hidden="true">⏱</span><strong>Focus</strong></button>
    </nav>}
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
    </details>
    <footer className="pl-storybook-simplicity pl-storybook-footer" style={{order:(companion.home.order.length + 3)*10}}>
      {!kindnessHidden && <p className="pl-storybook-kind-note">{copy.ending} ♡</p>}
      <button type="button" aria-pressed={simpleToday} onClick={toggleSimpleToday}>{simpleToday ? "Show a little more on Today" : "Keep Today simple"}</button>
    </footer>
  </div>;
}
