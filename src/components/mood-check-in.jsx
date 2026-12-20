import { moodLabel, visibleMoodChoices } from "../mood-catalog.mjs";

// All entry points lead here. aria-pressed reflects the last confirmed save,
// never the button last tapped or a save that's still in flight.
export function MoodCheckIn({ mood, onSelect, busy, error, loaded, loadFailed, onRetry }) {
  const [expanded, setExpanded] = React.useState(false);
  return <section aria-label="How are you feeling today?" className="pl-checkin-moods">
    <div style={{ marginTop: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <strong style={{fontSize:13,color:"var(--pl-theme-ink,#5B4B6B)"}}>How do you feel?</strong>
      <button type="button" onClick={() => setExpanded(value=>!value)} aria-expanded={expanded} style={{minHeight:44,padding:"4px 10px",borderRadius:999,border:"1px solid var(--pl-theme-line,#D9B8E8)",background:"var(--pl-theme-surface,#fff)",color:"var(--pl-theme-ink,#5B4B6B)",fontWeight:800}}>
        {expanded ? "Fewer feelings" : "More feelings"}
      </button>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6,marginTop:7}}>
      {visibleMoodChoices(expanded, mood).map(([value, face, label, tone]) => {
        const selected = mood === value;
        return <button key={value} type="button" onClick={()=>onSelect(value)} aria-pressed={selected} aria-disabled={busy || undefined} disabled={!loaded}
          style={{minHeight:57,padding:"7px 4px",borderRadius:14,border:selected?"2px solid var(--pl-theme-accent,#75428C)":"1px solid var(--pl-theme-line,#E3C9EC)",background:selected?"var(--pl-theme-surface-2,#F7ECFB)":"var(--pl-theme-surface,#fff)",color:"var(--pl-theme-ink,#5B4B6B)",textAlign:"center",fontWeight:800,boxShadow:selected?`inset 0 -3px 0 ${tone}`:undefined}}>
          <span aria-hidden="true" style={{display:"block",fontSize:23,lineHeight:1.15}}>{face}</span>
          <span style={{fontSize:11,overflowWrap:"anywhere"}}>{label}</span>
        </button>;
      })}
    </div>
    <p role={error || loadFailed?"alert":"status"} style={{fontSize:12,color:"var(--pl-theme-ink,#5B4B6B)",minHeight:"1.2em",margin:"7px 0 0"}}>
      {error || (loadFailed ? "Couldn’t load your saved check-in." : busy ? "Saving your mood…" : !loaded ? "Loading today’s check-in…" : moodLabel(mood) ? "Saved mood: "+moodLabel(mood) : "Optional. This records today’s mood.")}
    </p>
    {loadFailed && <button type="button" className="pl-home-extra-link" onClick={onRetry}>Retry loading check-in</button>}
  </section>;
}
