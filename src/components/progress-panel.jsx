import { RAINY_DAY_PREVIEW, rainyDayInSeason } from "../rainy-day-preview.mjs";
import { shopDate } from "../stitch-shop-rules.mjs";
import { CareHistory } from "./care-history.jsx";
const ProgressMemories=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.ProgressMemories})));
const WeeklyReview=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.WeeklyReview})));
import { WorldReview } from "./world-review.jsx";
import { JourneyLink, RoomContext } from "./room-context.jsx";
import { DesignIcon } from "./design-icon.jsx";
import { HabitStudio } from "./habit-studio.jsx";
import { WeekSummary } from "./progress-week.jsx";
import { ProgressGlance } from "./progress-glance.jsx";

import { PageScene } from "./page-scene.jsx";
import { hasGoldFeature, isFoundingMember, plusBuyingOpen } from "../plush-gold.js";
import { planFromEntitlementRows } from "../subscription-policy.mjs";
import { ProgressPlusExample } from "./progress-plus-example.jsx";
import { PlusPlansSheet, plusPlansAvailable } from "./plus-plans-sheet.jsx";

const LazyExistingProgressPanel = React.lazy(() => import("./progress-panel-existing.jsx").then((module) => ({ default: module.ProgressPanel })));
const LazyHabitContext=React.lazy(()=>import("./progress-habit-context.jsx").then(module=>({default:module.ProgressHabitContext})));
const LazyPlusStory = React.lazy(() => import("./progress-plus-story.jsx").then((module) => ({ default: module.ProgressPlusStory })));
const LazyGoldSpacesView = React.lazy(() => import("./progress-gold-experience.jsx").then((module) => ({ default: module.GoldSpacesExperience })));
const LazyProgressPlusMember = React.lazy(() => import("./progress-plus-member.jsx").then(module=>({default:module.ProgressPlusMember})));
const LazyGrowthMoments = React.lazy(() => import("./growth-moments.jsx").then((module) => ({ default: module.GrowthMoments })));

function GrowthFallback() {
  return <div role="status" style={{ minHeight: 88, display: "grid", placeItems: "center", color: "var(--pl-theme-ink)", fontSize: 11.5 }}>✨ Loading PlushGrowth…</div>;
}

