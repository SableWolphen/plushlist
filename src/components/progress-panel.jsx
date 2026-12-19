import { RAINY_DAY_PREVIEW, rainyDayInSeason } from "../rainy-day-preview.mjs";
import { shopDate } from "../stitch-shop-rules.mjs";
import { CareHistory } from "./care-history.jsx";
const ProgressMemories=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.ProgressMemories})));
const WeeklyReview=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.WeeklyReview})));
import { WorldReview } from "./world-review.jsx";
import { JourneyLink, RoomContext } from "./room-context.jsx";
import { DesignIcon } from "./design-icon.jsx";
import { WorkspaceNavigation } from "./workspace-navigation.jsx";
import { HabitStudio } from "./habit-studio.jsx";
import { WeekSummary } from "./progress-week.jsx";
import { ProgressGlance } from "./progress-glance.jsx";

import { PageScene } from "./page-scene.jsx";
import { hasGoldAccess, hasGoldFeature, isFoundingMember, plusBuyingOpen } from "../plush-gold.js";
import { planFromEntitlementRows } from "../subscription-policy.mjs";
import { ProgressPlusExample } from "./progress-plus-example.jsx";

const LazyExistingProgressPanel = React.lazy(() => import("./progress-panel-existing.jsx").then((module) => ({ default: module.ProgressPanel })));
const LazyGoldStoryView = React.lazy(() => import("./progress-gold-experience.jsx").then((module) => ({ default: module.GoldStoryExperience })));
const LazyGoldSpacesView = React.lazy(() => import("./progress-gold-experience.jsx").then((module) => ({ default: module.GoldSpacesExperience })));
const LazyProgressPlusMember = React.lazy(() => import("./progress-plus-member.jsx").then(module=>({default:module.ProgressPlusMember})));
const LazyGrowthMoments = React.lazy(() => import("./growth-moments.jsx").then((module) => ({ default: module.GrowthMoments })));

function GrowthFallback() {
  return <div role="status" style={{ minHeight: 88, display: "grid", placeItems: "center", color: "var(--pl-theme-ink)", fontSize: 11.5 }}>✨ Loading PlushGrowth…</div>;
}

