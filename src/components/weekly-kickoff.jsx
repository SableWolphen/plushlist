import { PromptChoices } from "./daily-reflection-flow.jsx";
import { weeklyRatingOptions } from "../week-options.mjs";
import { ThemeScene } from "./theme-world.jsx";

const WeekSuggestion = React.lazy(()=>import("./week-suggestion.jsx").then(m=>({default:m.WeekSuggestion})));

// One native modal; the hub and both tools share its focus and lifecycle.
export function WeeklyKickoff({ idea, client, account, previous, current, week, editing, canLookBack, onSeen, onSave, loadRating, onRate, onDismiss }) {
  const dialog = React.useRef(null);
  const title = React.useRef(null);
  const field = React.useRef(null);
  const [step, setStep] = React.useState(editing ? "write" : "invite");
  const [fromHub,setFromHub] = React.useState(!editing);
  const [writingPrompt,setWritingPrompt]=React.useState("");
  const [draft, setDraft] = React.useState(()=>idea && current.length+idea.length+2<=2000 ? [current,idea].filter(Boolean).join("\n\n") : current);
  const [error,setError] = React.useState("");
  const [notice,setNotice] = React.useState("");
  const [busy,setBusy] = React.useState(false);
  const saving = React.useRef(false);
  const mounted = React.useRef(false);
  const readPending = React.useRef(false);
  const [rating,setRating] = React.useState({state:"idle",saved:"",choice:""});
  const [discardTo,setDiscardTo] = React.useState("close");
  const writing = step === "write";
  const saved = step === "saved";
  const discard = step === "discard";
  const looking = step === "lookback";
  const back = () => {
    if (saving.current) return;
    if (writing && draft.trim() !== current.trim()) { setDiscardTo("hub"); setStep("discard"); return; }
    setFromHub(true);
    setError("");
    setStep("invite");
  };
  const close = () => {
    if (saving.current) return;
    if (writing && draft.trim() !== current.trim()) { setDiscardTo("close"); setStep("discard"); return; }
    if (discard) { setStep("write"); return; }
    onDismiss();
  };
  const discardDraft = () => {
    setDraft(current);
    if (discardTo === "close") onDismiss();
    else { setFromHub(true); setError(""); setStep("invite"); }
  };

  React.useLayoutEffect(() => {
    const el = dialog.current;
    const before = document.activeElement;
    mounted.current = true;
    if (el.showModal) el.showModal();
    else el.setAttribute("open", "");
    if (!editing) onSeen();
    return () => {
      mounted.current = false;
      el.close?.();
      if (before?.isConnected) before.focus?.({ preventScroll: true });
    };
  }, []);
  React.useLayoutEffect(() => {
    title.current.closest(".pl-week-paper").scrollTop = 0;
    // Keep focus in the native top layer after either pane or a save returns.
    (field.current || title.current).focus({ preventScroll: true });
  }, [step]);
  React.useEffect(() => {
    const handleBack = event => {
      if (event.key !== "Escape" || event.plushlifeHandled) return;
      event.plushlifeHandled = true;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    };
    document.addEventListener("keydown", handleBack, true);
    return () => document.removeEventListener("keydown", handleBack, true);
  });

  const refreshRating = async () => {
    if (readPending.current || saving.current) return;
    readPending.current = true;
    setRating(old=>({...old,state:"loading"}));
    try {
      const result = await loadRating();
      if (!result?.ok) throw new Error();
      const feeling = weeklyRatingOptions.some(([id])=>id===result.feeling) ? result.feeling : "";
      if (mounted.current) setRating({state:"ready",saved:feeling,choice:feeling});
    } catch {
      if (mounted.current) setRating(old=>({...old,state:"error"}));
    } finally { readPending.current = false; }
  };
  const lookBack = () => {
    setError(""); setStep("lookback");
    if (rating.state === "idle" || rating.state === "error") refreshRating();
  };
  const submit = async (feeling) => {
    if (saving.current) return;
    if (feeling && (!canLookBack || !previous || rating.state !== "ready" || feeling === rating.saved)) return;
    if (!feeling && !draft.trim()) { setError("Write a few words first, or go back."); field.current?.focus(); return; }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const ok = feeling ? await onRate(feeling) : await onSave(draft.trim());
      if (!mounted.current) return;
      if (!ok) throw new Error();
      if (feeling) {
        setRating({state:"ready",saved:feeling,choice:feeling});
        setNotice("Last week’s reflection saved.");
        setStep("invite");
      } else if (fromHub) {
        setNotice("This week’s intention saved.");
        setStep("invite");
      } else setStep("saved");
    } catch {
      if (mounted.current) setError("Couldn’t save that just now. Please try again.");
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const start = new Date(week + "T12:00:00");
  const bounds = (first,last) => {
    const date = n=>{const d=new Date(start); d.setDate(d.getDate()+n); return d.toLocaleDateString("en-US",{month:"short",day:"numeric"});};
    return date(first)+" – "+date(last);
  };
  const headline = saved ? "Intention saved" : discard ? "Discard this draft?" : writing
    ? "My weekly intention" : looking ? "Look back on last week" : "Your week with Plush";

  return <dialog ref={dialog} className="pl-week-dialog" role="dialog" aria-modal="true"
    aria-labelledby="weekly-kickoff-title" data-no-page-swipe=""
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === dialog.current && !writing && !discard) close(); }}>
    <div className="pl-week-paper">
      <button type="button" className="pl-week-close" aria-label="Close weekly check-in" disabled={busy} onClick={close}>×</button>
      {step === "invite" && <div className="pl-week-sky" aria-hidden="true">
        <svg viewBox="0 0 320 110" preserveAspectRatio="xMidYMax slice">
          <path d="M0 23Q160 122 320 23" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 5" opacity=".4"/>
          <path d="M48 48L70 56L51 72Z" fill="#ef9e93"/><path d="M81 59L103 64L87 81Z" fill="#edc266"/>
          <path d="M218 64L240 59L234 81Z" fill="#82c6bb"/><path d="M251 56L273 48L269 72Z" fill="#bd9cdf"/>
          <path d="M98 17L101 25L109 28L101 31L98 39L95 31L87 28L95 25Z M216 10L218 16L224 18L218 20L216 26L214 20L208 18L214 16Z" fill="#e7ad51"/>
        </svg>
        <ThemeScene focus decorative mood="happy"/>
      </div>}
      <div className="pl-week-body">
        <div className="pl-week-date">{looking ? bounds(-7,-1) : bounds(0,6)}</div>
        <h2 id="weekly-kickoff-title" ref={title} tabIndex={-1}>{headline}</h2>
        {step === "invite" && <>
          <p>A new week begins. What would you like to make time for?</p>
          {notice && <p role="status">{notice}</p>}
          <button type="button" className="pl-week-choice" aria-label="Set an intention" aria-describedby="pl-week-current-hint" onClick={()=>{setError("");setStep("write");}}>
            <strong>Set an intention</strong><small id="pl-week-current-hint">{current ? "Intention saved · read or edit" : "One little thing for this week"}</small>
          </button>
          {canLookBack && <button type="button" className="pl-week-choice" aria-label="Look back" aria-describedby="pl-week-previous-hint" onClick={lookBack}>
            <strong>Look back</strong><small id="pl-week-previous-hint">{rating.saved ? "Reflection saved" : "See last week’s intention"}</small>
          </button>}
          <button type="button" onClick={close}>Not now</button>
        </>}
        {looking && <>
          <div className="pl-week-lookback pl-week-last-plan">
            <strong>Last week’s intention</strong>
            {previous ? <blockquote>{previous}</blockquote> : <p>You didn’t save an intention for that week.</p>}
          </div>
          {rating.state === "loading" && <p role="status">Opening your reflection…</p>}
          {rating.state === "error" && <><p role="alert">Couldn’t load your saved reflection.</p><button type="button" onClick={refreshRating}>Try again</button></>}
          {rating.state === "ready" && (previous ? <>
            <p id="pl-week-rate-label">How did it go? Optional.</p>
            <div className="pl-week-feelings" role="group" aria-labelledby="pl-week-rate-label">
              {weeklyRatingOptions.map(([value,label])=><button key={value} type="button" disabled={busy}
                aria-pressed={rating.choice===value} onClick={()=>{setRating(old=>({...old,choice:value}));setError("");}}>{label}</button>)}
            </div>
            <button type="button" className="pl-week-action" disabled={busy || !rating.choice || rating.choice===rating.saved} onClick={()=>submit(rating.choice)}>Save reflection</button>
          </> : rating.saved && <p>Saved check-in: {weeklyRatingOptions.find(([id])=>id===rating.saved)?.[1]}</p>)}
          <button type="button" disabled={busy} onClick={back}>Back to week</button>
        </>}
        {writing && <>
          <PromptChoices kind="weekly" date={week} prompt={writingPrompt} choose={setWritingPrompt}/>
          <textarea ref={field} aria-label="Weekly intention" id="weekly-intention-draft" rows={3} maxLength={2000} placeholder="I’d like to…" value={draft}
            readOnly={busy} onChange={event => { setDraft(event.target.value); setError(""); }}/>
          <button type="button" className="pl-week-action" disabled={busy} onClick={() => submit()}>Save intention</button>
          {!fromHub && <>
            {idea && !draft.includes(idea) && <p>Review idea · {idea}</p>}
            <React.Suspense fallback={null}><WeekSuggestion client={client} account={account} draft={draft} apply={setDraft} disabled={busy}/></React.Suspense>
            <button type="button" disabled={busy} onClick={close}>Cancel</button>
          </>}
          {canLookBack && <button type="button" disabled={busy} onClick={back}>Back to week</button>}
        </>}
        {discard && <>
          <p>Your saved intention will stay as it is.</p>
          <button type="button" className="pl-week-action" onClick={() => setStep("write")}>Keep writing</button>
          <button type="button" onClick={discardDraft}>Discard draft</button>
        </>}
        {saved && <>
          <p role="status">You can review or edit this in Progress.</p>
          {canLookBack && <button type="button" onClick={()=>{setNotice("This week’s intention saved.");back();}}>Back to week</button>}
          <button type="button" className="pl-week-action" onClick={onDismiss}>Done</button>
        </>}
        {busy && <p role="status">Saving…</p>}
        {error && !discard && <p role="alert">{error}</p>}
      </div>
    </div>
  </dialog>;
}
