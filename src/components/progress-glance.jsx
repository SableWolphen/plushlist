import { buildHistory, monthGrid, glanceRings, routineCards, careSquares, dayStory, shiftMonth, shiftDate, monthLabel, periodCare, MOOD_TONES } from "../progress-glance-model.mjs";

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

function MonthCalendar({ lookups, tasks, today, focusedMonth, onFocusMonth }) {
  const thisMonth = today.slice(0, 7);
  const [ownMonth, setOwnMonth] = React.useState(thisMonth);
  const isOverview = !!onFocusMonth;
  const month = focusedMonth || ownMonth;
  const setMonth = onFocusMonth || setOwnMonth;
  const [picked, setPicked] = React.useState("");
  const grid = monthGrid(lookups, month);
  const chosen = picked || (isOverview && month === thisMonth ? today : "");
  const story = picked ? dayStory(lookups, tasks, picked) : null;
  const canGoForward = month < thisMonth;
  const careCount=periodCare(lookups,month+"-01",shiftDate(shiftMonth(month,1)+"-01",-1)).count;
  const mark=cell=>cell.kind==="ahead"||cell.kind==="before"?"":lookups.tinyDates.has(cell.date)?"tiny":cell.done?"done":cell.kind==="rest"?"rest":cell.checkedIn?"check":"";
  const marks={tiny:"●",done:"✓",rest:"☾",check:"◇"};
  return <section className={"pl-glance-card pl-glance-calendar"+(isOverview?" pl-glance-month-primary":"")} aria-label="Mood and care calendar">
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
            data-felt-mark={isOverview?mark(cell):undefined}
            className={`pl-glance-day is-${cell.kind}${cell.isToday ? " is-today" : ""}${chosen === cell.date ? " is-picked" : ""}`}
            style={cell.mood ? { "--pl-glance-mood": MOOD_TONES[cell.mood].color } : undefined}
            disabled={cell.kind === "ahead" || cell.kind === "before"}
            aria-pressed={chosen === cell.date}
            aria-label={`${cell.date}${cell.mood ? `, felt ${MOOD_TONES[cell.mood].label.toLowerCase()}` : ""}${cell.done ? `, ${cell.done} done` : ""}${isOverview&&mark(cell)==="tiny"?", tiny day":""}${cell.kind === "rest" ? ", rest day" : cell.kind === "empty" ? ", no entry" : cell.kind === "ahead" ? ", future day" : cell.kind === "before" ? ", before you joined" : cell.kind === "check" ? ", check-in saved" : ""}`}
            onClick={() => setPicked(picked === cell.date ? "" : cell.date)}
          >
            {cell.mood && !isOverview ? <span className="pl-glance-face" aria-hidden="true">{MOOD_TONES[cell.mood].face}</span> : <span className="pl-glance-num">{cell.day}</span>}
            {isOverview?mark(cell)&&<span className="pl-felt-day-mark" aria-hidden="true">{marks[mark(cell)]}</span>:cell.mood&&cell.done>0&&<i className="pl-glance-dot" aria-hidden="true" />}
          </button>)}
    </div>
    <p className="pl-glance-legend">{isOverview ? <><span><b aria-hidden="true">✓</b>Done</span><span><b aria-hidden="true">●</b>Tiny day</span><span><b aria-hidden="true">☾</b>Rest</span><span><b aria-hidden="true">◇</b>Check-in</span><span><b aria-hidden="true">○</b>Future</span><span><b aria-hidden="true">▧</b>Before you joined</span></> : <><span><i className="is-done" />Did something</span><span><i className="is-mood" />Checked in</span><span><i className="is-rest" />Rest</span></>}</p>
    {isOverview&&<p className="pl-felt-calendar-note">{careCount?`${careCount} ${plural(careCount,"day")} with a finished step or check-in`:"No steps or check-ins logged this month"}</p>}
    {story && <div className="pl-glance-story" role="status">
      <strong>{story.tone ? `${story.tone.face} ` : ""}{story.label}</strong>
      <p>{story.summary}{story.tone ? ` You felt ${story.tone.label.toLowerCase()}.` : ""}</p>
      {story.doneNames.length > 0 && <ul>{story.doneNames.slice(0, 6).map((name, index) => <li key={index}>✓ {name}</li>)}{story.doneNames.length > 6 && <li>+ {story.doneNames.length - 6} more</li>}</ul>}
    </div>}
  </section>;
}

