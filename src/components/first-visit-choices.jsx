export function FirstVisitChoices({selectSoft, canSave, onClose}) {
  const dialog = React.useRef(null);
  const [end,setEnd] = React.useState(0);
  const [remaining,setRemaining] = React.useState(60);
  const [saving,setSaving] = React.useState(false);
  const [failure,setFailure] = React.useState(false);
  const busy = React.useRef(false);
  const resetHeading=React.useRef(null);
  React.useEffect(()=>{
    const el=dialog.current;
    if (el && typeof el.showModal==="function") {
      if(!el.open)el.showModal();
    }else el?.setAttribute("open","");
    return ()=>el?.close?.();
  },[]);
  React.useEffect(()=>{
    if(!end)return;
    resetHeading.current?.focus();
    const timer=setInterval(()=>setRemaining(Math.max(0,Math.ceil((end-Date.now())/1000))),250);
    return ()=>clearInterval(timer);
  },[end]);
  async function soft(){
    if(busy.current || !canSave)return;
    busy.current=true;
    setFailure(false);
    setSaving(true);
    try { if(await selectSoft())onClose(); else setFailure(true); }
    catch {setFailure(true);}
    finally {busy.current=false;setSaving(false);}
  }
  const close=()=>{if(!busy.current)onClose();};
  return <dialog ref={dialog} role="dialog" aria-modal="true" className="pl-daily-flow" aria-labelledby="pl-first-visit-heading"
    onCancel={event=>{event.preventDefault();close();}}>
    <h2 id="pl-first-visit-heading" ref={resetHeading} tabIndex={-1}>{end ? "60-second Reset" : "How would you like to start?"}</h2>
    {end ? <>
      <p>{remaining ? "Feel your feet or your seat. Notice one thing you can see, one thing you can hear, and one thing you can touch. There’s no rush." : "You took a little time for yourself."}</p>
      <p aria-hidden="true">{remaining ? remaining+" seconds" : "All done"}</p>
      {!remaining&&<p role="status">Reset complete</p>}
      <button className="pl-daily-main" onClick={close}>{remaining ? "End and go to Today" : "Go to Today"}</button>
    </> : <>
      <p>Try something gentle, or go straight to your list.</p>
      <button className="pl-daily-main" disabled={!canSave||saving} onClick={soft}>{saving ? "Saving…" : "Try a Soft Day"}</button>
      <button className="pl-daily-link" disabled={saving} onClick={()=>setEnd(Date.now()+60000)}>Try a 60-second Reset</button>
      <button className="pl-daily-link" disabled={saving} onClick={close}>Skip to Today</button>
      {failure&&<p role="alert">Soft Day couldn’t finish saving. Try again, or continue to Today.</p>}
    </>}
  </dialog>;
}
