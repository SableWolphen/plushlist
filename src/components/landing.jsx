// The signed-out marketing/landing page — module split phase 6 (see
// docs/module-split-plan.md).
const { useState } = React;

// The interactive demo, extracted as a local helper so it renders immediately
// below the hero instead of several sections down.
function LandingDemo({ colors, headingRef, onStart }) {
  const demoTasks = [
    ["💧", "Drink some water"],
    ["🦷", "Brush my teeth"],
    ["🌤️", "Stretch for five minutes"],
    ["🎒", "Prepare one thing for tomorrow"],
  ];
  const [demoDone, setDemoDone] = useState(() => demoTasks.map(() => false));
  const demoCompleted = demoDone.filter(Boolean).length;
  const demoPercent = Math.round((demoCompleted / demoTasks.length) * 100);
  const demoCelebrating = demoCompleted === demoTasks.length;
  const toggleDemoTask = (index) => setDemoDone((current) => current.map((done, taskIndex) => taskIndex === index ? !done : done));
  const resetDemo = () => {
    setDemoDone(demoTasks.map(() => false));
    headingRef.current?.focus();
  };
  return (
    <section id="landing-demo" className="landing-detail-section" aria-labelledby="landing-demo-title" style={{ padding: "10px 20px 44px", display: "grid", justifyItems: "center" }}>
      <div style={{ textAlign: "center", marginBottom: 14 }}>
        <h2 id="landing-demo-title" ref={headingRef} tabIndex={-1} style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: 24, fontWeight: 800, margin: 0 }}>Try a tiny PlushLife <span aria-hidden="true">💛</span></h2>
        <div style={{ marginTop: 3, color: colors.soft, fontSize: 13.5 }}>Tap the sample tasks. This demo doesn’t save anything.</div>
      </div>
      <div style={{ width: "min(100%, 390px)", background: "#FFFFFFEE", borderRadius: 32, padding: 14, boxSizing: "border-box", boxShadow: "0 22px 55px -22px rgba(90,50,110,.3)", border: `1px solid ${colors.line}` }}>
        <div style={{ position: "relative", overflow: "hidden", background: "var(--pl-theme-surface)", borderRadius: 22, padding: "18px 16px", minHeight: 340 }}>
          <div className="landing-demo-plush" data-awake={demoCompleted > 0}>
            <img src="./assets/plushlife-mascot.svg" width="54" height="54" alt="" />
            <span role="status">{demoCompleted > 0 ? "Plush is cheering you on!" : "Try a step to wake up Plush."}</span>
          </div>
          <div style={{ display: "flex", alignItems: "end", justifyContent: "space-between", gap: 10 }}>
            <div>
              <div style={{ fontSize: 9, letterSpacing: ".18em", color: colors.soft, fontWeight: 800 }}>DEMO DAILY LIST</div>
              <div style={{ fontSize: 18, fontWeight: 900, marginTop: 3 }}>A gentle little day ✨</div>
            </div>
            <div style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: 19, fontWeight: 800, color: colors.orchid }}>{demoPercent}%</div>
          </div>
          <div role="progressbar" aria-label="Demo progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={demoPercent} style={{ height: 10, background: "white", borderRadius: 6, overflow: "hidden", margin: "11px 0 13px", border: `1px solid ${colors.line}` }}>
            <div style={{ height: "100%", width: `${demoPercent}%`, background: `linear-gradient(90deg,${colors.orchid},${colors.mint})`, transition: "width .3s ease" }}/>
          </div>
          {demoTasks.map(([icon, label], index) => {
            const done = demoDone[index];
            return (
              <button key={label} type="button" className="landing-demo-task" aria-pressed={done} onClick={() => toggleDemoTask(index)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 9, background: done ? "#F3FFF9" : "white", border: `1px solid ${done ? "#9EDFCF" : colors.line}`, borderRadius: 12, padding: "10px", marginBottom: 7, fontFamily: "inherit", fontSize: 13, fontWeight: 800, color: done ? colors.soft : colors.plum, textAlign: "left", textDecoration: done ? "line-through" : "none", cursor: "pointer", transition: "transform .15s ease,border-color .15s ease,background .2s ease" }}>
                <span aria-hidden="true" style={{ fontSize: 18 }}>{icon}</span>
                <span aria-hidden="true" style={{ width: 20, height: 20, flex: "0 0 auto", borderRadius: 7, border: `2px solid ${done ? colors.mint : "#D8BBD8"}`, background: done ? colors.mint : "transparent", color: "white", display: "grid", placeItems: "center", fontSize: 12 }}>{done ? "✓" : ""}</span>
                <span>{label}</span>
              </button>
            );
          })}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 10 }}>
            <div style={{ color: colors.soft, fontSize: 11.5, fontWeight: 700 }}>{demoCompleted}/{demoTasks.length} gentle steps complete</div>
            {demoCompleted > 0 && !demoCelebrating && <button type="button" onClick={resetDemo} style={{ padding: "6px 10px", borderRadius: 999, border: `1px solid ${colors.line}`, background: "white", color: colors.soft, fontWeight: 800, cursor: "pointer" }}>Reset</button>}
          </div>
          {demoCelebrating && (
            <div className="landing-demo-finish">
              <strong role="status">You finished the demo!</strong>
              <button type="button" className="landing-demo-next" onClick={onStart}>Make my first routine</button>
              <small>Start with a free account. Demo tasks won’t carry over.</small>
              <div className="landing-demo-links">
                <button type="button" onClick={resetDemo}>Try it again</button>
                <a href="https://play.google.com/store/apps/details?id=com.PlushLife">Get it on Google Play</a>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function LandingPage({ email, setEmail, otpCode, setOtpCode, sendSignInLink, verifySignInCode, signInMessage, setSignInMessage, codeCooldown, password, setPassword, showPasswordField, setShowPasswordField, signInWithPassword }) {
  const colors = { bg: "#FFF8FC", plum: "#4A3A5C", soft: "#8574A0", orchid: "#B95FCE", mint: "#3FC7A6", amber: "#F2A93B", line: "#F0D9EE" };
  const native = Boolean(window.Capacitor?.isNativePlatform?.());
  const [showWelcome, setShowWelcome] = useState(!native);
  const authHeading = React.useRef(null);
  const welcomeHeading = React.useRef(null);
  const demoHeading = React.useRef(null);
  const [create, setCreate] = useState(false);
  const [codeStep, setCodeStep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [codeAddress, setCodeAddress] = useState("");
  const [revealed, setRevealed] = useState(false);
  const emailField = React.useRef(null);
  const codeField = React.useRef(null);
  const passwordField = React.useRef(null);
  const sentBefore = !!codeAddress && codeAddress === email.trim().toLowerCase();
  React.useEffect(() => {
    if (!busy && codeStep) codeField.current?.focus();
  }, [codeStep, busy]);
  const resetStep = (creating, passwordMode = false) => {
    if (busy) return;
    setCreate(creating);
    setShowPasswordField(passwordMode);
    setCodeStep(false);
    setPassword("");
    setRevealed(false);
    setOtpCode("");
    setSignInMessage("");
  };
  const openAccount = (creating) => {
    resetStep(creating);
    setShowWelcome(false);
    requestAnimationFrame(() => authHeading.current?.focus());
  };
  const returnToWelcome = () => {
    resetStep(false);
    setShowWelcome(true);
    requestAnimationFrame(() => welcomeHeading.current?.focus());
  };
  const tryDemo = () => {
    demoHeading.current?.focus({ preventScroll: true });
    demoHeading.current?.scrollIntoView({ block: "start" });
  };
  const submitAuth = async (event, resend = false) => {
    event.preventDefault();
    if (busy || !emailField.current.reportValidity()) return;
    if (!showPasswordField && (!codeStep || resend) && codeCooldown > 0) {
      if (sentBefore) setCodeStep(true);
      return;
    }
    setBusy(true);
    try {
      if (showPasswordField) await signInWithPassword();
      else if (codeStep && !resend) await verifySignInCode();
      else {
        const result = await sendSignInLink(create || native);
        if (result === true || result === "rate-limited") {
          setCodeAddress(email.trim().toLowerCase());
          setOtpCode("");
          setCodeStep(true);
        }
      }
    } catch {
      setSignInMessage("Couldn’t reach PlushLife. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  const editEmail = () => {
    resetStep(create);
    requestAnimationFrame(() => emailField.current?.focus());
  };
  return (
    <div className="plushlife-landing-root" data-auth-focus={!showWelcome} style={{ minHeight: "100vh", background: colors.bg, backgroundImage: "radial-gradient(circle at 6% 8%, #FCE1F3 0%, transparent 38%), radial-gradient(circle at 96% 4%, #D8F3EC 0%, transparent 38%), radial-gradient(circle at 90% 92%, #FDF0D6 0%, transparent 42%)", color: colors.plum, fontFamily: "'Nunito','Segoe UI',sans-serif" }}>
      <link rel="stylesheet" href="./assets/login-redesign.css" />
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;700;800&family=Nunito:wght@400;600;700;800&family=IBM+Plex+Mono:wght@500&display=swap');
        @keyframes plushBob { 0%,100% { transform:translateY(0) rotate(-1.5deg) } 50% { transform:translateY(-10px) rotate(1.5deg) } }
        @keyframes checkPop { 0% { transform:scale(1) } 40% { transform:scale(1.35) rotate(-8deg) } 70% { transform:scale(0.92) rotate(4deg) } 100% { transform:scale(1) rotate(0) } }
        .plush-feature-grid { display:grid;grid-template-columns:repeat(2,1fr);gap:22px }
        .landing-nav-links { display:flex;align-items:center;gap:18px }
        .landing-nav-link { color:#6E5A82;text-decoration:none;font-size:13px;font-weight:800 }
        .landing-nav-link:hover { color:#B95FCE }
        .landing-benefit-strip { display:grid;grid-template-columns:repeat(4,1fr);gap:10px;max-width:900px;margin:18px auto 0;padding:0 20px }
        .landing-benefit-pill { display:flex;align-items:center;justify-content:center;gap:7px;min-height:42px;padding:8px 12px;border:1px solid #F0D9EE;border-radius:999px;background:rgba(255,255,255,.76);color:#6E5A82;font-size:12px;font-weight:900;box-shadow:0 10px 28px -24px rgba(90,50,110,.45) }
        .landing-feature-card { position:relative;overflow:hidden;transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease }
        .landing-feature-card:hover { transform:translateY(-3px);border-color:#DDB3E5 !important;box-shadow:0 20px 38px -22px rgba(90,50,110,.34) !important }
        .landing-feature-tag { display:inline-flex;align-items:center;min-height:27px;padding:3px 10px;border-radius:999px;background:#F9E7F7;color:#9A4EAD;font-size:10.5px;font-weight:900;letter-spacing:.08em;text-transform:uppercase }
        .landing-how-grid { display:grid;grid-template-columns:repeat(3,1fr);gap:16px }
        .landing-difference-grid { display:grid;grid-template-columns:1fr 1fr;gap:1px;overflow:hidden;border:1px solid #EED8ED;border-radius:22px;background:#EED8ED;box-shadow:0 20px 45px -28px rgba(90,50,110,.36) }
        .landing-difference-cell { min-height:86px;padding:18px 20px;background:rgba(255,255,255,.92) }
        .landing-difference-cell.plush { background:linear-gradient(135deg,#FFF7FD,#F1FCF8) }
        .landing-device-stage { overflow:hidden;border:1px solid #EED8ED;border-radius:32px;background:#FBF6FA;box-shadow:0 30px 70px -38px rgba(77,47,94,.42) }
        .landing-device-image { display:block;width:100%;height:auto;aspect-ratio:1.425/1;object-fit:cover }
        .landing-device-stage > div { display:none }
        .landing-demo-plush {display:flex;align-items:center;gap:8px;min-height:58px;margin-bottom:10px;padding:4px 8px;border:1px dashed #DFC5DE;border-radius:14px;background:#FFF8EF;color:#543D59;font-size:13px;font-weight:800}
        .landing-demo-plush img {display:block;flex:none;opacity:.74}
        .landing-demo-plush[data-awake="true"] {background:#FFF0CE;border-color:#DBA85E}
        .landing-demo-plush[data-awake="true"] img {opacity:1;animation:checkPop .44s ease-out}
        .landing-demo-finish {display:grid;justify-items:center;gap:6px;padding:12px;margin-top:10px;text-align:center;border:1px solid #DFC5DE;border-radius:14px;background:#FFF8EF;color:#543D59}
        .landing-demo-finish strong {font-family:'Baloo 2',sans-serif;font-size:22px;line-height:1.2}
        .landing-demo-finish small {line-height:1.35}
        .landing-demo-next {width:100%;min-height:44px;padding:8px 12px;border:1px solid #663A72;border-radius:14px;background:#784687;color:white;font:inherit;font-weight:900;cursor:pointer}
        .landing-demo-links {display:flex;flex-wrap:wrap;justify-content:center;gap:0 10px}
        .landing-demo-links > * {display:inline-flex;align-items:center;min-height:44px;padding:4px 3px;background:transparent;border:0;color:#633974;font:inherit;font-size:12px;font-weight:800;text-decoration:underline;cursor:pointer}
        .landing-demo-finish :is(button,a):focus-visible {outline:2px solid #663A72;outline-offset:2px}
        @media(prefers-reduced-motion:reduce){.landing-demo-plush img {animation:none!important}}
        .landing-demo-task { min-height:44px }
        .landing-demo-task:hover { border-color:#D9A6E3 !important; transform:translateY(-1px) }
        .landing-demo-task:focus-visible { outline:3px solid #E7B8F0;outline-offset:2px }
        @media(max-width:800px){.plush-feature-grid,.landing-how-grid{grid-template-columns:1fr}.landing-benefit-strip{grid-template-columns:repeat(2,1fr)}.landing-device-stage{border-radius:24px}}
        .landing-tier-grid { display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:12px;text-align:left }
        .landing-tier-card { padding:12px;border-radius:14px;border:1px solid #EADCEC;background:#FFF }
        .landing-tier-card.gold { border-color:#E0B6EA;background:linear-gradient(145deg,#FFF8FE,#F4FCF9);box-shadow:0 10px 24px -20px rgba(126,69,145,.55) }
        .landing-tier-list { margin:7px 0 0;padding:0;list-style:none;display:grid;gap:4px;color:#6E5A82;font-size:11px;line-height:1.35 }
        @media(max-width:560px){.landing-nav-links{display:none}.landing-benefit-strip{grid-template-columns:1fr 1fr;gap:7px;padding:0 14px}.landing-benefit-pill{border-radius:15px;font-size:11px;padding:7px}.landing-signin-row{flex-direction:column}.landing-signin-row button{width:100%}.landing-difference-cell{min-height:96px;padding:15px 13px}.landing-tier-grid{grid-template-columns:1fr}}
      `}</style>
      <nav className="plushlife-landing-nav" aria-label="PlushLife">
        <div className="pl-login-wordmark"><span aria-hidden="true" className="pl-brand-mark"/>PlushLife</div>
        <div className="landing-nav-links">
          <a className="landing-nav-link" href="#landing-difference">Why it’s different</a>
          <a className="landing-nav-link" href="#landing-features">Features</a>
        </div>
      </nav>
      {showWelcome ? <main className="plushlife-landing-hero pl-welcome-layout pl-toybox-auth pl-landing-start">
        <div className="pl-welcome-copy">
          <div className="pl-auth-stamp" aria-hidden="true">
            <img className="pl-brand-mascot" src="./assets/plushlife-mascot.svg" width="160" height="160" alt="" />
          </div>
          <h1 ref={welcomeHeading} tabIndex={-1}>Small steps. Cozy days.</h1>
          <p>Plan your day, build gentle habits, and dress up your Plush along the way.</p>
        </div>
        <section className="landing-auth-card pl-welcome-auth pl-landing-start-actions" aria-label="Start using PlushLife">
          <button type="button" className="auth-action" onClick={tryDemo}>Try the demo</button>
          <p>No account needed. Nothing is saved.</p>
          <button type="button" className="pl-landing-get-started" onClick={() => openAccount(true)}>Get started</button>
          <div className="pl-landing-returning">Already have an account? <button type="button" className="auth-back" onClick={() => openAccount(false)}>Sign in</button></div>
        </section>
      </main> : <main className="plushlife-landing-hero pl-welcome-layout pl-toybox-auth" data-step={codeStep ? "code" : showPasswordField ? "password" : "email"}>
        <div className="pl-welcome-copy">
          <div className="pl-auth-stamp" aria-hidden="true">
            <img className="pl-brand-mascot" src="./assets/plushlife-mascot.svg" width="160" height="160" alt="" />
            <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="8" width="22" height="16" rx="3"/><path d="m6 10 10 7 10-7"/></svg>
          </div>
          <div className="pl-auth-kicker">PlushLife account</div>
          <h1 id="landing-auth-title" ref={authHeading} tabIndex={-1}>{codeStep ? "Check your email" : showPasswordField ? "Sign in with a password" : create ? "Create your account" : "Welcome back"}</h1>
          <p>{codeStep ? "Enter the 6–8 digit code from your newest PlushLife email." : showPasswordField ? "Use the password for your existing PlushLife account." : create ? "Start free with Google or an email code." : "Sign in to your own cozy corner."}</p>
        </div>
        <section id="welcome-sign-in" className="landing-auth-card pl-welcome-auth" aria-labelledby="landing-auth-title">
          {!codeStep && !showPasswordField && <>
            <div className="pl-auth-mode" role="group" aria-label="Account">
              <button type="button" aria-pressed={!create} disabled={busy} onClick={()=>resetStep(false)}>Sign in</button>
              <button type="button" aria-pressed={create} disabled={busy} onClick={()=>resetStep(true)}>Create account</button>
            </div>
            {native && !create && <p className="pl-auth-hint">New here? Choose Create account to get started.</p>}
            <a className="pl-google-action" href={create ? "./login.html?provider=google&create=1" : "./login.html?provider=google"}>Continue with Google</a>
            {!create && !native && <p className="pl-auth-hint">New to PlushLife? Continuing with Google may create an account.</p>}
            <div className="pl-auth-divider">or use email</div>
          </>}
          <form onSubmit={submitAuth} aria-busy={busy}>
            <label htmlFor="landing-email">Email address</label>
            <input ref={emailField} id="landing-email" type="email" inputMode="email" required autoCapitalize="none" spellCheck={false} autoComplete="email" readOnly={busy || codeStep} value={email} onChange={event=>{setEmail(event.target.value);setSignInMessage("");}} placeholder="you@example.com"/>
            {showPasswordField ? <>
              <label htmlFor="landing-password">Password</label>
              <div className="pl-auth-secret">
                <input ref={passwordField} id="landing-password" type={revealed ? "text" : "password"} required readOnly={busy} autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)} />
                <button type="button" className="auth-back" aria-label={revealed ? "Hide password" : "Show password"} onClick={()=>setRevealed(!revealed)}>{revealed ? "Hide" : "Show"}</button>
              </div>
              <button className="auth-action" type="submit" disabled={busy}>Sign in</button>
            </> : codeStep ? <>
              <label htmlFor="landing-code">Email code (6–8 digits)</label>
              <input ref={codeField} id="landing-code" inputMode="numeric" required autoComplete="one-time-code" placeholder="Enter your code" readOnly={busy} maxLength={8} value={otpCode} onChange={event=>setOtpCode(event.target.value.replace(/\D/g,"").slice(0,8))} />
              <button className="auth-action" type="submit" disabled={busy}>{create ? "Verify and continue" : "Sign in"}</button>
            </> : <button className="auth-action" type="submit" disabled={busy || (codeCooldown > 0 && !sentBefore)}>
              {busy ? "Sending…" : codeCooldown > 0 ? sentBefore ? "Enter your code" : `Send again in ${codeCooldown}s` : "Email me a code"}
            </button>}
          </form>
          <div className="auth-status" role="status" aria-live="polite">{signInMessage}</div>
          {codeStep ? <div className="pl-auth-links">
            <button className="auth-back" type="button" disabled={busy} onClick={editEmail}>Change email</button>
            <button className="auth-back" type="button" disabled={codeCooldown > 0 || busy} onClick={e=>submitAuth(e,true)}>{codeCooldown > 0 ? `Send again in ${codeCooldown}s` : "Send another code"}</button>
          </div> : !create && <button className="auth-back" type="button" disabled={busy} onClick={()=>{
            resetStep(false,!showPasswordField);
            requestAnimationFrame(()=> (!showPasswordField && email ? passwordField : emailField).current?.focus());
          }}>{showPasswordField ? "Use an email code instead" : "Use a password instead"}</button>}
          <div className="pl-auth-privacy">Guardian invite? Use the email your friend entered.</div>
          {!native && <button className="auth-back" type="button" disabled={busy} onClick={returnToWelcome}>Back to PlushLife</button>}
        </section>
      </main>}
      <nav className="pl-auth-legal" aria-label="Account help">
        <a href="./legal.html#privacy">Privacy</a><a href="./legal.html#terms">Terms</a><a href="./support.html">Get help</a>
      </nav>

      <LandingDemo colors={colors} headingRef={demoHeading} onStart={() => openAccount(true)} />

      <div aria-label="PlushLife benefits" className="landing-benefit-strip">
        <div className="landing-benefit-pill"><span aria-hidden="true">🌤️</span> Adapts to your energy</div>
        <div className="landing-benefit-pill"><span aria-hidden="true">🛟</span> Help when overwhelmed</div>
        <div className="landing-benefit-pill"><span aria-hidden="true">🔒</span> Private by design</div>
        <div className="landing-benefit-pill"><span aria-hidden="true">💜</span> No guilt or streak loss</div>
      </div>

      <section id="landing-difference" className="landing-detail-section" style={{ padding: "68px 20px 34px", maxWidth: 920, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ color: colors.orchid, fontSize: 11, fontWeight: 900, letterSpacing: ".13em" }}>WHY PLUSHLIFE FEELS DIFFERENT</div>
          <h2 style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: "clamp(28px,4vw,38px)", margin: "7px 0 9px" }}>Built for real capacity—not perfect streaks.</h2>
          <p style={{ color: colors.soft, fontSize: 15.5, maxWidth: 640, margin: "0 auto", lineHeight: 1.6 }}>Many trackers measure whether you followed the plan. PlushLife also helps you make a plan that still fits when life changes.</p>
        </div>
        <div className="landing-difference-grid" role="table" aria-label="How PlushLife differs from many routine trackers">
          <div className="landing-difference-cell" role="columnheader"><div style={{ color: colors.soft, fontSize: 11, fontWeight: 900, letterSpacing: ".1em" }}>MANY ROUTINE TRACKERS</div><div style={{ marginTop: 6, fontWeight: 900 }}>The plan stays the same every day</div></div>
          <div className="landing-difference-cell plush" role="columnheader"><div style={{ color: colors.orchid, fontSize: 11, fontWeight: 900, letterSpacing: ".1em" }}>PLUSHLIFE</div><div style={{ marginTop: 6, fontWeight: 900 }}>Full, Soft, Tiny, and Recovery Days</div></div>
          {[
            ["A missed day can feel like starting over","Returning counts, and earned progress stays yours"],
            ["Planning and coping tools live in separate places","Schedule, check-ins, Focus, and PlushRescue work together"],
            ["Support can mean sharing too much—or going alone","A Guardian sees only what you choose to share"],
          ].flatMap(([usual,plush], index) => [
            <div className="landing-difference-cell" role="cell" key={`usual-${index}`}><div style={{ color: colors.soft, fontSize: 13.5, lineHeight: 1.5 }}>{usual}</div></div>,
            <div className="landing-difference-cell plush" role="cell" key={`plush-${index}`}><div style={{ color: colors.plum, fontSize: 13.5, fontWeight: 800, lineHeight: 1.5 }}>✓ {plush}</div></div>,
          ])}
        </div>
      </section>

      <section className="landing-detail-section" aria-labelledby="landing-devices-title" style={{ padding: "46px 20px 54px", maxWidth: 920, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ color: colors.orchid, fontSize: 11, fontWeight: 900, letterSpacing: ".13em" }}>PLUSHLIFE THROUGHOUT YOUR DAY</div>
          <h2 id="landing-devices-title" style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: "clamp(28px,4vw,38px)", margin: "7px 0 9px" }}>The full picture on your phone. Gentle help on your wrist.</h2>
          <p style={{ color: colors.soft, fontSize: 15.5, maxWidth: 650, margin: "0 auto", lineHeight: 1.6 }}>Plan and reflect in the PlushLife app, then use the Amazfit companion for quick check-ins, Tiny Steps, Focus, and PlushRescue when reaching for your phone feels like too much.</p>
        </div>
        <div className="landing-device-stage">
          <img className="landing-device-image" src="assets/plushlife-devices.webp" width="1460" height="1024" loading="lazy" decoding="async" alt="PlushLife daily planning screen shown on a plum smartphone beside the quick check-in companion on a lavender smartwatch" />
          <div>
            <div className="landing-phone" aria-label="Example PlushLife phone screen">
              <div className="landing-phone-screen">
                <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: ".14em", color: colors.orchid }}>MY PLUSHLIFE · SUNDAY</div>
                <div style={{ marginTop: 4, fontFamily: "'Baloo 2',sans-serif", fontSize: 20, fontWeight: 900 }}>A gentle little day 💜</div>
                <div style={{ marginTop: 11, padding: "10px 11px", borderRadius: 13, background: "rgba(255,255,255,.88)", border: "1px solid var(--pl-theme-line,#E9DDF6)", fontSize: 11.5, fontWeight: 900 }}>🎯 Check-in · Soft Day</div>
                <div style={{ display: "flex", gap: 7, marginTop: 10 }}>
                  <div style={{ flex: 1, padding: "10px", borderRadius: 13, background: "rgba(255,255,255,.82)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}><div style={{ fontSize: 8.5, fontWeight: 900, color: colors.orchid }}>PLUSHJOURNAL</div><div style={{ marginTop: 5, fontSize: 10.5, lineHeight: 1.35 }}>What would make today feel kinder?</div></div>
                  <div style={{ flex: 1, padding: "10px", borderRadius: 13, background: "rgba(255,255,255,.82)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}><div style={{ fontSize: 8.5, fontWeight: 900, color: colors.mint }}>PROGRESS</div><div style={{ marginTop: 5, fontSize: 19, fontWeight: 900 }}>2 / 4</div><div style={{ fontSize: 8.5, color: colors.soft }}>gentle steps</div></div>
                </div>
                <div style={{ marginTop: 13, fontSize: 9, fontWeight: 900, letterSpacing: ".12em", color: colors.soft }}>TODAY</div>
                {[["✓","Drink water",true],["✓","Morning medicine",true],["","Ten-minute tidy",false],["","Prepare for tomorrow",false]].map(([mark,label,done]) => (
                  <div key={label} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 7, padding: "9px", borderRadius: 11, background: "rgba(255,255,255,.9)", border: "1px solid var(--pl-theme-line,#E9DDF6)", color: done ? colors.soft : colors.plum, fontSize: 10.5, fontWeight: 800, textDecoration: done ? "line-through" : "none" }}><span style={{ width: 17, height: 17, display: "grid", placeItems: "center", borderRadius: 6, background: done ? colors.mint : "transparent", border: `2px solid ${done ? colors.mint : "#D1B8D3"}`, color: "white", fontSize: 9 }}>{mark}</span>{label}</div>
                ))}
                <div style={{ marginTop: 12, padding: "9px", borderRadius: 999, background: "var(--pl-theme-accent)", color: "white", textAlign: "center", fontSize: 10.5, fontWeight: 900 }}>🧸 Open PlushRescue</div>
              </div>
            </div>
            <div style={{ marginTop: 13, textAlign: "center", fontSize: 12, color: colors.soft, fontWeight: 800 }}>Plan · Reflect · See patterns</div>
          </div>
          <div className="landing-watch-wrap">
            <div className="landing-watch-strap upper" />
            <div className="landing-watch" aria-label="Example PlushLife Amazfit watch screen">
              <div className="landing-watch-screen">
                <div style={{ fontSize: 9, fontWeight: 900, letterSpacing: ".12em", color: colors.orchid }}>PLUSHLIFE</div>
                <div style={{ marginTop: 4, fontFamily: "'Baloo 2',sans-serif", fontSize: 17, fontWeight: 900 }}>How are you?</div>
                <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 8 }}><span style={{ padding: "7px 9px", borderRadius: 999, background: "white", fontSize: 15 }}>😌</span><span style={{ padding: "7px 9px", borderRadius: 999, background: colors.orchid, boxShadow: "0 5px 12px rgba(185,95,206,.28)", fontSize: 15 }}>🙂</span><span style={{ padding: "7px 9px", borderRadius: 999, background: "white", fontSize: 15 }}>😣</span></div>
                <div style={{ marginTop: 9, fontSize: 10.5, fontWeight: 900 }}>Okay · Soft</div>
                <div style={{ marginTop: 8, padding: "7px 10px", borderRadius: 999, background: "var(--pl-theme-accent,#4A3A5C)", color: "white", fontSize: 9.5, fontWeight: 900 }}>Tiny Step → water</div>
                <div style={{ marginTop: 6, color: colors.orchid, fontSize: 9, fontWeight: 900 }}>🛟 Rescue</div>
              </div>
            </div>
            <div className="landing-watch-strap lower" />
            <div style={{ marginTop: 12, textAlign: "center", fontSize: 12, color: colors.soft, fontWeight: 800 }}>Check in · Focus · Get support</div>
          </div>
        </div>
        <div style={{ marginTop: 12, textAlign: "center", color: colors.soft, fontSize: 10.5 }}>Illustrative product preview. Watch features and availability may vary by supported device.</div>
      </section>

      <section id="landing-features" className="landing-detail-section" style={{ padding: "20px 28px 80px", maxWidth: 1080, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 44 }}>
          <h2 style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: "clamp(28px,4vw,38px)", margin: "0 0 10px" }}>Everything soft, in one place</h2>
          <p style={{ color: colors.soft, fontSize: 16 }}>Tasks, habits, everyday care, and basic progress are free. Optional PlushLife Plus adds Progress Deep Dive, extra outfits, and room décor.</p>
        </div>
        <div className="plush-feature-grid">
          {[
            ["💛","Guardians","Invite someone you trust","Ask a friend to check in or send encouragement. Choose what each person can see, then pause or remove access anytime."],
            ["🌤️","PlushList + Capacity Modes","A plan that meets you where you are","Choose a Full, Soft, Tiny, or Recovery Day. Smaller versions of habits mean caring for yourself still counts when energy is low."],
            ["🛟","PlushCare + PlushRescue","Support for the moment you’re in","Open quick grounding tools, calming care, sleep support, and guided PlushPaths when everything feels like too much."],
            ["📓","Check-ins + PlushJournal","Understand your days gently","Notice moods, energy, wins, and hard moments in one private place. Look back for useful patterns without judgment or diagnosis."],
            ["📅","Schedule + Progress","Turn intentions into a doable day","Bring routines, habits, self-care, and workouts together. See what is next and celebrate progress without losing it after a missed day."],
            ["🎯","Focus Mode","One calm step at a time","When a full list feels overwhelming, Focus Mode shows just the next step—larger, quieter, and easier to begin."],
          ].map(([icon,tag,title,text]) => (
            <div className="landing-feature-card" key={title} style={{ background: "white", border: `1px solid ${colors.line}`, borderRadius: 24, padding: "27px 26px", boxShadow: "0 12px 30px -18px rgba(90,50,110,.2)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}><span aria-hidden="true" style={{ fontSize: 34 }}>{icon}</span><span className="landing-feature-tag">{tag}</span></div><h3 style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: 20, margin: "14px 0 10px" }}>{title}</h3><p style={{ color: colors.soft, fontSize: 14.5, lineHeight: 1.6, margin: 0 }}>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="landing-how" className="landing-detail-section" style={{ padding: "0 28px 80px", maxWidth: 980, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 30 }}>
          <div style={{ color: colors.orchid, fontSize: 11, fontWeight: 900, letterSpacing: ".13em" }}>HOW PLUSHLIFE HELPS</div>
          <h2 style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: "clamp(27px,4vw,36px)", margin: "7px 0 9px" }}>Less pressure. More useful support.</h2>
          <p style={{ color: colors.soft, fontSize: 15.5, maxWidth: 600, margin: "0 auto", lineHeight: 1.6 }}>You do not have to build a perfect routine before PlushLife can help.</p>
        </div>
        <div className="landing-how-grid">
          {[
            ["1","Check in","Tell PlushLife how you feel and how much capacity you have today."],
            ["2","Choose what fits","Keep the full plan or soften it to the smallest steps that still support you."],
            ["3","Notice what helps","Reflect, celebrate progress, and carry useful patterns into tomorrow."],
          ].map(([number,title,text]) => (
            <div key={number} style={{ background: "rgba(255,255,255,.78)", border: `1px solid ${colors.line}`, borderRadius: 22, padding: "24px 22px", textAlign: "center" }}>
              <div style={{ width: 36, height: 36, display: "grid", placeItems: "center", margin: "0 auto 12px", borderRadius: 999, background: colors.orchid, color: "white", fontFamily: "'Baloo 2',sans-serif", fontWeight: 900 }}>{number}</div>
              <h3 style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: 19, margin: "0 0 7px" }}>{title}</h3>
              <p style={{ color: colors.soft, fontSize: 13.5, lineHeight: 1.55, margin: 0 }}>{text}</p>
            </div>
          ))}
        </div>
        <div style={{ textAlign: "center", marginTop: 26 }}>
          <button onClick={() => openAccount(true)} style={{ background: colors.orchid, color: "white", border: 0, padding: "13px 26px", borderRadius: 999, fontWeight: 900, fontSize: 15, cursor: "pointer", boxShadow: "0 12px 24px -10px rgba(185,95,206,.55)" }}>Start with one small step</button>
          <div style={{ marginTop: 8, color: colors.soft, fontSize: 11.5 }}>Enter your email and we’ll send a one-time code. No password needed.</div>
        </div>
      </section>

      <section className="landing-detail-section" style={{ padding: "0 28px 70px", maxWidth: 900, margin: "0 auto" }}>
        <div style={{ background: "var(--pl-theme-surface)", borderRadius: 28, padding: "36px 30px", textAlign: "center" }}>
          <div style={{ fontSize: 32 }}>🔒</div>
          <h3 style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: 22, margin: "10px 0 8px", color: colors.plum }}>We will never sell your data. Ever.</h3>
          <p style={{ color: colors.soft, fontSize: 15, lineHeight: 1.6, maxWidth: 560, margin: "0 auto" }}>No ads. No data brokers. No "anonymized insights" quietly sold to anyone. Your habits, moods, and reflections are not a product — they're yours, and you can download or delete them anytime.</p>
        </div>
        <div style={{ marginTop: 30, textAlign: "center" }}>
          <h3 style={{ fontFamily: "'Baloo 2',sans-serif", fontSize: 22, margin: "0 0 10px", color: colors.plum }}>Support that fits real relationships</h3>
          <p style={{ color: colors.soft, fontSize: 15, lineHeight: 1.7, maxWidth: 620, margin: "0 auto" }}>
            A parent gently checking in on a teen. An adult child keeping an eye on an aging parent. A partner supporting a partner through a hard season. PlushLife’s Guardian system was built for the relationships that already exist in your life — not a stranger on a leaderboard.
          </p>
        </div>
      </section>
      <footer className="plushlife-landing-footer" style={{ padding: "42px 28px", textAlign: "center", borderTop: `1px solid ${colors.line}`, color: colors.soft, fontSize: 13.5 }}>
          <div style={{ fontFamily: "'Baloo 2',sans-serif", fontWeight: 900, color: colors.plum }}>PlushLife—care that fits today.</div>
        <div style={{ marginTop: 4 }}>Made for days that need structure, and ones that need softness.</div>
        <div style={{ marginTop: 10 }}>© 2026 Sable Johnston · PlushLife™ · All rights reserved.</div>
        <div style={{ marginTop: 6 }}>
          <a href="./legal.html#privacy" style={{ color: colors.orchid }}>Privacy</a>
          <span aria-hidden="true"> · </span>
          <a href="./legal.html#terms" style={{ color: colors.orchid }}>Terms</a>
          <span aria-hidden="true"> · </span>
          <a href="./legal.html#about" style={{ color: colors.orchid }}>About</a>
          <span aria-hidden="true"> · </span>
          <a href="./support.html" style={{ color: colors.orchid }}>Get support</a>
        </div>
      </footer>
    </div>
  );
}
