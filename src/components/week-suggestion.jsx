import { goals, minutes, localPlan } from "../week-options.mjs";
const endpoint = "https://plushlife.plushlife-app.workers.dev/api/week-plan";

export function WeekSuggestion({client, account, draft, apply, disabled}) {
  const [expanded,expand]=React.useState(false);
  const [enabled, enable] = React.useState(false);
  const [goal, choose] = React.useState(goals[0]);
  const [time, change] = React.useState(10);
  const [pending, wait] = React.useState(false);
  const [plan, preview] = React.useState("");
  const [error, warn] = React.useState("");
  React.useEffect(() => {
    if (!account || !expanded) return;
    const controller = new AbortController();
    fetch(endpoint + "?status", {method:"POST", signal:controller.signal})
      .then(r => r.json()).then(data => enable(data.enabled === true)).catch(() => {});
    return () => controller.abort();
  }, [account,expanded]);

  async function generate() {
    wait(true);
    warn("");
    preview("");
    try {
      const {data:{session}} = await client.auth.getSession();
      if (!session || session.user.id !== account) throw Error();
      const response = await fetch(endpoint, {
        method:"POST", signal:AbortSignal.timeout(35000),
        headers:{"Content-Type":"application/json", Authorization:"Bearer " + session.access_token},
        body:JSON.stringify({goal, minutes:time})
      });
      if (response.status === 409) return warn("Today’s AI limit has been reached. Try a suggestion on this device.");
      if (response.status === 429) return warn("Please wait a minute before trying again.");
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!data.plan) throw Error();
      preview(data.plan);
    } catch { warn("Couldn’t get a suggestion. Your draft is unchanged. Try again or write your own."); }
    finally { wait(false); }
  }
  const full = [draft.trim(),plan].filter(Boolean).join("\n\n").length > 2000;
  return <details className="pl-week-lookback" onToggle={e=>expand(e.currentTarget.open)}>
    <summary>Help me plan my week</summary>
    <fieldset disabled={disabled || pending} style={{border:0, padding:0, display:"grid", gap:10, minWidth:0}}>
      <label>My goal <select value={goal} onChange={e => { choose(e.target.value); preview(""); }}>
        {goals.map(g => <option key={g}>{g}</option>)}</select></label>
      <label>Time per day <select value={time} onChange={e => { change(Number(e.target.value)); preview(""); }}>
        {minutes.map(m => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      <button type="button" onClick={()=>{warn("");preview(localPlan(goal,time))}}>Suggest on this device</button>
      {enabled && <><p>Only these two choices go to OpenAI. Your draft and history stay private. Review the suggestion before saving.</p>
      <button type="button" onClick={generate}>{pending ? "Planning…" : "Send choices to OpenAI"}</button></>}
      <div role="status" style={{whiteSpace:"pre-wrap"}}>{error || plan}</div>
      {plan && <button type="button" disabled={full} onClick={() => { apply([draft.trim(),plan].filter(Boolean).join("\n\n")); preview(""); }}>
        {full ? "Shorten your draft to add this" : "Add to my draft"}</button>}
    </fieldset>
  </details>;
}
