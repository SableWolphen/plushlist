import { formatReminderTime, rewardHint, rewardLine } from "../daily-return.mjs";

// Shown on Today once something is ticked off. It closes the day kindly and
// gives three gentle reasons to come back: the next plush outfit (any days,
// never a streak), tomorrow's first step, and one optional daily reminder.
export function SeeYouTomorrow({ style, completed = 0, total = 0, reward = null, tomorrowFirst = "", offerReminder = false, suggestedTime = "19:30", onEnableReminder, onDismissReminder }) {
  const [time, setTime] = React.useState(suggestedTime);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [offerOpen, setOfferOpen] = React.useState(offerReminder);
  const edited = React.useRef(false);
  // Follow the live suggestion (the time they are using the app) until they pick their own.
  React.useEffect(() => { if (!edited.current) setTime(suggestedTime); }, [suggestedTime]);
  React.useEffect(() => { if (offerReminder) setOfferOpen(true); }, [offerReminder]);
  if (!(completed > 0)) return null;
  const allDone = total > 0 && completed >= total;
  const pct = reward ? Math.round((reward.have / reward.target) * 100) : 0;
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
    <p className="pl3-return-label">{allDone ? "THAT'S TODAY DONE" : "NICE START"}</p>
    <h2>{allDone ? "See you tomorrow 💜" : "Every little step counts 💜"}</h2>
    {reward && <div className="pl3-return-reward">
      <p><span aria-hidden="true">{reward.badge}</span> {rewardLine(reward)}</p>
      <div className="pl3-return-bar" role="progressbar" aria-label={`Progress toward ${reward.name}`} aria-valuenow={reward.have} aria-valuemin={0} aria-valuemax={reward.target}><div style={{ width: `${pct}%` }} /></div>
      <p className="pl3-return-hint">{rewardHint(reward)}</p>
    </div>}
    {tomorrowFirst && <p className="pl3-return-tomorrow"><strong>Tomorrow starts with:</strong> {tomorrowFirst}</p>}
    {offerOpen && typeof onEnableReminder === "function" && <div className="pl3-return-offer">
      <p><strong>Want a gentle nudge tomorrow?</strong> Just one a day, never during quiet hours.</p>
      <label className="pl3-return-time">Remind me at <input type="time" value={time} onChange={(event) => { edited.current = true; setTime(event.target.value || suggestedTime); }} aria-label="Daily reminder time" /></label>
      <div className="pl3-return-actions">
        <button type="button" className="pl3-return-yes" disabled={busy || !time} onClick={enable}>{busy ? "Setting up…" : `Remind me at ${formatReminderTime(time)}`}</button>
        <button type="button" className="pl3-return-no" disabled={busy} onClick={dismiss}>No thanks</button>
      </div>
    </div>}
    {message && <p className="pl3-return-message" role="status">{message}</p>}
  </section>;
}
