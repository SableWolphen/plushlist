// Saved journals and intentions remain reachable independently of date planning.
export function CalendarHistory({ reflectionHistory, journalHistoryExpanded, setJournalHistoryExpanded, setReflectionViewerDate, weeklyIntentionHistory, weeklyIntentionHistoryExpanded, setWeeklyIntentionHistoryExpanded }) {
  const { offsetDate, dayIdForDate, reflectionPromptForDay } = window.PlushLifeSchedule;
  return <details className="pl-calendar-history">
    <summary>Saved journals &amp; intentions</summary>
        <details style={{ marginBottom: 10, padding: 14, borderRadius: 16, background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
          <summary style={{ cursor: "pointer", color: "var(--pl-theme-muted,#8E4EAA)", fontSize:12, letterSpacing: "0.14em", fontWeight: 900 }}>📖 PLUSHJOURNAL HISTORY <span style={{ float: "right", color: "var(--pl-theme-muted,#A65DC1)" }}>{reflectionHistory.length} entries</span></summary>
          <div style={{ marginTop: 7, fontSize:12, color: "var(--pl-theme-muted,#8C6B9E)" }}>Your private dated reflections, newest first.</div>
          {reflectionHistory.length ? (
            <div style={{ display: "grid", gap: 7, marginTop: 10 }}>
              {reflectionHistory.slice(0, journalHistoryExpanded ? reflectionHistory.length : 5).map((entry) => (
                <button key={entry.note_date} type="button" onClick={() => setReflectionViewerDate(entry.note_date)} style={{ width: "100%", padding: "10px 11px", borderRadius: 11, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface,#FFF9FD)", color: "var(--pl-theme-ink,#5B4B6B)", cursor: "pointer", textAlign: "left" }}>
                  <span style={{ display: "block", fontSize:12, fontWeight: 900, color: "var(--pl-theme-muted,#A65DC1)" }}>{new Date(`${entry.note_date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</span>
                  <span style={{ display: "block", marginTop: 3, fontSize:12, fontStyle: "italic", color: "var(--pl-theme-muted,#806B8D)" }}>{entry.prompt || reflectionPromptForDay(dayIdForDate(entry.note_date), entry.note_date, "What would you like to reflect on?")}</span>
                  <span style={{ display: "block", marginTop: 4, fontSize: 12.5, lineHeight: 1.4 }}>{entry.body.length > 120 ? `${entry.body.slice(0, 120).trim()}…` : entry.body}</span>
                </button>
              ))}
              {reflectionHistory.length > 5 && <button type="button" onClick={() => setJournalHistoryExpanded((expanded) => !expanded)} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-muted,#8E4EAA)", fontWeight: 900, cursor: "pointer" }}>{journalHistoryExpanded ? "Show fewer entries" : `Show all ${reflectionHistory.length} entries`}</button>}
            </div>
          ) : <div style={{ marginTop: 10, padding: "10px 11px", borderRadius: 11, background: "var(--pl-theme-surface,#FBF7FD)", color: "var(--pl-theme-muted,#927C9E)", fontSize: 12 }}>Your first saved PlushJournal entry will appear here.</div>}
        </details>
        <details style={{ marginBottom: 18, padding: 14, borderRadius: 16, background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
          <summary style={{ cursor: "pointer", color: "var(--pl-theme-muted,#8E4EAA)", fontSize:12, letterSpacing: "0.14em", fontWeight: 900 }}>📮 PLUSHWEEK HISTORY <span style={{ float: "right", color: "var(--pl-theme-muted,#A65DC1)" }}>{weeklyIntentionHistory.length} {weeklyIntentionHistory.length === 1 ? "week" : "weeks"}</span></summary>
          <div style={{ marginTop: 7, fontSize:12, color: "var(--pl-theme-muted,#8C6B9E)" }}>Your saved weekly intentions, newest first.</div>
          {weeklyIntentionHistory.length ? <div style={{ display: "grid", gap: 7, marginTop: 10 }}>
            {weeklyIntentionHistory.slice(0, weeklyIntentionHistoryExpanded ? weeklyIntentionHistory.length : 5).map((entry) => {
              const weekEnd = offsetDate(entry.week_start, 6);
              return <div key={entry.week_start} style={{ padding: "10px 11px", borderRadius: 11, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface,#FFF9FD)", color: "var(--pl-theme-ink,#5B4B6B)" }}>
                <div style={{ fontSize:12, fontWeight: 900, color: "var(--pl-theme-muted,#A65DC1)" }}>{new Date(`${entry.week_start}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })} – {new Date(`${weekEnd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</div>
                <div style={{ marginTop: 3, fontSize:12, fontStyle: "italic", color: "var(--pl-theme-muted,#806B8D)" }}>What do I want to carry with me this week?</div>
                <div style={{ marginTop: 4, fontSize: 12.5, lineHeight: 1.4, whiteSpace: "pre-wrap" }}>{entry.body}</div>
              </div>;
            })}
            {weeklyIntentionHistory.length > 5 && <button type="button" onClick={() => setWeeklyIntentionHistoryExpanded((expanded) => !expanded)} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-muted,#8E4EAA)", fontWeight: 900, cursor: "pointer" }}>{weeklyIntentionHistoryExpanded ? "Show fewer weeks" : `Show all ${weeklyIntentionHistory.length} weeks`}</button>}
          </div> : <div style={{ marginTop: 10, padding: "10px 11px", borderRadius: 11, background: "var(--pl-theme-surface,#FBF7FD)", color: "var(--pl-theme-muted,#927C9E)", fontSize: 12 }}>Your first saved PlushWeek intention will appear here.</div>}
        </details>
  </details>;
}
