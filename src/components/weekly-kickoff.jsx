import { WeekSuggestion } from "./week-suggestion.jsx";
import { ThemeScene } from "./theme-world.jsx";

const ratings = [
  ["not_really", "Not really"], ["a_little", "A little"], ["okay", "It was okay"],
  ["pretty_good", "Pretty good"], ["yes", "I did it"],
];

// One native modal keeps the keyboard and taps inside the check-in. The
// editor is rendered here too, so opening it never requires finding a panel.
export function WeeklyKickoff({ idea, client, account, previous, current, week, editing, onSave, onRate, onDismiss }) {
  const dialog = React.useRef(null);
  const title = React.useRef(null);
  const field = React.useRef(null);
  const [step, setStep] = React.useState(editing ? "write" : "invite");
  const [draft, setDraft] = React.useState(()=>idea && current.length+idea.length+2<=2000 ? [current,idea].filter(Boolean).join("\n\n") : current);
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [rated, setRated] = React.useState(false);
  const saving = React.useRef(false);
  const writing = step === "write";
  const saved = step === "saved";
  const discard = step === "discard";
  const close = () => {
    if (saving.current) return;
    if (writing && draft.trim() !== current.trim()) { setStep("discard"); return; }
    if (discard) { setStep("write"); return; }
    onDismiss();
  };

  React.useLayoutEffect(() => {
    const el = dialog.current;
    const before = document.activeElement;
    if (el.showModal) el.showModal();
    else el.setAttribute("open", "");
    return () => {
      el.close?.();
      if (before?.isConnected) before.focus?.({ preventScroll: true });
    };
  }, []);
  React.useLayoutEffect(() => {
    title.current.closest(".pl-week-paper").scrollTop = 0;
    // Synchronous focus keeps the editor inside the initiating phone tap.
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

  const submit = async (feeling) => {
    if (saving.current) return;
    if (!feeling && !draft.trim()) {
      setMessage("Write a few words first, or close to leave things as they are.");
      field.current?.focus();
      return;
    }
    saving.current = true;
    setBusy(true);
    setMessage("");
    try {
      const ok = feeling ? await onRate(feeling) : await onSave(draft.trim());
      if (!ok) throw new Error("save failed");
      if (feeling) setRated(true);
      else setStep("saved");
    } catch {
      setMessage("Couldn’t save that just now. Please try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const start = new Date(week + "T12:00:00");
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const shortDate = d => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const headline = saved ? "Intention saved" : discard ? "Discard this draft?" : writing ? "My weekly intention" : "A new week begins";

  return <dialog ref={dialog} className="pl-week-dialog" role="dialog" aria-modal="true"
    aria-labelledby="weekly-kickoff-title" data-no-page-swipe=""
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === dialog.current && !writing && !discard) close(); }}>
    <div className="pl-week-paper">
      <button type="button" className="pl-week-close" aria-label="Close weekly check-in" disabled={busy} onClick={close}>×</button>
      {!writing && !discard && <div className="pl-week-sky" aria-hidden="true">
        <svg viewBox="0 0 320 110" preserveAspectRatio="xMidYMax slice">
          <path d="M0 23Q160 122 320 23" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 5" opacity=".4"/>
          <path d="M48 48L70 56L51 72Z" fill="#ef9e93"/><path d="M81 59L103 64L87 81Z" fill="#edc266"/>
          <path d="M218 64L240 59L234 81Z" fill="#82c6bb"/><path d="M251 56L273 48L269 72Z" fill="#bd9cdf"/>
          <path d="M98 17L101 25L109 28L101 31L98 39L95 31L87 28L95 25Z M216 10L218 16L224 18L218 20L216 26L214 20L208 18L214 16Z" fill="#e7ad51"/>
        </svg>
        <ThemeScene focus decorative mood="happy"/>
      </div>}
      <div className="pl-week-body">
        <div className="pl-week-date">{shortDate(start)} – {shortDate(end)}</div>
        <h2 id="weekly-kickoff-title" ref={title} tabIndex={-1}>{headline}</h2>
        {step === "invite" && <>
          <p>What’s one little thing you’d like to make time for?</p>
          {rated ? <p role="status">Thanks for checking in.</p> : previous && <details className="pl-week-lookback">
            <summary>Read last week’s intention</summary>
            <blockquote>{previous}</blockquote>
            <p>How did it go?</p>
            <div className="pl-week-feelings">
              {ratings.map(([value, label]) => <button key={value} type="button" disabled={busy} onClick={() => submit(value)}>{label}</button>)}
            </div>
          </details>}
          <button className="pl-week-action" type="button" disabled={busy} onClick={() => { setMessage(""); setStep("write"); }}>
            {current ? "Edit my intention" : "Write my intention"}
          </button>
          <button type="button" disabled={busy} onClick={close}>Not right now</button>
        </>}
        {writing && <>
          <textarea ref={field} aria-label="Weekly intention" id="weekly-intention-draft" rows={3} maxLength={2000} placeholder="I’d like to…" value={draft}
            readOnly={busy} onChange={event => { setDraft(event.target.value); setMessage(""); }}/>
          <button type="button" className="pl-week-action" disabled={busy} onClick={() => submit()}>Save intention</button>
          {idea && !draft.includes(idea) && <p>Review idea · {idea}</p>}
          <WeekSuggestion client={client} account={account} draft={draft} apply={setDraft} disabled={busy}/>
          <button type="button" disabled={busy} onClick={close}>Cancel</button>
        </>}
        {discard && <>
          <p>Your saved intention will stay as it is.</p>
          <button type="button" className="pl-week-action" onClick={() => setStep("write")}>Keep writing</button>
          <button type="button" onClick={onDismiss}>Discard draft</button>
        </>}
        {saved && <>
          <p role="status">You can find it in Progress whenever you need it.</p>
          <button type="button" className="pl-week-action" onClick={onDismiss}>Done</button>
        </>}
        {busy && <p role="status">Saving…</p>}
        {message && !discard && <p role="alert">{message}</p>}
      </div>
    </div>
  </dialog>;
}
