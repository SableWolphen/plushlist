import { RoomContext } from "./room-context.jsx";
import { CHECKIN_MOODS } from "../mood-catalog.mjs";
import { reflectionPrompts } from "../reflection-prompts.mjs";

export function PromptChoices({ kind, date, prompt, choose }) {
  const options = React.useMemo(() => reflectionPrompts(kind,date), [kind,date]);
  const [shown, setShown] = React.useState(false);
  const [limit, setLimit] = React.useState(8);
  return <>
    <p className="pl-daily-prompt">{prompt || options[0]}</p>
    <button type="button" className="pl-daily-link" aria-expanded={shown} onClick={()=>setShown(!shown)}>{shown ? "Hide prompts" : "Browse prompts"}</button>
    {shown && <div className="pl-daily-prompt-list" role="group" aria-label="Choose a prompt">
      {options.slice(0,limit).map(text=><button key={text} type="button" aria-pressed={text===(prompt||options[0])} onClick={()=>{choose(text);setShown(false);}}>{text}</button>)}
      {limit<options.length && <button type="button" onClick={()=>setLimit(limit+8)}>Show more prompts</button>}
    </div>}
  </>;
}

const DAY_SIZES = [["full","Full"],["soft","Soft"],["tiny","Tiny"],["recovery","Recovery"],["rest","Rest"]];

