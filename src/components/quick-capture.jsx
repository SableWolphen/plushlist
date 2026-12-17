import { DaypartPicker, TaskDaypart, partLabel } from "./task-daypart.jsx";
import { quickTaskDaySummary, readQuickTaskPhrase } from "../quick-task-schedule.mjs";

const DAYS = [["mon","Mon"], ["tue","Tue"], ["wed","Wed"], ["thu","Thu"], ["fri","Fri"], ["sat","Sat"], ["sun","Sun"]];
function scheduleCopy(repeat, when, selectedLabel, days) {
  return repeat === "daily" ? "Every day" : repeat === "weekdays" ? "Weekdays" : repeat === "custom"
    ? (quickTaskDaySummary(days) ? "Every " + quickTaskDaySummary(days) : "Choose repeating days")
    : when === "selected" ? selectedLabel : when === "tomorrow" ? "Tomorrow" : when === "someday" ? "Someday" : "Today";
}

// A regular title still saves in one tap. A sentence with scheduling language
// has a review step, and unknown phrasing cannot silently become today's task.
export function QuickCapture({ compact = false, habit = false, selectedDate = "", isTomorrow = false, onQuickAdd, quickAddMessage }) {
  const {editable}=React.useContext(TaskDaypart);
  const [daypart,setDaypart]=React.useState("");
  const [text, setText] = React.useState("");
  const selectedLabel = selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate) ? new Date(selectedDate + "T12:00:00").toLocaleDateString(undefined, {month:"short",day:"numeric",year:"numeric"}) : "";
  const initialDay = isTomorrow ? "tomorrow" : selectedDate ? "selected" : "today";
  const [when, setWhen] = React.useState(initialDay);
  const [repeat, setRepeat] = React.useState(habit ? "daily" : "once");
  const [kind, setKind] = React.useState(habit ? "build" : "regular");
  const [days, setDays] = React.useState([]);
  const [reminder,setReminder]=React.useState("");
  const schedule = scheduleCopy(repeat, when, selectedLabel, days);
  const detailsRef = React.useRef(null);
  const reviewRef = React.useRef(null);
  const [reviewed, setReviewed] = React.useState(false);
  const [manual, setManual] = React.useState(false);
  const reading = readQuickTaskPhrase(text);
  const needsPreview = !manual && reading.status !== "plain";
  const invalidHabit = kind !== "regular" && reading.status === "preview" && reading.repeat === "once";
  const [busy, setBusy] = React.useState(false);
  const savingRef = React.useRef(false);
  const [justAdded, setJustAdded] = React.useState("");
  const [error, setError] = React.useState("");
  // Shown only when the parent gave no reason of its own for a declined save.
  const [declined, setDeclined] = React.useState("");

  React.useEffect(() => { if (reviewed) reviewRef.current?.focus(); }, [reviewed]);

  const submit = async (draft) => {
    const name = draft.title.trim();
    if (!name || savingRef.current) return;
    if (draft.repeat === "custom" && !draft.days.length) {
      setError("Pick at least one repeating day.");
      if (detailsRef.current) detailsRef.current.open = true;
      return;
    }
    savingRef.current = true;
    setBusy(true);
    setError("");
    setDeclined("");
    try {
      const ok = await onQuickAdd?.(name, draft.repeat === "once" ? draft.day : "today", {
        kind, repeat: draft.repeat,
        ...(daypart ? {daypart} : {}),
        ...(draft.repeat === "custom" ? { days: draft.days } : {}),
        ...(draft.day === "selected" && draft.repeat === "once" ? { selectedDate } : {}),
        reminder: draft.repeat === "once" && draft.day === "someday" ? "" : draft.reminder
      });
      if (ok) {
        setDaypart(""); setReminder(""); setText(""); setManual(false); setReviewed(false);
        setJustAdded(`Added “${name}” · ${scheduleCopy(draft.repeat, draft.day, selectedLabel, draft.days)} ✓`);
        // Repeating one task does not mean every subsequent task repeats.
        if (!habit) { setRepeat("once"); setWhen(initialDay); setKind("regular"); setDays([]); }
      }
      else { setJustAdded(""); setDeclined("Couldn’t save that yet. Your task is still here—please try again."); }
    } catch (_error) { setJustAdded(""); setError("Couldn't save. Your task is still here; please try again."); }
    finally { savingRef.current = false; setBusy(false); }
  };
  const add = () => {
    if (!text.trim() || savingRef.current) return;
    if (needsPreview) {
      setReviewed(true);
      reviewRef.current?.focus();
      return;
    }
    return submit({ title: text, day: when, repeat, days, reminder });
  };
  const useManual = () => {
    if (reading.status === "preview") {
      setText(reading.title);
      setRepeat(invalidHabit ? "daily" : reading.repeat);
      setDays(reading.days);
      setWhen(reading.day);
      if (reading.reminder) setReminder(reading.reminder);
    }
    setManual(true); setReviewed(false); setError(""); setDeclined("");
    if (detailsRef.current) {
      detailsRef.current.open = true;
      detailsRef.current.querySelector("select")?.focus();
    }
  };
  const reminderCopy = reading.reminder ? (globalThis.window?.PlushLifeSchedule?.formatTime12?.(reading.reminder) || reading.reminder) : "";
  return (
    <div className={`pl-toybox-capture ${compact ? "pl-quick-capture-compact" : "pl-quick-capture"}`}>
      <div className="pl-toybox-capture-input">
        <input value={text} disabled={busy} onChange={event => { setText(event.target.value); setReviewed(false); setJustAdded(""); setError(""); setDeclined(""); }}
          onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent?.isComposing) { event.preventDefault(); add(); } }}
          maxLength={240} placeholder={habit ? "e.g. Read every day" : "What needs doing?"} enterKeyHint={needsPreview ? "go" : "done"}
          aria-label={habit ? "Quickly add a habit" : "Quickly add a task"} />
        <button type="button" className="pl-toybox-capture-primary" onClick={add} disabled={busy || !text.trim()}>
          {busy ? "Saving…" : needsPreview ? "Preview" : "Add"}
        </button>
      </div>
      {reviewed && needsPreview && <section className="pl-toybox-schedule-preview" aria-label="Quick add schedule preview" tabIndex={-1} ref={reviewRef}>
        {reading.status === "preview" && !invalidHabit ? <>
          <b>Check the schedule</b>
          <p><strong>{reading.title}</strong> · {kind === "regular" ? "Task" : "Habit"}<br />{scheduleCopy(reading.repeat, reading.day, selectedLabel, reading.days)}{partLabel(daypart) ? ` · ${partLabel(daypart)}` : ""}{reminderCopy ? ` · Reminder ${reminderCopy}, if enabled` : " · No reminder"}</p>
          <button type="button" className="pl-toybox-capture-primary" disabled={busy} onClick={() => submit(reading)}>{busy ? "Saving…" : kind === "regular" ? "Save task" : "Save habit"}</button>
          <button type="button" className="pl-toybox-capture-quiet" disabled={busy} onClick={useManual}>Change schedule</button>
        </> : <>
          <b>No schedule was saved</b>
          <p>{invalidHabit ? "Habits need a repeating schedule. Pick days below, or save this as a task." : "That schedule isn’t clear or supported in quick add. Try “Take out trash every Tuesday”, or choose a schedule yourself."}</p>
          <button type="button" className="pl-toybox-capture-quiet" onClick={useManual}>{reading.status === "preview" ? "Choose a repeat" : "Keep text and choose schedule"}</button>
        </>}
      </section>}
      <details className="pl-toybox-capture-details" ref={detailsRef}>
        <summary>{schedule} · Change schedule{habit ? " or habit type" : ""}</summary>
        <fieldset disabled={busy} className="pl-quick-capture-options">
          <label>{habit ? "Habit type" : "Type"} <select aria-label="Quick add habit type" value={kind} onChange={event => {
            const next = event.target.value;
            setReviewed(false); setKind(next);
            if (next !== "regular" && repeat === "once") setRepeat("daily");
          }}>{!habit && <option value="regular">Task</option>}<option value="build">Build a habit</option><option value="reduce">Cut back on a habit</option></select></label>
          <label>Repeat <select aria-label="Quick add repeat" value={repeat} onChange={event => { setReviewed(false); setRepeat(event.target.value); }}>
            {kind === "regular" && <option value="once">Just once</option>}<option value="daily">Every day</option><option value="weekdays">Weekdays</option><option value="custom">Pick days</option>
          </select></label>
          {repeat === "custom" && <fieldset className="pl-toybox-capture-days"><legend>Repeat on</legend>{DAYS.map(([id, label]) => <label key={id}><input type="checkbox" checked={days.includes(id)} onChange={event => {
            setReviewed(false); const enabled = event.target.checked;
            setDays(current => enabled ? [...current, id] : current.filter(day => day !== id));
          }} />{label}</label>)}</fieldset>}
          {repeat === "once" && <label>When <select aria-label="Quick add day" value={when} onChange={event => setWhen(event.target.value)}>{selectedLabel && !isTomorrow && <option value="selected">{selectedLabel}</option>}<option value="today">Today</option><option value="tomorrow">Tomorrow</option><option value="someday">Someday</option></select></label>}
          {editable&&<DaypartPicker value={daypart} onChange={setDaypart}/>}
          {(repeat!=="once" || when!=="someday") && <label>Reminder time <input type="time" aria-label="Reminder time" value={reminder} onChange={e=>setReminder(e.target.value)}/></label>}
          {reminder && (repeat!=="once" || when!=="someday") && <small>Check notification permissions in Settings for alerts.</small>}
          <small>Try “Take out trash every Tuesday”.</small>
        </fieldset>
      </details>
      {justAdded && <div role="status" aria-live="polite" className="pl-toybox-capture-result">{justAdded}</div>}
      {(error || declined) && <div role="alert" className="pl-toybox-capture-result">{error || quickAddMessage || declined}</div>}
    </div>
  );
}
