import { companionAccountKey } from "../companion-account-storage.mjs";

// Two small, skippable asks on Today (Dec 2026), each shown at most once per
// account and never at the same time:
// 1. On days 2–6 after signing up: "What almost made you stop?" The answer
//    goes to Feedback (feedback_messages), so the owner learns why people leave.
// 2. After 5 caring days with no Guardian: "Want someone to cheer you on?"
//    Inviting stays optional and opens the usual Guardian invite.

const STOP_CHOICES = ["Not sure how it works", "Too much on the screen", "I forgot about it", "It’s going well!"];

export function stopQuestionDue({ accountStart = "", today = "", done = {} } = {}) {
  if (done.answered || done.dismissed) return false;
  const start = Date.parse(String(accountStart) + "T12:00:00Z");
  const now = Date.parse(String(today) + "T12:00:00Z");
  if (!Number.isFinite(start) || !Number.isFinite(now)) return false;
  const days = Math.round((now - start) / 86400000);
  return days >= 2 && days <= 6;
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

export function StopQuestion({ userId, accountStart, today, onSend }) {
  const [done, save] = useOnce(userId, "stop-question");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  if (message) return <section className="pl3-ask" aria-label="Thank you"><p role="status">{message}</p></section>;
  if (typeof onSend !== "function" || !stopQuestionDue({ accountStart, today, done })) return null;
  const send = async (choice) => {
    if (busy) return;
    setBusy(true);
    try {
      const text = [choice, note.trim().slice(0, 600)].filter(Boolean).join(" · ");
      const ok = await onSend(`[Day ${Math.round((Date.parse(today + "T12:00:00Z") - Date.parse(accountStart + "T12:00:00Z")) / 86400000)} question] What almost made you stop? ${text}`);
      if (ok === false) { setMessage("Couldn’t send that just now. Thanks for trying."); return; }
      save({ answered: new Date().toISOString() });
      setMessage("Thank you. That really helps make PlushLife better. 💜");
    } finally { setBusy(false); }
  };
  return <section className="pl3-ask" aria-label="One quick question">
    <h2>One quick question</h2>
    <p>What almost made you stop using PlushLife? <span>Optional. Only PlushLife’s owner sees your answer.</span></p>
    <div className="pl3-ask-choices">{STOP_CHOICES.map((choice) => <button type="button" key={choice} disabled={busy} onClick={() => send(choice)}>{choice}</button>)}</div>
    <label className="pl3-ask-note">Or tell us in your words<input value={note} maxLength={600} disabled={busy} onChange={(event) => setNote(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && note.trim()) send(""); }} /></label>
    <div className="pl3-ask-actions">
      {note.trim() && <button type="button" disabled={busy} onClick={() => send("")}>Send</button>}
      <button type="button" className="pl3-ask-skip" disabled={busy} onClick={() => save({ dismissed: new Date().toISOString() })}>Not now</button>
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
