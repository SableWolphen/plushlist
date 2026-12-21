import { PLUS_SUMMARY, PLUS_THEME_COPY, PLUS_WITHOUT, plusBuyingOpen } from "../plush-gold.js";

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
    <style>{`
      .pl-plus-value,.pl-plus-membership-features li{padding:11px;border:1px solid var(--pl-theme-line);border-radius:14px;background:var(--pl-theme-surface-2)}
      .pl-plus-value>span{font-size:.75rem;font-weight:800;color:var(--pl-theme-muted)}
      .pl-plus-value h3,.pl-plus-value p{margin:2px 0}
      .pl-plus-included-title{font-size:1rem;margin:11px 0 5px}
      .pl-plus-membership-features{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
      .pl-plus-membership-features li{background:var(--pl-theme-surface);overflow-wrap:anywhere}
      .pl-plus-membership-features :is(strong,span){display:block}
    `}</style>
    <div className="pl-task-edit-paper">
      <header className="pl-task-edit-head">
        <h2 id={title}>{available?"PlushLife Plus plans":"About PlushLife Plus"}</h2>
        <button ref={close} type="button" className="pl-task-edit-close" aria-label="Close Plus plans" onClick={onClose}>×</button>
      </header>
      <div className="pl-task-edit-scroll">
        <section className="pl-plus-value" aria-label="Featured Plus benefit" aria-description={PLUS_SUMMARY}>
          <span>Featured</span>
          <h3>Understand your week</h3>
          <p>Weekly recaps, mood and habit patterns, and month comparisons in Deep Dive.</p>
        </section>
        <h3 className="pl-plus-included-title">Also included with Plus</h3>
        <ul className="pl-plus-membership-features">
          <li><strong>Outfits &amp; room décor</strong><span>Preview Plus collections in the Stitch Shop.</span></li>
          <li><strong>Extra themes</strong><span>{PLUS_THEME_COPY}</span></li>
        </ul>
        <p className="pl-plus-plan-free">{PLUS_WITHOUT}</p>
        {available?<React.Suspense fallback={<p role="status">Loading plans…</p>}>
          <LazyPlusPurchasePanel key={user.id} user={user} supabaseClient={supabaseClient}/>
        </React.Suspense>:<p>{androidStoreAvailable()?"Purchases aren’t open for this account. You can still explore the preview.":"You can preview Plus here. Plans and purchase restoration are handled in the Android app when available."}</p>}
        {!androidStoreAvailable() && <a className="pl-plus-play-link" href="https://play.google.com/store/apps/details?id=com.PlushLife" target="_blank" rel="noopener noreferrer">View PlushLife on Google Play</a>}
      </div>
    </div>
  </dialog>;
}
