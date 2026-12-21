import { todayPeriod, todayBlockList, prioritizeTinySteps } from "../today-blocks.mjs";
import { FeltThemePatch } from "./felt-theme-patch.jsx";
import { readTodayView, todayViewKey, todayRestKey } from "../today-view.mjs";
import { syncPresentation } from "../sync-presentation.mjs";
import { NextPersonalSchedule } from "./personal-schedule-display.jsx";
const DayGuide=React.lazy(()=>import("./day-guide.jsx"));
import { dayGoal } from "../plushworld.mjs";
import { RoomLink, RoomContext } from "./room-context.jsx";
import { QuickCapture } from "./quick-capture.jsx";
import { useGuardianState } from "../hooks/use-companion-state.js";
import { ThemeScene, ThemeWorldContext, DesignIcon } from "./theme-world.jsx";
import { themeAtmosphere } from "../theme-atmosphere.js";
import { HabitTypeIcon, habitTypeForRow } from "./shared.jsx";
import { HabitGoalCaption, HabitRoutineEntry, HabitAmountEntry, useHabitRoutineFocus } from "./habit-studio.jsx";
import { startFocusTimer } from "./focus-timer.jsx";
import { VisitFeedback } from "./gentle-asks.jsx";
import { DayGuideStartContext } from "./gentle-day-tools.jsx";
import { SeeYouTomorrow } from "./see-you-tomorrow.jsx";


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
    {/* Deliberately no mascot here: the equipped companion renders above this scene. */}
    <defs><linearGradient id="pl-toybox-sunrise"><stop stopColor="#f4bea7"/><stop offset="1" stopColor="#ffe6aa"/></linearGradient></defs>
    <rect width="640" height="210" rx="16" fill="url(#pl-toybox-sunrise)" />
    <circle cx="508" cy="86" r="41" fill="#f9cd70" opacity=".95"/>
    <path d="M320 210q54-32 132-48t188-39v87Z" fill="#e5b47f" opacity=".54"/>
    <path d="M388 210q67-52 122-32t130-32v64Z" fill="#c4cc92"/>
    <path d="M480 210q64-36 104-19t56-9v28Z" fill="#adb77e" opacity=".7"/>
    <path d="M603 59q3 10 12 12-9 2-12 12-2-10-12-12 10-2 12-12Z" fill="#fff5d9"/>
    <rect x="10" y="9" width="620" height="192" rx="12" fill="none" stroke="#ab6f55" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="5 5"/>
  </svg>;
}
const TodayFriend=React.lazy(()=>import("./companion-today.jsx").then(m=>({default:m.TodayFriend})));
const GreetingLine=React.lazy(()=>import("./companion-today.jsx").then(m=>({default:m.GreetingLine})));
function TodayOptions({close,children}) {
  const ref=React.useRef(null);
  React.useEffect(()=>{
    const node=ref.current;
    const former=document.activeElement;
    const supported=typeof node.showModal==="function";
    if(supported)node.showModal();
    else node.setAttribute("open","");
    const onNativeBack=event=>{
      if(event.target!==document||event.key!=="Escape"||!node.open||event.defaultPrevented||event.plushlifeHandled)return;
      event.preventDefault();event.plushlifeHandled=true;close();
    };
    document.addEventListener("keydown",onNativeBack,true);
    return ()=>{
      document.removeEventListener("keydown",onNativeBack,true);
      if(supported&&node.open)node.close();
      if(former?.isConnected)former.focus({preventScroll:true});
    };
  },[]);
  return <dialog ref={ref} className="pl-guide-sheet pl-today-options-sheet" aria-label="Today options" onCancel={event=>{event.preventDefault();close();}}>
    <div className="pl-guide-head"><strong>Today options</strong><button autoFocus type="button" onClick={close}>Close options</button></div>
    <div className="pl-today-option-actions">{children}</div>
  </dialog>;
}

