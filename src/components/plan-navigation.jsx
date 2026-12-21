import { PLAN_VIEWS } from "../navigation.mjs";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function isoDate(value) {
  const raw = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "";
  const date = new Date(raw + "T12:00:00");
  if (!Number.isFinite(date.getTime())) return "";
  const normalized = [String(date.getFullYear()).padStart(4, "0"), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  return normalized === raw ? raw : "";
}

function shiftDate(date, days) {
  const next = new Date(date + "T12:00:00");
  next.setDate(next.getDate() + days);
  return [next.getFullYear(), String(next.getMonth() + 1).padStart(2, "0"), String(next.getDate()).padStart(2, "0")].join("-");
}

// Monday-to-Sunday week around the chosen day.
export function planWeek(selectedDate, today) {
  const anchor = isoDate(selectedDate) || isoDate(today);
  if (!anchor) return [];
  const current = isoDate(today);
  const weekday = new Date(anchor + "T12:00:00").getDay();
  const monday = shiftDate(anchor, weekday === 0 ? -6 : 1 - weekday);
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(monday, index);
    const day = new Date(date + "T12:00:00");
    return { date, name: DAY_NAMES[day.getDay()], number: day.getDate(), selected: date === anchor, today: date === current, timing: !current ? undefined : date === current ? "today" : date < current ? "past" : "upcoming" };
  });
}

export function PlanNavigation({ view, onSelect, onEditSchedule, selectedDate, today, onPickDate, showCalendarWeek = false }) {
  const week = typeof onPickDate === "function" ? planWeek(selectedDate, today) : [];
  const anchor = isoDate(selectedDate) || isoDate(today);
  const showWeek = (view === "today" || showCalendarWeek) && week.length > 0;
  const month = showWeek && anchor ? new Date(anchor + "T12:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" }) : "";
  return <section className="pl-plan-navigation pl3-plan pl-toybox-plan-tabs" aria-label="Plan">
    <style>{`
      #main-content .pl-toybox-plan-tabs .pl-plan-title {display:flex;align-items:center;min-inline-size:0}
      #main-content .pl-toybox-plan-tabs .pl-plan-blocks {display:inline-flex;gap:2px;vertical-align:middle;margin-inline-start:8px;transform:rotate(-8deg);pointer-events:none}
      #main-content .pl-toybox-plan-tabs .pl-plan-blocks i {width:17px;height:17px;display:grid;place-items:center;border:1px solid #8d6247;border-radius:4px;background:#efc38f;color:#533921;box-shadow:inset 0 -2px 0 #aa744542;font:800 10px/1 system-ui}
      #main-content .pl-toybox-plan-tabs .pl-plan-blocks i+ i {background:#edac9c;transform:translateY(-3px) rotate(12deg)}
      #main-content .pl-toybox-plan-tabs .pl-plan-date-jump {min-inline-size:0;max-inline-size:100%;min-block-size:44px;color:var(--pl-theme-ink);background:var(--pl-theme-surface);border:1px solid var(--pl-theme-line);border-radius:9px;padding:4px 6px;font:inherit;font-size:12px}
      #main-content .pl-toybox-plan-tabs .pl-plan-week-controls {grid-template-columns:44px minmax(0,1fr) 44px;gap:4px}
      #main-content .pl-toybox-plan-tabs .pl-plan-week-middle {display:flex;align-items:center;justify-content:center;gap:4px;min-width:0;flex-wrap:wrap}
      #main-content .pl-toybox-plan-tabs .pl-plan-week-middle button {font-size:12px}
    `}</style>
    <div className="pl-plan-heading pl-workspace-heading"><div className="pl-plan-title"><h1>Plan</h1><span aria-hidden="true" className="pl-plan-blocks"><i>A</i><i>B</i></span></div>
      {view === "calendar" && <button type="button" onClick={onEditSchedule}>Edit weekly schedule</button>}
    </div>
    <nav className="pl-workspace-tabs" aria-label="Plan views">{PLAN_VIEWS.map(([id, label]) =>
      <button key={id} type="button" aria-pressed={view === id} onClick={() => onSelect(id)}>{label}</button>
    )}</nav>
    {showWeek && <div className="pl-plan-week-controls" role="group" aria-label="Change week"><button type="button" aria-label="Previous week" onClick={() => onPickDate(shiftDate(anchor, -7))}>‹</button><span className="pl-plan-week-middle">{showCalendarWeek?<input className="pl-plan-date-jump" type="date" aria-label="Schedule date" value={anchor} onChange={event=>{const date=isoDate(event.target.value);if(date)onPickDate(date);}}/>:null}<button type="button" disabled={!isoDate(today) || anchor === isoDate(today)} onClick={() => onPickDate(isoDate(today))}>{anchor === isoDate(today) ? (showCalendarWeek?"Today":"This week") : "Back to today"}</button>{!showCalendarWeek&&<span className="pl3-plan-month">{month}</span>}</span><button type="button" aria-label="Next week" onClick={() => onPickDate(shiftDate(anchor, 7))}>›</button></div>}
    {showWeek && <div className="pl3-week" role="group" aria-label="Pick a day">{week.map(day =>
      <button key={day.date} type="button" aria-current={day.today ? "date" : undefined} aria-pressed={day.selected} aria-label={`${day.name} ${day.number}${day.timing ? ", " + day.timing : ""}`} data-day-timing={day.timing} className={day.today ? "is-today" : undefined} onClick={() => onPickDate(day.date)}>
        <span aria-hidden="true">{day.today ? <span className="pl-week-today-word">Today</span> : <><span className="garden-short">{day.name.charAt(0)}</span><span className="garden-long">{day.name}</span></>}</span><strong>{day.number}</strong>
      </button>
    )}</div>}
  </section>;
}
