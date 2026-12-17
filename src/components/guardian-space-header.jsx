import { CozyScene, DesignIcon } from "./theme-world.jsx";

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
  invite: ["Add a Guardian", "Invite someone you trust. Nothing is shared until they accept."],
  ...Object.fromEntries(GUARDIAN_HOME_ROWS.map(([id, title, line]) => [id, [title, line]])),
};

export function GuardianSpaceHeader({ area, onSelect, relationshipLabel, loading, caretaker, onSupport, onRewards, connected, hasPeople, inviteCount = 0, quote, name, children }) {
  const who = name || "they";
  const Who = name || "They";
  const back = CARE_PAGES.includes(area) ? "care" : ["support", "invite"].includes(area) ? "home" : "";
  const tab = back || area;
  const [title, line] = area === "overview" ? [caretaker ? "What I can see" : "What they can see"]
    : area === "support" && inviteCount > 0 ? ["Guardian invitations"] : PAGES[area] || [];
  const steps = caretaker
    ? [`You only see what ${who} chose to share.`, `${Who} can change that or pause it anytime.`, `${name || "They"} can accept or decline each task you suggest.`]
    : ["Your Guardian only sees what you turn on.", "You decide whether to add each task they suggest.", "You can pause or remove them anytime."];
  return <>
    <header className="pl-calm-relationship-heading pl-workspace-heading" aria-label="Optional human Guardian">
      <div><h1>{caretaker ? "Guardian" : "My Guardians"}</h1><p>{loading ? "Checking your connections…" : relationshipLabel}</p></div>
    </header>
    <nav className="pl-calm-guardian-tabs pl-workspace-tabs" aria-label="Guardian sections">
      {GUARDIAN_TABS.map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>onSelect(id)}>{label}</button>)}
    </nav>
    {back && <button type="button" className="pl-calm-text-button pl-calm-return" onClick={()=>onSelect(back)}>‹ {back === "care" ? "Shared" : "People"}</button>}
    {title && <div className="pl-guardian-page-title"><h2>{title}</h2>{line && <p>{line}</p>}</div>}
    {area === "home" && <>
      {inviteCount > 0 && <button type="button" className="pl-calm-primary" onClick={onSupport}>Review invitations ({inviteCount})</button>}
      {!loading && !caretaker && connected === false && !hasPeople && <section className="pl-design-card"><h2>Invite a Guardian</h2><p>A Guardian is a person you trust, like a friend or partner. Invite one or more people and choose what each can see. You don't need a Guardian to use PlushLife.</p><button type="button" className="pl-calm-primary" onClick={()=>onSelect("invite")}>Invite someone</button></section>}
      {caretaker && <CozyScene title="Here for each other." subtitle="Small steps and kind words."/>}
      {children}
      {(caretaker || connected) && <details className="pl-design-card pl-guardian-how" aria-label="How Guardian works"><summary style={{minHeight:44,alignContent:"center",fontWeight:800}}>How it works</summary><ul>{steps.map(step=><li key={step}>{step}</li>)}</ul></details>}
      {!caretaker && connected && quote && <section className="pl-design-card"><h2>Latest note from your Guardian</h2><blockquote>{quote}</blockquote></section>}
      {!caretaker && connected && <div className="pl-calm-hero-actions"><button type="button" className="pl-calm-primary" onClick={onSupport}><DesignIcon name="care"/>Ask for help</button></div>}
    </>}
    {area === "care" && (loading ? <p role="status">Checking your connections…</p> :
      !caretaker && connected === false && !hasPeople ? <section className="pl-design-card"><p>Invite someone you trust to share activities with you.</p><button type="button" className="pl-calm-primary" onClick={()=>onSelect("invite")}>Add a Guardian</button></section> :
      <nav className="pl-mockup-guardian-rows" aria-label="Shared activities">
      {GUARDIAN_HOME_ROWS.map(([id,rowTitle,subtitle,icon])=><button key={id} type="button" onClick={()=>id==="rewards" ? onRewards() : onSelect(id)}><DesignIcon name={icon}/><span><strong>{rowTitle}</strong><small>{subtitle}</small></span><DesignIcon name="chevron" className="pl-mockup-chevron"/></button>)}
    </nav>)}
  </>;
}
