import { formatReminderTime } from "../daily-return.mjs";

// A short sign-off, or a reminder offer when relevant. Outfit unlock progress
// belongs in Rewards, and tomorrow’s plan already has its own link.
export function SeeYouTomorrow({ style, completed = 0, total = 0, offerReminder = false, suggestedTime = "19:30", onEnableReminder, onDismissReminder }) {
  const [time, setTime] = React.useState(suggestedTime);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [offerOpen, setOfferOpen] = React.useState(offerReminder);
  const edited = React.useRef(false);
  // Follow the live suggestion (the time they are using the app) until they pick their own.
  React.useEffect(() => { if (!edited.current) setTime(suggestedTime); }, [suggestedTime]);
  React.useEffect(() => { setOfferOpen(offerReminder); }, [offerReminder]);
  if (!(completed > 0)) return null;
  const allDone = total > 0 && completed >= total;
  const canOffer = offerReminder && offerOpen && typeof onEnableReminder === "function";
  if (!allDone && !canOffer && !message) return null;
  const enable = async () => {
    if (busy || typeof onEnableReminder !== "function") return;
    setBusy(true); setMessage("");
    try {
      const ok = await onEnableReminder(time);
      if (ok) { setOfferOpen(false); setMessage(`All set. One gentle reminder a day at ${formatReminderTime(time)}. You can change it in Settings.`); }
      else setMessage("Reminders are still off. You can allow them in your phone's settings and try again.");
    } catch (_error) {
      setMessage("Reminders are still off. You can try again from Settings.");
    } finally { setBusy(false); }
  };
  const dismiss = () => { setOfferOpen(false); onDismissReminder?.(); };
  return <section className="pl3-return" style={style} aria-label="See you tomorrow">
    <h2>{allDone ? "See you tomorrow 💜" : "Every step counts 💜"}</h2>
    {canOffer && <details className="pl3-return-offer">
      <summary>Set a daily reminder</summary>
      <p>Optional. One reminder a day, outside quiet hours.</p>
      <label className="pl3-return-time">Remind me at <input type="time" value={time} onChange={(event) => { edited.current = true; setTime(event.target.value || suggestedTime); }} aria-label="Daily reminder time" /></label>
      <div className="pl3-return-actions">
        <button type="button" className="pl3-return-yes" disabled={busy || !time} onClick={enable}>{busy ? "Setting up…" : `Remind me daily at ${formatReminderTime(time)}`}</button>
        <button type="button" className="pl3-return-no" disabled={busy} onClick={dismiss}>No thanks</button>
      </div>
    </details>}
    {message && <p className="pl3-return-message" role="status">{message}</p>}
  </section>;
}