function RoutineCard({ card, monthName = "" }) {
  return <article className="pl-glance-routine" style={{ "--pl-glance-hue": card.hue }}>
    <header>
      <span className="pl-glance-routine-icon" aria-hidden="true">{card.icon}</span>
      <div><h4>{card.name}</h4><p>{card.thisMonth} {plural(card.thisMonth, "time")} {monthName ? "in "+monthName : "this month"}{card.earned ? ` · ${card.earned.badge} earned` : ""}</p></div>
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
  const pastDays = columns.flat().filter((cell) => !cell.future && !cell.before);
  const caredDays = pastDays.filter((cell) => cell.count > 0).length;
  return <section className="pl-glance-card pl-glance-squares" aria-label="Your care, last few months">
    <h3>Your care, last few months</h3>
    <div className="pl-glance-squares-grid" role="img" aria-label={`Cared for yourself on ${caredDays} of the last ${pastDays.length} ${plural(pastDays.length, "day")}. Darker squares had more care.`}>
      {columns.map((column, index) => <div key={index}>{column.map((cell) => <i key={cell.date} className={`lv-${cell.level}${cell.future ? " is-ahead" : cell.before ? " is-before" : ""}${cell.rest ? " is-rest" : ""}`} />)}</div>)}
    </div>
    <p className="pl-glance-legend pl-glance-scale"><span>Less</span>{[0, 1, 2, 3, 4].map((level) => <i key={level} className={`lv-${level}`} />)}<span>More</span><span><b aria-hidden="true">○</b> Future</span><span><b aria-hidden="true">▧</b> Before you joined</span></p>
  </section>;
}

