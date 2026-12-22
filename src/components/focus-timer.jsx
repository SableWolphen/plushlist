import { RoomContext, HabitStudioContext } from "./companion-contexts.js";
import { companionAccountKey } from "../companion-account-storage.mjs";
import { ThemeScene } from "./theme-world.jsx";
// A gentle "do it with me" timer.
//
// Focus mode isolates one task but there was no time container for starting.
// This is a soft timer — 2/5/10/25 minutes — with the mascot present and a
// soft Web Audio chime at the end. The copy never scolds. An unfinished
// session saves its remaining time only on this device, scoped to its account.
const TIMER_DURATIONS = [2, 5, 10, 25];

function playGentleChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    // Two soft sine notes, like a tiny music box. Nothing startling.
    [[523.25, 0], [783.99, 0.35]].forEach(([freq, offset]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.22, now + offset + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 1.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 1.5);
    });
    window.setTimeout(() => { try { ctx.close(); } catch (_e) {} }, 2200);
  } catch (_error) {}
}

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${String(rest).padStart(2, "0")}`;
}

import {startFocusTimer} from "../focus-event.js";
export {startFocusTimer};

export function FocusTimer({ userId } = {}) {
  const room=React.useContext(RoomContext);
  const studio=React.useContext(HabitStudioContext);
  const finishedId=React.useRef(null);
  const [error,setError]=React.useState(false);
  const focusKey = companionAccountKey("focus-resume:v1", userId);
  const [prior, setPrior] = React.useState(null);
  const [task, setTask] = React.useState({});
  const [sessionOwner, setSessionOwner] = React.useState(null);
  const [sound, setSound] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [durationMin, setDurationMin] = React.useState(5);
  const [remaining, setRemaining] = React.useState(5 * 60);
  const [running, setRunning] = React.useState(false);
  const [finished, setFinished] = React.useState(false);
  const timerRef = React.useRef(null);
  const dialogRef = React.useRef(null);
  const soundRef = React.useRef(false);
  soundRef.current = sound;

  const clearTimer = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
  };

  React.useEffect(() => {
    const onStart = event => {
      clearTimer();
      setSessionOwner(userId || null);
      setError(false);
      const id=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
      setPrior(null);
      if(focusKey){
        try {
          const saved=JSON.parse(localStorage.getItem(focusKey)||"null");
          if(saved && Number.isFinite(saved.remaining) && saved.remaining>0 &&
            TIMER_DURATIONS.includes(saved.minutes) && saved.remaining<saved.minutes*60){
            if(event.detail?.resume){
              setDurationMin(saved.minutes);
              setTask({...saved.task,id:saved.task?.id||id});
              setRemaining(saved.remaining);
              setRunning(false);
              setFinished(false);
              setOpen(true);
              return;
            }
            // Browsing a new timer must never overwrite a pause.
            setPrior(saved);
          }
        }catch{setError(true);}
      }
      const minutes = TIMER_DURATIONS.includes(event.detail?.minutes) ? event.detail.minutes : durationMin;
      setDurationMin(minutes);
      setTask({id,key:event.detail?.taskKey,date:event.detail?.date,label:event.detail?.taskLabel || "",step:event.detail?.step || ""});
      setFinished(false);
      setRunning(false);
      setRemaining(minutes * 60);
      setOpen(true);
    };
    window.addEventListener("plushlife:start-focus-timer", onStart);
    return () => {
      window.removeEventListener("plushlife:start-focus-timer", onStart);
      clearTimer();
    };
  }, [durationMin, focusKey]);

  React.useEffect(() => () => clearTimer(), []);
  React.useEffect(()=>{clearTimer();setOpen(false);setRunning(false);setTask({});setPrior(null);setSound(false);setSessionOwner(null);},[focusKey]);
  React.useEffect(()=>{if(!focusKey||!open||sessionOwner!==userId||prior)return;try{if(finished)localStorage.removeItem(focusKey);else localStorage.setItem(focusKey,JSON.stringify({task,minutes:durationMin,remaining,updatedAt:Date.now()}));setError(false);}catch(_){setError(true);}},[focusKey,open,task,durationMin,remaining,finished,sessionOwner,userId,prior]);

  React.useEffect(()=>{
    if(!open || !finished || !room || sessionOwner!==userId || !task.id || finishedId.current===task.id)return;
    finishedId.current=task.id;
    room.finishFocus(durationMin*60-remaining,task.id);
  },[room,finished,task.id,sessionOwner,userId,open,durationMin,remaining]);
  const canTick=task.key && task.date===studio?.date && studio?.editableDay &&
    !studio.done?.[task.key] && studio.rows.some(r=>r.key===task.key && !r.sourceTask?.archived_at);
  const start = () => {
    clearTimer();
    setFinished(false);
    setPrior(null);
    setRunning(true);
    const endAt = Date.now() + (remaining > 0 ? remaining : durationMin * 60) * 1000;
    timerRef.current = window.setInterval(() => {
      const left = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        clearTimer();
        setRunning(false);
        setFinished(true);
        if(soundRef.current && (!room?.canChime || room.canChime())) playGentleChime();
      }
    }, 500);
  };

  const stop = (done) => {
    clearTimer();
    setRunning(false);
    if (done) {
      setFinished(true);
      if(soundRef.current && (!room?.canChime || room.canChime())) playGentleChime();
    } else {
      setOpen(false);
    }
  };

  const close = () => {
    clearTimer();
    setRunning(false);
    setOpen(false);
    setFinished(false);
  };

  React.useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const panel = dialogRef.current;
    panel?.focus();
    const handleKey = event => {
      if (event.key === 'Escape') { event.preventDefault(); clearTimer(); setRunning(false); setOpen(false); setFinished(false); }
      if (event.key === 'Tab') {
        const controls = Array.from(panel?.querySelectorAll('button:not(:disabled),input:not(:disabled)') || []);
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {event.preventDefault();last?.focus();}
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel)) {event.preventDefault();first?.focus();}
      }
    };
    document.addEventListener('keydown',handleKey);
    return () => {document.removeEventListener('keydown',handleKey);
      // Return to the opener only if the person hasn't already moved on.
      const now=document.activeElement;
      if(!now||now===document.body||panel?.contains(now))previous?.focus?.();
    };
  }, [open]);

  const progress = durationMin > 0 ? 1 - remaining / (durationMin * 60) : 0;

  return (
    <>
      {open && sessionOwner===(userId||null) && (
        <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Gentle timer" style={{ position: "fixed", inset: 0, zIndex: 200, display: "grid", placeItems: "center", padding: 20, boxSizing: "border-box", background: "rgba(43,29,52,.5)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}>
          <div style={{ position: "relative", width: "min(400px, 100%)", boxSizing: "border-box", maxHeight: "calc(100dvh - 40px)", overflowY: "auto", borderRadius: 24, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", boxShadow: "0 24px 70px rgba(42,26,52,.35)", padding: 24, textAlign: "center", color: "var(--pl-theme-ink,#5B4B6B)" }}>
            <button type="button" aria-label="Close timer" onClick={close} style={{ position: "absolute", top: 10, right: 10, width: 48, height: 48, borderRadius: 999, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink)", fontSize: 20, fontWeight: 900, cursor: "pointer" }}>×</button>
            <div style={{display:"flex",justifyContent:"center"}}><ThemeScene focus decorative mood={finished ? "happy" : "neutral"} /></div>
            {error&&<p role="alert">Timer progress could not be saved on this device.</p>}
            {prior&&<div className="pw pw-section">
              <p>A paused timer has {formatClock(prior.remaining)} left. Starting a new one replaces it.</p>
              <button type="button" onClick={()=>startFocusTimer({resume:true})}>Open paused timer</button>
            </div>}
            {task.label&&<p style={{fontWeight:800,overflowWrap:"anywhere"}}>{task.label}</p>}
            {task.step&&<p>{task.step}</p>}
            <label style={{display:"flex",justifyContent:"center",alignItems:"center",gap:8,minHeight:44}}><input type="checkbox" checked={sound} onChange={event=>setSound(event.target.checked)}/>A soft chime when I finish</label>
            {!finished ? (
              <>
                <div style={{ marginTop: 6, fontSize: 12, letterSpacing: ".13em", fontWeight: 950, color: "var(--pl-theme-muted,#B44CC7)" }}>A gentle timer</div>
                <div style={{ marginTop: 10, fontSize: 52, fontWeight: 950, color: "var(--pl-theme-ink,#3E2458)", letterSpacing: "-1px", fontVariantNumeric: "tabular-nums" }}>{formatClock(remaining)}</div>
                <div style={{ height: 8, borderRadius: 999, background: "var(--pl-theme-surface-2,#EFE2F5)", marginTop: 10, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.min(100, Math.max(0, progress * 100))}%`, borderRadius: 999, background: "var(--pl-theme-accent)", transition: "width .5s linear" }} />
                </div>
                <p style={{ margin: "12px 0 0", fontSize: 13, lineHeight: 1.55, color: "var(--pl-theme-muted,#7B6888)" }}>
                  {running
                    ? "Stopping early is always okay. Pause to continue later in Focus Forest."
                    : "Pick a little pocket of time. You can stop whenever you like."}
                </p>
                <div className="pw-sprout" aria-label="Growing a tree with your focus time">
                  {["🌰","🌱","🌿","🌳"].map((leaf,i)=><span key={leaf} data-grown={progress>=i/4}>{leaf}</span>)}
                </div>
                {!running && remaining===durationMin*60 && (
                  <div style={{ display: "flex", gap: 7, justifyContent: "center", marginTop: 14, flexWrap: "wrap" }}>
                    {TIMER_DURATIONS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => { setDurationMin(mins); setRemaining(mins * 60); }}
                        aria-pressed={durationMin === mins}
                        style={{ minWidth: 56, minHeight: 48, padding: "8px 12px", borderRadius: 12, border: durationMin === mins ? "2px solid var(--pl-theme-accent)" : "1px solid var(--pl-theme-line)", background: durationMin === mins ? "var(--pl-theme-surface-2)" : "var(--pl-theme-surface)", color: "var(--pl-theme-ink)", fontWeight: 900, fontSize: 13, cursor: "pointer" }}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                )}
                <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                  {!running
                    ? <button type="button" onClick={start} style={{ flex: 1, minHeight: 48, borderRadius: 14, border: 0, background: "var(--pl-theme-accent)", color: "var(--pl-theme-on-accent,#fff)", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>{remaining===durationMin*60?"Start softly ⏱":"Resume"}</button>
                    : <button type="button" onClick={() => stop(true)} style={{ flex: 1, minHeight: 48, borderRadius: 14, border: 0, background: "var(--pl-theme-accent)", color: "var(--pl-theme-on-accent,#fff)", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>I&rsquo;m done ✓</button>}
                  <button type="button" onClick={()=>running?stop(false):close()} style={{ minHeight: 48, padding: "0 18px", borderRadius: 14, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink)", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>{running ? "Pause" : "Close"}</button>
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize: 44 }} aria-hidden="true">🌷</div>
                <div style={{ marginTop: 8, fontSize: 19, fontWeight: 950, color: "var(--pl-theme-ink,#3E2458)" }}>Done for now</div>
                <p style={{ margin: "8px 0 0", fontSize: 13.5, lineHeight: 1.55, color: "var(--pl-theme-muted,#7B6888)" }}>You showed up — that&rsquo;s what counts. The rest of the day can wait.</p>
                {room && <p className="pw-status">{room.failed?"Your forest could not save on this device.":durationMin*60>remaining?formatClock(durationMin*60-remaining)+" added to Focus Forest.": "Your forest is ready for another day."}</p>}
                {canTick && <div className="pw-row">
                  <button type="button" onClick={()=>{studio.onToggle(task.key,task.date);close();}}>Mark task done</button>
                  <button type="button" onClick={close}>I made a start</button>
                </div>}
                <button type="button" onClick={close} autoFocus style={{ marginTop: 16, width: "100%", minHeight: 48, borderRadius: 14, border: 0, background: "var(--pl-theme-accent)", color: "var(--pl-theme-on-accent,#fff)", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>Back to my day 💜</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
