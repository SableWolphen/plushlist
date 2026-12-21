import { companionAccountKey } from "../companion-account-storage.mjs";

// A distinct Today visit means opening Today on a new local date, not a
// reload, screen toggle, or check-off. Do not ask again on a later date.
const FEEDBACK_CHOICES = ["Easy", "Confusing", "Something broke"];
export function feedbackVisit(previous = {}, today, eligible) {
  if (!eligible || !/^\d{4}-\d{2}-\d{2}$/.test(today || "") ||
      previous.answered || previous.dismissed || previous.offered) return previous;
  const days = [...new Set([...(Array.isArray(previous.days) ? previous.days : []), today])].slice(-3);
  if (days.length < 3 && days.length === previous.days?.length) return previous;
  return days.length === 3 ? { days, offered: today } : { days };
}

export function guardianNudgeDue({ caringDays = 0, hasGuardian = false, done = {}, accountStart = "", today = "" } = {}) {
  // Never in someone's first week, so it can't stack with the day 2–6 question.
  const start = Date.parse(String(accountStart) + "T12:00:00Z");
  const now = Date.parse(String(today) + "T12:00:00Z");
  const oldEnough = Number.isFinite(start) && Number.isFinite(now) && now - start >= 7 * 86400000;
  return oldEnough && !hasGuardian && caringDays >= 5 && !done.dismissed && !done.invited;
}

function useOnce(userId, name) {
  const key = companionAccountKey(`gentle-ask:${name}:v1`, userId);
  const [done, setDone] = React.useState(() => {
    try { return JSON.parse((key && localStorage.getItem(key)) || "{}") || {}; } catch (_error) { return {}; }
  });
  const save = (next) => {
    setDone(next);
    try { if (key) localStorage.setItem(key, JSON.stringify(next)); } catch (_error) { /* the ask simply may show again */ }
  };
  return [done, save];
}

export function VisitFeedback({ userId, today, eligible, onSend, style }) {
  // Reuse the existing key so earlier respondents are not asked again.
  const key = companionAccountKey("gentle-ask:stop-question:v1", userId);
  const [done, setDone] = React.useState(() => {
    try { return key ? JSON.parse(localStorage.getItem(key) || "{}") || {} : { disabled: true }; }
    catch (_error) { return { disabled: true }; }
  });
  const save = (next) => {
    try { localStorage.setItem(key, JSON.stringify(next)); setDone(next); }
    catch (_error) { setDone({ disabled: true }); }
  };
  React.useEffect(() => {
    if (!key || done.disabled) return;
    const next = feedbackVisit(done, today, eligible && typeof onSend === "function");
    if (next !== done) save(next);
  }, [key, done, today, eligible, onSend]);
  const [choice, setChoice] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const inFlight = React.useRef(false);
  const [message, setMessage] = React.useState("");
  if (!eligible || !key || done.offered !== today || done.dismissed || done.disabled) return null;
  if (done.answered) return message ? <section className="pl3-ask pl-visit-feedback" aria-label="Feedback" style={style}><p role="status">{message}</p></section> : null;
  const send = async () => {
    if (inFlight.current || !choice) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      const text = ["[First visits] " + choice, note.trim().slice(0, 600)].filter(Boolean).join(" · ");
      if (await onSend(text) !== true) throw Error("Feedback not sent");
      save({ ...done, answered: true });
      setNote("");
      setMessage("Thanks. Your feedback was sent.");
    } catch (_error) { setMessage("Couldn’t send your feedback. Try again."); }
    finally { inFlight.current = false; setBusy(false); }
  };
  return <section className="pl3-ask pl-visit-feedback" aria-label="Feedback" style={style}>
    <h2>How did that feel?</h2>
    <div className="pl3-ask-choices">{FEEDBACK_CHOICES.map(label =>
      <button type="button" key={label} aria-pressed={choice === label} disabled={busy} onClick={() => setChoice(label)}>{label}</button>)}</div>
    <label className="pl3-ask-note">Add a note (optional)<input value={note} maxLength={600} disabled={busy} onChange={event => setNote(event.target.value)} /></label>
    {message && <p role="alert">{message}</p>}
    <div className="pl3-ask-actions">
      <button type="button" className="pl3-ask-yes" disabled={!choice || busy} onClick={send}>{busy ? "Sending…" : "Send feedback"}</button>
      <button type="button" className="pl3-ask-skip" disabled={busy} onClick={() => { setNote(""); save({ ...done, dismissed: true }); }}>Not now</button>
    </div>
  </section>;
}

export function GuardianNudge({ userId, caringDays, hasGuardian, onInvite, accountStart, today }) {
  const [done, save] = useOnce(userId, "guardian-nudge");
  if (typeof onInvite !== "function" || !guardianNudgeDue({ caringDays, hasGuardian, done, accountStart, today })) return null;
  return <section className="pl3-ask" aria-label="Someone in your corner">
    <h2>Want someone to cheer you on?</h2>
    <p>You’ve had {caringDays} caring days. A Guardian is someone you trust, like a partner, parent or friend, who can send you encouragement. You choose what they see.</p>
    <div className="pl3-ask-actions">
      <button type="button" className="pl3-ask-yes" onClick={() => { save({ invited: new Date().toISOString() }); onInvite(); }}>Invite someone</button>
      <button type="button" className="pl3-ask-skip" onClick={() => save({ dismissed: new Date().toISOString() })}>Not now</button>
    </div>
  </section>;
}
