import { WelcomeSensory } from "./welcome-sensory.jsx";
import { DialogLayer } from "./dialog-layer.jsx";
import { WelcomeRoom } from "./room-context.jsx";

export const STARTER_STEPS = ["Drink water", "Brush my teeth", "Make my bed", "Take three breaths", "Short walk", "Stretch for 2 minutes"];

// One list drives the counter, the Add/Enter controls and the final submission.
// A draft counts toward the limit even before the person presses Add.
export function starterList(values) {
  const unique = new Map();
  for (const value of values) {
    const task = value.trim().replace(/\s+/g, " ").slice(0, 140);
    const key = task.toLowerCase();
    if (task && !unique.has(key)) unique.set(key, task);
    if (unique.size === 3) break;
  }
  return [...unique.values()];
}

function StarterPicks({ picks, setPicks, draft, setDraft, tasks, daily, setDaily }) {
  const duplicate = !!draft.trim() && tasks.length === picks.length;
  const add = () => {
    if (!draft.trim() || duplicate || picks.length === 3) return;
    setPicks(tasks);
    setDraft("");
  };
  return <section className="pl-welcome-tasks" aria-label="First tasks">
    <div className="pl-welcome-row">
      <strong>First tasks (optional)</strong>
      <span aria-live="polite">{tasks.length} of 3</span>
    </div>
    {picks.map(task => <div key={task} className="pl-welcome-row pl-welcome-pick">
      <span>{task}</span>
      <button type="button" aria-label={"Remove " + task} onClick={() => setPicks(picks.filter(item => item !== task))}>×</button>
    </div>)}
    {picks.length < 3 && <div className="pl-welcome-row">
      <input id="welcome-task" value={draft} onChange={event => setDraft(event.target.value)} maxLength={140}
        placeholder="e.g. Walk the dog" aria-label="Write your own first task" enterKeyHint="done"
        onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent?.isComposing) { event.preventDefault(); add(); } }}/>
      <button type="button" disabled={!draft.trim() || duplicate} onClick={add}>Add</button>
    </div>}
    {duplicate ? <small role="status">Already on your list. We’ll save it once.</small>
      : picks.length === 3 ? <small>Remove a task to pick another.</small>
      : draft.trim() && <small>Tap “Let’s begin” to save this task.</small>}
    {tasks.length < 3 && <details>
      <summary>Choose from ideas</summary>
      <div className="pl-welcome-ideas" role="group" aria-label="Choose your first tasks">
        {STARTER_STEPS.map(task => <button type="button" key={task}
          disabled={tasks.some(item => item.toLowerCase() === task.toLowerCase())}
          onClick={() => setPicks([...picks, task])}>{task}</button>)}
      </div>
    </details>}
    {tasks.length > 0 && <label className="pl-welcome-row">When?
      <select aria-label="When to do these tasks" value={daily ? "daily" : "once"} onChange={event => setDaily(event.target.value === "daily")}>
        <option value="once">Today only</option>
        <option value="daily">Every day</option>
      </select>
    </label>}
  </section>;
}

