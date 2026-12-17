// One required field; scheduling and habit direction are optional.
export function QuickCapture({ compact = false, habit = false, selectedDate = "", isTomorrow = false, onQuickAdd, quickAddMessage }) {
  const [text, setText] = React.useState("");
  const selectedLabel = selectedDate ? new Date(selectedDate + "T12:00:00").toLocaleDateString(undefined, {month:"short",day:"numeric",year:"numeric"}) : "";
  const initialDay = isTomorrow ? "tomorrow" : selectedDate ? "selected" : "today";
  const [when, setWhen] = React.useState(initialDay);
  const [repeat, setRepeat] = React.useState(habit ? "daily" : "once");
  const [kind, setKind] = React.useState(habit ? "build" : "regular");
  const [reminder,setReminder]=React.useState("");
  const schedule = repeat === "daily" ? "Every day" : repeat === "weekdays" ? "Weekdays" : when === "selected" ? selectedLabel : when === "tomorrow" ? "Tomorrow" : when === "someday" ? "Someday" : "Today";
  const [busy, setBusy] = React.useState(false);
  const savingRef = React.useRef(false);
  const [justAdded, setJustAdded] = React.useState("");
  const [error, setError] = React.useState("");
  // Shown only when the parent gave no reason of its own for a declined save.
  const [declined, setDeclined] = React.useState("");
  const add = async () => {
    const name = text.trim();
    if (!name || savingRef.current) return;
    savingRef.current = true;
    setBusy(true);
    setError("");
    setDeclined("");
    try {
      const ok = await onQuickAdd?.(name, repeat === "once" ? when : "today", { kind, repeat, ...(when === "selected" && repeat === "once" ? { selectedDate } : {}), reminder: repeat==="once" && when==="someday" ? "" : reminder });
      if (ok) {
        setReminder(""); setText("");
        setJustAdded(`Added “${name}” · ${schedule} ✓`);
        // Repeating one task does not mean every subsequent task repeats.
        if (!habit) { setRepeat("once"); setWhen(initialDay); }
      }
      else { setJustAdded(""); setDeclined("Couldn’t save that yet. Your task is still here—please try again."); }
    } catch (_error) { setJustAdded(""); setError("Couldn't save. Your task is still here; please try again."); }
    finally { savingRef.current = false; setBusy(false); }
  };
  return (
    <div className={compact ? "pl-quick-capture-compact" : "pl-quick-capture"} style={{ marginBottom: 8 }}>
      <div style={{ display: "flex", gap: 7, marginTop: 10 }}>
        <input value={text} disabled={busy} onChange={event => { setText(event.target.value); setJustAdded(""); setError(""); setDeclined(""); }}
          onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent?.isComposing) { event.preventDefault(); add(); } }}
          maxLength={240} placeholder={habit ? "e.g. Drink a glass of water" : "What needs doing?"} enterKeyHint="done"
          aria-label={habit ? "Quickly add a habit" : "Quickly add a task"}
          style={{ flex: 1, minWidth: 0, padding: "11px 12px", borderRadius: 12, border: "1px solid var(--pl-theme-line,#E9DDF6)", fontSize: 16 }} />
        <button type="button" onClick={add} disabled={busy || !text.trim()} style={{ padding: "0 18px", minHeight: 48, borderRadius: 12, border: 0, background: "var(--pl-theme-accent,#A65DC1)", color: "var(--pl-theme-on-accent,#fff)", fontWeight: 900, fontSize: 14 }}>
          {busy ? "Saving…" : "Add"}
        </button>
      </div>
        <details style={{ marginTop: 8 }}>
          <summary style={{ minHeight: 44, cursor: "pointer", alignContent: "center", fontSize: 13 }}>{schedule} · Change schedule{habit ? " or habit type" : ""}</summary>
          <fieldset disabled={busy} className="pl-quick-capture-options" style={{ display: "grid", gap: 10, border:0, margin:0, minWidth:0, padding: "8px 0" }}>
            <label>Repeat <select aria-label="Quick add repeat" value={repeat} onChange={event => setRepeat(event.target.value)}>
              {!habit && <option value="once">Just once</option>}<option value="daily">Every day</option><option value="weekdays">Weekdays</option>
            </select></label>
            {repeat === "once" && <label>When <select aria-label="Quick add day" value={when} onChange={event => setWhen(event.target.value)}>{selectedLabel && !isTomorrow && <option value="selected">{selectedLabel}</option>}<option value="today">Today</option><option value="tomorrow">Tomorrow</option><option value="someday">Someday</option></select></label>}
            {habit && <label>Habit type <select aria-label="Quick add habit type" value={kind} onChange={event => setKind(event.target.value)}><option value="build">Build a habit</option><option value="reduce">Cut back on a habit</option></select></label>}
            {(repeat!=="once" || when!=="someday") && <label>Reminder time <input type="time" aria-label="Reminder time" value={reminder} onChange={e=>setReminder(e.target.value)}/></label>}
            {reminder && (repeat!=="once" || when!=="someday") && <small>Check notification permissions in Settings for alerts.</small>}
          </fieldset>
        </details>
      {justAdded && <div role="status" aria-live="polite" style={{ marginTop: 8, fontSize: 13, overflowWrap: "anywhere" }}>{justAdded}</div>}
      {(error || declined) && <div role="alert" style={{overflowWrap:"anywhere"}}>{error || quickAddMessage || declined}</div>}
    </div>
  );
}
