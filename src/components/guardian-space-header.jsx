import { CozyScene, DesignIcon } from "./theme-world.jsx";

export const GUARDIAN_SPACE_PAGES = [["home","Overview"],["tasks","Tasks"],["checkins","Check-ins"],["behavior","Behavior"],["reference","Reference"],["agreement","Agreement"]];
// The main Guardian rows open the same workspace pages as the tabs.
export const GUARDIAN_HOME_ROWS = [["tasks","Shared tasks","Your routines together","tasks"],["reference","Shared notebook","Notes and memories","book"],["checkins","Feelings","Share how you’re doing","heart"],["agreement","Agreements","Boundaries and preferences","shield"]];

export function GuardianSpaceHeader({ area, onSelect, relationshipLabel, loading, caretaker, onSupport, onRewards, quote, onConversation }) {
  const header = <header className="pl-calm-relationship-heading pl-workspace-heading" aria-label="Optional human Guardian">
      <div><span className="pl-calm-eyebrow">A little care, together</span><h1>{caretaker ? "Supporting your Cozy" : "My Guardian"}</h1><p>{loading ? "Checking your connections…" : relationshipLabel}</p></div>
      <button type="button" className="pl-calm-sharing-link" aria-pressed={area==="overview"} onClick={()=>onSelect("overview")}><DesignIcon name="gear"/>Sharing & permissions</button>
  </header>;
  const tabs = <nav className="pl-calm-guardian-tabs pl-workspace-tabs" aria-label="Guardian sections">
    {GUARDIAN_SPACE_PAGES.map(([id,label])=><button key={id} type="button" aria-pressed={area===id} onClick={()=>onSelect(id)}>{label}</button>)}
  </nav>;
  return <>
    {header}
    {area !== "home" && tabs}
    {area === "home" && <>
      {!caretaker && typeof onConversation === "function" && <section className="pl-mockup-companion" aria-label="Your companion">
        <div className="pl-mockup-companion-head"><span className="pl-mockup-companion-icon" aria-hidden="true"><DesignIcon name="companion"/></span><div><h2>Your companion</h2><p>Support, encouragement and care</p></div></div>
        <blockquote>{quote || "Remember to be kind to yourself today. ♡"}</blockquote>
        <button type="button" onClick={onConversation}>Open conversation</button>
      </section>}
      <nav className="pl-mockup-guardian-rows" aria-label="Your shared spaces">
        {GUARDIAN_HOME_ROWS.map(([id,title,subtitle,icon])=><button key={id} type="button" onClick={()=>onSelect(id)}><DesignIcon name={icon}/><span><strong>{title}</strong><small>{subtitle}</small></span><DesignIcon name="chevron" className="pl-mockup-chevron"/></button>)}
      </nav>
      <div className="pl-calm-guardian-hero">
        {caretaker && <CozyScene title="Here for each other." subtitle="Honest check-ins. Small steps. Always on your terms."/>}
        <div className="pl-calm-hero-actions"><button type="button" className="pl-calm-primary" onClick={onSupport}><DesignIcon name="care"/>{caretaker ? "Offer support" : "Ask for support"}</button><button type="button" className="pl-calm-text-button" onClick={()=>onSelect("checkins")}>Check in →</button></div>
      </div>
      <div className="pl-calm-secondary-actions"><button type="button" onClick={()=>onSelect("together")}><DesignIcon name="guardian"/>Together space</button><button type="button" onClick={onRewards}><DesignIcon name="progress"/>Rewards & suggestions</button></div>
      {tabs}
    </>}
  </>;
}