// Product-quality contract lives in progress-panel-existing.jsx and remains active:
// <GrowthNextMove /> · Why PlushLife thinks this: · insightsOpen
// These doors organize the current records. They do not write, gate or move them.
export function ProgressPanel(props) {
  const room=React.useContext(RoomContext);
  const seasonalAction=rainyDayInSeason(shopDate())&&(room?.open||props.onOpenPlusSeasonalSet)
    ? ()=>{if(rainyDayInSeason(shopDate())) {if(room?.open)room.open(RAINY_DAY_PREVIEW.tab);else props.onOpenPlusSeasonalSet?.();}}
    : undefined;
  // Buying is off for the general preview. If a verified purchase is possible
  // for this account, read only the existing provider's owner-scoped status.
  // Neither this check nor the sample calls any billing action.
  const owner=props.user?.id;
  const canReadPlan=!!(owner&&props.supabaseClient&&plusBuyingOpen(props.user));
  const [membership,setMembership]=React.useState(null);
  const [verifiedAt,refreshVerification]=React.useState(()=>Date.now());
  React.useEffect(()=>{
    if(!props.open||!canReadPlan)return;
    const update=()=>refreshVerification(Date.now());
    const timer=setInterval(update,60_000);
    window.addEventListener("focus",update);
    return ()=>{clearInterval(timer);window.removeEventListener("focus",update);};
  },[props.open,canReadPlan,owner]);
  React.useEffect(()=>{
    if(!props.open||!canReadPlan)return;
    let alive=true;
    const provider=window.PlushLifeBilling?.getBillingProvider?.();
    if(provider?.getSubscriptionStatus)Promise.resolve().then(()=>provider.getSubscriptionStatus({supabase:props.supabaseClient,userId:owner,enabled:true}))
      .then(rows=>{if(alive)setMembership({owner,rows});})
      .catch(()=>{if(alive)setMembership({owner,rows:[]});});
    return ()=>{alive=false;};
  },[props.open,canReadPlan,owner,props.supabaseClient,verifiedAt]);
  const plan=membership&&membership.owner===owner?planFromEntitlementRows(membership.rows):undefined;
  const access={plan,accountCreatedAt:props.user?.created_at};
  const included=hasGoldAccess();
  const goldInsights=hasGoldFeature("advanced_growth_insights",access);
  const member=!!owner&&(plan==="plushplus"||isFoundingMember(props.user?.created_at));
  const sampleVisible=!member&&(!canReadPlan||plan==="free");
  const view=props.progressView || "overview";
  const [toolsOpen,setToolsOpen]=React.useState(view !== "overview");
  const historyDoor=React.useRef(null);
  const reflectionDoor=React.useRef(null);
  const deepDiveButton=React.useRef(null);
  const [deepDive,setDeepDive]=React.useState(null);
  const diveOpen=member&&deepDive===owner;
  const openDive=()=>{setDeepDive(owner);document.getElementById("main-content")?.scrollTo({top:0});window.scrollTo(0,0);};
  const closeDive=()=>{setDeepDive(null);requestAnimationFrame(()=>deepDiveButton.current?.focus());};
  const openFreeHistory=()=>{setDeepDive(null);requestAnimationFrame(openHistory);};
  const openHistory=()=>{
    const door=historyDoor.current;
    if(!door)return;
    door.open=true;
    door.querySelector("summary")?.focus({preventScroll:true});
    door.scrollIntoView?.({block:"nearest"});
  };
  React.useEffect(()=>{if(view!=="overview")setToolsOpen(true);},[view]);
  if(!props.open)return null;
  const tools=view === "story" && goldInsights ? <LazyGoldStoryView {...props} hideNavigation/>
    : view === "areas" && goldInsights ? <LazyGoldSpacesView {...props} hideNavigation/>
    : <LazyExistingProgressPanel {...props} progressView={view === "story" || view === "areas" ? view : "overview"} hideNavigation monthExtras={<div className="pl-progress-extras-body">
      <HabitStudio compact initialTab="week"/>
      <React.Suspense fallback={null}><LazyGrowthMoments user={props.user}/></React.Suspense>
    </div>}/>;
  const progressTools=[["overview","Habits & trends"],["story","My story"],["areas","Care areas"]];
  const freeDoors=<>
    <details ref={historyDoor} className="pl-notebook-door pl-notebook-history">
      <summary><span aria-hidden="true"><DesignIcon name="calendar"/></span><span><strong>Activity history</strong><small>Weekly details, calendar, and private care.</small></span></summary>
      <div className="pl-notebook-detail">
        <WeekSummary weekDays={props.weekDays} history={props.littleWinHistory} restDates={props.restDates} joinedAt={props.user?.created_at} today={props.period?.date}/>
        <ProgressGlance today={props.period?.date} history={props.littleWinHistory} checkIns={props.littleWinCheckIns} restDates={props.restDates} tasks={props.trackerTasks} part="history"/>
        {props.careHistory && <details key={props.user?.id} className="pl-care-history-details pl-design-card"><summary>Care history</summary><CareHistory {...props.careHistory}/></details>}
        <details className="pl-extra-progress">
          <summary>Memories &amp; scrapbook</summary>
          {props.littleWinsTotal>0 && <section className="pl-mockup-wins" aria-label="Little wins"><DesignIcon name="trophy"/><div><strong>{props.littleWinsTotal} little {props.littleWinsTotal===1?"win":"wins"}</strong><p>Across your saved history.</p></div></section>}
          {props.earnedBadges?.length>0&&<section className="pl-mockup-achievements" aria-label="My achievements"><h2>My achievements</h2><div>{props.earnedBadges.map(item=><div key={item.id} className="pl-mockup-achievement"><span aria-hidden="true">{item.badge}</span><b>{item.name}</b></div>)}</div></section>}
          <React.Suspense fallback={null}><ProgressMemories/></React.Suspense>
          <JourneyLink/><WorldReview/>
        </details>
      </div>
    </details>
    <details ref={reflectionDoor} className="pl-notebook-door pl-notebook-reflect">
      <summary><span aria-hidden="true"><DesignIcon name="journal"/></span><span><strong>Weekly reflection</strong><small>Write for yourself or look back on the week.</small></span></summary>
      <div className="pl-notebook-detail">
        {!!props.careHistory?.openTodayJournal && <button type="button" className="pl-progress-plush-link" onClick={props.careHistory.openTodayJournal}><DesignIcon name="journal"/>My journal <span aria-hidden="true">›</span></button>}
        <div className="pl-week-progress">
          {props.weeklyIntentionsLoaded ? <button type="button" onClick={props.goWriteWeeklyIntention}>
            <DesignIcon name="calendar"/><span>{props.weeklyIntentionText ? "My weekly intention" : "Write my intention"}</span><span aria-hidden="true">›</span></button>
            : props.weeklyIntentionMessage ? <button type="button" onClick={()=>props.retryIntentions?.()}>Try loading my intention again</button>
            : <span role="status">Loading your intention…</span>}
        </div>
        {props.weeklyIntentionsLoaded && <React.Suspense fallback={null}><WeeklyReview write={props.goWriteWeeklyIntention}/></React.Suspense>}
      </div>
    </details>
  </>;
  return <div className="pl-progress-page pl-progress-notebook">
    <style>{`
      .pl-progress-notebook{display:grid;gap:8px}
      #main-content .pl-progress-notebook .pl-notebook-door{margin:0;border:1px solid var(--pl-theme-line);border-radius:18px;background:var(--pl-theme-surface);color:var(--pl-theme-ink)}
      #main-content .pl-progress-notebook .pl-notebook-door>summary{padding:10px 12px;min-height:52px;display:flex;align-items:center;gap:9px;cursor:pointer;color:var(--pl-theme-ink);list-style:none;text-align:left;border-radius:16px}
      .pl-notebook-door>summary>span:first-child{display:grid;place-items:center;width:32px;height:32px;flex:none;border-radius:9px;background:var(--pl-theme-surface-2)}
      .pl-notebook-door>summary>span:last-child{flex:1;display:grid;gap:2px;line-height:1.25}
      .pl-notebook-door>summary::after{content:"+";font-size:18px;line-height:1;font-weight:800;flex:none}
      .pl-notebook-door[open]>summary::after{content:"−"}
      .pl-notebook-detail .pl-care-history-details>summary{min-height:44px;align-content:center;cursor:pointer}
      .pl-notebook-detail{display:grid;gap:7px;padding:0 10px 10px}
      .pl-notebook-detail p,.pl-notebook-plus p{margin:3px 0 7px}
      .pl-notebook-door summary:focus-visible,.pl-notebook-plus button:focus-visible{outline:2px solid var(--pl-theme-accent);outline-offset:2px}
      .pl-notebook-plus{display:grid;grid-template-columns:74px minmax(0,1fr);align-items:center;gap:8px;padding:9px;border:1px dashed var(--pl-theme-line);border-radius:15px;background:var(--pl-theme-surface-2);color:var(--pl-theme-ink)}
      .pl-notebook-plus small{font-size:10px;letter-spacing:.07em;font-weight:850}
      .pl-notebook-plus h3{margin:3px 0;font-size:1rem;color:var(--pl-theme-ink)}
      .pl-notebook-plus button{min-height:44px;margin:4px 5px 3px 0;padding:7px 10px;border-radius:12px;border:1px solid var(--pl-theme-line);background:var(--pl-theme-surface);color:var(--pl-theme-ink);font:inherit;font-weight:800;cursor:pointer}
      .pl-notebook-plus button:disabled{opacity:.7;cursor:default}
      .pl-notebook-plus button[aria-pressed="true"]{background:var(--pl-theme-surface-2);outline:2px solid var(--pl-theme-accent);outline-offset:-2px}
      .pl-notebook-plus.pl-notebook-member,.pl-notebook-plus.pl-notebook-plans{display:block;padding:14px}
      .pl-notebook-member h4{margin:7px 0}
      .pl-habit-dive select,.pl-habit-dive textarea{display:block;min-height:44px;width:100%;max-width:420px;box-sizing:border-box;padding:8px;border-radius:10px;border:1px solid var(--pl-theme-line);background:var(--pl-theme-surface);color:var(--pl-theme-ink);font:inherit}
      .pl-habit-dive summary{min-height:44px;align-content:center;cursor:pointer}
      .pl-habit-dive label,.pl-habit-dive section{display:block;margin:8px 0}
      .pl-notebook-member blockquote{margin:8px 0;padding:9px 11px;border-left:3px solid var(--pl-theme-accent);background:var(--pl-theme-surface);border-radius:8px;color:var(--pl-theme-ink);overflow-wrap:anywhere}
      .pl-member-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:8px 0}
      .pl-member-pair article{padding:8px;border:1px solid var(--pl-theme-line);border-radius:12px;background:var(--pl-theme-surface);min-width:0;overflow-wrap:anywhere}
      .pl-member-pair strong,.pl-member-pair small{display:block}
      .pl-notebook-plus-decor{display:flex;align-items:end;justify-content:center;gap:2px;user-select:none;pointer-events:none}
      .pl-notebook-plus-decor div{flex:0 1 7px;display:grid;justify-items:center;gap:3px;font-size:8px}
      .pl-notebook-plus-decor i{display:block;width:100%;min-width:5px;background:var(--pl-theme-accent);border-radius:3px}
      @media(max-width:365px){.pl-notebook-plus{grid-template-columns:42px minmax(0,1fr)}.pl-notebook-plus-decor{gap:1px}}
    `}</style>
    {diveOpen?<React.Suspense fallback={<GrowthFallback/>}><LazyProgressPlusMember key={owner+"|"+props.period?.date}
      member={member} owner={owner} client={props.supabaseClient} today={props.period?.date} tasks={props.trackerTasks}
      onOpenHistory={openFreeHistory} onBack={closeDive} onSeasonalSet={seasonalAction} onDraft={props.goWriteWeeklyIntention}
      canDraft={props.weeklyIntentionsLoaded} currentIntention={props.weeklyIntentionText||""}/></React.Suspense>:<>
    <header className="pl-workspace-heading pl-felt-progress-heading"><h1>My progress</h1><PageScene /></header>
    <ProgressGlance key={owner} today={props.period?.date} history={props.littleWinHistory} checkIns={props.littleWinCheckIns} restDates={props.restDates} tasks={props.trackerTasks} rewards={props.habitRewards} joinedAt={props.user?.created_at} onAddRoutine={()=>props.openTaskManager?.(undefined,"habits")} onOpenReflection={()=>{const door=reflectionDoor.current;if(door){door.open=true;door.querySelector("summary")?.focus();}}} part="top" afterPrimary={freeDoors} afterCalendar={member?<section className="pl-notebook-plus pl-felt-dive-card" aria-label="Deep Dive">
      <div><h3>Deep Dive <span className="pl-felt-plus-patch">Plus</span></h3><p>Spot the patterns in your habits.</p></div>
      <button ref={deepDiveButton} className="pl-felt-dive-action" type="button" onClick={openDive}>Open Deep Dive</button>
    </section>:sampleVisible?<ProgressPlusExample previewIncluded={included} onHistory={openHistory} onSeasonalSet={seasonalAction}/>:null}/>
    <details className="pl-notebook-door pl-notebook-tools" open={toolsOpen} onToggle={event=>setToolsOpen(event.currentTarget.open)}>
      <summary><span aria-hidden="true"><DesignIcon name="sparkle"/></span><span><strong>Progress tools</strong><small>Habit goals, patterns, and a longer view.</small></span></summary>
      <div className="pl-notebook-detail">
        <WorkspaceNavigation label="Progress sections" items={progressTools} value={view} onChange={props.setProgressView}/>
        <React.Suspense fallback={<GrowthFallback/>}>{tools}</React.Suspense>
      </div>
    </details>
    <button type="button" className="pl-progress-plush-link" onClick={()=>room ? room.open("Rewards") : props.onOpenPlush?.()} aria-label="My Plush & Rewards"><DesignIcon name="gift"/>My Plush & Rewards <span aria-hidden="true">›</span></button>
    </>}
  </div>;
}
