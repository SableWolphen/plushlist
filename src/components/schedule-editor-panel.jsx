import { GentleCalendar } from "./gentle-calendar.jsx";
// The "Change my schedule" ToolPanel — module split phase 7, third
// slice (see docs/module-split-plan.md). Moderate size, no local
// derived-state complications like the previous slice's viewers —
// pure prop drilling of GlowUpTracker's existing schedule-editing
// state and handlers.
import { ToolPanel } from "./shared.jsx";

export function ScheduleEditorPanel({ open, onClose, scheduleEditingDayId, setScheduleEditDayId, personalSchedules, scheduleDraft, updateScheduleEntry, removeScheduleEntry, addScheduleEntry, savePersonalSchedule, copyScheduleToAllDays, clearPersonalSchedule, copyToDayIds, toggleCopyToDay, copyScheduleToSelectedDays, scheduleMessage, scheduleExceptionDraft, setScheduleExceptionDraft, updateScheduleExceptionEntry, removeScheduleExceptionEntry, addScheduleExceptionEntry, saveScheduleException, scheduleExceptionMessage, scheduleExceptions, deleteScheduleException, onOpenTasks, user, client }) {
  if (!open) return null;
  const { DAYS } = window.PlushLifeContent;
  const currentDay = DAYS.find((item) => item.id === scheduleEditingDayId);
  const hasCurrentSchedule = personalSchedules.some((entry) => entry.day_id === scheduleEditingDayId);

  // copyScheduleToAllDays (app-source) already shows the app-styled
  // confirmation, so the panel calls it directly — no local native prompt.
  const formatExceptionDate = (iso) => {
    const parsed = new Date(`${iso}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  };

  return (
    <ToolPanel title="Edit schedule" onClose={onClose}>
      <div className="schedule-panel">
        <GentleCalendar key={user?.id || "signed-out"} userId={user?.id} client={client} />
        <style>{`
          .schedule-panel{--blue:#B85CC7;--blue-dark:#74417F;--ink:#66536E;--line:#E7D7EB;--rose:#C45D74;--green:#6E9C88;display:grid;gap:12px;padding-bottom:4px}
          .schedule-panel *{box-sizing:border-box}
          .schedule-panel button{min-height:44px!important;line-height:1.15!important;box-shadow:none!important}
          .schedule-card{border:1px solid var(--line);border-radius:20px;background:linear-gradient(145deg,rgba(255,253,254,.94),rgba(250,244,255,.9));padding:13px;box-shadow:0 7px 18px rgba(97,62,115,.045)}
          .schedule-card.day-picker{background:linear-gradient(145deg,#FFF7FC,#F4F0FF);border-color:#DFC9E6}
          .schedule-eyebrow{font-size:10.5px;font-weight:900;letter-spacing:.055em;color:var(--blue);text-transform:uppercase}
          .schedule-helper{margin-top:3px;font-size:10.75px;line-height:1.38;color:#6B7C91}
          .schedule-day-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin-top:9px}
          .schedule-day{display:flex!important;align-items:center;justify-content:center;gap:2px;padding:4px 2px!important;border-radius:11px!important;border:1px solid #E3D4E8!important;background:#FFFDFE!important;color:#735D7B!important;font-size:10px!important;font-weight:900!important;cursor:pointer}
          .schedule-day.selected{border:2px solid var(--blue)!important;background:#F5E8F8!important;color:var(--blue-dark)!important;padding:5px 1px!important;box-shadow:0 4px 10px rgba(184,92,199,.08)!important}
          .schedule-day .check{font-size:9px;opacity:.65}
          .schedule-intro{margin-top:6px;padding:7px 9px;border-radius:10px;background:#F5FAFE;color:#677A90;font-size:10.75px;line-height:1.38}
          .schedule-entry-list{display:grid;gap:7px;margin-top:9px}
          .schedule-entry{display:grid;grid-template-columns:108px minmax(0,1fr) 44px;gap:6px;align-items:center}
          .schedule-panel input[type="time"],.schedule-panel input[type="date"],.schedule-panel input:not([type]){min-width:0;width:100%;height:38px;padding:7px 9px;border:1px solid #D5E3EE;border-radius:10px;background:#fff;font-size:13px}
          .schedule-remove{width:44px;height:44px!important;padding:0!important;border-radius:9px!important;border:1px solid #EFC5CF!important;background:#FFF8FA!important;color:var(--rose)!important;font-size:14px!important;font-weight:900!important;cursor:pointer}
          .schedule-toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:9px}
          .schedule-btn{padding:7px 10px!important;border-radius:10px!important;font-size:10.75px!important;font-weight:900!important;cursor:pointer}
          .schedule-btn.primary{border:0!important;background:var(--blue)!important;color:#fff!important}
          .schedule-btn.add{border:1px dashed #8FB8E8!important;background:#fff!important;color:var(--blue-dark)!important}
          .schedule-btn.danger{border:1px solid #EFC5CF!important;background:#FFF8FA!important;color:var(--rose)!important}
          .schedule-copy{margin-top:11px;padding-top:10px;border-top:1px solid #E8EEF5}
          .schedule-copy-title{display:flex;align-items:center;justify-content:space-between;gap:8px}
          .schedule-copy-days{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;margin-top:8px}
          .schedule-copy-day{display:flex!important;align-items:center;justify-content:center;padding:4px 2px!important;border-radius:8px!important;border:1px solid #D6E0EC!important;background:#fff!important;color:#6B7C99!important;font-size:9.75px!important;font-weight:900!important;cursor:pointer}
          .schedule-copy-day.selected{border:2px solid var(--blue)!important;background:#E7F2FF!important;color:var(--blue-dark)!important;padding:5px 1px!important}
          .schedule-copy-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:8px}
          .schedule-copy-selected{padding:7px 10px!important;border-radius:9px!important;border:1px solid #BFD5EF!important;background:#EEF6FF!important;color:var(--blue-dark)!important;font-size:10.5px!important;font-weight:900!important;cursor:pointer}
          .schedule-copy-selected:disabled{opacity:.48;cursor:not-allowed}
          .schedule-copy-all{padding:11px 13px!important;min-height:48px!important;border:0!important;border-radius:12px!important;background:var(--pl-theme-accent,#B85CC7)!important;color:var(--pl-theme-on-accent,#fff)!important;font-size:13px!important;font-weight:900!important;cursor:pointer}
          .schedule-status{margin-top:10px;padding:9px 11px;border-radius:10px;background:var(--pl-theme-surface-2);border:1px solid var(--pl-theme-line);font-size:13px;color:var(--pl-theme-ink);font-weight:700}
          .schedule-extras{background:linear-gradient(145deg,#F3FBF7,#F8FCFA);border-color:#B9E0D0}
          .schedule-extras .schedule-eyebrow{color:var(--green)}
          .schedule-date-row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:9px}
          .schedule-date-label{font-size:10.25px;font-weight:900;color:#52746E}
          .schedule-date-label input{display:block;margin-top:4px;border-color:#B9E0D0!important}
          .schedule-extra-entry{display:grid;grid-template-columns:108px minmax(0,1fr) 44px;gap:6px;align-items:center}
          .schedule-btn.green{border:0!important;background:var(--green)!important;color:#fff!important}
          .schedule-btn.green-outline{border:1px dashed #58A997!important;background:#fff!important;color:var(--green)!important}
          .schedule-saved{margin-top:10px;padding-top:9px;border-top:1px solid #D2E9E2}
          .schedule-saved-row{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-top:6px;padding:7px 8px;border-radius:9px;background:#fff;color:#52746E;font-size:10.5px;line-height:1.35}
          .schedule-remove-link{padding:2px!important;border:0!important;background:transparent!important;color:var(--rose)!important;font-size:9.75px!important;font-weight:900!important;cursor:pointer;white-space:nowrap}
          @media(max-width:520px){
            .schedule-panel{gap:10px}
            .schedule-card{padding:11px;border-radius:16px}
            .schedule-day-grid{grid-template-columns:repeat(7,minmax(0,1fr))}
            .schedule-day{font-size:9px!important;padding:4px 1px!important}
            .schedule-copy-days{grid-template-columns:repeat(3,minmax(0,1fr))}
            .schedule-entry,.schedule-extra-entry{grid-template-columns:94px minmax(0,1fr) 44px;gap:5px}
            .schedule-panel input[type="time"],.schedule-panel input[type="date"],.schedule-panel input:not([type]){height:36px;padding:6px 8px;font-size:12px}
            .schedule-toolbar{gap:6px}
            .schedule-btn{padding:6px 9px!important;font-size:10.25px!important}
          }
        `}</style>

        <details className="schedule-card" aria-label="Schedule editing help">
          <summary style={{minHeight:44,cursor:"pointer",fontWeight:800}}>About schedules</summary>
          <div className="schedule-eyebrow">Editing your day plan</div>
          <p className="schedule-helper">Change your weekly routine here. To edit a task's name, repeat days, or reminders, open the task list in Plan.</p>
          <button type="button" className="schedule-btn add" onClick={onOpenTasks}>✏️ Back to tasks</button>
        </details>

        <section className="schedule-card day-picker">
          <div className="schedule-eyebrow">Choose a day</div>
          <div className="schedule-helper">Switch days here. A check means that day already has a saved schedule.</div>
          <div className="schedule-day-grid">
            {DAYS.map((item) => {
              const selected = scheduleEditingDayId === item.id;
              const hasSchedule = personalSchedules.some((entry) => entry.day_id === item.id);
              return (
                <button key={item.id} type="button" aria-pressed={selected} onClick={() => setScheduleEditDayId(item.id)} className={`schedule-day${selected ? " selected" : ""}`}>
                  {item.label}{hasSchedule ? <span className="check"> ✓</span> : null}
                </button>
              );
            })}
          </div>
        </section>

        <section className="schedule-card">
          <div className="schedule-eyebrow">{currentDay?.label || (scheduleEditingDayId || "day").toUpperCase()} schedule</div>
          <div className="schedule-intro">Add only what matters for this day. Times are optional.</div>

          <div className="schedule-entry-list">
            {scheduleDraft.entries.length === 0 && (
              <div className="schedule-intro">Nothing added yet. Add your first item below.</div>
            )}
            {scheduleDraft.entries.map((entry) => (
              <div key={entry.id} className="schedule-entry">
                <input type="time" value={entry.time} onChange={(event) => updateScheduleEntry(entry.id, { time: event.target.value })} aria-label="Item time (optional)" />
                <input value={entry.text} onChange={(event) => updateScheduleEntry(entry.id, { text: event.target.value })} maxLength={300} placeholder="What happens here?" aria-label="Item description" />
                <button type="button" onClick={() => removeScheduleEntry(entry.id)} aria-label={entry.text ? `Remove ${entry.text}` : "Remove this item"} className="schedule-remove">×</button>
              </div>
            ))}
          </div>

          {scheduleMessage && <div className="schedule-status" role={scheduleMessage.startsWith("Couldn\u0027t") || scheduleMessage.includes("didn\u0027t confirm") ? "alert" : "status"} aria-live="polite">{scheduleMessage}</div>}
          <div className="schedule-toolbar">
            <button type="button" onClick={addScheduleEntry} className="schedule-btn add">＋ Add item</button>
            <button onClick={savePersonalSchedule} type="button" className="schedule-btn primary">Save day ✨</button>
            {hasCurrentSchedule && <button onClick={clearPersonalSchedule} className="schedule-btn danger">Erase day</button>}
          </div>

          <details className="schedule-copy"><summary style={{minHeight:44,cursor:"pointer",fontWeight:850}}>📅 Copy this day to other days</summary>
            <div className="schedule-copy-title">
              <div>
                <div className="schedule-eyebrow">Copy this schedule</div>
                <div className="schedule-helper">Copy the items above to other days. Your actual task list will not change.</div>
              </div>
            </div>
            <div className="schedule-copy-days">
              {DAYS.filter((item) => item.id !== scheduleEditingDayId).map((item) => {
                const selected = copyToDayIds.includes(item.id);
                return (
                  <button key={item.id} type="button" aria-pressed={selected} onClick={() => toggleCopyToDay(item.id)} className={`schedule-copy-day${selected ? " selected" : ""}`}>
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="schedule-copy-actions">
              <button type="button" onClick={copyScheduleToSelectedDays} disabled={copyToDayIds.length === 0} className="schedule-copy-selected">
                {copyToDayIds.length === 0 ? "Copy to selected" : `Copy to ${copyToDayIds.map((id) => DAYS.find((d) => d.id === id)?.label).join(", ")}`}
              </button>
              <button type="button" onClick={copyScheduleToAllDays} className="schedule-copy-all">📅 Copy to all 7 days</button>
            </div>
          </details>


        </section>

        <details className="schedule-card schedule-extras"><summary style={{cursor:"pointer",minHeight:44,fontWeight:850}}>✨ Temporary extras · optional</summary>
          <div className="schedule-eyebrow">✨ Temporary extras</div>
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
                  <span>{item.start_date === item.end_date ? formatExceptionDate(item.start_date) : `${formatExceptionDate(item.start_date)} – ${formatExceptionDate(item.end_date)}`} · {(item.entries || []).map((entry) => entry.text).filter(Boolean).join(" · ")}</span>
                  <button type="button" onClick={() => deleteScheduleException(item.id)} className="schedule-remove-link">Remove</button>
                </div>
              ))}
            </div>
          )}
        </details>
      </div>
    </ToolPanel>
  );
}