function CareWeek({ lookups, onOpenReflection }) {
  const today = lookups.today;
  const monday = shiftDate(today, -((new Date(today+"T12:00:00").getDay()+6)%7));
  const [offset, setOffset] = React.useState(0);
  const start=shiftDate(monday, offset*7);
  const end=shiftDate(start,6);
  const count=periodCare(lookups,start,end).count;
  const label=(date)=>new Date(date+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
  return <section className="pl-glance-card pl-glance-period-detail" aria-label="Week at a glance">
    <header className="pl-glance-calendar-head">
      <button type="button" aria-label="Previous week" onClick={()=>setOffset(offset-1)}>‹</button>
      <h3>{label(start)} – {label(end)}</h3>
      <button type="button" aria-label="Next week" disabled={offset===0} onClick={()=>setOffset(offset+1)}>›</button>
    </header>
    <p>{count} {plural(count,"day")} of care</p>
    <ul className="pl-glance-period-week">
      {Array.from({length:7},(_,index)=>{
        const date=shiftDate(start,index);
        const done=periodCare(lookups,date,date).count>0;
        const status=date>today?"Future":lookups.joinedAt&&date<lookups.joinedAt?"Before you joined":done?"Care day":lookups.rest.has(date)?"Rest":"No entry";
        return <li key={date} data-status={status}><time dateTime={date}>{new Date(date+"T12:00:00").toLocaleDateString(undefined,{weekday:"short"})}</time><small>{status}</small></li>;
      })}
    </ul>
    {onOpenReflection && <button className="pl-glance-week-reflect" type="button" onClick={onOpenReflection}>Look back on the week ›</button>}
  </section>;
}

function CareYear({ lookups, onOpenMonth }) {
  const thisMonth=lookups.today.slice(0,7);
  const current=Number(lookups.today.slice(0,4));
  const [year,setYear]=React.useState(current);
  const count=periodCare(lookups,year+"-01-01",year+"-12-31").count;
  return <section className="pl-glance-card pl-glance-period-detail" aria-label="Year at a glance">
    <header className="pl-glance-calendar-head">
      <button type="button" aria-label="Previous year" onClick={()=>setYear(year-1)}>‹</button>
      <h3>{year} · {count} {plural(count,"day")} of care</h3>
      <button type="button" aria-label="Next year" disabled={year>=current} onClick={()=>setYear(year+1)}>›</button>
    </header>
    <p>Tap a month to see its calendar.</p>
    <div className="pl-glance-period-year">{Array.from({length:12},(_,index)=>{
      const month=year+"-"+String(index+1).padStart(2,"0");
      const ahead=month>thisMonth;
      const end=shiftDate(shiftMonth(month,1)+"-01",-1);
      const days=periodCare(lookups,month+"-01",end).count;
      return <button key={month} disabled={ahead} type="button" aria-label={monthLabel(month)} onClick={()=>onOpenMonth(month)}><strong>{monthLabel(month).split(" ")[0]}</strong><small>{ahead?"Future":lookups.joinedAt&&end<lookups.joinedAt?"Before you joined":days?days+" "+plural(days,"care day"):"No entry"}</small></button>;
    })}</div>
  </section>;
}

export function ProgressGlance({ today = "", history = [], checkIns = [], restDates = [], tasks = [], rewards = [], joinedAt = "", onAddRoutine, onOpenReflection, afterCalendar, afterPrimary, showSummary = true, part = "all" }) {
  const [showAll, setShowAll] = React.useState(false);
  const [period, setPeriod] = React.useState("month");
  const [focusMonth, setFocusMonth] = React.useState("");
  const monthButton = React.useRef(null);
  const lookups = React.useMemo(() => buildHistory({ history, checkIns, restDates, today, joinedAt:localDate(joinedAt) }), [history, checkIns, restDates, today, joinedAt]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today || ""))) return null;
  const isOverview = part === "top";
  const visibleMonth = focusMonth && focusMonth <= today.slice(0,7) ? focusMonth : today.slice(0,7);
  const selectedOlderMonth = visibleMonth !== today.slice(0,7);
  const initialRings = part !== "history" ? glanceRings(lookups, localDate(joinedAt)) : [];
  const monthRange = selectedOlderMonth ? periodCare(lookups,visibleMonth+"-01",shiftDate(shiftMonth(visibleMonth,1)+"-01",-1)) : null;
  const baseMonthRing=initialRings.find((ring)=>ring.id==="month");
  const rings=isOverview ? [monthRange ? {...baseMonthRing,...monthRange,label:monthLabel(visibleMonth).split(" ")[0]} : baseMonthRing,...initialRings.filter((ring)=>ring.id!=="month")] : initialRings.filter((ring)=>ring.count>0);
  const totalRoutines = part === "history" ? 0 : new Set((tasks || []).filter((task) => task?.task_key && !task.archived_at && !task.is_bonus).map((task) => task.task_key)).size;
  const cards = part === "history" ? [] : routineCards(lookups, tasks, rewards, showAll ? totalRoutines : 2, isOverview ? visibleMonth : "");
  return <div className={"pl-glance pl-glance-part-"+part} aria-label={part==="history"?"Calendar and care":"At a glance"}>
    {isOverview && <div className="pl-glance-period-switch" role="group" aria-label="Progress period">
      {[["week","Week"],["month","Month"],["year","Year"]].map(([id,label])=><button type="button" key={id} ref={id==="month" ? monthButton : undefined} aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}
    </div>}
    {isOverview&&period==="month"&&<MonthCalendar lookups={lookups} tasks={tasks} today={today} focusedMonth={visibleMonth} onFocusMonth={setFocusMonth}/>}
    {isOverview && period==="week" && <CareWeek lookups={lookups} onOpenReflection={onOpenReflection}/>}
    {isOverview && period==="year" && <CareYear lookups={lookups} onOpenMonth={month=>{setFocusMonth(month);setPeriod("month");monthButton.current?.focus();}}/>}
    {isOverview&&afterCalendar}
    {isOverview&&afterPrimary}
    {showSummary && part !== "history" && (!isOverview || period==="month") && <div className="pl-felt-progress-summary">
      {part!=="routines"&&<section className="pl-glance-card pl-glance-rings" aria-label="Days of care" style={{ gridTemplateColumns: `repeat(${Math.max(1, rings.length)},minmax(0,1fr))` }}>
        {isOverview && <h3 className="pl-glance-month-heading">{monthLabel(visibleMonth)}</h3>}
        {rings.length ? rings.map((ring) => <Ring key={ring.id} ring={ring} />)
          : <p className="pl-glance-rings-empty" style={{ gridColumn: "1 / -1", margin: 0, fontWeight: 800 }}>Your first day of care will show up here.</p>}
        <p className="pl-glance-legend" style={{ gridColumn: "1 / -1", justifyContent: "center", margin: "2px 0 0" }}>A finished step or a saved check-in counts as a day of care.</p>
      </section>}

      <section className="pl-glance-routines" aria-label="Your routines">
        <header className="pl-glance-section-head"><h3>Your routines</h3>{totalRoutines > 2 && <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${totalRoutines}`}</button>}</header>
        {cards.length ? <div className="pl-glance-routine-list">{cards.map((card) => <RoutineCard key={card.key} card={card} monthName={isOverview && selectedOlderMonth ? monthLabel(visibleMonth).split(" ")[0] : ""}/>)}</div>
          : <div className="pl-glance-card pl-glance-empty"><p>Add a little routine and it will show up here with its own color and badges.</p>{onAddRoutine && <button type="button" onClick={onAddRoutine}>Add a routine</button>}</div>}
      </section>
    </div>}
    {part === "history" && <CareSquares lookups={lookups}/>}
    {part === "all" && <details className="pl-glance-more">
      <summary>Month calendar & care history</summary>
      <MonthCalendar lookups={lookups} tasks={tasks} today={today} />
      <CareSquares lookups={lookups} />
    </details>}
  </div>;
}
