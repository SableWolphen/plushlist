export function HabitHealth({ weeklyOverallPct = 0, weeklyEssentialPct = 0, caringDays = 0, weekOverWeekDelta = null, preferences = {}, goToDashboard, openTaskManager }) {
  const [open, setOpen] = React.useState(false);
  const trendLabel = weekOverWeekDelta === null ? "New week" : weekOverWeekDelta > 0 ? `+${weekOverWeekDelta}%` : weekOverWeekDelta < 0 ? `${weekOverWeekDelta}%` : "Steady";
  const rhythm = caringDays >= 5 ? "Strong rhythm" : caringDays >= 3 ? "Building rhythm" : caringDays >= 1 ? "Getting started" : "Start when you’re ready";
  const nextMove = weeklyEssentialPct >= 80
    ? "Protect what is already working. You do not need to add another habit just because this week went well."
    : weeklyEssentialPct >= 50
      ? "Keep the habits that matter most and make one harder habit a little easier to start."
      : caringDays > 0
        ? "If the plan feels like a lot, try a Tiny version or keep just what matters today."
        : "Pick one tiny habit for today. A useful first repeat matters more than a perfect plan.";

  return (
    <section style={{ marginBottom: 12, borderRadius: 17, border: "1px solid var(--pl-theme-line)", background: "var(--pl-theme-surface)", overflow: "hidden", boxShadow: "0 6px 20px rgba(49,140,121,.07)" }}>
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} style={{ width: "100%", display: "grid", gridTemplateColumns: "1fr auto", gap: 10, alignItems: "center", padding: "13px 14px", border: 0, background: "transparent", textAlign: "left", cursor: "pointer" }}>
        <span>
          <span style={{ display: "block", fontSize: 10.5, letterSpacing: ".13em", fontWeight: 900, color: "var(--pl-theme-ink)" }}>📊 THIS WEEK</span>
          <span style={{ display: "block", marginTop: 3, fontSize: 14.5, fontWeight: 900, color: "var(--pl-theme-ink)" }}>{rhythm}</span>
          <span style={{ display: "block", marginTop: 2, fontSize: 11.5, lineHeight: 1.4, color: "var(--pl-theme-muted)" }}>Consistency without punishing broken streaks.</span>
        </span>
        <span aria-hidden="true" style={{ fontSize: 20, color: "#6FAE9D" }}>{open ? "▾" : "›"}</span>
      </button>

      {open && <div style={{ padding: "0 14px 14px" }}>
        <p style={{margin:"0 0 8px",fontSize:12}}>Full week detail: {weeklyOverallPct}% of all scheduled steps completed.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 7 }}>
          <div style={{ padding: "9px 7px", borderRadius: 11, background: "var(--pl-theme-surface-2)", textAlign: "center" }}><div style={{ fontSize: 17, fontWeight: 900, color: "var(--pl-theme-ink)" }}>{caringDays}</div><div style={{ marginTop: 2, fontSize: 9.5, color: "var(--pl-theme-muted)" }}>CARING DAYS</div></div>
          <div style={{ padding: "9px 7px", borderRadius: 11, background: "var(--pl-theme-surface-2)", textAlign: "center" }}><div style={{ fontSize: 17, fontWeight: 900, color: "var(--pl-theme-ink)" }}>{weeklyEssentialPct}%</div><div style={{ marginTop: 2, fontSize: 9.5, color: "var(--pl-theme-muted)" }}>ESSENTIALS</div></div>
          <div style={{ padding: "9px 7px", borderRadius: 11, background: "var(--pl-theme-surface-2)", textAlign: "center" }}><div style={{ fontSize: 17, fontWeight: 900, color: weekOverWeekDelta != null && weekOverWeekDelta < 0 ? "var(--pl-theme-ink)" : "var(--pl-theme-ink)" }}>{trendLabel}</div><div style={{ marginTop: 2, fontSize: 9.5, color: "var(--pl-theme-muted)" }}>VS LAST WEEK</div></div>
        </div>
        <div style={{ marginTop: 9, padding: "10px 11px", borderRadius: 11, background: "var(--pl-theme-surface-2)", color: "var(--pl-theme-ink)", fontSize: 11.5, lineHeight: 1.5 }}><strong>Best next move:</strong> {nextMove}</div>
        {preferences.gentle_streaks && <div style={{ marginTop: 7, fontSize: 10.5, lineHeight: 1.45, color: "var(--pl-theme-muted)" }}>Gentle consistency is on: missed days stay visible as information, not failure.</div>}
        <div style={{ display: "flex", gap: 7, marginTop: 9, flexWrap: "wrap" }}>
          <button type="button" onClick={() => goToDashboard?.("today")} style={{ padding: "7px 10px", borderRadius: 9, border: 0, background: "var(--pl-theme-surface-2)", color: "var(--pl-theme-ink)", fontWeight: 900, cursor: "pointer" }}>Do one thing now</button>
          <button type="button" onClick={() => openTaskManager?.()} style={{ padding: "7px 10px", borderRadius: 9, border: "1px solid #A9D8CB", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink)", fontWeight: 900, cursor: "pointer" }}>Adjust my habits</button>
        </div>
      </div>}
    </section>
  );
}
