import { DesignIcon } from "./theme-world.jsx";

// Three primary destinations; relationship tools are contextual.
export const GUARDIAN_TABS = [["home","Today"],["tasks","Tasks"],["rewards","Rewards"]];
// The Care tab lists the quieter shared pages. Each row says what it is for.
export const GUARDIAN_HOME_ROWS = [
  ["checkins","Feelings","Write how you feel. Share only the ones you pick.","heart"],
  ["reference","Shared notes","Notes you can both read and edit.","book"],
  ["together","Time together","Do a small thing together, even from far away.","guardian"],
  ["agreement","Our agreement","How you both want support to work.","shield"],
  ["behavior","Behavior notes","Only used if you both chose accountability.","tasks"],
];
const CARE_PAGES = GUARDIAN_HOME_ROWS.map(([id]) => id);
// A title and one plain line for every page that is not Home.
const PAGES = {
  tasks: ["Shared to-dos", "Small things you agree on. Only the person doing one can accept it or tick it off."],
  rewards: ["Rewards", "Treats that unlock when progress reaches a goal."],
  support: ["Help and notes", ""],
  care: ["Care", "Quieter things you share."],
  ...Object.fromEntries(GUARDIAN_HOME_ROWS.map(([id, title, line]) => [id, [title, line]])),
};

export function GuardianSpaceHeader({ area, onSelect, relationshipLabel, loading, caretaker, onSupport, onRewards, connected, quote, name, children }) {
  const who = name || "they";
  const Who = name || "They";
  const tab = CARE_PAGES.includes(area) || ["support","overview","care","invite"].includes(area) ? "home" : area;
  const [title, line] = PAGES[area] || [];
  const back = CARE_PAGES.includes(area) || ["support","overview","care","invite"].includes(area) ? "home" : "";
  const steps = caretaker
    ? [`You only see what ${who} chose to share.`, `${Who} can change that or pause it anytime.`, `Your to-do ideas wait for ${name || "them"} to accept.`]
    : ["Your Guardian only sees what you turn on.", "Their to-do ideas wait for your yes.", "You can pause or remove them anytime."];
  return <>
    <header className="pl-calm-relationship-heading pl-workspace-heading" aria-label="Optional human Guardian">
      <div><span className="pl-calm-eyebrow">A little care, together</span><h1>{caretaker ? "Guardian" : "My Guardians"}</h1><p>{loading ? "Checking your connections…" : relationshipLabel}</p></div>
      <button type="button" className="pl-calm-sharing-link" aria-pressed={area==="overview"} onClick={()=>onSelect("overview")}><DesignIcon name="gear"/>{caretaker ? "What I can see" : "Manage Guardians"}</button>
    </header>
    <nav className="pl-calm-guardian-tabs pl-workspace-tabs" aria-label="Guardian sections">
      {GUARDIAN_TABS.map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>id==="rewards"?onRewards():onSelect(id)}>{label}</button>)}
    </nav>
    {back && <button type="button" className="pl-calm-text-button pl-calm-return" onClick={()=>onSelect(back)}>‹ Today</button>}
    {title && <div className="pl-guardian-page-title"><h2>{title}</h2>{line && <p>{line}</p>}</div>}
    {area === "home" && <>
      {!caretaker && connected === false && <section className="pl-design-card"><h2>Invite a Guardian</h2><p>A Guardian is someone you trust who can cheer you on. You don’t need one to use PlushLife.</p><button type="button" className="pl-calm-primary" onClick={()=>onSelect("overview")}>Invite someone</button></section>}
      {children}
      {(caretaker || connected) && <details className="pl-guardian-how" aria-label="How Guardian works"><summary>How it works</summary><ul>{steps.map(step=><li key={step}>{step}</li>)}</ul></details>}
      {!caretaker && connected && quote && <section className="pl-design-card"><h2>Latest note from your Guardian</h2><blockquote>{quote}</blockquote></section>}
      {!caretaker && connected && <div className="pl-calm-hero-actions"><button type="button" className="pl-calm-primary" onClick={onSupport}><DesignIcon name="care"/>Ask for help</button></div>}
    </>}
    {["home","care"].includes(area) && (caretaker || connected) && <nav className="pl-mockup-guardian-rows" aria-label="Care pages">
      {GUARDIAN_HOME_ROWS.map(([id,rowTitle,subtitle,icon])=><button key={id} type="button" onClick={()=>onSelect(id)}><DesignIcon name={icon}/><span><strong>{rowTitle}</strong><small>{subtitle}</small></span><DesignIcon name="chevron" className="pl-mockup-chevron"/></button>)}
    </nav>}
  </>;
}
