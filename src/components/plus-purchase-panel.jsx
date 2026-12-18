import { planFromEntitlementRows } from '../subscription-policy.mjs';
import { plusBuyingOpen } from '../plush-gold.js';

const PLAN_NAMES = { 'plus-monthly': ['Monthly','month'], 'plus-yearly': ['Yearly','year'] };

// A keyed inner panel and scoped async operations prevent a former
// account's price, completion, or entitlement migrating to the next one.
export function PlusPurchasePanel({ user, supabaseClient }) {
  const owner = user?.id;
  if (!owner || !plusBuyingOpen(user)) return <div className="pl-plus-availability"><p role="status">Purchases aren’t open for this account.</p></div>;
  return <OwnPlusStore key={owner} owner={owner} supabaseClient={supabaseClient}/>;
}

function OwnPlusStore({ owner, supabaseClient }) {
  const billing = window.PlushLifeBilling?.getBillingProvider?.();
  const nativeAvailable = window.Capacitor?.getPlatform?.() === 'android' && Boolean(window.Capacitor?.Plugins?.PlushBilling);
  const live = React.useRef(false);
  const inFlight = React.useRef(false);
  const [plans, setPlans] = React.useState(null);
  const [status, setStatus] = React.useState('checking');
  const [member, setMember] = React.useState(false);
  const [busy, setBusy] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [purchasePending, setPurchasePending] = React.useState(false);
  const [retry, setRetry] = React.useState(0);

  const readMember = React.useCallback(async (deps) => {
    const rows = await billing.getCheckoutEntitlements(deps);
    if (!deps.isCurrent()) throw new Error('This PlushLife account changed.');
    const active = planFromEntitlementRows(rows) === 'plushplus';
    setMember(active);
    setStatus('ready');
    if (active) setPurchasePending(false);
    return active;
  }, [billing]);

  const currentDeps = () => ({ supabase: supabaseClient, userId: owner, enabled: true, isCurrent: () => live.current });
  React.useEffect(() => {
    live.current = true;
    let valid = true;
    const deps = { supabase: supabaseClient, userId: owner, enabled: true, isCurrent: () => valid && live.current };
    setStatus('checking');
    Promise.resolve().then(() => readMember(deps)).catch(() => {
      if (deps.isCurrent()) setStatus('unavailable');
    });
    return () => { valid = false; live.current = false; };
  }, [readMember, owner, supabaseClient, retry]);

  async function run(label, operation) {
    if (!billing || !live.current || inFlight.current) return;
    const deps = currentDeps();
    inFlight.current = true;
    setBusy(label);
    setMessage('');
    try { await operation(deps); }
    catch (error) { if (deps.isCurrent()) setMessage(error?.message || 'Couldn’t finish in Google Play just now.'); }
    finally {
      inFlight.current = false;
      if (deps.isCurrent()) setBusy('');
    }
  }

  const checkPlayPrices = () => run('prices', async deps => {
    setPlans(null);
    if (await readMember(deps)) return;
    const quotes = await billing.getProducts(deps);
    if (!deps.isCurrent()) return;
    setPlans(quotes);
    if (!quotes.length) setMessage('No Plus plans are available from Google Play right now.');
  });

  const buy = quote => run(quote.basePlanId, async deps => {
    setPlans(null);
    // An unexpected error after starting may mean Play accepted a purchase.
    // Restore can safely verify; do not keep a repeat Buy action available.
    setPurchasePending(true);
    let result;
    try { result = await billing.purchase(quote, deps); }
    catch (error) {
      if (deps.isCurrent() && error?.code === 'purchase_not_started') setPurchasePending(false);
      throw error;
    }
    if (!deps.isCurrent()) return;
    if (result.status === 'cancelled') {
      setPurchasePending(false);
      setMessage('No purchase made.');
    } else if (result.status === 'pending') {
      setMessage('Google Play is still processing this payment. Try Restore purchase once it finishes.');
    } else {
      const active = await readMember(deps);
      if (active) setMessage('PlushLife Plus is confirmed for this account.');
      else setMessage('Plus isn’t confirmed yet. Don’t buy again. Try Restore purchase.');
    }
  });

  const restore = () => run('restore', async deps => {
    const result = await billing.restorePurchases(deps);
    if (!deps.isCurrent()) return;
    if (await readMember(deps)) setMessage('PlushLife Plus is confirmed for this account.');
    else if (result.foundCount === 0) {
      setPurchasePending(false);
      setMessage('No Plus purchase was found in Google Play on this device.');
    } else setMessage('A Play purchase was found but Plus isn’t confirmed for this account.');
  });

  return <section className="pl-plus-availability" aria-label="Get PlushLife Plus" data-plus-purchase={nativeAvailable ? 'android' : 'web'}>
    {status === 'checking' ? <p role="status">Checking your Plus access…</p> : status === 'unavailable' ? (
      <><p role="status">Couldn’t check Plus access. No purchase can start from here.</p><button type="button" onClick={()=>setRetry(value=>value+1)}>Retry access check</button></>
    ) : member ? (
      <><p role="status"><strong>PlushLife Plus is on for this account.</strong></p>
      {nativeAvailable && <button type="button" className="pl-plus-purchase" disabled={Boolean(busy)} onClick={()=>run('manage',deps=>billing.manageSubscription(deps))}>Manage subscription</button>}</>
    ) : !nativeAvailable ? (
      <p role="status">Google Play plans can be checked in the PlushLife Android app if buying is available for your account.</p>
    ) : (
      <>
        {!purchasePending && <button type="button" className="pl-plus-back" disabled={Boolean(busy)} onClick={checkPlayPrices}>{busy === 'prices' ? 'Checking prices…' : 'Check Google Play prices'}</button>}
        {plans?.map(item => <button type="button" key={item.basePlanId} className="pl-plus-purchase" disabled={Boolean(busy)} onClick={()=>buy(item)}>
          {PLAN_NAMES[item.basePlanId][0]} · {item.price} ({item.currencyCode}) every {PLAN_NAMES[item.basePlanId][1]}
        </button>)}
        {plans?.length > 0 && <p className="pl-studio-muted" style={{ fontSize: 12 }}>Paid through Google Play. Renews at the displayed price and interval until canceled in Google Play.</p>}
        <button type="button" className="pl-plus-back" disabled={Boolean(busy)} onClick={restore}>{busy === 'restore' ? 'Checking…' : 'Restore purchase'}</button>
      </>
    )}
    {message && <p role="status" aria-live="polite">{message}</p>}
  </section>;
}
