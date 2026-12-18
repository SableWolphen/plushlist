import { ToolPanel } from "./shared.jsx";

const styles = `
  .pl-weekly-edit{display:grid;gap:8px;color:var(--pl-theme-ink)}
  .pl-weekly-edit,.pl-weekly-edit *{box-sizing:border-box}
  .pl-weekly-edit :is(button,summary,input){min-height:44px;min-width:44px;scroll-margin-block:60px}
  .pl-weekly-edit button,.pl-weekly-edit summary{font:inherit;font-size:14px;font-weight:800;cursor:pointer}
  .pl-weekly-edit summary{padding:12px 10px;line-height:20px}
  .pl-weekly-edit button{padding:5px 12px;border-radius:12px;border:1px solid var(--pl-theme-line);background:var(--pl-theme-surface-2);color:var(--pl-theme-ink)}
  .pl-weekly-edit button.primary,.pl-weekly-edit button.green,.pl-weekly-edit button[aria-pressed=true]{background:var(--pl-theme-accent);color:var(--pl-theme-on-accent);border-color:var(--pl-theme-accent)}
  .pl-weekly-edit button:disabled{opacity:.5;cursor:not-allowed}
  .pl-weekly-edit .danger,.pl-weekly-edit .schedule-remove-link{color:var(--pl-theme-ink);text-decoration:underline;text-decoration-color:#b85a53;text-underline-offset:3px}
  .pl-weekly-edit .schedule-card,.pl-weekly-edit .schedule-item{border:1px solid var(--pl-theme-line);border-radius:14px;background:var(--pl-theme-surface)}
  .pl-weekly-edit .schedule-item{background:var(--pl-theme-surface-2)}
  .pl-weekly-edit .schedule-card[open],.pl-weekly-edit .schedule-item[open]{padding-bottom:8px}
  .pl-weekly-edit .schedule-day-row{display:flex;gap:5px;align-items:center;justify-content:space-between;width:100%;font-weight:800}
  .pl-weekly-edit .schedule-day-row strong{text-align:left}
  .pl-weekly-edit .schedule-day-row small{color:inherit;flex-shrink:0}
  .pl-weekly-edit .schedule-item-line{overflow-wrap:anywhere}
  .pl-weekly-edit .schedule-item-line small{display:inline-block;margin-right:6px}
  .pl-weekly-edit .schedule-day-grid,.pl-weekly-edit .schedule-entry-list,.pl-weekly-edit .schedule-options{display:grid;gap:6px;padding:0 8px}
  .pl-weekly-edit .schedule-copy-days{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
  .pl-weekly-edit :is(.schedule-toolbar,.schedule-copy-actions,.schedule-date-row){display:flex;flex-wrap:wrap;gap:6px;align-items:center}
  .pl-weekly-edit .schedule-options :is(.schedule-copy-actions,.schedule-date-row,.schedule-toolbar,.schedule-saved){margin-top:8px}
  .pl-weekly-edit .schedule-date-label{flex:1 1 104px}
  .pl-weekly-edit label{display:grid;gap:4px;font-size:13px;font-weight:800}
  .pl-weekly-edit input{width:100%;font:inherit;font-size:16px;border:1px solid var(--pl-theme-line);border-radius:10px;padding:6px 9px;color:inherit;background:var(--pl-theme-surface)}
  .pl-weekly-edit .schedule-helper,.pl-weekly-edit .schedule-empty{font-size:14px;margin:0;color:var(--pl-theme-muted);overflow-wrap:anywhere}
  .pl-weekly-edit .schedule-edit-fields,.pl-weekly-edit .schedule-extra-entry{display:grid;gap:6px;padding:0 8px;margin-top:4px}
  .pl-weekly-edit .schedule-extra-entry{padding:6px 0;border-top:1px solid var(--pl-theme-line)}
  .pl-weekly-edit .schedule-saved-row{display:flex;gap:6px;justify-content:space-between;align-items:center;overflow-wrap:anywhere;border-top:1px solid var(--pl-theme-line);margin-top:6px}
  .pl-weekly-edit .schedule-status{padding:8px;border-radius:8px;background:var(--pl-theme-surface-2);overflow-wrap:anywhere}
  .pl-weekly-edit .schedule-save{position:sticky;bottom:0;z-index:1;display:flex;gap:6px;padding:6px 0;background:var(--pl-theme-surface)}
  .pl-weekly-edit .schedule-save .primary{flex:1}
`;

