import { GoldStoryView, GoldSpacesView } from "./progress-gold-views.jsx";
import { readGrowthExperiment, writeGrowthExperiment } from "../progress-experiment-storage.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;
function deviceStorage() {
  try{return window.localStorage;}catch{return null;}
}

function pickExperiment(props) {
  const areas = Array.isArray(props.careAreas) ? props.careAreas.filter((area) => Number(area.possible) > 0) : [];
  const weakest = areas.slice().sort((a, b) => (Number(a.pct) || 0) - (Number(b.pct) || 0))[0];
  const strongest = areas.slice().sort((a, b) => (Number(b.pct) || 0) - (Number(a.pct) || 0))[0];
  const overall = Number(props.weeklyOverallPct) || 0;
  const essential = Number(props.weeklyEssentialPct) || 0;
  const delta = props.weekOverWeekDelta == null ? null : Number(props.weekOverWeekDelta) || 0;

  if (weakest && (Number(weakest.pct) || 0) < 55) {
    return {
      id: `lighter-${String(weakest.label || "space").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      icon: "🪶",
      title: `Make ${weakest.label} lighter`,
      action: `For one week, keep ${weakest.label} to the smallest useful version you can manage. Aim for fewer visible decisions, not a higher score.`,
      why: `${weakest.label} is your lowest current care area at ${weakest.pct}%. PlushLife wants to test whether reducing friction helps it feel easier to start.`,
      targetArea: weakest.label,
      baselineAreaPct: Number(weakest.pct) || 0,
      baselineOverallPct: overall,
      baselineEssentialPct: essential,
    };
  }

  if (strongest && (Number(strongest.pct) || 0) >= 65) {
    return {
      id: `anchor-${String(strongest.label || "space").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      icon: "🌱",
      title: `Borrow an anchor from ${strongest.label}`,
      action: `Choose one reliable cue from ${strongest.label} and place one small task immediately after it for the next week.`,
      why: `${strongest.label} is your steadiest current space at ${strongest.pct}%. PlushLife can test whether one familiar cue helps another task start more naturally.`,
      targetArea: strongest.label,
      baselineAreaPct: Number(strongest.pct) || 0,
      baselineOverallPct: overall,
      baselineEssentialPct: essential,
    };
  }

  if (delta != null && delta < -8) {
    return {
      id: "protect-essentials",
      icon: "💜",
      title: "Protect the tiny essentials",
      action: "For one week, keep only your most important essentials visually prominent and let bonus tasks stay truly optional.",
      why: `This week was ${Math.abs(delta)}% lighter than the previous one. PlushLife wants to test whether lowering visible load helps your core care recover without catch-up pressure.`,
      targetArea: null,
      baselineAreaPct: null,
      baselineOverallPct: overall,
      baselineEssentialPct: essential,
    };
  }

  return {
    id: "keep-visible-list-small",
    icon: "✨",
    title: "Keep the visible list small",
    action: "For one week, try keeping only about four important things visually prominent at once. Everything else can stay available without competing for attention.",
    why: "Your current week is steady enough for a low-risk experiment. PlushLife wants to learn whether fewer visible decisions makes starting feel easier.",
    targetArea: null,
    baselineAreaPct: null,
    baselineOverallPct: overall,
    baselineEssentialPct: essential,
  };
}

function findAreaPct(props, label) {
  if (!label) return null;
  const area = (Array.isArray(props.careAreas) ? props.careAreas : []).find((item) => item.label === label);
  return area ? Number(area.pct) || 0 : null;
}

function observedResult(experiment, props) {
  const currentOverall = Number(props.weeklyOverallPct) || 0;
  const currentEssential = Number(props.weeklyEssentialPct) || 0;
  const currentArea = findAreaPct(props, experiment.targetArea);
  const overallDelta = currentOverall - (Number(experiment.baselineOverallPct) || 0);
  const essentialDelta = currentEssential - (Number(experiment.baselineEssentialPct) || 0);
  const areaDelta = currentArea == null || experiment.baselineAreaPct == null ? null : currentArea - Number(experiment.baselineAreaPct);
  const signal = areaDelta != null ? areaDelta : Math.abs(essentialDelta) >= Math.abs(overallDelta) ? essentialDelta : overallDelta;
  const direction = signal >= 6 ? "better" : signal <= -6 ? "lower" : "steady";
  return { currentOverall, currentEssential, currentArea, overallDelta, essentialDelta, areaDelta, signal, direction };
}

function daysSince(timestamp) {
  if (!timestamp) return 0;
  return Math.max(0, Math.floor((Date.now() - Number(timestamp)) / DAY_MS));
}

function TinyButton({ children, onClick, primary = false }) {
  return <button type="button" onClick={onClick} style={{ minHeight: 42, padding: "7px 10px", borderRadius: 10, border: primary ? 0 : "1px solid #E4C878", background: primary ? "linear-gradient(135deg,#A961C7,#7770D9)" : "rgba(255,255,255,.9)", color: primary ? "white" : "#8A6711", fontWeight: 900, fontSize: 10.2, cursor: "pointer" }}>{children}</button>;
}

function PlushLab({ props }) {
  const owner=props.user?.id;
  const suggestion = React.useMemo(() => pickExperiment(props), [props.weeklyOverallPct, props.weeklyEssentialPct, props.weekOverWeekDelta, props.careAreas]);
  const [experiment, setExperiment] = React.useState(() => readGrowthExperiment(deviceStorage(),owner));
  const [failed,setFailed]=React.useState(false);
  const age = daysSince(experiment?.startedAt);
  const readyToReview = Boolean(experiment?.status === "running" && age >= 6);
  const observed = experiment ? observedResult(experiment, props) : null;

  const save = React.useCallback((next) => {
    const okay=writeGrowthExperiment(deviceStorage(),owner,next);
    setFailed(!okay);
    if(okay)setExperiment(next);
  }, [owner]);

  const start = React.useCallback(() => {
    save({ ...suggestion, status: "running", startedAt: Date.now(), feedback: null, completedAt: null });
  }, [save, suggestion]);

  const finish = React.useCallback((feedback) => {
    const result = observedResult(experiment, props);
    save({ ...experiment, status: "completed", feedback, completedAt: Date.now(), observed: result });
  }, [experiment, props, save]);

  const reset = React.useCallback(() => save(null), [save]);
  const current = experiment?.status === "running" ? experiment : suggestion;

  if(!owner)return null;
  return <section data-plush-gold-lab="true" style={{ marginTop: 9, borderRadius: 14, border: "1px solid #E6D58F", background: "linear-gradient(145deg,#FFFDF3,#FFF8E4)", boxShadow: "0 3px 10px rgba(151,112,173,.05)", padding: "11px 12px" }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
      <div style={{ minWidth: 0 }}><div style={{ fontSize: 12.8, fontWeight: 900, color: "#8D6710" }}>🧪 PlushLab</div><div style={{ marginTop: 2, fontSize: 9.7, lineHeight: 1.35, color: "#8E7B4A" }}>One small experiment to learn what actually helps. It stays with this profile on this device.</div></div>
      {experiment?.status === "running" && <span style={{ flexShrink: 0, fontSize: 9.3, fontWeight: 900, color: "#9A8656" }}>Day {Math.min(7, age + 1)} of 7</span>}
    </div>

    {failed&&<p role="alert">Couldn’t save to this device. Your experiment hasn’t changed.</p>}
    {!experiment && <>
      <div style={{ marginTop: 8, padding: "8px 9px", borderRadius: 10, background: "rgba(255,255,255,.72)", border: "1px solid #EEE0AE" }}>
        <div style={{ fontSize: 11.2, fontWeight: 900, color: "#493D2D" }}>{current.icon} {current.title}</div>
        <div style={{ marginTop: 3, fontSize: 10.3, lineHeight: 1.4, color: "#6F6247" }}>{current.action}</div>
        <details style={{ marginTop: 5 }}><summary style={{ minHeight: 32, display: "flex", alignItems: "center", cursor: "pointer", color: "#8A7B58", fontSize: 9.7, fontWeight: 900 }}>Why this experiment?</summary><div style={{ padding: "2px 0 4px", fontSize: 9.7, lineHeight: 1.4, color: "#8A7B58" }}>{current.why}</div></details>
      </div>
      <div style={{ marginTop: 7 }}><TinyButton primary onClick={start}>Try this for a week</TinyButton></div>
    </>}

    {experiment?.status === "running" && <div style={{ marginTop: 8, padding: "8px 9px", borderRadius: 10, background: "rgba(255,255,255,.72)", border: "1px solid #EEE0AE" }}>
      <div style={{ fontSize: 11.1, fontWeight: 900, color: "#493D2D" }}>{experiment.icon} {experiment.title}</div>
      <div style={{ marginTop: 3, fontSize: 10.2, lineHeight: 1.38, color: "#6F6247" }}>{experiment.action}</div>
      {!readyToReview && <div style={{ marginTop: 6, fontSize: 9.5, lineHeight: 1.35, color: "#8A7B58" }}>Nothing extra to track. Use PlushLife normally and it will compare the starting point with what happens.</div>}
      {readyToReview && <div style={{ marginTop: 7, paddingTop: 7, borderTop: "1px solid #EFE4BC" }}>
        <div style={{ fontSize: 10.4, fontWeight: 900, color: "#69552B" }}>Did this actually help?</div>
        <div style={{ marginTop: 3, fontSize: 9.7, lineHeight: 1.38, color: "#8A7B58" }}>{observed?.direction === "better" ? "The numbers moved in a helpful direction too, but your experience gets the final say." : observed?.direction === "lower" ? "The numbers were lower, but that does not automatically mean the experiment failed. How it felt matters." : "The numbers stayed fairly steady, so your own experience is especially useful here."}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 7 }}><TinyButton primary onClick={() => finish("helped")}>💜 Helped</TinyButton><TinyButton onClick={() => finish("neutral")}>🙂 Not sure</TinyButton><TinyButton onClick={() => finish("too_much")}>🪶 Too much</TinyButton></div>
      </div>}
    </div>}

    {experiment?.status === "completed" && <>
      <div style={{ marginTop: 8, padding: "8px 9px", borderRadius: 10, background: "rgba(255,255,255,.76)", border: "1px solid #EEE0AE" }}>
        <div style={{ fontSize: 10.8, fontWeight: 900, color: "#69552B" }}>✨ What PlushLife learned</div>
        <div style={{ marginTop: 4, fontSize: 10.3, lineHeight: 1.4, color: "#6F6247" }}>{experiment.feedback === "helped" ? `You said “${experiment.title}” helped, so similar adjustments can get a little more weight in future suggestions.` : experiment.feedback === "too_much" ? `You said “${experiment.title}” felt like too much, so PlushLife can favor gentler options next time.` : `You were not sure whether “${experiment.title}” helped, so PlushLife will keep it as weak evidence instead of a rule.`}</div>
        {experiment.observed && <details style={{ marginTop: 5 }}><summary style={{ minHeight: 32, display: "flex", alignItems: "center", cursor: "pointer", color: "#8A7B58", fontSize: 9.5, fontWeight: 900 }}>See what changed</summary><div style={{ paddingBottom: 3, fontSize: 9.5, lineHeight: 1.38, color: "#8A7B58" }}>Essentials {experiment.observed.essentialDelta >= 0 ? "+" : ""}{experiment.observed.essentialDelta}% · overall {experiment.observed.overallDelta >= 0 ? "+" : ""}{experiment.observed.overallDelta}%{experiment.observed.areaDelta != null ? ` · ${experiment.targetArea} ${experiment.observed.areaDelta >= 0 ? "+" : ""}${experiment.observed.areaDelta}%` : ""}. Context, not proof.</div></details>}
      </div>
      <div style={{ marginTop: 7 }}><TinyButton onClick={reset}>Choose another experiment</TinyButton></div>
    </>}
  </section>;
}

export function GoldStoryExperience(props) {
  return <><GoldStoryView {...props} /><details className="pl-design-card"><summary style={{minHeight:44,cursor:"pointer",fontWeight:800}}>Try a small change</summary><PlushLab key={props.user?.id} props={props} /></details></>;
}

export function GoldSpacesExperience(props) {
  return <><GoldSpacesView {...props} /><details className="pl-design-card"><summary style={{minHeight:44,cursor:"pointer",fontWeight:800}}>Try a small change</summary><PlushLab key={props.user?.id} props={props} /></details></>;
}