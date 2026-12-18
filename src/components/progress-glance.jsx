import { buildHistory, monthGrid, glanceRings, routineCards, careSquares, dayStory, shiftMonth, MOOD_TONES } from "../progress-glance-model.mjs";

// Progress › Overview "At a glance": rings, a mood and care calendar, colorful
// routine cards with badge progress, and little care squares for recent months.
// It only reads history the app already has. Every day of care counts, in any order.

function localDate(value) {
  const parsed = value ? new Date(value) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return "";
  return [parsed.getFullYear(), String(parsed.getMonth() + 1).padStart(2, "0"), String(parsed.getDate()).padStart(2, "0")].join("-");
}

function plural(count, one, many = `${one}s`) {
  return count === 1 ? one : many;
}

// Reads a YYYY-MM-DD date at local noon so it never shifts a day.
function spokenDate(date) {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return String(date || "");
  return parsed.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}

function Ring({ ring }) {
  const radius = 26;
  const length = 2 * Math.PI * radius;
  const filled = Math.max(0, Math.min(1, ring.count / ring.possible)) * length;
  return <div className={`pl-glance-ring is-${ring.id}`}>
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle className="pl-glance-ring-track" cx="32" cy="32" r={radius} />
      <circle className="pl-glance-ring-fill" cx="32" cy="32" r={radius} strokeDasharray={`${filled} ${length}`} transform="rotate(-90 32 32)" />
    </svg>
    <strong>{ring.count}</strong>
    <span>{ring.label}</span>
    <small>{ring.count === 1 ? "day" : "days"} of care</small>
  </div>;
}

function MonthCalendar({ lookups, tasks, today }) {
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = React.useState(thisMonth);
  const [picked, setPicked] = React.useState("");
  const grid = monthGrid(lookups, month);
  const story = picked ? dayStory(lookups, tasks, picked) : null;
  const canGoForward = month < thisMonth;
  return <section className="pl-glance-card pl-glance-calendar" aria-label="Mood and care calendar">
    <header className="pl-glance-calendar-head">
      <button type="button" onClick={() => { setMonth(shiftMonth(month, -1)); setPicked(""); }} aria-label="Previous month">‹</button>
      <h3>{grid.label}</h3>
      <button type="button" onClick={() => { setMonth(shiftMonth(month, 1)); setPicked(""); }} disabled={!canGoForward} aria-label="Next month">›</button>
    </header>
    <div className="pl-glance-weekdays" aria-hidden="true">{grid.weekdays.map((letter, index) => <span key={index}>{letter}</span>)}</div>
    <div className="pl-glance-days">
      {grid.cells.map((cell) => cell.blank ? <span key={cell.key} className="pl-glance-day is-blank" aria-hidden="true" />
        : <button
            key={cell.key}
            type="button"
            className={`pl-glance-day is-${cell.kind}${cell.isToday ? " is-today" : ""}${picked === cell.date ? " is-picked" : ""}`}
            style={cell.mood ? { "--pl-glance-mood": MOOD_TONES[cell.mood].color } : undefined}
            disabled={cell.kind === "ahead"}
            aria-pressed={picked === cell.date}
            aria-label={`${cell.date}${cell.mood ? `, felt ${MOOD_TONES[cell.mood].label.toLowerCase()}` : ""}${cell.done ? `, ${cell.done} done` : ""}${cell.kind === "rest" ? ", rest day" : ""}`}
            onClick={() => setPicked(picked === cell.date ? "" : cell.date)}
          >
            {cell.mood ? <span className="pl-glance-face" aria-hidden="true">{MOOD_TONES[cell.mood].face}</span> : <span className="pl-glance-num">{cell.day}</span>}
            {cell.mood && cell.done > 0 && <i className="pl-glance-dot" aria-hidden="true" />}
          </button>)}
    </div>
    <p className="pl-glance-legend"><span><i className="is-done" />Did something</span><span><i className="is-mood" />Checked in</span><span><i className="is-rest" />Rest</span></p>
    {story && <div className="pl-glance-story" role="status">
      <strong>{story.tone ? `${story.tone.face} ` : ""}{story.label}</strong>
      <p>{story.summary}{story.tone ? ` You felt ${story.tone.label.toLowerCase()}.` : ""}</p>
      {story.doneNames.length > 0 && <ul>{story.doneNames.slice(0, 6).map((name, index) => <li key={index}>✓ {name}</li>)}{story.doneNames.length > 6 && <li>+ {story.doneNames.length - 6} more</li>}</ul>}
    </div>}
  </section>;
}

