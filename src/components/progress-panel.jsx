const ProgressMemories=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.ProgressMemories})));
const WeeklyReview=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.WeeklyReview})));
import { WorldReview } from "./world-review.jsx";
import { JourneyLink, RoomContext } from "./room-context.jsx";
import { DesignIcon } from "./design-icon.jsx";
import { WorkspaceNavigation } from "./workspace-navigation.jsx";
import { HabitStudio } from "./habit-studio.jsx";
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

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

// This week at a glance: how many days you showed up, one bar per day, rest days shown kindly.
export function weekSummary(weekDays = [], startDate = "") {
  const all = (Array.isArray(weekDays) ? weekDays : []).filter((day) => day && /^\d{4}-\d{2}-\d{2}$/.test(day.date));
  // Days before someone joined are not counted against them.
  const joined = /^\d{4}-\d{2}-\d{2}$/.test(String(startDate || "")) ? String(startDate) : "";
  const days = joined ? all.filter((day) => day.date >= joined) : all;
  const shown = days.filter((day) => day.done > 0).length;
  const rested = days.filter((day) => day.rest && !(day.done > 0)).length;
  const before = all.filter((day) => !days.includes(day)).map((day) => ({ ...day, letter: WEEKDAY_LETTERS[new Date(day.date + "T12:00:00").getDay()], height: 8, kind: "before" }));
  const bars = [...before, ...days.map((day) => {
    const ratio = day.possible > 0 ? Math.min(1, day.done / day.possible) : day.done > 0 ? 1 : 0;
    return { ...day, letter: WEEKDAY_LETTERS[new Date(day.date + "T12:00:00").getDay()], height: day.rest && !(day.done > 0) ? 14 : 12 + Math.round(ratio * 64), kind: day.rest && !(day.done > 0) ? "rest" : day.done > 0 ? "done" : "empty" };
  })];
  if (bars.length) {
    let cursor = bars[bars.length - 1].date;
    while (bars.length < 7) {
      const next = new Date(cursor + "T12:00:00");
      next.setDate(next.getDate() + 1);
      cursor = [next.getFullYear(), String(next.getMonth() + 1).padStart(2, "0"), String(next.getDate()).padStart(2, "0")].join("-");
      bars.push({ date: cursor, letter: WEEKDAY_LETTERS[next.getDay()], height: 8, kind: "ahead" });
    }
  }
  const headline = !days.length || shown === 0 ? "Your week starts whenever you’re ready" : `You showed up ${shown} of ${days.length} ${days.length === 1 ? "day" : "days"}`;
  const note = rested ? `Rest counts too. You took ${rested} rest ${rested === 1 ? "day" : "days"}.` : shown ? "Every return counts, big or small." : "Any one thing you do will show up here.";
  // A week with nothing yet shows the kind note only, not a row of empty bars.
  const taskCount = days.reduce((sum, day) => sum + (Number(day.done) || 0), 0);
  return { headline, note, bars, taskCount, empty: shown === 0 && rested === 0 };
}

// Reads a YYYY-MM-DD date at local noon so it never shifts a day.
function spokenDate(date) {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return String(date || "");
  return parsed.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}

function localDate(value) {
  const parsed = value ? new Date(value) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return "";
  return [parsed.getFullYear(), String(parsed.getMonth() + 1).padStart(2, "0"), String(parsed.getDate()).padStart(2, "0")].join("-");
}

function WeekSummary({ weekDays, joinedAt, today = "" }) {
  const summary = weekSummary(weekDays, localDate(joinedAt));
  if (!summary.bars.length) return null;
  return <section className="pl3-week-summary" aria-label="Days with a task done this week">
    <h2>Your week</h2>
    <p className="pl3-week-summary-label">{summary.headline}</p>
    {summary.taskCount > 0 && <p className="pl3-week-steps">{summary.taskCount} {summary.taskCount === 1 ? "task" : "tasks"} done this week</p>}
    {!summary.empty && <div className="pl3-week-bars" role="img" aria-label={summary.bars.filter((bar) => !["ahead", "before"].includes(bar.kind)).map((bar) => `${spokenDate(bar.date)}: ${bar.kind === "rest" ? "rest day" : bar.kind === "done" ? `${bar.done} done` : "nothing yet"}`).join(", ")}>
      {summary.bars.map((bar) => <span key={bar.date} className={`pl3-week-bar is-${bar.kind}${bar.date === today ? " is-today" : ""}`} aria-hidden="true">
        {bar.kind === "done" && <em>{bar.done}</em>}
        <i style={{ height: bar.height }} /><b>{bar.letter}</b>
      </span>)}
    </div>}
    <p className="pl3-week-summary-note">{summary.note}</p>
  </section>;
}

// Product-quality contract lives in progress-panel-existing.jsx and remains active:
// <GrowthNextMove /> · Why PlushLife thinks this: · insightsOpen
// LazyWeeklyHabitReview was retired: Habit Studio › My week (inside "This month, habits & memories") is the one weekly review.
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
    <header className="pl-workspace-heading"><h1>My progress</h1><PageScene /></header>
    <WorkspaceNavigation label="Progress sections" items={[["overview","This week"],["story","My story"],["areas","Care areas"]]} value={props.progressView} onChange={props.setProgressView} />
    {props.progressView === "overview" && <WeekSummary weekDays={props.weekDays} joinedAt={props.user?.created_at} today={props.period?.date} />}
    {props.progressView === "overview" && props.littleWinsTotal > 0 && <section className="pl-mockup-wins" aria-label="Little wins"><DesignIcon name="trophy"/><div><strong>{props.littleWinsTotal} little {props.littleWinsTotal === 1 ? "win" : "wins"}</strong><p>Every step counts.</p></div></section>}
    {props.progressView === "overview" && <div className="pl-week-progress">
      {props.weeklyIntentionsLoaded
        ? <button type="button" onClick={props.goWriteWeeklyIntention}>
            <DesignIcon name="calendar"/><span>{props.weeklyIntentionText ? "My weekly intention" : "Write my intention"}</span><span aria-hidden="true">›</span>
          </button>
        : props.weeklyIntentionMessage
          ? <button type="button" onClick={() => props.retryIntentions?.()}>Try loading my intention again</button>
          : <span role="status">Loading your intention…</span>}
    </div>}
    {props.progressView==="overview" && props.weeklyIntentionsLoaded && <React.Suspense fallback={null}><WeeklyReview write={props.goWriteWeeklyIntention}/></React.Suspense>}
    {props.progressView === "overview" && props.earnedBadges?.length > 0 && <section className="pl-mockup-achievements" aria-label="My achievements"><h2>My achievements</h2><div>{props.earnedBadges.map((item) => <div key={item.id} className="pl-mockup-achievement"><span aria-hidden="true">{item.badge}</span><b>{item.name}</b></div>)}</div></section>}
    {props.progressView === "overview" && <button type="button" className="pl-progress-plush-link" onClick={() => room ? room.open("Rewards") : props.onOpenPlush?.()} aria-label="My Plush & Rewards"><DesignIcon name="gift"/>My Plush & Rewards <span aria-hidden="true">›</span></button>}
    {props.progressView === "overview" && <details className="pl-extra-progress"><summary>Memories &amp; scrapbook</summary>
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