function ScheduleWeekEditor({ onClose, scheduleEditingDayId, setScheduleEditDayId, personalSchedules, scheduleDraft, updateScheduleEntry, removeScheduleEntry, addScheduleEntry, savePersonalSchedule, copyScheduleToAllDays, clearPersonalSchedule, copyToDayIds, toggleCopyToDay, copyScheduleToSelectedDays, scheduleMessage, scheduleExceptionDraft, setScheduleExceptionDraft, updateScheduleExceptionEntry, removeScheduleExceptionEntry, addScheduleExceptionEntry, saveScheduleException, scheduleExceptionMessage, scheduleExceptions, deleteScheduleException, onOpenTasks }) {
  const { DAYS } = window.PlushLifeContent;
  const entries = scheduleDraft.entries;
  const currentDay = DAYS.find((item) => item.id === scheduleEditingDayId);
  const dayLabel = currentDay?.label || "this day";
  const fullDayLabel = currentDay?.title || dayLabel;
  const hasCurrentSchedule = personalSchedules.some((entry) => entry.day_id === scheduleEditingDayId);
  const hasItems = entries.some((entry) => String(entry.text || "").trim());
  const [editing, setEditing] = React.useState(null);
  const [itemClosed, setItemClosed] = React.useState(null);
  const [awaitingItem, setAwaitingItem] = React.useState(false);
  const activeInput = React.useRef(null);
  const dayPicker = React.useRef(null);
  const itemSummaries = React.useRef(new Map());
  React.useEffect(() => {
    if (awaitingItem && entries.length) {
      setEditing(entries[entries.length - 1].id);
      setAwaitingItem(false);
    }
  }, [awaitingItem, entries]);
  React.useEffect(() => {
    if (editing && activeInput.current) activeInput.current.focus({ preventScroll: true });
  }, [editing]);
  React.useEffect(() => {
    if (itemClosed) {
      itemSummaries.current.get(itemClosed)?.focus({ preventScroll: true });
      setItemClosed(null);
    }
  }, [itemClosed]);
  const dateLabel = (iso) => {
    const parsed = new Date(`${iso}T12:00:00Z`);
    return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  };
  const displayTime = (time) => {
    const match = /^(\d{2}):(\d{2})$/.exec(time || "");
    if (!match) return "No time";
    const hours = Number(match[1]);
    return `${hours % 12 || 12}:${match[2]} ${hours < 12 ? "AM" : "PM"}`;
  };

  return (
    <div className="pl-weekly-edit">
      <style>{styles}</style>
      <p className="schedule-helper">Edit your usual week, not your checklist.</p>
      <details className="schedule-card" ref={dayPicker}>
        <summary>{fullDayLabel} · repeats weekly</summary>
        <div className="schedule-day-grid" aria-label="Choose a weekday">
          {DAYS.map((item) => {
            const count = personalSchedules.find((entry) => entry.day_id === item.id)?.entries?.length || 0;
            return <button className="schedule-day-row" key={item.id} type="button" aria-pressed={item.id === scheduleEditingDayId} onClick={() => {
              dayPicker.current.open = false;
              dayPicker.current.querySelector("summary")?.focus();
              if (item.id !== scheduleEditingDayId) setScheduleEditDayId(item.id);
            }}><strong>{item.label}</strong><small>{count ? `${count} item${count === 1 ? "" : "s"}` : "No items"}</small></button>;
          })}
        </div>
      </details>
      {!entries.length && <p className="schedule-empty">Nothing scheduled yet. Add something you’d like to make time for.</p>}
      {[...entries].sort((first, second) => (first.time || "99:99").localeCompare(second.time || "99:99")).map((entry) => (
        <details className="schedule-item" open={editing === entry.id} key={entry.id}>
          <summary className="schedule-item-line" onClick={(event) => { event.preventDefault(); setEditing((active) => active === entry.id ? null : entry.id); }} ref={(node) => { if (node) itemSummaries.current.set(entry.id, node); else itemSummaries.current.delete(entry.id); }}>
            <small>{displayTime(entry.time)} ·</small><strong>{entry.text || "New item"}</strong>
          </summary>
          {editing === entry.id && <div className="schedule-edit-fields">
            <label>What happens?
              <input ref={editing === entry.id ? activeInput : null} value={entry.text} onChange={(event) => updateScheduleEntry(entry.id, { text: event.target.value })} maxLength={300} placeholder="e.g. Walk the dogs" />
            </label>
            <label>Time (optional)
              <input type="time" value={entry.time} onChange={(event) => updateScheduleEntry(entry.id, { time: event.target.value })} />
            </label>
            <div className="schedule-toolbar">
              {entry.time && <button type="button" onClick={() => updateScheduleEntry(entry.id, { time: "" })}>Clear time</button>}
              <button type="button" className="danger" onClick={() => removeScheduleEntry(entry.id)}>Remove from day</button>
              <button type="button" className="primary" onClick={() => { setEditing(null); setItemClosed(entry.id); }}>Done</button>
            </div>
          </div>}
        </details>
      ))}
      <div className="schedule-toolbar">
        <button type="button" onClick={() => { setAwaitingItem(true); addScheduleEntry(); }}>{entries.length ? "+ Add item" : "+ Add first item"}</button>
      </div>
      <details className="schedule-card">
        <summary>More options</summary>
        <div className="schedule-options">
          <details className="schedule-card"><summary>Copy this day</summary>
            <div className="schedule-options">
              <p className="schedule-helper">Choose days to replace with this plan. Checklist tasks won’t change.</p>
              <div className="schedule-copy-days">
                {DAYS.filter((item) => item.id !== scheduleEditingDayId).map((item) => <button key={item.id} type="button" aria-pressed={copyToDayIds.includes(item.id)} onClick={() => toggleCopyToDay(item.id)}>{item.label}</button>)}
              </div>
              <div className="schedule-copy-actions">
                <button type="button" onClick={copyScheduleToSelectedDays} disabled={!hasItems || !copyToDayIds.length}>Review {copyToDayIds.length ? `${copyToDayIds.length} day${copyToDayIds.length === 1 ? "" : "s"}` : "selected days"}</button>
                <button type="button" onClick={copyScheduleToAllDays} disabled={!hasItems}>Copy to all 7 days</button>
              </div>
            </div>
          </details>
        <details className="schedule-card schedule-extras"><summary>Temporary extras</summary><div className="schedule-options">
          <div className="schedule-helper">Add one-off plans without changing your normal weekly schedule.</div>

          <div className="schedule-date-row">
            <label className="schedule-date-label">Starts
              <input type="date" value={scheduleExceptionDraft.start_date} onChange={(event) => setScheduleExceptionDraft((draft) => ({ ...draft, start_date: event.target.value, end_date: draft.end_date && draft.end_date < event.target.value ? event.target.value : draft.end_date }))} />
            </label>
            <label className="schedule-date-label">Ends
              <input type="date" value={scheduleExceptionDraft.end_date} min={scheduleExceptionDraft.start_date} onChange={(event) => setScheduleExceptionDraft((draft) => ({ ...draft, end_date: event.target.value }))} />
            </label>
          </div>

          <div className="schedule-entry-list">
            {scheduleExceptionDraft.entries.map((entry) => (
              <div key={entry.id} className="schedule-extra-entry">
                <input type="time" value={entry.time} onChange={(event) => updateScheduleExceptionEntry(entry.id, { time: event.target.value })} aria-label="Extra item time" />
                <input value={entry.text} onChange={(event) => updateScheduleExceptionEntry(entry.id, { text: event.target.value })} maxLength={300} placeholder="Extra plan" aria-label="Extra item description" />
                <button type="button" onClick={() => removeScheduleExceptionEntry(entry.id)} aria-label="Remove this extra item" className="schedule-remove">×</button>
              </div>
            ))}
          </div>

          <div className="schedule-toolbar">
            <button type="button" onClick={addScheduleExceptionEntry} className="schedule-btn green-outline">＋ Add extra</button>
            <button type="button" onClick={saveScheduleException} className="schedule-btn green">Save extras</button>
          </div>

          {scheduleExceptionMessage && <div role="status" className="schedule-status" style={{ color: "var(--pl-theme-ink,#52746E)" }}>{scheduleExceptionMessage}</div>}

          {scheduleExceptions.length > 0 && (
            <div className="schedule-saved">
              <div className="schedule-eyebrow">Saved extras</div>
              {scheduleExceptions.map((item) => (
                <div key={item.id} className="schedule-saved-row">
                  <span>{item.start_date === item.end_date ? dateLabel(item.start_date) : `${dateLabel(item.start_date)} – ${dateLabel(item.end_date)}`} · {(item.entries || []).map((entry) => entry.text).filter(Boolean).join(" · ")}</span>
                  <button type="button" onClick={() => deleteScheduleException(item.id)} className="schedule-remove-link">Remove</button>
                </div>
              ))}
            </div>
          )}
          </div>
        </details>
          <details className="schedule-card">
            <summary>About schedules</summary>
            <div className="schedule-options">
              <p className="schedule-helper">A weekly schedule is a guide to your day. To change a task or its reminder, go to the task in Plan.</p>
              <button type="button" onClick={onOpenTasks}>Back to tasks</button>
            </div>
          </details>
          {hasCurrentSchedule && <button type="button" className="danger" onClick={clearPersonalSchedule}>Clear this day</button>}
        </div>
      </details>
      {scheduleMessage && <div role={/couldn|didn.t confirm/i.test(scheduleMessage) ? "alert" : "status"} className="schedule-status">{scheduleMessage}</div>}
      <div className="schedule-save">
        <button type="button" onClick={onClose}>Cancel</button>
        <button type="button" className="primary" disabled={!hasItems} onClick={savePersonalSchedule}>Save {fullDayLabel}</button>
      </div>
    </div>
  );
}

export function ScheduleEditorPanel(props) {
  if (!props.open) return null;
  return <ToolPanel title="Edit schedule" onClose={props.onClose}><ScheduleWeekEditor key={props.scheduleEditingDayId} {...props} /></ToolPanel>;
}
