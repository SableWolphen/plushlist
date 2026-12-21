import { RAINY_DAY_PREVIEW, rainyDayInSeason } from "../rainy-day-preview.mjs";
import { shopDate } from "../stitch-shop-rules.mjs";
import { CareHistory } from "./care-history.jsx";
const WeeklyReview=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.WeeklyReview})));
import { RoomContext } from "./room-context.jsx";
import { DesignIcon } from "./design-icon.jsx";
import { WeekSummary } from "./progress-week.jsx";
import { ProgressGlance } from "./progress-glance.jsx";

import { PageScene } from "./page-scene.jsx";
import { hasGoldFeature, isFoundingMember, plusBuyingOpen } from "../plush-gold.js";
import { planFromEntitlementRows } from "../subscription-policy.mjs";
import { ProgressPlusExample } from "./progress-plus-example.jsx";
import { PlusPlansSheet } from "./plus-plans-sheet.jsx";
import { checkInAnalysisKey,readCheckInAnalysis,writeCheckInAnalysis } from "../progress-check-in-permission.mjs";

const LazyExistingProgressPanel = React.lazy(() => import("./progress-panel-existing.jsx").then((module) => ({ default: module.ProgressPanel })));
const LazyHabitContext=React.lazy(()=>import("./progress-habit-context.jsx").then(module=>({default:module.ProgressHabitContext})));
const LazyPlusStory = React.lazy(() => import("./progress-plus-story.jsx").then((module) => ({ default: module.ProgressPlusStory })));
const LazyGoldSpacesView = React.lazy(() => import("./progress-gold-experience.jsx").then((module) => ({ default: module.GoldSpacesExperience })));
const LazyProgressPlusMember = React.lazy(() => import("./progress-plus-member.jsx").then(module=>({default:module.ProgressPlusMember})));

function GrowthFallback() {
  return <div role="status" style={{ minHeight: 88, display: "grid", placeItems: "center", color: "var(--pl-theme-ink)", fontSize: 11.5 }}>✨ Loading PlushGrowth…</div>;
}

