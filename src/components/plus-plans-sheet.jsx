import { plusBuyingOpen } from "../plush-gold.js";

const LazyPlusPurchasePanel = React.lazy(() => import("./plus-purchase-panel.jsx")
  .then(module => ({default:module.PlusPurchasePanel})));

function androidStoreAvailable() {
  return typeof window !== "undefined" && !!window.Capacitor?.Plugins?.PlushBilling;
}

export function plusPlansAvailable(user) {
  return !!user?.id && plusBuyingOpen(user) && androidStoreAvailable();
}

// Use the same purchase and restore controls as Settings. Viewing this
// sheet does not initiate checkout or change the app's launch gates.
export function PlusPlansSheet({user,supabaseClient,onClose}) {
  const dialog=React.useRef(null);
  const title=React.useId();
  const close=React.useRef(null);
  const available=!!supabaseClient&&plusPlansAvailable(user);
  React.useEffect(()=>{
    const node=dialog.current;
    if(!node)return;
    const previous=document.activeElement;
    if(typeof node.showModal==="function") node.showModal();
    else node.setAttribute("open","");
    close.current?.focus({preventScroll:true});
    return ()=>{
      if(node.open&&typeof node.close==="function")node.close();
      requestAnimationFrame(()=>previous?.isConnected&&previous.focus({preventScroll:true}));
    };
  },[]);
  return <dialog ref={dialog} aria-labelledby={title} className="pl-task-edit-dialog pl-plus-plans-dialog"
    onCancel={e=>{e.preventDefault();onClose();}}>
    <div className="pl-task-edit-paper">
      <header className="pl-task-edit-head">
        <h2 id={title}>{available?"PlushLife Plus plans":"About PlushLife Plus"}</h2>
        <button ref={close} type="button" className="pl-task-edit-close" aria-label="Close Plus plans" onClick={onClose}>×</button>
      </header>
      <div className="pl-task-edit-scroll">
        <p className="pl-plus-plan-intro">Take a closer look at your routines and make Plush’s room your own.</p>
        <ul className="pl-plus-plan-benefits">
          <li><strong>Habit Deep Dive</strong> · Compare your saved Progress patterns.</li>
          <li><strong>More outfits and room décor</strong> · Preview Plus collections in the Stitch Shop.</li>
          <li><strong>Extra themes</strong> · Try a different look before applying it.</li>
        </ul>
        <p className="pl-plus-plan-free"><strong>Always free:</strong> Today, Plan, daily care, urgent help, human Guardian support, journals and saved history.</p>
        {available?<React.Suspense fallback={<p role="status">Loading plans…</p>}>
          <LazyPlusPurchasePanel key={user.id} user={user} supabaseClient={supabaseClient}/>
        </React.Suspense>:<p>{androidStoreAvailable()?"Purchases aren’t open for this account. You can still explore the preview.":"You can preview Plus here. Plans and purchase restoration are handled in the Android app when available."}</p>}
        {!androidStoreAvailable() && <a className="pl-plus-play-link" href="https://play.google.com/store/apps/details?id=com.PlushLife" target="_blank" rel="noopener noreferrer">View PlushLife on Google Play</a>}
      </div>
    </div>
  </dialog>;
}
