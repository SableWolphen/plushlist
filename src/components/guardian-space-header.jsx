import { DesignIcon } from "./theme-world.jsx";

// Decorative letter echoes the approved Toybox boards without adding a bitmap.
export function GuardianLetter({label="Private until you share"}) {
  return <div className="pl-toyg-letter">
    <span>{label}</span>
    <svg viewBox="0 0 360 114" width="360" height="114" aria-hidden="true" focusable="false">
      <path d="M0 88Q67 55 132 91T360 83V114H0Z" fill="#b6dbeb"/>
      <path d="M34 58l5 11 11 5-11 5-5 11-5-11-11-5 11-5zm265-37 5 11 11 5-11 5-5 11-5-11-11-5 11-5zm31 51 3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="var(--pl-toyg-letter-star,#fff8df)"/>
      <g transform="rotate(-11 158 55)"><rect x="126" y="15" width="67" height="76" rx="10" fill="#fff9ed" stroke="#81a4b9" strokeWidth="2"/>
      <path d="M138 38h42m-42 12h32m-32 12h24" stroke="#9eb8cc" strokeWidth="3" strokeLinecap="round"/></g>
      <g transform="rotate(9 195 75)"><rect x="148" y="46" width="100" height="62" rx="9" fill="#aebfe1" stroke="#566d9d" strokeWidth="2.5"/>
      <path d="m151 51 47 37 47-37m-93 52 30-25m62 25-30-25" fill="none" stroke="#647ba8" strokeWidth="2.5"/>
      <circle cx="198" cy="82" r="12" fill="#eda1b0" stroke="#b75f83" strokeWidth="2"/><path d="M192 81q0-5 6-2 6-3 6 2 0 4-6 7-6-3-6-7" fill="#fff6ee"/></g>
    </svg>
  </div>;
}

export function GuardianInvitePrivacy() {
  return <details className="pl-guardian-invite-privacy">
    <summary style={{minHeight:44,alignContent:"center",fontWeight:800}}>What can they see?</summary>
    <p>Nothing from your tracker is shared when they accept. In Permissions, you choose whether to share tasks, progress, your schedule, or a mood summary. Private journal entries stay private. You can pause or remove access anytime.</p>
  </details>;
}

export const GUARDIAN_TABS = [["home","People"],["care","Shared"],["overview","Permissions"]];
export const GUARDIAN_HOME_ROWS = [
  ["tasks","Shared to-dos","Suggest a task or see what you agreed to.","tasks"],
  ["rewards","Rewards","See goals and unlocked treats.","gift"],
  ["checkins","Feelings","Write how you feel. Share only the ones you pick.","heart"],
  ["reference","Shared notes","Notes you can both read and edit.","book"],
  ["together","Time together","Do a small thing together, even from far away.","guardian"],
  ["agreement","Our agreement","How you both want support to work.","shield"],
  ["behavior","Behavior notes","Only used if you both chose accountability.","tasks"],
];
const CARE_PAGES = GUARDIAN_HOME_ROWS.map(([id]) => id);
// A title and one plain line for every page that is not Home.
const PAGES = {
  support: ["Help and notes", ""],
  care: ["Shared activities", ""],
  invite: ["Invite a Guardian", "Ask someone you know. They’ll need to accept, and you can cancel before they do."],
  reviewInvite: ["Review invitation", "Check who will receive this invitation. This doesn’t share your activity."],
  ...Object.fromEntries(GUARDIAN_HOME_ROWS.map(([id, title, line]) => [id, [title, line]])),
};

export function GuardianSpaceHeader({ area, onSelect, loading, caretaker, onSupport, onRewards, connected, hasPeople, inviteCount = 0, guardianDisplayName, quote, name, children }) {
  const who = name || "they";
  const Who = name || "They";
  const back = CARE_PAGES.includes(area) ? "care" : ["support", "invite", "reviewInvite"].includes(area) ? "home" : "";
  const tab = back || area;
  const focusPage = React.useRef(null);
  const focusHome = React.useRef(null);
  const previousArea = React.useRef(area);
  React.useLayoutEffect(()=>{
    if (area === previousArea.current) return;
    previousArea.current=area;
    // The invitation review intentionally focuses the reviewed address.
    if (area !== "reviewInvite") (area==="home"?focusHome:focusPage).current?.focus({preventScroll:true});
  },[area]);
  const [title, line] = area === "overview" ? [caretaker ? "What I can see" : "What they can see"]
    : area === "support" && inviteCount > 0 ? ["Guardian invitations"] : PAGES[area] || [];
  const steps = caretaker
    ? [`You only see what ${who} chose to share.`, `${Who} can change that or pause it anytime.`, `${name || "They"} can accept or decline each task you suggest.`]
    : ["Your Guardian only sees what you turn on.", "You decide whether to add each task they suggest.", "You can pause or remove them anytime."];
  return <>
    <header className="pl-calm-relationship-heading pl-workspace-heading" aria-label="Optional human Guardian">
      <div><div className="pl-toyg-kicker">{caretaker ? "Guardian · Their shared space" : "Guardian · Your people"}</div>
        <h1 tabIndex={-1} ref={focusHome}>{caretaker ? name ? `Supporting ${name}` : "People I support" : "Your Guardians"}</h1>
        <p>{loading ? "Checking your connections…" : caretaker ? "You only see what they choose to share. This is not their private tracker." : "People you trust, at your pace. You don't need a Guardian to use PlushLife."}</p>
      </div>
    </header>
    {area !== "home" && <nav className="pl-calm-guardian-tabs pl-workspace-tabs" aria-label="Guardian sections">
      {GUARDIAN_TABS.map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>onSelect(id)}>{label}</button>)}
    </nav>}
    {back && <button type="button" className="pl-calm-text-button pl-calm-return" onClick={()=>onSelect(back)}>‹ {back === "care" ? "Shared" : "People"}</button>}
    {title && <div className="pl-guardian-page-title"><h2 tabIndex={-1} ref={focusPage}>{title}</h2>{line && <p>{line}</p>}</div>}
    {area === "home" && <>
      <style>{`
        .pl-walk-guardian-routes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
        .pl-walk-guardian-routes button{display:grid;justify-items:start;min-width:0;min-height:62px;padding:10px;border:1px solid var(--pl-theme-line);border-radius:14px;background:var(--pl-theme-surface-2);color:var(--pl-theme-ink);text-align:left;font:inherit;cursor:pointer;overflow-wrap:anywhere}
        .pl-walk-guardian-routes small{color:var(--pl-theme-muted);font-size:13px}
        .pl-walk-guardian-routes .pl-design-icon{width:22px;height:22px}
        .pl-guardian-start .pl-walk-circle-head{display:flex;justify-content:space-between;align-items:center;gap:9px}
        .pl-guardian-start .pl-walk-circle-head img{width:44px;height:44px;object-fit:contain}
        .pl-walk-guardian-private{margin-block:10px;padding:10px;border:1px solid var(--pl-theme-line);border-radius:14px;background:var(--pl-theme-surface);color:var(--pl-theme-ink)}
        .pl-walk-guardian-private p{margin:4px 0 0;color:var(--pl-theme-muted)}
      `}</style>
      {inviteCount > 0 && <button type="button" className="pl-calm-primary" onClick={onSupport}>Review invitations ({inviteCount})</button>}
      {!loading && !caretaker && !hasPeople && !connected && <section className="pl-design-card pl-guardian-start" aria-label="Invite someone">
        <div className="pl-walk-circle-head"><h2>Your circle</h2><img src="./assets/plushlife-mascot.svg" alt="" width="44" height="44"/></div>
        <p>Invite someone you trust. Nothing is shared unless you choose to share it.</p>
        <button type="button" className="pl-toyg-primary" onClick={()=>onSelect("invite")}>Invite someone</button>
        <GuardianInvitePrivacy/>
      </section>}
      {children}
      <div role="group" aria-label="Support, on your terms" className="pl-walk-guardian-routes">
        <button type="button" onClick={()=>onSelect("care")}><DesignIcon name="guardian"/><strong>Shared activities</strong><small>See what you can do together</small></button>
        <button type="button" onClick={()=>onSelect("overview")}><DesignIcon name="shield"/><strong>Sharing settings</strong><small>{caretaker ? "See what they chose to share" : "Review, pause or revoke access"}</small></button>
      </div>
      {!caretaker && <section aria-label="What stays yours" className="pl-walk-guardian-private"><strong>What stays yours</strong><p>Your journal is private. A mood summary is only shared if you turn it on.</p></section>}
      {!caretaker && connected && quote && <section className="pl-guardian-welcome"><h2>Latest encouragement</h2><blockquote>{quote}</blockquote></section>}
      {!caretaker && guardianDisplayName && <p className="pl-toyg-connected">Connected: {guardianDisplayName}</p>}
      {!caretaker && connected && <button type="button" className="pl-toyg-route" onClick={onSupport}><DesignIcon name="care"/>Ask for help</button>}
      {!loading && (caretaker || hasPeople || connected) && <details className="pl-design-card pl-guardian-how" aria-label="How Guardian works"><summary style={{minHeight:44,alignContent:"center",fontWeight:800}}>How sharing works</summary><ul>{steps.map(step=><li key={step}>{step}</li>)}</ul></details>}
    </>}
    {area === "care" && (loading ? <p role="status">Checking your connections…</p> :
      connected === false ? <section className="pl-design-card">
        <p>{hasPeople || caretaker ? "Shared activities need an active connection. Check People to see who’s connected." : "Invite someone you trust to share activities with you."}</p>
        {hasPeople || caretaker ? <button type="button" className="pl-calm-primary" onClick={()=>onSelect("home")}>View people</button> : <button type="button" className="pl-calm-primary" onClick={()=>onSelect("invite")}>Add a Guardian</button>}
      </section> :
      <nav className="pl-mockup-guardian-rows" aria-label="Shared activities">
      {GUARDIAN_HOME_ROWS.map(([id,rowTitle,subtitle,icon])=><button key={id} type="button" onClick={()=>id==="rewards" ? onRewards() : onSelect(id)}><DesignIcon name={icon}/><span><strong>{rowTitle}</strong><small>{subtitle}</small></span><DesignIcon name="chevron" className="pl-mockup-chevron"/></button>)}
    </nav>)}
  </>;
}