// Product-quality contract lives in progress-panel-existing.jsx and remains active:
// <GrowthNextMove /> · Why PlushLife thinks this: · insightsOpen
// Free records and verified Plus tools share the same four views.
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
  const [permission,setPermission]=React.useState(null);
  const [permissionNotice,setPermissionNotice]=React.useState(null);
  const permissionKey=checkInAnalysisKey(owner);
  const localStorageForConsent=()=>{try{return window.localStorage;}catch(_){return null;}};
  const moodOptIn=!!(member&&permissionKey&&
    (permission?.key===permissionKey?permission.enabled:readCheckInAnalysis(owner,localStorageForConsent())));
  const changeMoodAccess=enabled=>{
    if(!member||!permissionKey)return;
    const persisted=writeCheckInAnalysis(owner,enabled,localStorageForConsent());
    // Revocation always takes effect immediately, even if storage is unavailable.
    setPermission({key:permissionKey,enabled:enabled===true});
    setPermissionNotice(persisted?null:{key:permissionKey,message:enabled?
      "This device couldn’t remember your choice. Check-in analysis is enabled for this visit only.":
      "Analysis is off for this visit. This device couldn’t update your saved choice."});
  };
  React.useEffect(()=>{
    if(!permissionKey)return;
    const onStorage=event=>{
      if(event.key===permissionKey||event.key===null){
        setPermission(null);
        setPermissionNotice(null);
      }
    };
    window.addEventListener("storage",onStorage);
    return ()=>window.removeEventListener("storage",onStorage);
  },[permissionKey]);
  const permissionMessage=permissionNotice?.key===permissionKey?permissionNotice.message:null;
  const [plansOwner,setPlansOwner]=React.useState(null);
  const ownerKey=owner||"guest";
  React.useEffect(()=>{setPlansOwner(null);},[ownerKey]);
  const [destination,setDestination]=React.useState(null);
  const destinationKey=destination?.owner===ownerKey ? destination.key : null;
  const mainTitle=React.useRef(null);
  const detailTitle=React.useRef(null);
  const deepDiveButton=React.useRef(null);
  const returnFocus=React.useRef(null);
  const restoreFocus=React.useRef(false);
  const progressToolButtons=React.useRef({});
  const [page,setPage]=React.useState(null);
  const section=page?.owner===ownerKey?page.section:"overview";
  const [deepDive,setDeepDive]=React.useState(null);
  const diveOpen=member&&deepDive?.owner===owner;
  const navigate=next=>{
    setDestination(null);
    setPage({owner:ownerKey,section:next});
    setDeepDive(null);
  };
  const previewOpen=destinationKey==="preview";
  const scrollTop=()=>{document.getElementById("main-content")?.scrollTo({top:0});window.scrollTo(0,0);};
  const openDestination=(key,source)=>{returnFocus.current={owner:ownerKey,key:progressToolButtons.current[key]===source?key:null,source};setDestination({owner:ownerKey,key});};
  const closeDestination=()=>{
    restoreFocus.current=true;
    setDestination(null);
  };
  React.useLayoutEffect(()=>{
    if(destinationKey||!restoreFocus.current)return;
    restoreFocus.current=false;
    const previous=returnFocus.current;
    returnFocus.current=null;
    if(!props.open||previous?.owner!==ownerKey)return;
    const source=previous.source?.isConnected?previous.source:previous.key?progressToolButtons.current[previous.key]:null;
    (source||deepDiveButton.current||mainTitle.current)?.focus();
  },[destinationKey,ownerKey,props.open]);
  const plusTool=section==="wellness"?"context":section==="habits"?"habits":"story";
  const openDive=event=>{
    if(!member){openDestination("preview",event.currentTarget);return;}
    setDeepDive({owner,tool:plusTool});
  };
  const closeDive=()=>{setDeepDive(null);requestAnimationFrame(()=>deepDiveButton.current?.focus());};
  const openHistory=()=>openDestination("activity",document.activeElement);
  React.useEffect(()=>{
    if(props.open&&destinationKey){detailTitle.current?.focus({preventScroll:true});scrollTop();}
  },[props.open,destinationKey]);
  React.useEffect(()=>{
    if(!props.open){setDestination(null);setDeepDive(null);setPage(null);}
  },[props.open]);
  if(!props.open)return null;
  // Mount these personal tools only inside verified Plus Deep Dive.
  const renderPlusTool=section=>{
    if(!member)return null;
    if(section==="story")return <LazyPlusStory member={member} owner={owner} client={props.supabaseClient} today={props.period?.date} joinedAt={props.user?.created_at} tasks={props.trackerTasks} onIntention={props.weeklyIntentionsLoaded?props.goWriteWeeklyIntention:undefined} moodOptIn={moodOptIn} onMoodAccess={changeMoodAccess} permissionMessage={permissionMessage}/>;
    if(section==="context")return <LazyHabitContext key={owner} member={member} owner={owner} client={props.supabaseClient} today={props.period?.date} joinedAt={props.user?.created_at} tasks={props.trackerTasks} onIntention={props.weeklyIntentionsLoaded?props.goWriteWeeklyIntention:undefined} moodOptIn={moodOptIn} onMoodAccess={changeMoodAccess} permissionMessage={permissionMessage}/>;
    if(section==="areas")return <LazyGoldSpacesView {...props} hideNavigation/>;
    return <LazyExistingProgressPanel {...props} progressView="overview" hideNavigation/>;
  };
  const destinations=[
    ["activity","Activity history","calendar"],
    ...(props.careHistory?[["care","Care history","heart"],["journal","My journal","journal"]]:[]),
    ["reflection","Weekly reflection","journal"],
  ];
  const destinationsList=<div className="pl-progress-destinations" role="group" aria-label="Progress tools">
    {destinations.map(([key,label,icon])=><button className="pl-progress-destination" key={key} type="button" ref={node=>{progressToolButtons.current[key]=node;}} onClick={event=>openDestination(key,event.currentTarget)}>
      <DesignIcon name={icon}/><span>{label}</span><span aria-hidden="true">›</span>
    </button>)}

  </div>;
  const progressLinks=<section className="pl-progress-this-week" aria-labelledby="pl-progress-this-week-title">
        <h2 id="pl-progress-this-week-title">This week</h2>
        {props.weeklyIntentionText&&<p>{props.weeklyIntentionText}</p>}
        {destinationsList}
        {props.weeklyIntentionsLoaded&&props.goWriteWeeklyIntention&&
          <button type="button" className="pl-progress-destination pl-progress-intention" onClick={props.goWriteWeeklyIntention}>
            <DesignIcon name="journal"/><span>{props.weeklyIntentionText?"Edit weekly intention":"Set a weekly intention"}</span>
          </button>}
      </section>;
  const detail=destinationKey&&<section className="pl-progress-detail" aria-labelledby="pl-progress-detail-title">
    <button className="pl-progress-destination pl-progress-back" type="button" onClick={closeDestination}><span aria-hidden="true">‹</span><span>Back to Progress</span></button>
    <h1 id="pl-progress-detail-title" ref={detailTitle} tabIndex={-1}>{previewOpen?"Deep Dive":destinations.find(([key])=>key===destinationKey)?.[1]}</h1>
    {destinationKey==="activity"&&<>
      <WeekSummary tasks={props.trackerTasks} weekDays={props.weekDays} history={props.littleWinHistory} restDates={props.restDates} joinedAt={props.user?.created_at} today={props.period?.date}/>
      <ProgressGlance today={props.period?.date} history={props.littleWinHistory} checkIns={props.littleWinCheckIns} restDates={props.restDates} joinedAt={props.user?.created_at} part="history"/>
    </>}
    {(destinationKey==="care"||destinationKey==="journal")&&props.careHistory&&<CareHistory key={destinationKey} initialTab={destinationKey==="journal"?"journals":"checkins"} {...props.careHistory}/>}
    {previewOpen&&<ProgressPlusExample onHistory={openHistory} onOpenPlans={()=>setPlansOwner(ownerKey)} showTitle={false}/>}
    {destinationKey==="reflection"&&<>
      <div className="pl-week-progress">
        {props.weeklyIntentionsLoaded ? <button type="button" onClick={props.goWriteWeeklyIntention}>
          <DesignIcon name="calendar"/><span>{props.weeklyIntentionText ? "My weekly intention" : "Write my intention"}</span><span aria-hidden="true">›</span></button>
          : props.weeklyIntentionMessage ? <button type="button" onClick={()=>props.retryIntentions?.()}>Try loading my intention again</button>
          : <span role="status">Loading your intention…</span>}
      </div>
      {props.weeklyIntentionsLoaded&&<React.Suspense fallback={<GrowthFallback/>}><WeeklyReview inline/></React.Suspense>}
      <button type="button" className="pl-progress-destination" onClick={()=>window.dispatchEvent(new Event("plushlife:weekly-reflection-request"))}>Open guided reflection</button>
    </>}
  </section>;
  return <div className="pl-progress-page pl-progress-notebook">
    <style>{`
      .pl-progress-notebook{display:grid;gap:8px}
      .pl-progress-overview:not([hidden]),.pl-progress-detail{display:grid;gap:8px}
      .pl-progress-destinations{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
      #main-content .pl-progress-notebook .pl-progress-destination{min-height:46px;display:flex;align-items:center;gap:6px;padding:8px;border:1px solid var(--pl-theme-line);border-radius:14px;background:var(--pl-theme-surface);color:var(--pl-theme-ink);font:inherit;font-size:.86rem;font-weight:850;text-align:start;cursor:pointer;min-width:0;overflow-wrap:anywhere}
      .pl-progress-destination .pl-design-icon{width:18px;height:18px;flex:none}
      .pl-progress-destination:last-child:nth-child(odd){grid-column:1/-1}
      .pl-progress-destination span:last-child[aria-hidden]{margin-inline-start:auto;flex:none}
      .pl-progress-back{justify-self:start}
      .pl-progress-detail h1{margin:2px 0 6px;color:var(--pl-theme-ink)}
      .pl-progress-detail h1:focus{outline:none!important;box-shadow:none!important}
      .pl-progress-detail>.pl-guide-item{padding:12px;border:1px solid var(--pl-theme-line);border-radius:14px;background:var(--pl-theme-surface);color:var(--pl-theme-ink)}
      .pl-progress-detail>.pl-guide-item>h2{font-size:1.05rem;margin:0 0 5px;color:var(--pl-theme-ink)}
      #main-content .pl-progress-notebook .pl-progress-dive-entry{padding:10px;border:1px solid var(--pl-theme-line);border-radius:16px;background:var(--pl-theme-surface-2);box-shadow:inset 0 0 0 2px var(--pl-theme-surface);gap:8px}
      .pl-progress-dive-entry>.pl-design-icon{width:22px;height:22px;color:var(--pl-theme-accent)}
      .pl-progress-dive-copy{min-width:0;display:grid;gap:3px;line-height:1.25}
      .pl-progress-dive-copy small{font-size:.78rem;font-weight:700;color:var(--pl-theme-muted)}
      .pl-progress-dive-enter{margin-inline-start:auto;font-weight:900;padding:6px 10px;border-radius:10px;background:var(--pl-theme-accent);color:var(--pl-theme-on-accent)}
      .pl-progress-this-week{padding:11px;display:grid;gap:8px;border:1px solid var(--pl-theme-line);border-radius:16px;background:var(--pl-theme-surface);min-width:0}
      .pl-progress-this-week h2,.pl-progress-this-week p{margin:0}
      .pl-progress-this-week h2{font-size:1.13rem}
      .pl-progress-this-week p{overflow-wrap:anywhere}
      .pl-progress-intention{justify-self:start}
      .pl-progress-dive-entry:disabled{cursor:wait}
      .pl-progress-detail p,.pl-notebook-plus p{margin:3px 0 7px}
      .pl-progress-destination:focus-visible,.pl-notebook-plus button:focus-visible{outline:2px solid var(--pl-theme-accent);outline-offset:2px}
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
      .pl-dive-sample-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px}
      .pl-notebook-plus .pl-dive-sample-days button{margin:0;min-width:0;padding:2px;font-size:.75rem}
      #main-content .pl-progress-detail .pl-guide-options>button{min-height:44px;border:1px solid var(--pl-theme-line);padding:7px 10px;border-radius:11px;background:var(--pl-theme-surface-2);color:var(--pl-theme-ink);font:inherit;font-weight:750}
      #main-content .pl-progress-detail .pl-guide-options>button:focus-visible{outline:2px solid var(--pl-theme-accent);outline-offset:2px}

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
    <div className="pl-progress-overview" hidden={!!detail}>
    <header className="pl-workspace-heading pl-felt-progress-heading"><h1 ref={mainTitle} tabIndex={-1}>My progress</h1><PageScene /></header>
    {!diveOpen&&<button ref={deepDiveButton} type="button" className="pl-progress-destination pl-progress-dive-entry"
      aria-label={member?"Open Deep Dive, Plus":"Preview Deep Dive, Plus"} onClick={openDive}>
      <DesignIcon name="sparkle"/><span className="pl-progress-dive-copy"><strong>Deep Dive <span className="pl-felt-plus-patch">Plus</span></strong>
        <small>Weekly recap &amp; mood patterns</small></span><span className="pl-progress-dive-enter" aria-hidden="true">{member?"Open":"Preview"}</span>
    </button>}
    {!diveOpen&&<>
    <div className="pl-progress-switch" role="group" aria-label="Progress views">
      {["Overview","Habits","Wellness","History"].map(label=>{
        const id=label.toLowerCase();
        return <button key={id} type="button" aria-pressed={section===id} onClick={()=>navigate(id)}>{label}</button>;
      })}
    </div>
    {section==="overview"&&<>
      <ProgressGlance key={owner} today={props.period?.date} history={props.littleWinHistory} checkIns={props.littleWinCheckIns} restDates={props.restDates} tasks={props.trackerTasks} joinedAt={props.user?.created_at}
        part="top" showSummary={false} afterCalendar={progressLinks}/>
      {props.earnedBadges?.length>0&&<div className="pl-progress-awards"><strong>Milestones</strong>
        {props.earnedBadges.slice(-3).map(item=><span key={item.id}>{item.badge} {item.name}</span>)}</div>}
    </>}
    {section==="habits"&&<>
      <ProgressGlance key={owner} today={props.period?.date} history={props.littleWinHistory} restDates={props.restDates} tasks={props.trackerTasks} joinedAt={props.user?.created_at} rewards={props.habitRewards} part="routines"/>
      {props.openTaskManager&&<button type="button" className="pl-progress-destination" onClick={()=>props.openTaskManager()}>Edit routines</button>}
    </>}
    {section==="wellness"&&props.careHistory&&<CareHistory key={ownerKey} {...props.careHistory}/>}
    {section==="history"&&<>
      <WeekSummary tasks={props.trackerTasks} key={ownerKey} weekDays={props.weekDays} history={props.littleWinHistory} restDates={props.restDates} joinedAt={props.user?.created_at} today={props.period?.date}/>
      <ProgressGlance today={props.period?.date} history={props.littleWinHistory} checkIns={props.littleWinCheckIns} restDates={props.restDates} joinedAt={props.user?.created_at} part="history"/>
    </>}
    </>}
    {diveOpen&&<React.Suspense fallback={<GrowthFallback/>}><LazyProgressPlusMember key={owner+"|"+props.period?.date+"|"+deepDive.tool}
      initialTool={deepDive.tool} member={member} owner={owner} client={props.supabaseClient} today={props.period?.date} tasks={props.trackerTasks}
      onOpenHistory={openHistory} onOpenToday={()=>props.goToDashboard?.("today")} onBack={closeDive} onSeasonalSet={seasonalAction} onDraft={props.goWriteWeeklyIntention}
      renderTool={renderPlusTool} canDraft={props.weeklyIntentionsLoaded} currentIntention={props.weeklyIntentionText||""}/></React.Suspense>}
    </div>
    {detail}
    {plansOwner===ownerKey&&previewOpen&&<PlusPlansSheet key={ownerKey} user={props.user} supabaseClient={props.supabaseClient} onClose={()=>{setPlansOwner(null);refreshVerification(Date.now());}}/>}
  </div>;
}
