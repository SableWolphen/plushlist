// An optional draft. The welcome form saves selected changes with its existing
// account-scoped preference write. Opening or closing this sheet writes nothing.
export function WelcomeSensory({preferences,changes,onChange}) {
  if (!preferences || !onChange) return null;
  const value = {...preferences,...changes};
  return <details className="pl-welcome-options pl-welcome-sensory">
    <summary>Sensory settings (optional)</summary>
    <style>{`
      .pl-welcome-sensory label.pl-welcome-sensory-toggle{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px}
      .pl-welcome-sensory label.pl-welcome-sensory-toggle input{width:22px;height:22px;min-height:0;flex:none;accent-color:var(--pl-theme-accent)}
      .pl-welcome-sensory-time{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      .pl-welcome-sensory-time input{min-width:0;max-width:100%;width:100%}
      @media (max-width:360px){.pl-welcome-sensory-time{grid-template-columns:minmax(0,1fr)}}
    `}</style>
    <label className="pl-welcome-sensory-toggle">Reduce animation
      <input type="checkbox" checked={!!value.reduced_motion} onChange={event=>onChange("reduced_motion",event.target.checked)}/>
    </label>
    <label className="pl-welcome-sensory-toggle">Higher contrast
      <input type="checkbox" checked={!!value.high_contrast} onChange={event=>onChange("high_contrast",event.target.checked)}/>
    </label>
    <p>Quiet hours silence reminders that are already enabled. This does not turn reminders on.</p>
    <div className="pl-welcome-sensory-time">
      <label>Quiet hours start
        <input type="time" value={value.quiet_start || ""} onChange={event=>onChange("quiet_start",event.target.value)}/>
      </label>
      <label>Quiet hours end
        <input type="time" value={value.quiet_end || ""} onChange={event=>onChange("quiet_end",event.target.value)}/>
      </label>
    </div>
    <small>Changes save when you begin. You can change these later in Settings.</small>
  </details>;
}