export function StorybookHome({personalSchedule,onOpenCalendarDay,guardianInviteCount=0,onReviewGuardianInvitations,moveTaskToTomorrow,reward,userId,world="soft",rows=[],viewDone={},period,pct=0,toggle,openTaskManager,goToDashboard,setSettingsOpen,selectedOutfit,darkMode=false,syncStatus,lastSyncedAt,online,tomorrowPreviewRows=[],tomorrowDateString="",dayType="full",savedRestDay=false,onQuickAdd, quickAddMessage, onEditTask, displayName="", returning=false, onDismissRestart, nextStepTask=null, nextStepHint=null, pickEasierSuggestion, returnHook=null, lingerKeys=[], weeklyNote, editWeeklyNote, weeklyKickoffShowing=false, dayChosen=false, mood="", onOpenMood, onOpenOutfits, onOpenRewards, onSendFeedback, feedbackEligible, appPlusAction}) {
  const companion=useGuardianState(userId);
  const room=React.useContext(RoomContext);
  const [guiding,setGuiding]=React.useState(false);
  const [startHost,setStartHost]=React.useState(null);
  const [options,setOptions]=React.useState(false);
  const [optionTaskKey,setOptionTaskKey]=React.useState("");
  const [viewMessage,setViewMessage]=React.useState("");
  const [view,setView]=React.useState(()=>readTodayView(userId));
  const currentView=view.owner===userId?view:readTodayView(userId);
  const savedRest=savedRestDay||dayType==="rest";
  const restingHere=!savedRest&&currentView.rest===period?.date;
  const quietDay=savedRest||restingHere;
  const routineIsNext=useHabitRoutineFocus(period?.date,rows,quietDay);
  const [listChoice,setListChoice]=React.useState(null);
  const [captureChoice,setCaptureChoice]=React.useState(null);
  const captureRef=React.useRef(null);
  const focusCapture=React.useRef(false);
  const captureScope=`${userId}:${period?.date}`;
  const activeCaptureChoice=captureChoice?.scope===captureScope?captureChoice.open:null;
  const chooseCapture=open=>setCaptureChoice({scope:captureScope,open});
  const activeListChoice=listChoice?.owner===userId&&listChoice?.date===period?.date?listChoice.open:null;
  const expanded=!quietDay&&(activeListChoice??(currentView.mode==="list"));
  const setExpanded=open=>setListChoice({owner:userId,date:period?.date,open});
  const saveView=mode=>{
    const key=todayViewKey(userId);
    try {
      if(!key) return;
      window.localStorage.setItem(key,mode);
      setView({...currentView,mode});
      setListChoice(null);
      setViewMessage("");
    } catch(_error) {
      setView({...currentView,mode});
      setListChoice(null);
      setViewMessage("Changed for now, but this device couldn’t remember the view.");
    }
  };
  const setLocalRest=rest=>{
    const key=todayRestKey(userId);
    if(!key||!period?.date||savedRest)return;
    // This is Today presentation only, never a calendar Rest marker,
    // check-in, skipped task or Stitches-earning event.
    try {
      if(rest) window.localStorage.setItem(key,period.date);
      else window.localStorage.removeItem(key);
      setView({...currentView,rest:rest?period.date:""});
      setViewMessage("");
      setOptions(false);
    } catch(_error) { setViewMessage("This device couldn’t save Quiet view. Your plan is unchanged."); }
  };
  React.useEffect(()=>{
    const refresh=event=>{
      if(!event||!event.key||[todayViewKey(userId),todayRestKey(userId)].includes(event.key)){
        setView(readTodayView(userId));
        setListChoice(null);
      }
    };
    refresh();
    if(typeof window.addEventListener!=="function")return;
    window.addEventListener("storage",refresh);
    return()=>window.removeEventListener("storage",refresh);
  },[userId]);
  const [tinyChoices,setTinyChoices]=React.useState(new Map());
  const [suggestionKey,setSuggestionKey]=React.useState("");
  // Ignore a second tap that lands within a moment of the first, so one
  // double-tap can't finish two tasks or finish and undo the same one.
  const [recent,setRecent]=React.useState(null);
  const [restartSwaps,setRestartSwaps]=React.useState([]);
  const [shownReceipt,setShownReceipt]=React.useState(null);
  const completionFocusRef = React.useRef(null);
  const heroRef = React.useRef(null);
  const optionsFocusRef = React.useRef(null);
  const focusUndo=React.useRef(false);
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
  // The completion is written by the existing action immediately. Only the
  // visible suggestion pauses, and only when that completed row was Next up.
  const receiptKey=undoRow?.key;
  const showingHandoff=Boolean(!quietDay && recent?.advance && receiptKey && shownReceipt!==recent);
  React.useEffect(()=>{
    // A Rest view interrupts the visual beat, not the saved completion.
    if(quietDay&&receiptKey&&recent?.advance&&shownReceipt!==recent){
      setShownReceipt(recent);
      return;
    }
    if(!showingHandoff)return;
    const timeout=setTimeout(()=>setShownReceipt(recent),1100);
    return()=>clearTimeout(timeout);
  },[recent,showingHandoff,quietDay,receiptKey,shownReceipt]);
  React.useEffect(()=>{
    if(undoRow&&recent?.restart) onDismissRestart?.();
    if(undoRow&&focusUndo.current) {
      focusUndo.current=false;
      completionFocusRef.current?.querySelector("button")?.focus({preventScroll:true});
    }
  },[undoRow?.key]);
  const lastTapRef=React.useRef({ key: "", at: 0 });
  const tapToggle=(row,event)=>{
    const now=Date.now();
    if (!row?.key || quietDay || (showingHandoff&&!row.done) || (now-lastTapRef.current.at < 450 && (event?.detail > 0 || row.key===lastTapRef.current.key&&!row.done))) return;
    focusUndo.current=event?.detail===0&&!row.done;
    lastTapRef.current={key:row.key,at:now};
    setRecent(row.done?null:{key:row.key,user:userId,date:period?.date,advance:row.key===next?.key,restart:row.key===restartNext?.key,
      displayLabel:row.key===next?.key&&tinyOn&&tinyText?tinyText:row.label});
    toggle?.(row.key,period?.date,!row.done,true);
  };
  // Skip rotates suggestions only. The plan, completion history and reminders stay intact.
  const [skipped, setSkipped] = React.useState([]);
  const [simpleToday] = React.useState(() => {
    try { return window.localStorage.getItem(`plushlife:today-simple:${userId || "guest"}`) !== "false"; }
    catch (_error) { return true; }
  });
  React.useEffect(() => {
    try { document.documentElement.dataset.plushGentle = simpleToday ? "true" : "false"; }
    catch (_error) { /* Optional presentation preference. */ }
  }, [simpleToday]);
  const rowTime = (row) => {
    const clock = String(row?.sourceTask?.reminder_time || "").slice(0, 5);
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(clock) ? (window.PlushLifeSchedule?.formatTime12?.(clock) || clock) : "";
  };
  React.useEffect(() => { setSkipped([]); setRestartSwaps([]); setOptions(false); setOptionTaskKey(""); setTinyChoices(new Map()); setSuggestionKey(""); }, [userId, period?.date]);
  const cardStyle=id=>({order:(companion.home.order.indexOf(id)+1)*10,display:companion.home.hidden.includes(id)?"none":undefined});
  const context=React.useContext(ThemeWorldContext);
  const nursery=world === "baby" || world === "baby-night";
  const toyboxGarden = !darkMode && (world === "none" || !world);
  const caregiver=context.voice === "fatherly" ? "Daddy" : "Mommy";
  const copy=nursery ? {...storybookTheme(world),tag:caregiver+" Mode",detail:`${caregiver}’s here, ${caregiver === "Mommy" ? "sweetheart" : "kiddo"}. One little job at a time.`,ending:`${caregiver}’s proud of your little steps.`} : storybookTheme(world);
  const atmosphere=nursery ? {...themeAtmosphere(world),heading:`${caregiver}’s little plan`,hint:`We can do your little jobs together, ${caregiver === "Mommy" ? "sweetheart" : "kiddo"}.`} : themeAtmosphere(world);
  const now=new Date();
  const shortDay = dayType === "tiny" || ["soft","recovery"].includes(dayType);
  const {completed,total,available,reached}=dayGoal(rows,viewDone,dayType);
  const [blockPeriod, setBlockPeriod] = React.useState(()=>todayPeriod(new Date().getHours()));
  const nowMinutes=now.getHours()*60+now.getMinutes();
  // The shared row builder already substitutes Tiny labels. Here the full label
  // remains available for the swap and for the unmodified checklist.
  const todayRows = dayType === "tiny" ? rows.map(row=>row?.sourceTask?.task ? {...row,label:row.sourceTask.task} : row) : rows;
  const ordered=storybookRows(todayRows,viewDone,rows.length,nowMinutes,true,lingerKeys);
  const pending=ordered.filter(r=>!r.done);
  const sourcePosition = new Map(rows.map((row,index)=>[row?.key,index]));
  const orderedForBlocks = [...ordered].sort((a,b)=>sourcePosition.get(a.key)-sourcePosition.get(b.key));
  const smart=pending.find(r=>r.key===nextStepTask?.key);
  const suggested=smart?[smart,...pending.filter(row=>row!==smart)]:pending;
  const byKey=new Map(pending.map(row=>[row.key,row]));
  const skippedKeys=new Set(skipped);
  const unskipped=suggested.filter(row=>!skippedKeys.has(row.key));
  const queue=[...(dayType==="tiny" ? prioritizeTinySteps(unskipped,blockPeriod) : unskipped),...skipped.map(key=>byKey.get(key)).filter(Boolean)];
  const restartBase=returning && !quietDay && !routineIsNext && !reached && !weeklyKickoffShowing
    ? pending.filter(({sourceTask})=>!sourceTask?.paused_since || sourceTask.paused_since>period?.date || (sourceTask.paused_until && sourceTask.paused_until<period?.date))
    : [];
  const restartPriority=[...restartBase.filter(row=>String(row.sourceTask?.tiny_label||"").trim()),...restartBase.filter(row=>!String(row.sourceTask?.tiny_label||"").trim())];
  const restartByKey=new Map(restartPriority.map(row=>[row.key,row]));
  const restartQueue=[...restartPriority.filter(row=>!restartSwaps.includes(row.key)),...restartSwaps.map(key=>restartByKey.get(key)).filter(Boolean)];
  const restartNext=restartQueue[0];
  const next=quietDay||routineIsNext||(shortDay&&reached)?null:restartNext || queue[0];
  const skipNext=()=>{if(next)setSkipped([...skipped.filter(key=>byKey.has(key)&&key!==next.key),next.key]);};
  const dayLabel=period?.date && /^\d{4}-\d{2}-\d{2}$/.test(period.date)
    ? new Date(period.date+"T12:00:00").toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})
    : "Today";
  const longDate=period?.date && /^\d{4}-\d{2}-\d{2}$/.test(period.date)
    ? new Date(period.date+"T12:00:00").toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"})
    : "Today";
  const tinyText=String(next?.sourceTask?.tiny_label || "").trim();
  const tinyOn=!!tinyText&&(tinyChoices.get(next.key) ?? (dayType==="tiny" || !!restartNext));
  const toggleTiny=()=>{if(next)setTinyChoices(previous=>new Map(previous).set(next.key,!tinyOn));};
  const smallerText=next && next.key===suggestionKey && nextStepHint?.key===next.key ? nextStepHint.text : "";
  const optionTask=ordered.find(row=>row.key===optionTaskKey)||next||ordered[0];
  const receiptAmount=!room?.failed&&Number.isSafeInteger(room?.receipt?.total)&&room.receipt.total>0?room.receipt.total:0;
  const selectOption=action=>{setOptions(false);action();};
  const actionsOrder=Math.max(cardStyle("tasks").order, cardStyle("shortcuts").order);
  const kindnessHidden=companion.home.hidden.includes("kindness");
  const accountSync = syncPresentation(online,syncStatus,lastSyncedAt);
  const captureOpen=activeCaptureChoice??(!quietDay && available===0);
  const blocksRef = React.useRef(null);
  const [anytimeScope, setAnytimeScope] = React.useState("");
  const anytimeExpanded = anytimeScope===captureScope;
  React.useEffect(()=>{
    if(typeof document==="undefined" || typeof window==="undefined") return;
    const refresh = () => {
      if (document.visibilityState === "hidden" || options) return;
      // Keep the focused row and group in the same place during interaction.
      if (blocksRef.current?.contains(document.activeElement) || captureRef.current?.contains(document.activeElement) || document.activeElement?.closest?.("dialog,[role=dialog],form")) return;
      setBlockPeriod(todayPeriod(new Date().getHours()));
    };
    const id=setInterval(refresh,15000);
    if(typeof window.addEventListener === "function")window.addEventListener("focus",refresh);
    if(typeof document.addEventListener === "function")document.addEventListener("visibilitychange",refresh);
    refresh();
    return ()=>{
      clearInterval(id);
      if(typeof window.removeEventListener === "function")window.removeEventListener("focus",refresh);
      if(typeof document.removeEventListener === "function")document.removeEventListener("visibilitychange",refresh);
    };
  },[captureScope,options,captureOpen]);
  let explicitFocus = false;
  try { explicitFocus=window.localStorage.getItem(todayViewKey(userId))==="step"; } catch {}
  // Day size changes step scope, not whether the list is visible.
  const defaultViewMode = explicitFocus ? "step" : "list";
  const focusOnly = !expanded && defaultViewMode==="step";
  React.useLayoutEffect(()=>{
    if(!focusCapture.current||!captureOpen)return;
    focusCapture.current=false;
    captureRef.current?.querySelector("input")?.focus();
  },[captureOpen,captureScope]);
  const dayNames={tiny:"Tiny",soft:"Soft",recovery:"Recovery",full:"Full"};
  const mascotArt = <React.Suspense fallback={<ThemeScene decorative focus outfit={selectedOutfit} mood={total > 0 && completed === total ? "happy" : "neutral"} />}><TodayFriend complete={total > 0 && completed===total} outfit={selectedOutfit} rest={quietDay}/></React.Suspense>;
  const checkInEntry = typeof onOpenMood === "function" && <div className="pl-approved-check-in"><div><strong>Check in with yourself</strong><small>Mood &amp; a private note</small></div><button type="button" className="pl-daily-launch" onClick={onOpenMood}>Daily check-in</button></div>;
  const capture = <div className="pl-today-toolbar">
        <details ref={captureRef} className="pl-storybook-capture" open={captureOpen} key={captureScope}>
          <summary onClick={event=>{
            // Only one owner of the disclosure state: background list refreshes
            // must not close an editor the user just opened (or reopen one they closed).
            event.preventDefault();
            focusCapture.current=!captureOpen;
            chooseCapture(!captureOpen);
          }}>＋ Quick add</summary>
          <QuickCapture compact today={period?.date} onQuickAdd={onQuickAdd} quickAddMessage={quickAddMessage} onCancel={()=>{
            focusCapture.current=false;
            chooseCapture(false);
            captureRef.current?.querySelector("summary")?.focus({preventScroll:true});
          }}/>
        </details>
      </div>;
  return <DayGuideStartContext.Provider value={startHost}><div className={darkMode ? "pl-storybook pl-storybook-dark pl2-storybook pl3-home" : "pl-storybook pl2-storybook pl3-home"} data-storybook-world={world} data-toybox-home="true" data-toybox-garden={toyboxGarden || undefined}>

    <style>{`
      #main-content [data-toybox-home] .pl-approved-check-in {display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:4px 12px;padding:6px 9px;margin-block:6px;border:1px solid var(--pl-theme-line);border-radius:12px;background:var(--pl-theme-surface);min-width:0}
      #main-content [data-toybox-home] .pl-approved-check-in :is(strong,small){display:block;overflow-wrap:anywhere}
      #main-content [data-toybox-home] .pl-approved-check-in small{color:var(--pl-theme-muted)}
      #main-content [data-toybox-home] .pl-approved-next-card{padding:7px 9px;margin:4px 0 8px;min-width:0;border:1px dashed var(--pl-theme-line);border-radius:13px;background:var(--pl-theme-surface-2);overflow-wrap:anywhere}
      #main-content [data-toybox-home] .pl-approved-next-card strong{display:block;font-size:1.15em}
      #main-content [data-toybox-home] .pl-approved-next-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px}
      #main-content [data-toybox-home] .pl-approved-next-actions .pl-approved-next-done{background:var(--pl-theme-ink);color:var(--pl-theme-surface);padding-inline:14px}
      #main-content [data-toybox-home] .pl-approved-steps-bar{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:2px 8px;min-width:0}
      #main-content [data-toybox-home] .pl-approved-steps-bar .pl-today-toolbar{border-top:0!important}
      #main-content [data-toybox-home] .pl-approved-steps-bar[data-capture-open=true] .pl-today-toolbar{width:100%}
      #main-content [data-toybox-home] .pl-approved-steps-title{font-size:1.05rem;margin:2px 0;color:var(--pl-theme-ink);overflow-wrap:anywhere}
      #main-content [data-toybox-home] .pl-approved-next-card [data-next-card-crossed]{text-decoration:line-through}
    `}</style>
    <header className="pl-storybook-banner" data-pl-shell-plus={appPlusAction ? "true" : undefined}>
      <div className="pl-storybook-sky" aria-hidden="true">{toyboxGarden ? <ToyboxGarden/> : <img src={`./assets/worlds/${atmosphere.scene || (darkMode?"night":"cloud")}.svg`} alt="" width="640" height="240" />}</div>
      <FeltThemePatch world={world}/>
      <div className="pl-storybook-greeting"><p className={nursery ? "pl-storybook-small pl-nursery-mode-label" : "pl-storybook-small"}>{nursery ? `${copy.symbol} ${copy.tag}` : <button type="button" className="pl-storybook-date-link" onClick={()=>goToDashboard?.("week")} aria-label={`Open calendar, ${dayLabel}`}>{longDate}</button>}</p><h1>{nursery ? storybookGreeting().replace("Cozy!",caregiver === "Mommy" ? "sweetheart!" : "kiddo!") : displayName ? <>Today, {displayName} <span aria-hidden="true">♡</span></> : "Today"}</h1>{!nursery && <p className="pl-mockup-subtitle">{room?<React.Suspense fallback="Let’s make today a good day."><GreetingLine rest={quietDay}/></React.Suspense>:"Let’s make today a good day."}</p>}</div>
      {onOpenOutfits && room ? <button type="button" className="pl-storybook-mascot pl-mapfree-banner-plush pl-today-dress" aria-label="Dress up Plush" onClick={()=>{onOpenOutfits();room.open("Collection");}}><span className="pl-dress-art">{mascotArt}</span><span className="pl-dress-label" aria-hidden="true">Dress up</span></button> : <div className="pl-storybook-mascot pl-mapfree-banner-plush" aria-hidden="true">{mascotArt}</div>}
      {appPlusAction}
      <button type="button" className="pl-storybook-settings" aria-label="Open settings" onClick={()=>setSettingsOpen?.(true)}><DesignIcon name="gear" className="pl-storybook-settings-icon"/></button>
      {accountSync.attention && <span className="pl-companion-sync" role="status">{accountSync.label}</span>}
    </header>
    <NextPersonalSchedule entries={personalSchedule} date={period?.date} onOpen={onOpenCalendarDay}/>
    {guardianInviteCount>0&&typeof onReviewGuardianInvitations==="function"&&<button className="pl-today-guardian-invitation" type="button" onClick={onReviewGuardianInvitations}>Review Guardian {guardianInviteCount===1?"invitation":`invitations (${guardianInviteCount})`}</button>}
    <section style={cardStyle("tasks")} className="pl-storybook-today" aria-label="Today's checklist">
      <div className="pl3-list-head">
        <h2>{quietDay?(restingHere?"Quiet view":"Today is for rest"):showingHandoff?"Nice work":reached?(shortDay?dayNames[dayType]+" Day complete":"Today · all done"):routineIsNext?"Your next routine step":restartNext?"Gentle restart":"Next up"}</h2>
        <div className="pl3-list-tools">
          {!quietDay&&total>0&&<span className="pl3-count" aria-label={`${completed} of ${total} done`}>{completed} of {total}</span>}
          <button type="button" className="pl-today-options-button" ref={optionsFocusRef} aria-haspopup="dialog" onClick={()=>{setOptionTaskKey("");setOptions(true);}}>Options</button>
        </div>
      </div>
      {!quietDay && total > 0 && <progress className="garden-done" aria-label="Today's completed steps" max={total} value={completed}/>}
      {quietDay?<p className="pl3-list-note">{restingHere?"Quiet view is on for today. Your tasks, progress, and reminders haven’t changed.":"Your tasks are safe. You can come back when you are ready."}</p>:shortDay&&reached?<p className="pl3-list-note">That’s enough for today. You can still see your full list below.</p>:dayType==="tiny"?<p className="pl3-list-note">One small step is enough for today.</p>:total&&["soft","recovery"].includes(dayType)?<p className="pl3-list-note">{total===1?"One gentle step at a time.":"Just two gentle steps to focus on."}</p>:null}
      {restingHere&&<button className="pl-today-resume" type="button" onClick={event=>{setLocalRest(false);if(event.detail===0)requestAnimationFrame(()=>optionsFocusRef.current?.focus({preventScroll:true}));}}>Resume today</button>}
      {!showingHandoff && restartNext && <div className="pl3-list-note pl-gentle-restart-copy">
        <span>Welcome back. One small step is enough.</span>
        {restartQueue.length>1 && <button type="button" className="pl-home-extra-link" onClick={()=>setRestartSwaps(keys=>[...keys.filter(key=>restartByKey.has(key)&&key!==restartNext.key),restartNext.key])}>Swap</button>}
        <button type="button" className="pl-home-extra-link" onClick={event=>{onDismissRestart?.();if(event.detail===0)requestAnimationFrame(()=>optionsFocusRef.current?.focus({preventScroll:true}));}}>Dismiss</button>
      </div>}
      {focusOnly&&(showingHandoff?<ul className="pl-storybook-list pl-today-hero pl-today-crossed" aria-label="Finished step">
        <li key={undoRow.key} data-habit-kind={undoRow.habitType} data-crossed-step="true" className="pl3-row-next">
          <span className="pl-today-crossed-check" aria-hidden="true">✓</span>
          <span className="pl-storybook-task-copy">
            <s className="pl-storybook-task-title">{recent.displayLabel || undoRow.label}</s>
          </span>
        </li>
      </ul>:next?<ul className="pl-storybook-list pl-today-hero" ref={heroRef} aria-label="Next up">
        <li key={next.key} data-habit-kind={next.habitType} className="pl3-row-next" data-focused-step="true">
          <span className="pl-toybox-complete-action">
            <button className="pl-storybook-check" type="button" aria-label={"Done: "+next.label} aria-pressed={false} onClick={event=>tapToggle(next,event)}><span aria-hidden="true">Done</span></button>
          </span>
          <span className="pl-storybook-task-copy">
            <span className="pl-storybook-task-title">{tinyOn?tinyText:next.label}</span>
            {tinyOn&&<small className="pl3-tiny-explain">Tiny version of {next.label}. Uses the same checkmark.</small>}
            <HabitTypeIcon task={next.sourceTask} habitType={next.habitType}/>
            {rowTime(next)&&<small>{rowTime(next)}</small>}
            {next.habitType!=="regular"&&<HabitGoalCaption taskKey={next.key} fallbackGoal={next.goal}/>}
            {smallerText&&<span className="pl3-next-smaller"><strong>Suggested tiny step:</strong> {smallerText}</span>}
          </span>
          {!!tinyText&&<button type="button" className="pl-tiny-version" aria-pressed={tinyOn} onClick={toggleTiny}>Tiny version</button>}
        </li>
      </ul>:null)}
      {!focusOnly&&!quietDay&&(showingHandoff||next)&&<div className="pl-approved-next-card" aria-label={showingHandoff?"Completed next step":"Suggested next step"}>
        {showingHandoff?<><strong data-next-card-crossed>{recent.displayLabel||undoRow.label}</strong><small>Done</small></>:<>
          <img className="pl-next-star" src="./assets/figma/toybox-next-star.svg" width="39" height="39" alt="" aria-hidden="true"/><strong>{tinyOn?tinyText:next.label}</strong>
          {tinyOn&&<small>Tiny version of {next.label}</small>}
          <div className="pl-approved-next-actions">
            <button type="button" className="pl-daily-launch pl-approved-next-done" aria-label={"Finish next step: "+next.label} onClick={event=>tapToggle(next,event)}>Done</button>
            {!!tinyText&&<button type="button" className="pl-daily-launch" aria-pressed={tinyOn} onClick={toggleTiny}>Tiny version</button>}
          </div>
        </>}
      </div>}
      {checkInEntry}
      {!quietDay&&!total&&<p className="pl3-list-note">Nothing planned yet. Add one task or leave today open.</p>}
      {undoRow&&<div className="pl-finish-line pl-today-receipt" ref={completionFocusRef}>
        <div role="status"><strong>✓ {recent.advance&&!showingHandoff?"Step done":undoRow.label+" done"}</strong>{receiptAmount>0&&<small>{receiptAmount} Stitches earned today</small>}</div>
        {!quietDay&&<button type="button" aria-label={"Undo completion: "+undoRow.label} onClick={()=>{setRecent(null);toggle?.(undoRow.key,period?.date,false,true);requestAnimationFrame(()=>(heroRef.current?.querySelector("button")??optionsFocusRef.current)?.focus({preventScroll:true}));}}>Undo</button>}
      </div>}
      {!quietDay&&available>0&&focusOnly&&<button type="button" className="pl-daily-launch" onClick={()=>setExpanded(true)}>Show today’s list</button>}
      {!quietDay&&!focusOnly?<div className="pl-approved-steps-bar" data-capture-open={captureOpen||undefined}><h2 className="pl-approved-steps-title">Today’s steps</h2>{capture}</div>:capture}
      {!quietDay&&!focusOnly&&<div className="pl-today-blocks" ref={blocksRef}>
        {activeListChoice===true&&defaultViewMode==="step"&&<button type="button" className="pl-daily-launch" onClick={()=>setExpanded(false)}>Back to single step</button>}
        {todayBlockList(orderedForBlocks,blockPeriod,anytimeExpanded,[receiptKey],next?.key).map(group=>{
          if(!group.total)return null;
          const labels={morning:"Morning",afternoon:"Afternoon",evening:"Evening",anytime:"Anytime"};
          const icons={morning:"☀️",afternoon:"⛅",evening:"🌙",anytime:"✨"};
          return <section key={group.id} className="pl-today-block" aria-label={labels[group.id]} data-today-block={group.id} data-today-current={group.id===blockPeriod||undefined}>
            <h3><span aria-hidden="true">{icons[group.id]}</span> {labels[group.id]}</h3>
            {group.rows.length>0 ? <ul className="pl-storybook-list pl-today-step-list">
              {group.rows.map(row=>{
                const highlighted=!showingHandoff&&row.key===next?.key;
                const crossed=showingHandoff&&row.key===receiptKey;
                const title=crossed?(recent.displayLabel||row.label):highlighted&&tinyOn?tinyText:row.label;
                return <li key={row.key} data-habit-kind={row.habitType} data-list-next={highlighted||undefined} data-focused-step={highlighted||undefined} data-crossed-step={crossed||undefined} className={highlighted?"pl3-row-next":undefined} ref={highlighted?heroRef:undefined}>
                  <span className="pl-toybox-row-check">
                    <button className="pl-storybook-check" type="button" aria-label={(row.done?"Undo: ":"Done: ")+row.label} aria-pressed={row.done} disabled={showingHandoff&&!row.done} onClick={event=>tapToggle(row,event)}><span aria-hidden="true">{row.done?"✓":highlighted?"Done":""}</span></button>
                  </span>
                  <span className="pl-storybook-task-copy">
                    <span className={row.done?"pl-storybook-complete":"pl-storybook-task-title"}>{title}</span>
                    {highlighted&&<span className="pl3-row-next-label">Next up</span>}
                    {highlighted&&tinyOn&&<small className="pl3-tiny-explain">Tiny version of {row.label}. Uses the same checkmark.</small>}
                    <HabitTypeIcon task={row.sourceTask} habitType={row.habitType}/>
                    {row.habitType!=="regular"&&<HabitGoalCaption taskKey={row.key} fallbackGoal={row.goal}/>}
                    {highlighted&&smallerText&&<span className="pl3-next-smaller"><strong>Suggested tiny step:</strong> {smallerText}</span>}
                  </span>
                  {rowTime(row)&&<span className="pl-mockup-row-time">{rowTime(row)}</span>}
                  {highlighted&&!!tinyText&&<button type="button" className="pl-tiny-version" aria-pressed={tinyOn} onClick={toggleTiny}>Tiny version</button>}
                </li>;
              })}
            </ul> : <p className="pl3-list-note">{group.total?"No unfinished steps.":"Nothing planned."}</p>}
            {group.id==="anytime"&&(group.total>group.rows.length||anytimeExpanded)&&<button type="button" className="pl-daily-launch" aria-expanded={anytimeExpanded} onClick={()=>setAnytimeScope(anytimeExpanded?"":captureScope)}>{anytimeExpanded?"Show fewer":"Show all"}</button>}
          </section>;
        })}

      </div>}
      {total>0&&completed===total&&!quietDay&&!showingHandoff&&<div className="pl-storybook-world-win" role="status"><span aria-hidden="true">{atmosphere.check}</span> {atmosphere.celebrate||"Your little wins are worth celebrating."}</div>}
      {viewMessage&&!options&&<p className="pl3-list-note" role="status">{viewMessage}</p>}
      {options&&<TodayOptions close={()=>setOptions(false)}>
        {next&&<>
          <button type="button" onClick={()=>selectOption(()=>startFocusTimer({minutes:2,taskLabel:next.label,step:tinyOn?tinyText:smallerText,taskKey:next.key,date:period?.date}))}>2 min timer</button>
          {pending.length>1&&<><button type="button" onClick={()=>selectOption(skipNext)}>Skip for now</button><small>Shows another suggestion. Nothing is marked done, skipped, or moved in your plan.</small></>}
          {!tinyText&&typeof pickEasierSuggestion==="function"&&<button type="button" onClick={()=>selectOption(()=>{setSuggestionKey(next.key);pickEasierSuggestion(next.key);})}>Suggest a tiny step</button>}
        </>}
        {!quietDay&&queue.length>0&&<button type="button" onClick={()=>selectOption(()=>setGuiding(true))}>Help me decide</button>}
        {userId&&!savedRest&&!restingHere&&<><button type="button" onClick={()=>setLocalRest(true)}>Quiet view on this device</button>
          <small>On this device for today only. Doesn’t change your plan, reminders, or progress.</small></>}
        {savedRest&&<small>Today is a saved Rest day. Change it in Daily check-in.</small>}
        {!quietDay&&optionTask&&<details className="pl-today-task-options">
          <summary>Task or habit options</summary>
          <label>Choose a step<select value={optionTask.key} onChange={event=>setOptionTaskKey(event.target.value)}>
            {ordered.map(row=><option key={row.key} value={row.key}>{row.label}</option>)}
          </select></label>
          <button type="button" onClick={()=>selectOption(()=>optionTask.sourceTask&&onEditTask ? onEditTask(optionTask.sourceTask):openTaskManager?.(period?.date))}>Edit {optionTask.label}</button>
          {optionTask.habitType!=="regular"&&<HabitAmountEntry taskKey={optionTask.key}/>}
        </details>}
        {userId&&<fieldset className="pl-today-view-switch pl-today-view-options">
          <legend>Today layout</legend>
          <div>{[["step","Single step"],["list","List + Next up"]].map(([mode,label])=><button type="button" key={mode} aria-pressed={defaultViewMode===mode} onClick={()=>saveView(mode)}>{label}</button>)}</div>
        </fieldset>}
        {viewMessage&&<small role="status">{viewMessage}</small>}
      </TodayOptions>}
      {!quietDay && !showingHandoff && reached && completed > 0 && tomorrowDateString && openTaskManager &&
        <button type="button" className="pl3-tomorrow-link" onClick={() => openTaskManager(tomorrowDateString)}>
          {tomorrowPreviewRows.length ? "View tomorrow’s plan" : "Plan for tomorrow"} ›
          <small>{tomorrowPreviewRows.length ? tomorrowPreviewRows[0].label : "Tomorrow is open. Add a step if you like."}</small>
        </button>}

      <HabitRoutineEntry rest={quietDay} />
      {guiding&&<React.Suspense fallback={<p role="status">Opening your plan…</p>}><DayGuide key={userId+period.date} today={period.date} room={room} rows={queue} dayType={dayType} completed={completed} move={moveTaskToTomorrow} startHostRef={setStartHost} close={()=>setGuiding(false)}/></React.Suspense>}
    </section>
    {weeklyNote != null && editWeeklyNote && !quietDay && !weeklyKickoffShowing &&
      <button type="button" className="garden-intention" style={{order:cardStyle("tasks").order+1}} onClick={()=>editWeeklyNote()}>
        <strong>This week</strong>
        <span>{weeklyNote || "Write my intention"}</span>
        {weeklyNote && <b>Edit</b>}
      </button>}
    {(room || typeof onOpenRewards === "function") && <div style={{order:cardStyle("tasks").order+2}} className="pl-mapfree-destinations pl-home-header-destinations">
      <button type="button" className="pl-mapfree-room-link" aria-label="Open My Plush" aria-describedby="pl-mapfree-room-hint" onClick={()=>room ? room.open("Room") : onOpenRewards()}>
        <DesignIcon name="plush" className="pl-today-room-icon"/>
        <span><strong>My Plush</strong><small id="pl-mapfree-room-hint">Open your cozy room</small></span><span aria-hidden="true">›</span>
      </button>
      <RoomLink open={onOpenRewards}/>
    </div>}
    {/* The earned look stays next to the work that earned it, without moving the checklist. */}
    {reward && <div style={{order:cardStyle("tasks").order+1}}>{reward}</div>}
    {returnHook && !quietDay && completed > 0 && <SeeYouTomorrow style={{order:cardStyle("tasks").order + 2}} completed={completed} total={total} offerReminder={!nursery && !!returnHook.offerReminder} suggestedTime={returnHook.suggestedTime} onEnableReminder={nursery ? undefined : returnHook.onEnableReminder} onDismissReminder={returnHook.onDismissReminder} />}
    {room?.failed && <small role="alert">Your room could not save. Previous items are safe. Check storage or reopen this account.</small>}
    <VisitFeedback style={{order:actionsOrder+4}} key={userId} userId={userId} today={period?.date} eligible={feedbackEligible && !quietDay && !routineIsNext} onSend={onSendFeedback}/>
    <div className="pl-today-footer-links" style={{order:actionsOrder+5}}>
      {!reached && tomorrowPreviewRows.length > 0 && <button type="button" className="pl-home-extra-link" onClick={()=>openTaskManager?.(tomorrowDateString)}>View tomorrow's tasks ›</button>}
      <button type="button" className="pl-home-extra-link" onClick={()=>goToDashboard?.("progress")}>Journal and weekly reflection in Progress</button>
    </div>
    <footer className="pl-storybook-simplicity pl-storybook-footer" style={{order:(companion.home.order.length + 3)*10}}>
      {!kindnessHidden && <p className="pl-storybook-kind-note">{copy.ending} ♡</p>}
    </footer>
  </div></DayGuideStartContext.Provider>;
}
