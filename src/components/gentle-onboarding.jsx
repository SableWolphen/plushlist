import { WelcomeRoom } from "./room-context.jsx";
const fieldStyle = {width:'100%',boxSizing:'border-box',minHeight:48,padding:'10px 12px',borderRadius:14,border:'1px solid var(--pl-theme-line,#e9ddf6)',background:'var(--pl-theme-surface-2,#f7f1fb)',color:'inherit',font:'inherit'};

// Up to three starter steps, kept as one line each in the existing first-task text.
export const STARTER_STEPS = ["Drink water","Brush my teeth","Make my bed","Take three breaths","Short walk","Stretch for 2 minutes"];
export function starterList(value) {
  return String(value || "").split("\n").map(item => item.trim()).filter(Boolean).slice(0, 3);
}
function StarterPicks({ value, onChange, busy }) {
  const picks = starterList(value);
  const [own, setOwn] = React.useState("");
  const toggle = task => {
    const next = picks.includes(task) ? picks.filter(item => item !== task) : picks.length < 3 ? [...picks, task] : picks;
    onChange?.(next.join("\n"));
  };
  const addOwn = () => {
    const task = own.trim().replace(/\s+/g, " ").slice(0, 140);
    if (!task || picks.includes(task) || picks.length >= 3) return;
    onChange?.([...picks, task].join("\n"));
    setOwn("");
  };
  const options = [...STARTER_STEPS, ...picks.filter(task => !STARTER_STEPS.includes(task))];
  return <div style={{marginTop:14,padding:12,border:"1px solid var(--pl-theme-line)",borderRadius:14,background:"var(--pl-theme-surface-2)"}}>
    <strong style={{fontSize:14}}>🌱 Pick up to three little things for today</strong>
    <p style={{fontSize:12,margin:"5px 0 8px",color:"var(--pl-theme-muted)",lineHeight:1.4}}>Small is perfect. You can change these anytime. <span aria-live="polite">{picks.length} of 3 picked.</span></p>
    <div role="group" aria-label="Choose your first tasks" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6}}>
      {options.map(task=><button type="button" key={task} disabled={busy || (!picks.includes(task) && picks.length >= 3)} aria-pressed={picks.includes(task)} onClick={()=>toggle(task)} style={{minHeight:48,borderRadius:12,padding:"8px 10px",textAlign:"left",border:picks.includes(task)?"2px solid var(--pl-theme-accent)":"1px solid var(--pl-theme-line)",background:picks.includes(task)?"color-mix(in srgb,var(--pl-theme-accent) 12%,var(--pl-theme-surface))":"var(--pl-theme-surface)",color:"var(--pl-theme-ink)",font:"inherit",fontSize:14,fontWeight:picks.includes(task)?800:600,cursor:"pointer"}}>{task}</button>)}
    </div>
    <div style={{display:"flex",gap:6,marginTop:9}}>
      <input value={own} disabled={busy || picks.length >= 3} onChange={event=>setOwn(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();addOwn();}}} maxLength={140} placeholder="Or write your own" aria-label="Write your own first task" style={{...fieldStyle,minHeight:44,flex:1}}/>
      <button type="button" disabled={busy || !own.trim() || picks.length >= 3} onClick={addOwn} style={{minHeight:44,minWidth:64,borderRadius:12,border:"1px solid var(--pl-theme-line)",background:"var(--pl-theme-surface)",color:"var(--pl-theme-ink)",font:"inherit",fontWeight:800,cursor:"pointer"}}>Add</button>
    </div>
  </div>;
}

