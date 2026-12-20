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

export function PlanNavigation({ view, onSelect, onEditSchedule, selectedDate, today, onPickDate }) {
  const week = typeof onPickDate === "function" ? planWeek(selectedDate, today) : [];
  const anchor = isoDate(selectedDate) || isoDate(today);
  const month = view === "today" && anchor ? new Date(anchor + "T12:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" }) : "";
  return <section className="pl-plan-navigation pl3-plan pl-toybox-plan-tabs" aria-label="Plan">
    <div className="pl-plan-heading pl-workspace-heading"><div>{month && <span className="pl3-plan-month">{month}</span>}<h1>My plan</h1></div>
      {view === "calendar" && <button type="button" onClick={onEditSchedule}>Edit weekly schedule</button>}
    </div>
    <nav className="pl-workspace-tabs" aria-label="Plan views">{PLAN_VIEWS.map(([id, label]) =>
      <button key={id} type="button" aria-pressed={view === id} onClick={() => onSelect(id)}>{label}</button>
    )}</nav>
    {view === "today" && week.length > 0 && <div className="pl-plan-week-controls" role="group" aria-label="Change week"><button type="button" aria-label="Previous week" onClick={() => onPickDate(shiftDate(anchor, -7))}>‹</button><button type="button" disabled={!isoDate(today) || anchor === isoDate(today)} onClick={() => onPickDate(isoDate(today))}>{anchor === isoDate(today) ? "This week" : "Back to today"}</button><button type="button" aria-label="Next week" onClick={() => onPickDate(shiftDate(anchor, 7))}>›</button></div>}
    {view === "today" && week.length > 0 && <div className="pl3-week" role="group" aria-label="Pick a day">{week.map(day =>
      <button key={day.date} type="button" aria-current={day.today ? "date" : undefined} aria-pressed={day.selected} aria-label={`${day.name} ${day.number}${day.timing ? ", " + day.timing : ""}`} data-day-timing={day.timing} className={day.today ? "is-today" : undefined} onClick={() => onPickDate(day.date)}>
        <span aria-hidden="true">{day.today ? <span className="pl-week-today-word">Today</span> : <><span className="garden-short">{day.name.charAt(0)}</span><span className="garden-long">{day.name}</span></>}</span><strong>{day.number}</strong>
      </button>
    )}</div>}
  </section>;
}