export function GentleOnboarding({ plushName, onSavePlushName, name, onName, reason, onReason, mode, onMode, onFinish, onClose, busy, message, invitationCount=0, hasTasks=false, sensoryPreferences }) {
  const guardian = mode === "supporter";
  // The welcome dialog is keyed by account. Changing roles keeps an unfinished
  // draft here, but a Guardian never submits it and another account never sees it.
  const [picks, setPicks] = React.useState([]);
  const [draft, setDraft] = React.useState("");
  const [daily, setDaily] = React.useState(false);
  const [sensory, setSensory] = React.useState({});
  const changeSensory = (key,value)=>setSensory(old=>({...old,[key]:value}));
  const tasks = starterList([...picks, draft]);
  React.useEffect(() => { if (!tasks.length) setDaily(false); }, [tasks.length]);
  const [pet, setPet] = React.useState("");
  const [savingPet, setSavingPet] = React.useState(false);
  const [petError, setPetError] = React.useState("");
  const submit = async event => {
    event.preventDefault();
    if (!name.trim() || busy || savingPet) return;
    if (!guardian && pet.trim() && pet.trim() !== plushName) {
      setSavingPet(true);
      let saved = false;
      try { saved = await onSavePlushName?.(pet.trim()); }
      catch { saved = false; }
      finally { setSavingPet(false); }
      if (!saved) { setPetError("Couldn’t save the plush name. Retry or clear it to continue."); return; }
    }
    await onFinish(guardian || hasTasks ? {sensory} : { tasks, daily, sensory });
  };
  return <DialogLayer aria-labelledby="gentle-welcome-title" className="pl-welcome">
    <form onSubmit={submit}>
      {onClose && <button type="button" aria-label="Close welcome" disabled={busy || savingPet} onClick={onClose}>×</button>}
      <fieldset disabled={busy || savingPet}>
        <div className="pl-welcome-row pl-welcome-title">
          <img src="./assets/plushlife-mascot.svg" width="56" height="56" alt=""/>
          <div><h2 id="gentle-welcome-title">Let’s start small.</h2><span>A little space for you and your day. You can explore everything else later.</span></div>
        </div>
        <label>What should we call you?
          <input required autoComplete="nickname" value={name} onChange={event => onName(event.target.value)} maxLength={40} placeholder="Your name or nickname"/>
        </label>
        {guardian ? <div>
          <h3>You’re here as a Guardian.</h3>
          <p>Someone you know can invite you to support them. Sign in with the email they used and accept their invitation in PlushLife. They choose what you can see.</p>
          {invitationCount > 0 && <p>{invitationCount} invitation{invitationCount === 1 ? "" : "s"} waiting.</p>}
        </div> : <>
          {hasTasks ? <p>Your tasks are already saved. You can edit them in Plan.</p>
            : <StarterPicks {...{picks, setPicks, draft, setDraft, tasks, daily, setDaily}}/>}
          <details className="pl-welcome-options">
            <summary>Personalize your day and plush</summary>
            <fieldset>
              <legend>What would help today? (optional)</legend>
              <div className="pl-welcome-reasons">
                {[["focus","Getting started"],["burnout","A gentler day"],["general","Daily routines"]].map(([value, label]) =>
                  <button key={value} type="button" aria-pressed={reason === value} onClick={() => onReason(reason === value ? null : value)}>{label}</button>)}
              </div>
            </fieldset>
            {(onSavePlushName || pet) && <label>Plush name (optional)
              <input maxLength={40} value={pet} placeholder={plushName || "Your plush"} onChange={event => {setPet(event.target.value); setPetError("");}}/>
            </label>}
            <WelcomeRoom/>
          </details>
          {petError && <p role="alert">{petError}</p>}
        </>}
        <WelcomeSensory preferences={sensoryPreferences} changes={sensory} onChange={changeSensory}/>
        {message && <p role="status">{message}</p>}
        <button type="submit" disabled={busy || savingPet || !name.trim()}>{busy || savingPet ? "Opening your space…" : guardian ? "Open Guardian invitations" : "Let’s begin"}</button>
        <button type="button" className="pl-welcome-role" onClick={() => onMode(guardian ? "cozy" : "supporter")}>{guardian ? "I’m here for myself" : "Here to support someone? Guardian invitations"}</button>
        {!guardian && <details>
          <summary>How PlushLife works</summary>
          <p><strong>Today</strong> shows your next task. <strong>Plan</strong> is where you add or change tasks and habits.</p>
          <p><strong>Care</strong> has tools to help you take a break. <strong>Progress</strong> shows your wins and rewards.</p>
          <p>Your plush cheers you on. Use <strong>Guardian</strong> to invite a real person and choose what they can see.</p>
          <p>You can change your tasks and explore other tools whenever you’re ready.</p>
        </details>}
      </fieldset>
    </form>
  </DialogLayer>;
}