export function GentleOnboarding({ plushName, onSavePlushName, name, onName, reason, onReason, mode, onMode, onFinish, onClose, busy, message, invitationCount=0, firstTask="Drink water", onFirstTask }) {
  const guardian = mode === 'supporter';
  const [pet,setPet]=React.useState("");
  const [savingPet,setSavingPet]=React.useState(false);
  const [petError,setPetError]=React.useState("");
  const submit=async event=>{
    event.preventDefault();
    if(!name.trim() || busy || savingPet)return;
    if(!guardian && pet.trim() && pet.trim()!==plushName){
      setSavingPet(true);
      let saved=false;
      try {saved=await onSavePlushName?.(pet.trim());}
      catch {saved=false;}
      finally {setSavingPet(false);}
      if(!saved){setPetError("Couldn’t save the plush name. Retry or clear it to continue.");return;}
    }
    onFinish();
  };
  return <div role="dialog" aria-modal="true" aria-labelledby="gentle-welcome-title" style={{position:'fixed',inset:0,zIndex:70,display:'grid',placeItems:'center',padding:18,background:'rgba(45,32,56,.42)',backdropFilter:'blur(5px)'}}>
    <form onSubmit={submit} style={{position:'relative',width:'min(100%,400px)',boxSizing:'border-box',maxHeight:'calc(100dvh - 36px)',overflowY:'auto',padding:22,borderRadius:24,border:'1px solid var(--pl-theme-line,#e9ddf6)',background:'var(--pl-theme-surface,#fff)',color:'var(--pl-theme-ink,#4e3a60)',fontFamily:'Nunito, sans-serif'}}>
      {onClose && <button type="button" aria-label="Close welcome" disabled={busy||savingPet} onClick={onClose} style={{position:'absolute',top:10,right:10,width:44,height:44,borderRadius:999,border:'1px solid var(--pl-theme-line,#e9ddf6)',background:'var(--pl-theme-surface,#fff)',color:'var(--pl-theme-muted,#8d7898)',fontSize:20,fontWeight:900,cursor:busy?'default':'pointer'}}>×</button>}
      <fieldset disabled={savingPet} style={{minWidth:0,border:0,padding:0,margin:0}}>
      <img src="./assets/plushlife-mascot.svg" width="80" height="80" alt="" style={{display:'block',margin:'0 auto 8px'}}/>
      <h2 id="gentle-welcome-title" style={{fontFamily:'Quicksand, sans-serif',fontSize:26,margin:'0 0 6px'}}>Let’s start small.</h2>
      <p style={{fontSize:15,lineHeight:1.5,margin:'0 0 12px',color:'var(--pl-theme-muted,#8d7898)'}}>{guardian ? "A name is all you need." : "Choose a nickname and a small first step. You can explore everything else later."}</p>
      <label style={{display:'grid',gap:6,fontSize:14,fontWeight:800}}>What should we call you?
        <input required autoComplete="nickname" value={name} disabled={busy} onChange={event=>onName(event.target.value)} maxLength={40} placeholder="Your name or nickname" style={fieldStyle}/>
      </label>
      {!guardian && <StarterPicks value={firstTask} onChange={onFirstTask} busy={busy}/>}
      {guardian ? <div style={{fontSize:14,lineHeight:1.5,marginTop:16}}><strong>You’re here as a Guardian.</strong><p>A Guardian is someone a Cozy chooses to support them — a partner, parent, friend, caregiver, or another trusted person. Open invitations sent to your signed-in email. Your Cozy chooses exactly what to share.</p>{invitationCount>0&&<p>{invitationCount} invitation{invitationCount===1?'':'s'} waiting.</p>}</div> : <fieldset style={{border:0,padding:0,margin:'16px 0 0'}}>
        <legend style={{fontSize:14,fontWeight:800}}>What would help today? <span style={{fontWeight:400}}>Optional</span></legend>
        <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}}>{[['focus','Getting started'],['burnout','A gentler day'],['general','Daily routines']].map(([value,label])=><button key={value} type="button" disabled={busy} aria-pressed={reason===value} onClick={()=>onReason(reason===value?null:value)} style={{minHeight:44,padding:'8px 12px',borderRadius:14,border:'1px solid var(--pl-theme-line,#e9ddf6)',background:reason===value?'var(--pl-theme-accent,#775298)':'var(--pl-theme-surface-2,#f7f1fb)',color:reason===value?'var(--pl-theme-on-accent,#fff)':'inherit',font:'inherit',fontSize:14}}>{label}</button>)}</div>
      </fieldset>}
      {guardian && <p>Nothing is shared until the Cozy chooses it.</p>}
      {message&&<p role="status" style={{fontSize:14,lineHeight:1.5}}>{message}</p>}
      {!guardian && <details style={{margin:"8px 0 14px"}}><summary style={{minHeight:44,alignContent:"center",fontWeight:800}}>Personalize your plush</summary>
        {(onSavePlushName || pet) && <label style={{display:"grid",gap:6}}>Plush name (optional)
          <input style={fieldStyle} disabled={busy||savingPet} maxLength={40} value={pet} placeholder={plushName || "Your plush"} onChange={e=>{setPet(e.target.value);setPetError("")}}/>
        </label>}
        <WelcomeRoom/>
      </details>}
      {!guardian && petError && <p role="alert">{petError}</p>}
      <button type="submit" disabled={busy||savingPet||!name.trim()} style={{width:'100%',minHeight:48,padding:12,border:0,borderRadius:16,background:'var(--pl-theme-accent,#775298)',color:'var(--pl-theme-on-accent,#fff)',font:'inherit',fontWeight:800,opacity:(busy||!name.trim())?0.5:1}}>{busy?'Opening your space…':guardian?'Open Guardian invitations':'Let’s begin'}</button>
      <button type="button" disabled={busy} onClick={()=>onMode(guardian?'cozy':'supporter')} style={{display:'block',margin:'8px auto 0',minHeight:44,padding:8,border:0,background:'transparent',color:'inherit',font:'inherit',fontSize:13,textDecoration:'underline'}}>{guardian?'I’m here for myself':'Here to support someone? Guardian invitations'}</button>
      {!guardian && <details style={{padding:12,borderRadius:16,background:'var(--pl-theme-surface-2,#f7f1fb)',border:'1px solid var(--pl-theme-line,#e9ddf6)',fontSize:13,lineHeight:1.45,marginBottom:14}}><summary style={{minHeight:44,cursor:"pointer",fontWeight:800}}>How PlushLife works</summary><strong>You’re the Cozy — this is your space.</strong><div style={{marginTop:5}}>Your Plush is your little companion: it reacts to progress, earns rewards with you, and can be customized.</div><div style={{marginTop:5}}><strong>Tasks</strong> are things to do · <strong>Habits</strong> are things you repeat · <strong>Schedule</strong> is when things happen.</div><p>You can change your tasks and explore other tools whenever you’re ready.</p></details>}
      </fieldset>
    </form>
  </div>;
}