function RoutineCard({ card }) {
  return <article className="pl-glance-routine" style={{ "--pl-glance-hue": card.hue }}>
    <header>
      <span className="pl-glance-routine-icon" aria-hidden="true">{card.icon}</span>
      <div><h4>{card.name}</h4><p>{card.thisMonth} {plural(card.thisMonth, "time")} this month{card.earned ? ` · ${card.earned.badge} earned` : ""}</p></div>
    </header>
    <ol className="pl-glance-routine-week" aria-label={`Last 7 days: done on ${card.weekCount} ${plural(card.weekCount, "day")}`}>
      {card.week.map((day) => <li key={day.date} className={`${day.done ? "is-done" : ""}${day.isToday ? " is-today" : ""}`}>
        <span aria-hidden="true">{day.letter.slice(0, 1)}</span>
        <b role="img" aria-label={`${spokenDate(day.date)}${day.done ? ", done" : ""}`}>{day.done ? "✓" : day.day}</b>
      </li>)}
    </ol>
    {card.next ? <div className="pl-glance-badge-progress">
      <div className="pl-glance-bar" role="progressbar" aria-valuemin={0} aria-valuemax={card.next.count} aria-valuenow={card.total} aria-label={`Progress to ${card.next.label}`}><i style={{ width: `${card.nextPct}%` }} /></div>
      <small>{card.next.badge} {card.next.count - card.total} more for “{card.next.label}”</small>
    </div> : <small className="pl-glance-badge-done">👑 Every badge for this one. Lovely.</small>}
  </article>;
}

function CareSquares({ lookups }) {
  const { columns } = careSquares(lookups, 18);
  if (!columns.length) return null;
  const pastDays = columns.flat().filter((cell) => !cell.future);
  const caredDays = pastDays.filter((cell) => cell.count > 0).length;
  return <section className="pl-glance-card pl-glance-squares" aria-label="Your care, last few months">
    <h3>Your care, last few months</h3>
    <div className="pl-glance-squares-grid" role="img" aria-label={`Cared for yourself on ${caredDays} of the last ${pastDays.length} ${plural(pastDays.length, "day")}. Darker squares had more care.`}>
      {columns.map((column, index) => <div key={index}>{column.map((cell) => <i key={cell.date} className={`lv-${cell.level}${cell.future ? " is-ahead" : ""}${cell.rest ? " is-rest" : ""}`} />)}</div>)}
    </div>
    <p className="pl-glance-legend pl-glance-scale"><span>Less</span>{[0, 1, 2, 3, 4].map((level) => <i key={level} className={`lv-${level}`} />)}<span>More</span></p>
  </section>;
}

export function ProgressGlance({ today = "", history = [], checkIns = [], restDates = [], tasks = [], rewards = [], joinedAt = "", onAddRoutine, part = "all" }) {
  const [showAll, setShowAll] = React.useState(false);
  const lookups = React.useMemo(() => buildHistory({ history, checkIns, restDates, today }), [history, checkIns, restDates, today]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today || ""))) return null;
  // Keep recency order (week, month, year) and hide empty rings.
  const rings = part !== "history" ? glanceRings(lookups, localDate(joinedAt)).filter((ring) => ring.count > 0) : [];
  const totalRoutines = part === "history" ? 0 : new Set((tasks || []).filter((task) => task?.task_key && !task.archived_at && !task.is_bonus).map((task) => task.task_key)).size;
  const cards = part === "history" ? [] : routineCards(lookups, tasks, rewards, showAll ? totalRoutines : 2);
  return <div className={"pl-glance pl-glance-part-"+part} aria-label={part==="history"?"Calendar and care":"At a glance"}>
    {part !== "history" && <>
      <section className="pl-glance-card pl-glance-rings" aria-label="Days of care" style={{ gridTemplateColumns: `repeat(${Math.max(1, rings.length)},minmax(0,1fr))` }}>
        {rings.length ? rings.map((ring) => <Ring key={ring.id} ring={ring} />)
          : <p className="pl-glance-rings-empty" style={{ gridColumn: "1 / -1", margin: 0, fontWeight: 800 }}>Your first day of care will show up here.</p>}
        <p className="pl-glance-legend" style={{ gridColumn: "1 / -1", justifyContent: "center", margin: "2px 0 0" }}>A finished task or a mood check-in counts as a day of care.</p>
      </section>
      <section className="pl-glance-routines" aria-label="Your routines">
        <header className="pl-glance-section-head"><h3>Your routines</h3>{totalRoutines > 2 && <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${totalRoutines}`}</button>}</header>
        {cards.length ? <div className="pl-glance-routine-list">{cards.map((card) => <RoutineCard key={card.key} card={card} />)}</div>
          : <div className="pl-glance-card pl-glance-empty"><p>Add a little routine and it will show up here with its own color and badges.</p>{onAddRoutine && <button type="button" onClick={onAddRoutine}>Add a routine</button>}</div>}
      </section>
    </>}
    {part !== "top" && <details className="pl-glance-more">
      <summary>Month calendar & care history</summary>
      <MonthCalendar lookups={lookups} tasks={tasks} today={today} />
      <CareSquares lookups={lookups} />
    </details>}
  </div>;
}