// Product-quality contract lives in progress-panel-existing.jsx and remains active:
// <GrowthNextMove /> · Why PlushLife thinks this: · insightsOpen
// Free records stay in Progress; Plus analysis is grouped behind a single entry.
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
  const member=!!owner&&(plan==="plushplus"||isFoundingMember(props.user?.created_at))&&hasGoldFeature("advanced_growth_insights",access);
  const sampleVisible=!member&&(!canReadPlan||plan==="free");
  const [plansOwner,setPlansOwner]=React.useState(null);
  const ownerKey=owner||"guest";
  React.useEffect(()=>{setPlansOwner(null);},[ownerKey]);
  const [memoriesOpen,setMemoriesOpen]=React.useState(false);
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
  if(!props.open)return null;
  // Mount these personal tools only inside verified Plus Deep Dive.
  const renderPlusTool=section=>{
    if(!member)return null;
    if(section==="story")return <LazyPlusStory member={member} owner={owner} client={props.supabaseClient} today={props.period?.date} joinedAt={props.user?.created_at} tasks={props.trackerTasks} onIntention={props.weeklyIntentionsLoaded?props.goWriteWeeklyIntention:undefined}/>;
    if(section==="context")return <LazyHabitContext key={owner} member={member} owner={owner} client={props.supabaseClient} today={props.period?.date} joinedAt={props.user?.created_at} tasks={props.trackerTasks} onIntention={props.weeklyIntentionsLoaded?props.goWriteWeeklyIntention:undefined}/>;
    if(section==="areas")return <LazyGoldSpacesView {...props} hideNavigation/>;
    return <LazyExistingProgressPanel {...props} progressView="overview" hideNavigation/>;
  };
  const freeDoors=<>
    <details ref={historyDoor} className="pl-notebook-door pl-notebook-history">
      <summary><span aria-hidden="true"><DesignIcon name="calendar"/></span><span><strong>Activity history</strong><small>Weekly details, calendar, and private care.</small></span></summary>
      <div className="pl-notebook-detail">
        <WeekSummary weekDays={props.weekDays} history={props.littleWinHistory} restDates={props.restDates} joinedAt={props.user?.created_at} today={props.period?.date}/>
        <ProgressGlance today={props.period?.date} history={props.littleWinHistory} checkIns={props.littleWinCheckIns} restDates={props.restDates} tasks={props.trackerTasks} part="history"/>
        {props.careHistory && <details key={props.user?.id} className="pl-care-history-details pl-design-card"><summary>Care history</summary><CareHistory {...props.careHistory}/></details>}
        <details className="pl-extra-progress" onToggle={event=>{if(event.currentTarget.open)setMemoriesOpen(true);}}>
          <summary>Memories &amp; scrapbook</summary>
          {props.littleWinsTotal>0 && <section className="pl-mockup-wins" aria-label="Little wins"><DesignIcon name="trophy"/><div><strong>{props.littleWinsTotal} little {props.littleWinsTotal===1?"win":"wins"}</strong><p>Across your saved history.</p></div></section>}
          {props.earnedBadges?.length>0&&<section className="pl-mockup-achievements" aria-label="My achievements"><h2>My achievements</h2><div>{props.earnedBadges.map(item=><div key={item.id} className="pl-mockup-achievement"><span aria-hidden="true">{item.badge}</span><b>{item.name}</b></div>)}</div></section>}
          <React.Suspense fallback={null}><ProgressMemories/></React.Suspense>
          <JourneyLink/><WorldReview/>
          {memoriesOpen&&<React.Suspense fallback={null}><LazyGrowthMoments user={props.user}/></React.Suspense>}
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
      .pl-notebook-member .pl-workspace-tabs{margin:8px 0 10px;display:grid;grid-template-columns:minmax(0,1.35fr) repeat(2,minmax(0,1fr));gap:4px}
      .pl-notebook-member .pl-workspace-tabs button{margin:0;padding:5px 4px;line-height:1.16;font-size:.8rem;white-space:normal;min-width:0}
      .pl-notebook-member .pl-workspace-tabs button[aria-pressed="true"]{outline:none}
      .pl-notebook-member .pl-workspace-tabs button:focus-visible{outline:2px solid var(--pl-theme-ink);outline-offset:2px}
      .pl-notebook-member .pl-felt-dive-section>summary{cursor:pointer;min-height:44px;align-content:center;font-weight:800}
      .pl-dive-example-tools{padding-inline-start:1.15rem;margin:6px 0 9px}
      .pl-dive-example-tools li+li{margin-top:4px}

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
      renderTool={renderPlusTool} canDraft={props.weeklyIntentionsLoaded} currentIntention={props.weeklyIntentionText||""}/></React.Suspense>:<>
    <header className="pl-workspace-heading pl-felt-progress-heading"><h1>My progress</h1><PageScene /></header>
    <ProgressGlance key={owner} today={props.period?.date} history={props.littleWinHistory} checkIns={props.littleWinCheckIns} restDates={props.restDates} tasks={props.trackerTasks} rewards={props.habitRewards} joinedAt={props.user?.created_at} onAddRoutine={()=>props.openTaskManager?.(undefined,"habits")} onOpenReflection={()=>{const door=reflectionDoor.current;if(door){door.open=true;door.querySelector("summary")?.focus();}}} part="top" afterPrimary={freeDoors} afterCalendar={member?<section className="pl-notebook-plus pl-felt-dive-card" aria-label="Deep Dive">
      <div><h3>Deep Dive <span className="pl-felt-plus-patch">Plus</span></h3><p>Your weekly recap, habit trends, and care patterns.</p></div>
      <button ref={deepDiveButton} className="pl-felt-dive-action" type="button" onClick={openDive}>Open Deep Dive</button>
    </section>:sampleVisible?<ProgressPlusExample onHistory={openHistory} onSeasonalSet={seasonalAction} onOpenPlans={()=>setPlansOwner(ownerKey)} plansAvailable={!!props.supabaseClient&&plusPlansAvailable(props.user)}/>:null}/>
    {plansOwner===ownerKey&&<PlusPlansSheet key={ownerKey} user={props.user} supabaseClient={props.supabaseClient} onClose={()=>{setPlansOwner(null);refreshVerification(Date.now());}}/>}
    <HabitStudio compact plan/>
    <button type="button" className="pl-progress-plush-link" onClick={()=>room ? room.open("Rewards") : props.onOpenPlush?.()} aria-label="My Plush & Rewards"><DesignIcon name="gift"/>My Plush & Rewards <span aria-hidden="true">›</span></button>
    </>}
  </div>;
}