export function DailyReflectionFlow({date, daySize, pendingDaySize, onDaySize, mood, onMood, moodReady, moodError, retryMood, loadJournal, draft, setDraft, savedPrompt, existingNote, saveJournal, close}) {
  const room=React.useContext(RoomContext);
  const [sizesOpen,setSizesOpen]=React.useState(false);
  const sizeButton=React.useRef(null);
  const dialog=React.useRef(null);
  const [step,setStep]=React.useState("mood");
  const [selected,setSelected]=React.useState(null);
  const [more,setMore]=React.useState(false);
  const [busy,setBusy]=React.useState(false);
  const [error,setError]=React.useState("");
  const [editing,setEditing]=React.useState(false);
  const [prompt,setPrompt]=React.useState("");
  const title=React.useRef(null);
  const closeRef=React.useRef(close);closeRef.current=close;
  const pending=React.useRef(false);
  const mounted=React.useRef(false);
  React.useEffect(()=>{
    mounted.current=true;
    const el=dialog.current;
    const launcher=document.activeElement;
    if (typeof el.showModal==="function") el.showModal();
    else {el.setAttribute("open","");document.documentElement.classList.add("pl-daily-fallback-open");}
    const back=event=>{
      if(event.type==="keydown"&&event.key!=="Escape")return;
      event.preventDefault();event.plushlifeHandled=true;event.stopImmediatePropagation();
      if(!pending.current)closeRef.current();
    };
    document.addEventListener("keydown",back,true);
    document.addEventListener("plushlife:back-request",back,true);
    return ()=>{document.removeEventListener("keydown",back,true);document.removeEventListener("plushlife:back-request",back,true);mounted.current=false;if(typeof el.close==="function")el.close(); else {el.removeAttribute("open");document.documentElement.classList.remove("pl-daily-fallback-open");} if(launcher?.isConnected)launcher.focus({preventScroll:true});};
  },[]);
  React.useEffect(()=>title.current?.focus({preventScroll:true}),[step]);
  async function next(withMood) {
    if(pending.current)return;
    pending.current=true;setBusy(true);setError("");
    try {
      if(withMood && selected && !(await onMood(selected))) { if(mounted.current)setError("Couldn’t save your mood. Try again or skip.");return; }
      if(!mounted.current)return;
      setStep("loading");
      const result=await loadJournal();
      if(mounted.current)setStep(result ? "journal" : "journalError");
    } catch {
      if(mounted.current){setError("Something didn’t save. Try again.");if(step!=="mood")setStep("journalError");}
    } finally {pending.current=false;if(mounted.current)setBusy(false);}
  }
  async function chooseSize(value) {
    if(pending.current||!moodReady||!onDaySize)return;
    pending.current=true;setBusy(true);setError("");
    try {
      const saved=await onDaySize(value);
      if(!mounted.current)return;
      if(saved){
        if(value==="rest")room?.rest();
        setSizesOpen(false);
        requestAnimationFrame(()=>sizeButton.current?.focus({preventScroll:true}));
      } else setError("Couldn’t finish saving your day size.");
    } catch {if(mounted.current)setError("Couldn’t finish saving your day size.");}
    finally {pending.current=false;if(mounted.current)setBusy(false);}
  }
  async function save() {
    if(pending.current||!draft.trim())return;
    pending.current=true;setBusy(true);setError("");
    try { if(await saveJournal(prompt)) {if(mounted.current)close();} else if(mounted.current)setError("Couldn’t save your journal. Your draft is still here."); }
    catch {if(mounted.current)setError("Couldn’t save your journal. Your draft is still here.");}
    finally {pending.current=false;if(mounted.current)setBusy(false);}
  }
  return <dialog className="pl-daily-flow" role="dialog" aria-modal="true" ref={dialog} aria-labelledby="pl-daily-title" onKeyDown={event=>{if(event.key==="Escape"&&typeof dialog.current?.showModal!=="function"&&!pending.current)close();}} onCancel={event=>{event.preventDefault();if(!pending.current)close();}}>
    <header><span>{step==="mood"?"1 OF 2":"2 OF 2"}</span><button type="button" aria-label="Close daily check-in" onClick={close} disabled={busy}>×</button></header>
    <img src="./assets/plushlife-mascot.svg" alt="" width="56" height="56"/>
    <h2 ref={title} tabIndex={-1} id="pl-daily-title">{step==="mood"?"How are you feeling today?":"Daily journal"}</h2>
    {error&&<p role="alert">{error}</p>}
    {step==="mood"&&<>
      <p>Pick what feels right.</p>
      <div className="pl-daily-moods" role="group" aria-label="Feelings">
        {CHECKIN_MOODS.slice(0,more?undefined:6).map(([id,face,label])=><button key={id} type="button" disabled={!moodReady||busy} aria-pressed={(selected||mood)===id} onClick={()=>{setSelected(id);setError("");}}><span aria-hidden="true">{face}</span>{label}</button>)}
      </div>
      {moodError&&<button type="button" onClick={retryMood} disabled={busy}>Retry loading your mood</button>}
      <button type="button" className="pl-daily-link" aria-expanded={more} onClick={()=>setMore(!more)}>{more?"Fewer feelings":"More feelings"}</button>
      {onDaySize&&<>
        <button type="button" ref={sizeButton} className="pl-daily-link" aria-expanded={sizesOpen} aria-controls={sizesOpen?"pl-daily-day-sizes":undefined} disabled={busy||!moodReady} onClick={()=>setSizesOpen(open=>!open)}>Day size · {pendingDaySize?"Save incomplete":DAY_SIZES.find(([id])=>id===daySize)?.[1]||"Full"}</button>
        {pendingDaySize&&<div role="status"><p>Today’s plan and Rest history may not match.</p><button type="button" className="pl-daily-link" disabled={busy||!moodReady} onClick={()=>chooseSize(pendingDaySize)}>Retry saving day size</button></div>}
        {sizesOpen&&<div id="pl-daily-day-sizes" className="pl-day-size-choices" role="group" aria-label="Choose your day size">
          {DAY_SIZES.map(([id,label])=><button key={id} type="button" data-plushlife-day-type={id} aria-pressed={!pendingDaySize&&daySize===id} disabled={busy} onClick={()=>chooseSize(id)}>{label}</button>)}
          <p>Rest counts without a penalty.</p>
        </div>}
      </>}
      <button type="button" className="pl-daily-main" disabled={busy||!moodReady||!(selected||mood)} onClick={()=>next(true)}>Continue</button>
      <button type="button" className="pl-daily-link" disabled={busy} onClick={()=>next(false)}>Skip mood</button>
      <button type="button" className="pl-daily-link" disabled={busy} onClick={close}>Not now</button>
    </>}
    {step==="loading"&&<p role="status">Opening your private journal…</p>}
    {step==="journalError"&&<><p role="alert">Couldn’t open the journal. Try again or skip.</p><button type="button" className="pl-daily-main" disabled={busy} onClick={()=>next(false)}>Try again</button></>}
    {step==="journal"&&existingNote&&!editing&&<>
      <p>You’ve already written today’s journal.</p>
      <button type="button" className="pl-daily-main" onClick={()=>setEditing(true)}>Edit today’s journal</button>
    </>}
    {step==="journal"&&(!existingNote||editing)&&<>
      <p>A little note, just for you.</p>
      <PromptChoices kind="daily" date={date} prompt={prompt||savedPrompt} choose={setPrompt}/>
      <textarea aria-label="Private journal entry" value={draft} maxLength={5000} onChange={e=>setDraft(e.target.value)} placeholder="Write a few words…" readOnly={busy} rows={3}/>
      <button type="button" className="pl-daily-main" onClick={save} disabled={busy||!draft.trim()}>{busy?"Saving…":"Save journal"}</button>
    </>}
    {step!=="mood"&&step!=="loading"&&<button type="button" className="pl-daily-link" disabled={busy} onClick={close}>Skip journal</button>}
  </dialog>;
}
