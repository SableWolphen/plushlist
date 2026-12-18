import { displayScheduleTime, nextPersonalScheduleEntry } from "../personal-schedule-display.mjs";

const control = {
  minWidth:44, minHeight:44, borderRadius:11, background:"var(--pl-theme-surface-2)",
  border:"1px solid var(--pl-theme-line)", color:"var(--pl-theme-ink)", cursor:"pointer",
};

export function NextPersonalSchedule({ entries, date, onOpen }) {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    if (!entries?.length) return;
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      const next = new Date();
      setNow(next);
      timer = setTimeout(refresh, 60_000 - next.getTime() % 60_000 + 50);
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [entries, date]);
  const next = entries?.length ? nextPersonalScheduleEntry(entries, date, now, window.PlushLifeSchedule.trackerPeriod) : null;
  if (!next) return null;
  const time = displayScheduleTime(next.minute);
  return <button type="button" data-pl-personal-schedule-peek
    aria-label={`Next on your schedule: ${time}, ${next.text}. Open Calendar day.`}
    onClick={() => onOpen?.(date)}
    style={{...control,width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",
      textAlign:"left",gap:8,padding:"4px 11px",margin:"0",lineHeight:1.2}}>
    <span style={{minWidth:0,display:"grid",gap:2}}>
      <small style={{fontSize:11,fontWeight:800}}>Next on your schedule</small>
      <span style={{fontSize:13,fontWeight:900,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{time} · {next.text}</span>
    </span><span aria-hidden="true" style={{fontSize:18}}>›</span>
  </button>;
}

export function PersonalScheduleDay({ entries, weekday, onEdit }) {
  return <section aria-label="Schedule" data-pl-calendar-day-schedule style={{
    marginTop:9,padding:"5px 11px 10px",borderRadius:14,background:"var(--pl-theme-surface-2)",
    color:"var(--pl-theme-ink)",border:"1px solid var(--pl-theme-line)",
  }}>
    <div style={{display:"flex",gap:8,alignItems:"center",justifyContent:"space-between"}}>
      <h2 style={{fontSize:16,margin:0}}>Schedule</h2>
      <button type="button" style={{...control,padding:"0 10px",background:"var(--pl-theme-surface)"}}
        aria-label={`Edit schedule for ${weekday}`} onClick={onEdit}>Edit</button>
    </div>
    {!entries.length ? <p style={{margin:0,fontSize:13}}>Nothing on the schedule for this day.</p> : <>
      <small style={{fontSize:11}}>Regular {weekday} plan and any temporary extras</small>
      <ul style={{padding:0,margin:"5px 0 0",listStyle:"none",display:"grid",gap:5}}>
        {entries.map(({key,text,minute,source}) => <li key={key} style={{display:"grid",
          gridTemplateColumns:"72px minmax(0,1fr)",gap:6,fontSize:13}}>
          <strong>{minute !== null ? displayScheduleTime(minute) : "Any time"}</strong>
          <span style={{overflowWrap:"anywhere"}}>{text}{source === "temporary" && <small style={{display:"block",fontSize:11}}>Temporary extra</small>}</span>
        </li>)}
      </ul>
    </>}
  </section>;
}
