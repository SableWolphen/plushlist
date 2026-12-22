// Small, externally-toggled ToolPanel modals — module split phase 7
// (see docs/module-split-plan.md). Each takes the boolean that used to
// gate its inline `{xOpen && (...)}` render, plus onClose, plus whatever
// other state/handlers its body reads — same explicit-prop pattern as
// MamasCorner's `supabase` prop in phase 6, just applied inside
// GlowUpTracker's own render tree instead of at its top level.
import { ToolPanel } from "./shared.jsx";

export function ProfilePanel({ open, onClose, pendingSupportInvites, hasOwnGuardian, goToDashboard, setSettingsOpen, setSafetyOpen, setHelpOpen, goToFeedback, isAdminUser, setAdminOpen, loadAdminData, nativeBuildInfo }) {
  if (!open) return null;
  return (
          <ToolPanel title="Profile" onClose={onClose}>
          <div style={{ display: "grid", gap: 8 }}>
            <button type="button" onClick={() => { onClose(); goToDashboard("guardian"); }} style={{ display: "flex", alignItems: "center", gap: 10, padding: "13px 14px", minHeight: 56, flexWrap: "wrap", borderRadius: 14, border: "1px solid #4C8FE855", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#4C6E8E)", fontWeight: 800, fontSize: 13.5, cursor: "pointer", textAlign: "left" }}>
              <span aria-hidden="true" style={{ fontSize: 18 }}>💛</span> {pendingSupportInvites.length ? `Guardian invitation${pendingSupportInvites.length === 1 ? "" : "s"}` : (hasOwnGuardian ? "Guardian" : "Add a Guardian")} <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--pl-theme-muted,#9A86A7)" }}>{pendingSupportInvites.length ? `${pendingSupportInvites.length} waiting ›` : "Trusted support ›"}</span>
            </button>
            <button type="button" onClick={() => { onClose(); setSettingsOpen(true); }} style={{ display: "flex", alignItems: "center", gap: 10, padding: "13px 14px", minHeight: 56, flexWrap: "wrap", borderRadius: 14, border: "1px solid #73B7A855", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#318C79)", fontWeight: 800, fontSize: 13.5, cursor: "pointer", textAlign: "left" }}>
              <span aria-hidden="true" style={{ fontSize: 18 }}>⚙️</span> Settings <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--pl-theme-muted,#9A86A7)" }}>Accessibility, notifications, account ›</span>
            </button>
            <button type="button" onClick={() => { onClose(); setSafetyOpen(true); }} style={{ display: "flex", alignItems: "center", gap: 10, padding: "13px 14px", minHeight: 56, flexWrap: "wrap", borderRadius: 14, border: "1px solid #4C8FE855", background: "var(--pl-theme-surface)", color: "var(--pl-theme-muted,#2D6BB5)", fontWeight: 800, fontSize: 13.5, cursor: "pointer", textAlign: "left" }}>
              <span aria-hidden="true" style={{ fontSize: 18 }}>💙</span> PlushSafety <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--pl-theme-muted,#9A86A7)" }}>Crisis & support resources ›</span>
            </button>
            <button type="button" onClick={() => { onClose(); setHelpOpen(true); }} style={{ display: "flex", alignItems: "center", gap: 10, padding: "13px 14px", minHeight: 56, flexWrap: "wrap", borderRadius: 14, border: "1px solid #D9A64C66", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#A56D14)", fontWeight: 800, fontSize: 13.5, cursor: "pointer", textAlign: "left" }}>
              <span aria-hidden="true" style={{ fontSize: 18 }}>❓</span> Help & FAQ <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--pl-theme-muted,#9A86A7)" }}>How this app works ›</span>
            </button>
            <button type="button" onClick={() => { onClose(); goToFeedback(); }} style={{ display: "flex", alignItems: "center", gap: 10, padding: "13px 14px", minHeight: 56, flexWrap: "wrap", borderRadius: 14, border: "1px solid #4C8FE855", background: "var(--pl-theme-surface)", color: "var(--pl-theme-muted,#4C8FE8)", fontWeight: 800, fontSize: 13.5, cursor: "pointer", textAlign: "left" }}>
              <span aria-hidden="true" style={{ fontSize: 18 }}>💌</span> Send feedback <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--pl-theme-muted,#9A86A7)" }}>Report a bug or suggest something ›</span>
            </button>
            {isAdminUser && (
              <button type="button" onClick={() => { setAdminOpen(true); loadAdminData(); }} style={{ display: "flex", alignItems: "center", gap: 10, padding: "13px 14px", minHeight: 56, flexWrap: "wrap", borderRadius: 14, border: "1px solid #C45D7455", background: "var(--pl-theme-surface)", color: "var(--pl-theme-muted,#C45D74)", fontWeight: 800, fontSize: 13.5, cursor: "pointer", textAlign: "left" }}>
                <span aria-hidden="true" style={{ fontSize: 18 }}>🛠️</span> Admin <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--pl-theme-muted,#9A86A7)" }}>›</span>
              </button>
            )}
            {nativeBuildInfo && (
              <div title={`Commit ${nativeBuildInfo.gitSha}`} style={{ marginTop: 4, textAlign: "center", fontSize: 10.5, color: "var(--pl-theme-muted,#B49FC7)" }}>
                App v{nativeBuildInfo.version} · build {nativeBuildInfo.build} · {String(nativeBuildInfo.gitSha).slice(0, 7)}
              </div>
            )}
          </div>
          </ToolPanel>
  );
}

const safetyActionStyle = {
  border:"1px solid var(--pl-theme-line,#d9bacd)", borderRadius:11, padding:"8px 12px",
  minHeight:44, boxSizing:"border-box", background:"var(--pl-theme-surface,#fff9f2)",
  color:"var(--pl-theme-ink,#4c364b)", font:"inherit", fontWeight:800, display:"inline-flex",
  alignItems:"center", justifyContent:"center", textAlign:"center", cursor:"pointer",
};

function SafetyCall({number}) {
  const [confirm,setConfirm]=React.useState(false);
  const [ready,setReady]=React.useState(false);
  const [message,setMessage]=React.useState("");
  const start=React.useRef(null), cancel=React.useRef(null), returning=React.useRef(false);
  const launching=React.useRef(false);
  const android=window.Capacitor?.getPlatform?.()==="android";
  const confirmationId=React.useId();
  React.useEffect(()=>{
    if(!confirm){
      // Only when focus was left behind by the closed question; never pull it
      // back from a button the person has already moved to.
      if(returning.current&&(!document.activeElement||document.activeElement===document.body))start.current?.focus({preventScroll:true});
      return;
    }
    cancel.current?.focus({preventScroll:true});
    // The second action needs a distinct gesture, not the second half of a
    // rapid double tap on the first button.
    const timer=setTimeout(()=>setReady(true),350);
    return ()=>clearTimeout(timer);
  },[confirm]);
  function closeReview(){
    returning.current=true;
    setReady(false);
    setConfirm(false);
    setMessage("");
  }
  async function dial(event){
    if(!ready || event.detail>1 || launching.current)return;
    launching.current=true;
    setMessage("");
    try{
      const plugin=window.Capacitor?.Plugins?.PlayExtras;
      if(typeof plugin?.openSafetyDialer!=="function")throw new Error("Dialer unavailable");
      await plugin.openSafetyDialer({number});
      closeReview();
    }catch{
      setMessage("Couldn’t open the phone app. You can dial "+number+" directly in your phone app.");
    }finally{
      launching.current=false;
    }
  }
  if(!confirm)return <button ref={start} type="button" onClick={()=>setConfirm(true)}
    style={{...safetyActionStyle,marginTop:6}}>Call {number}</button>;
  return <div role="group" aria-labelledby={confirmationId} style={{display:"grid",gap:7,marginTop:8}}>
    <strong id={confirmationId} style={{display:"block"}}>Open the phone app for {number}?</strong>
    <span style={{lineHeight:1.45}}>This won’t place a call. You’ll need to press Call in your phone app.</span>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
      <button ref={cancel} type="button" style={safetyActionStyle} onClick={closeReview}>Cancel</button>
      {android?<button type="button" style={safetyActionStyle} disabled={!ready} onClick={dial}>Open phone app</button>:
        ready?<a href={"tel:"+number} style={safetyActionStyle} onClick={event=>{if(event.detail>1)event.preventDefault();else setTimeout(closeReview,0)}}>Open phone app</a>:
          <button type="button" style={safetyActionStyle} disabled>Open phone app</button>}
    </div>
    {!!message&&<span role="status">{message}</span>}
  </div>;
}

export function SafetyPanel({ open, onClose }) {
  if (!open) return null;
  return (
          <ToolPanel title="💙 PlushSafety" onClose={onClose}>
          <div style={{ marginBottom: 18, padding: 16, borderRadius: 18, background: "var(--pl-theme-surface,#F7FBFF)", border: "1px solid var(--pl-theme-line,#E9DDF6)", boxShadow: "0 8px 22px rgba(76,143,232,.08)" }}>
            <div style={{ fontSize: 12.5, lineHeight: 1.55, color: "var(--pl-theme-ink,#3C5C82)" }}>
              PlushLife is a gentle self-care tool. It is <strong style={{ display: "inline" }}>not</strong> emergency care, crisis support, or a substitute for professional medical or mental health treatment.
            </div>
          </div>

          <div style={{ marginBottom: 18, padding: 16, borderRadius: 18, background: "var(--pl-theme-surface,#FFF5F6)", border: "1px solid var(--pl-theme-line,#E9DDF6)", boxShadow: "0 8px 22px rgba(196,93,116,.08)" }}>
            <div style={{ fontSize: 12, fontWeight: 900, color: "var(--pl-theme-muted,#C45D74)" }}>IF YOU OR SOMEONE ELSE IS IN IMMEDIATE DANGER</div>
            <div style={{ marginTop: 6, fontSize: 13, fontWeight: 800, color: "var(--pl-theme-ink,#6B3040)" }}>Call your local emergency number right away. In the US, call 911.</div>
            <SafetyCall number="911"/>
          </div>

          <div style={{ marginBottom: 18, padding: 16, borderRadius: 18, background: "rgba(255,255,255,0.82)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
            <div style={{ fontSize: 12, fontWeight: 900, color: "var(--pl-theme-muted,#4C8FE8)" }}>UNITED STATES</div>
            <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
              <div style={{ padding: "10px 12px", borderRadius: 12, background: "var(--pl-theme-surface,#F7FBFF)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <div style={{ fontWeight: 900, color: "var(--pl-theme-muted,#2D6BB5)", fontSize: 13 }}>988 Suicide & Crisis Lifeline</div>
                <div style={{ marginTop: 3, fontSize: 12, color: "var(--pl-theme-muted,#5F718B)" }}><a href="sms:988" aria-label="Text 988" style={{ color: "var(--pl-theme-ink,#2D6BB5)", fontWeight: 800, textDecoration: "underline" }}>Text 988</a> for confidential support at no charge, 24/7.</div>
                <SafetyCall number="988"/>
              </div>
              <div style={{ padding: "10px 12px", borderRadius: 12, background: "var(--pl-theme-surface,#F7FBFF)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <div style={{ fontWeight: 900, color: "var(--pl-theme-muted,#2D6BB5)", fontSize: 13 }}>Crisis Text Line</div>
                <div style={{ marginTop: 3, fontSize: 12, color: "var(--pl-theme-muted,#5F718B)" }}><a href="sms:741741?&body=HOME" style={{ color: "var(--pl-theme-ink,#2D6BB5)", fontWeight: 800, textDecoration: "underline" }}>Text HOME to 741741</a> — confidential support at no charge, 24/7.</div>
              </div>
            </div>
          </div>

          <div style={{ marginBottom: 18, padding: 16, borderRadius: 18, background: "rgba(255,255,255,0.82)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
            <div style={{ fontSize: 12, fontWeight: 900, color: "var(--pl-theme-muted,#4C8FE8)" }}>OUTSIDE THE UNITED STATES</div>
            <div style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.5, color: "var(--pl-theme-muted,#5F718B)" }}>
              <a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer" style={{ color: "var(--pl-theme-ink,#2D6BB5)", fontWeight: 800, textDecoration: "underline" }}>findahelpline.com</a> lists confidential crisis lines by country, including no-cost options.
            </div>
          </div>

          <div style={{ padding: 16, borderRadius: 18, background: "rgba(255,255,255,0.82)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
            <div style={{ fontSize: 12.5, lineHeight: 1.55, color: "var(--pl-theme-muted,#5F718B)" }}>
              Urgent help never requires a subscription. If PlushLife has said anything that worried you about how you're doing, it's never a diagnosis — please reach out to a real person or professional.
            </div>
          </div>
          </ToolPanel>
  );
}

export function HelpPanel({ open, onClose, babyMode, goToFeedback }) {
  if (!open) return null;
  return (
          <ToolPanel title="Help" onClose={onClose}>
          <div style={{ marginBottom: 18, padding: 16, borderRadius: 18, background: "var(--pl-theme-surface-2,#FFFDF4)", border: "1px solid var(--pl-theme-line,#E9DDF6)", boxShadow: "0 8px 22px rgba(166,109,20,.08)" }}>
            <div style={{ display: "grid", gap: 7, marginTop: 9, fontSize: 12.5, lineHeight: 1.45, color: "var(--pl-theme-ink,#5B4B6B)" }}>
              <div><strong>{babyMode ? "NURSERY" : "TODAY"}:</strong> shows what matters now.</div>
              <div><strong>Tasks:</strong> things to do. <strong>Habits:</strong> things you repeat or build over time. <strong>Schedule:</strong> when things happen.</div>
              <div><strong>Theme names:</strong> Baby Mode can call Tasks “Little Jobs,” and Dino Mode can call them “Dino Missions.” They are still the same Tasks underneath.</div>
              <div><strong>Cozy:</strong> you — the person using PlushLife for yourself. <strong>Plush:</strong> your customizable companion that reacts to progress and earns rewards with you.</div>
              <div><strong>{babyMode ? "PLUSHCALENDAR" : "CALENDAR"}:</strong> lets you preview or change a particular day.</div>
              <div><strong>Required:</strong> counts toward your main score. <strong>Bonus:</strong> is optional and never lowers it.</div>
              <div><strong>Guardian (in Profile):</strong> a partner, parent, friend, caregiver, or other trusted person you choose. You control what they can see and do.</div>
              <div><strong>People I Support:</strong> read-only. You can encourage, but you can't check off or change someone else's tasks, and their private reflections are never shown to you.</div>
              <div><strong>Private reflection:</strong> belongs only to you and stays with the date you wrote it on.</div>
            </div>
          </div>

          <div style={{ marginBottom: 18, padding: 16, borderRadius: 18, background: "var(--pl-theme-surface-2,#FFFDF4)", border: "1px solid var(--pl-theme-line,#E9DDF6)", boxShadow: "0 8px 22px rgba(166,109,20,.08)" }}>
            <div style={{ fontSize: 12, fontWeight: 900, color: "var(--pl-theme-ink,#A56D14)" }}>💛 FREQUENTLY ASKED QUESTIONS</div>
            <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
              {[
                ["What can a Guardian actually see?", "Open Guardian, then People. Tap a name to see what that person can see and do. You can change their permissions, pause sharing or remove them. Private reflections stay private."],
                ["Can a Guardian edit or complete my tasks?", "No. A Guardian can only view what you've allowed, send an encouraging note, or suggest a task for you to approve. They cannot check anything off or change your tasks."],
                ["What happens if I miss a day?", "Nothing is lost. Care days and activity days are lifetime totals, so they never reset. Every badge and outfit you've earned stays yours forever."],
                ["What's the difference between Required and Bonus tasks?", "Required tasks count toward your daily percentage. Bonus tasks are extras — completing them never lowers your score, and skipping them never counts against you."],
                ["What are Full, Soft, Tiny, and Recovery Days?", "They are four ways to size today around your real capacity. Full shows your usual versions, Soft uses gentler versions and hides bonuses, Tiny keeps the smallest essentials, and Recovery helps you restart without a backlog."],
                ["How do mood and energy patterns work?", "Your check-ins stay private and appear in your PlushGrowth calendar. With pattern suggestions on, PlushLife may notice a repeated day-of-week pattern and offer a small routine change. It never diagnoses you, assumes a cause, or changes anything without your approval."],
                ["What is Care for?", "Choose Calm down to breathe, Feel better to name a feeling or write in your journal, or Sleep for wind-down tools and calming sounds."],
                ["Does everyday care require Plus?", "No. Use everyday Care, Sleep, mood tracking, accessibility tools, and Guardian support without a membership. Optional Plus tools are labeled."],
                ["What is PlushFocus?", "Instead of your full checklist, PlushFocus shows just your next task, one at a time — good for when a long list feels like too many decisions."],
                ["Who can see my private reflections?", "Only you, always. They're never shown to a Guardian, never included in any shared summary, and stored separately from anything else."],
                ["Can I get my data, or delete my account?", "Yes to both, anytime — Settings → Privacy & Data has a full export, and Settings → Account has the Delete account button. Deletion is permanent and requires confirmation."],
                ["How do badges and the Mascot Closet work?", "Badges and outfits unlock from all kinds of care — showing up, reflecting, building or reducing a habit, connecting a Guardian. Once unlocked, nothing is ever taken away."],
              ].map(([q, a]) => (
                <details key={q} style={{ padding: "9px 11px", borderRadius: 12, background: "white", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                  <summary style={{ fontSize: 13, fontWeight: 800, color: "var(--pl-theme-ink,#5B4B6B)", cursor: "pointer" }}>{q}</summary>
                  <div style={{ marginTop: 7, fontSize: 12.5, lineHeight: 1.55, color: "var(--pl-theme-ink,#6B5A7D)" }}>{a}</div>
                </details>
              ))}
            </div>
            <div style={{ marginTop: 12, fontSize: 12, color: "var(--pl-theme-muted,#8C6B9E)" }}>Still stuck on something? <button type="button" onClick={() => { onClose(); goToFeedback(); }} style={{ color: "var(--pl-theme-ink,#A56D14)", background: "none", border: 0, textDecoration: "underline", cursor: "pointer", fontWeight: 800, fontSize: 12, padding: 0 }}>Send feedback</button> and I'll help directly.</div>
          </div>
          </ToolPanel>
  );
}

export function CalmPanel({ open, onClose, currentCopingOption, reshuffle, setCareSection, goToDashboard }) {
  if (!open) return null;
  return (
          <ToolPanel title="PlushCalm" onClose={onClose}>
            <div style={{ padding: "15px 16px", borderRadius: 16, background: "rgba(255,255,255,0.28)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
              <div style={{ padding: "12px 14px", borderRadius: 12, background: "#C77DD622", border: "1px solid #C77DD655", marginBottom: 10 }}>
                <div style={{ fontSize: 10, letterSpacing: "0.18em", color: "var(--pl-theme-muted,#C77DD6)", fontWeight: 700, marginBottom: 4 }}>TRY THIS RIGHT NOW</div>
                <div style={{ fontSize: 15, fontWeight: 600, color: "var(--pl-theme-ink,#5B4B6B)" }}>{currentCopingOption}</div>
              </div>
              <button onClick={reshuffle} style={{
                padding: "7px 14px", borderRadius: 10, border: "1px solid #C77DD655",
                background: "rgba(255,255,255,0.4)", color: "var(--pl-theme-muted,#C77DD6)", fontWeight: 700,
                fontSize: 12.5, cursor: "pointer", marginBottom: 12,
              }}>
                🎲 Give me something else
              </button>

              <div style={{ fontSize: 13.5, lineHeight: 1.7, color: "var(--pl-theme-muted,#8C6B9E)" }}>
                And always: reach out and tell someone I'm struggling if I need to.
              </div>

              <div style={{ marginTop: 14, paddingTop: 13, borderTop: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <button type="button" onClick={() => { onClose(); setCareSection("quick"); goToDashboard("care"); }} style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px 13px", borderRadius: 12, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "rgba(255,255,255,0.55)", color: "var(--pl-theme-ink,#6B5A7D)", fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>
                  <span>🧰 Open the Comfort Toolkit</span>
                  <span style={{ color: "var(--pl-theme-muted,#C77DD6)" }}>on the PlushCare tab ›</span>
                </button>
              </div>
              <div style={{ marginTop: 10, fontSize: 13.5, fontStyle: "italic", color: "var(--pl-theme-muted,#C77DD6)" }}>
                "My feelings are real. I don't have to hurt myself to prove they exist."
              </div>
            </div>
          </ToolPanel>
  );
}
