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
  return <dialog ref={dialog} aria-labelledby={title} className="pl-task-edit-dialog"
    onCancel={e=>{e.preventDefault();onClose();}}>
    <div className="pl-task-edit-paper">
      <header className="pl-task-edit-head">
        <h2 id={title}>{available?"PlushLife Plus plans":"About PlushLife Plus"}</h2>
        <button ref={close} type="button" className="pl-task-edit-close" aria-label="Close Plus plans" onClick={onClose}>×</button>
      </header>
      <div className="pl-task-edit-scroll">
        <p>Get deeper Progress insights and exclusive Stitch Shop collections. You don’t need Plus for your calendar, history, or journals.</p>
        {available?<React.Suspense fallback={<p role="status">Loading plans…</p>}>
          <LazyPlusPurchasePanel key={user.id} user={user} supabaseClient={supabaseClient}/>
        </React.Suspense>:<p>{androidStoreAvailable()?"Purchases aren’t open for this account. You can still explore the preview.":"You can preview Plus here. Plans and purchase restoration are handled in the Android app when available."}</p>}
      </div>
    </div>
  </dialog>;
}
