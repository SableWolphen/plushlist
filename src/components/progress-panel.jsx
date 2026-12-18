import { CareHistory } from "./care-history.jsx";
const ProgressMemories=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.ProgressMemories})));
const WeeklyReview=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.WeeklyReview})));
import { WorldReview } from "./world-review.jsx";
import { JourneyLink, RoomContext } from "./room-context.jsx";
import { DesignIcon } from "./design-icon.jsx";
import { WorkspaceNavigation } from "./workspace-navigation.jsx";
import { HabitStudio } from "./habit-studio.jsx";
import { WeekSummary } from "./progress-week.jsx";

import { PageScene } from "./page-scene.jsx";
import { hasGoldFeature } from "../plush-gold.js";

const LazyExistingProgressPanel = React.lazy(() => import("./progress-panel-existing.jsx").then((module) => ({ default: module.ProgressPanel })));
const LazyGoldStoryView = React.lazy(() => import("./progress-gold-experience.jsx").then((module) => ({ default: module.GoldStoryExperience })));
const LazyGoldSpacesView = React.lazy(() => import("./progress-gold-experience.jsx").then((module) => ({ default: module.GoldSpacesExperience })));
const LazyProgressGlance = React.lazy(() => import("./progress-glance.jsx").then((module) => ({ default: module.ProgressGlance })));
const LazyGrowthMoments = React.lazy(() => import("./growth-moments.jsx").then((module) => ({ default: module.GrowthMoments })));

function GrowthFallback() {
  return <div role="status" style={{ minHeight: 88, display: "grid", placeItems: "center", color: "var(--pl-theme-ink)", fontSize: 11.5 }}>✨ Loading PlushGrowth…</div>;
}

// Product-quality contract lives in progress-panel-existing.jsx and remains active:
// <GrowthNextMove /> · Why PlushLife thinks this: · insightsOpen
// The weekly overview is read-only. Habit Studio remains available under monthly progress.
export function ProgressPanel(props) {
  const room=React.useContext(RoomContext);
  if (!props.open) return null;
  const goldInsights = hasGoldFeature("advanced_growth_insights");
  const content = goldInsights && props.progressView === "story" ? <LazyGoldStoryView {...props} hideNavigation />
    : goldInsights && props.progressView === "areas" ? <LazyGoldSpacesView {...props} hideNavigation />
    : <LazyExistingProgressPanel {...props} hideNavigation monthExtras={<div className="pl-progress-extras-body">
        <HabitStudio compact initialTab="week"/>
        <React.Suspense fallback={null}><LazyGrowthMoments user={props.user} /></React.Suspense>
      </div>} />;
  return <div className="pl-progress-page">
    <header className="pl-workspace-heading"><h1>My progress</h1><p>See what you did and what helped.</p><PageScene /></header>
    <WorkspaceNavigation label="Progress sections" items={[["overview","This week"],["story","My story"],["areas","Care areas"]]} value={props.progressView} onChange={props.setProgressView} />
    {props.progressView === "overview" && <WeekSummary weekDays={props.weekDays} history={props.littleWinHistory} restDates={props.restDates} joinedAt={props.user?.created_at} today={props.period?.date} />}
    {props.progressView === "overview" && <div className="pl-week-progress">
      {props.weeklyIntentionsLoaded
        ? <button type="button" onClick={props.goWriteWeeklyIntention}>
            <DesignIcon name="calendar"/><span>{props.weeklyIntentionText ? "My weekly intention" : "Write my intention"}</span><span aria-hidden="true">›</span>
          </button>
        : props.weeklyIntentionMessage
          ? <button type="button" onClick={() => props.retryIntentions?.()}>Try loading my intention again</button>
          : <span role="status">Loading your intention…</span>}
    </div>}
    {props.progressView === "overview" && goldInsights && <button type="button" className="garden-insights" onClick={()=>props.setProgressView("story")}>
      <DesignIcon name="progress"/><span><strong>What helped this week?</strong><small>Explore deeper patterns in My story</small></span>
    </button>}
    {props.progressView==="overview" && props.weeklyIntentionsLoaded && <React.Suspense fallback={null}><WeeklyReview write={props.goWriteWeeklyIntention}/></React.Suspense>}
    {props.progressView === "overview" && props.earnedBadges?.length > 0 && <section className="pl-mockup-achievements" aria-label="My achievements"><h2>My achievements</h2><div>{props.earnedBadges.map((item) => <div key={item.id} className="pl-mockup-achievement"><span aria-hidden="true">{item.badge}</span><b>{item.name}</b></div>)}</div></section>}
    {props.progressView === "overview" && <button type="button" className="pl-progress-plush-link" onClick={() => room ? room.open("Rewards") : props.onOpenPlush?.()} aria-label="My Plush & Rewards"><DesignIcon name="gift"/>My Plush & Rewards <span aria-hidden="true">›</span></button>}
    {props.progressView === "overview" && props.careHistory && <details key={props.user?.id} className="pl-care-history-details pl-design-card"><summary>Care history</summary><div className="pl-progress-extras-body"><CareHistory {...props.careHistory}/></div></details>}
    {props.progressView === "overview" && <details className="pl-extra-progress"><summary>Memories &amp; scrapbook</summary>
    {props.littleWinsTotal > 0 && <section className="pl-mockup-wins" aria-label="Little wins"><DesignIcon name="trophy"/><div><strong>{props.littleWinsTotal} little {props.littleWinsTotal === 1 ? "win" : "wins"}</strong><p>Across your saved history.</p></div></section>}
    <React.Suspense fallback={null}><ProgressMemories/></React.Suspense>
    <JourneyLink/>
    <WorldReview/>
    </details>}
    {/* Less on screen: the overview opens on the week, rings and routines; the numbers, patterns and month wait in one row. */}
    {props.progressView === "overview"
      ? <details className="pl-progress-extras"><summary>Monthly progress &amp; habits</summary><div className="pl-progress-extras-body">    {props.progressView === "overview" && <React.Suspense fallback={null}><LazyProgressGlance today={props.period?.date} history={props.littleWinHistory} checkIns={props.littleWinCheckIns} restDates={props.restDates} tasks={props.trackerTasks} rewards={props.habitRewards} joinedAt={props.user?.created_at} onAddRoutine={() => props.openTaskManager?.(undefined, "habits")} /></React.Suspense>}
<React.Suspense fallback={<GrowthFallback />}>{content}</React.Suspense></div></details>
      : <React.Suspense fallback={<GrowthFallback />}>{content}</React.Suspense>}
  </div>;
}
