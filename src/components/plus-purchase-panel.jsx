import { planFromEntitlementRows } from '../subscription-policy.mjs';
import { plusBuyingOpen } from '../plush-gold.js';

// Buying, restoring and managing PlushLife Plus. Rendered only when
// PLUSH_GOLD_BILLING_ENABLED is true (src/plush-gold.js), which it is not
// today. Never says Plus is on until the server has confirmed the purchase
// with Google and the entitlements row reads back as active.

const PERIOD_WORDS = { P1W: 'week', P1M: 'month', P3M: '3 months', P6M: '6 months', P1Y: 'year' };
const PLAN_NAMES = { 'plus-monthly': 'Monthly', 'plus-yearly': 'Yearly' };

function periodWord(period) {
  return PERIOD_WORDS[period] || 'period';
}

export function PlusPurchasePanel({ user, supabaseClient }) {
  const billing = window.PlushLifeBilling?.getBillingProvider?.();
  // Shown only when buying is open for this account (everyone, or a tester).
  const deps = { supabase: supabaseClient, userId: user?.id, enabled: plusBuyingOpen(user) };
  const [plans, setPlans] = React.useState([]);
  const [plan, setPlan] = React.useState('free');
  const [busy, setBusy] = React.useState('');
  const [message, setMessage] = React.useState('');
  const nativeAvailable = Boolean(window.Capacitor?.Plugins?.PlushBilling);

  const readStatus = React.useCallback(async () => {
    if (!billing || !user) return;
    try {
      const rows = await billing.getSubscriptionStatus(deps);
      setPlan(planFromEntitlementRows(rows));
    } catch (_error) { /* keep the last known plan */ }
  }, [billing, user?.id, supabaseClient]);

  React.useEffect(() => {
    let cancelled = false;
    readStatus();
    if (billing && nativeAvailable && user) {
      billing.getProducts(deps)
        .then((list) => { if (!cancelled) setPlans(list); })
        .catch(() => { if (!cancelled) setMessage('Plans couldn’t load from Google Play just now.'); });
    }
    return () => { cancelled = true; };
  }, [user?.id, nativeAvailable]);

  const buy = async (basePlanId) => {
    if (!billing || busy) return;
    setBusy(basePlanId);
    setMessage('');
    try {
      const result = await billing.purchase(basePlanId, deps);
      if (result.status === 'cancelled') setMessage('No purchase made.');
      else if (result.status === 'pending') setMessage('Google Play is still processing this payment. Plus turns on once it goes through.');
      else if (result.success) { setPlan('plushplus'); setMessage('Thank you! PlushLife Plus is on.'); }
      else setMessage('We couldn’t confirm the purchase yet. Try Restore purchase in a moment.');
    } catch (error) {
      setMessage(error?.message || 'The purchase didn’t finish.');
    } finally {
      setBusy('');
      readStatus();
    }
  };

  const restore = async () => {
    if (!billing || busy) return;
    setBusy('restore');
    setMessage('');
    try {
      const result = await billing.restorePurchases(deps);
      setMessage(result.success ? 'PlushLife Plus is restored.' : 'No PlushLife Plus purchase found on this Google account.');
    } catch (error) {
      setMessage(error?.message || 'Couldn’t restore just now.');
    } finally {
      setBusy('');
      readStatus();
    }
  };

  const manage = async () => {
    try { await billing.manageSubscription(deps); } catch (error) { setMessage(error?.message || 'Couldn’t open Google Play.'); }
  };

  if (!user) return <div className="pl-plus-availability"><p role="status">Sign in to get PlushLife Plus.</p></div>;
  if (!nativeAvailable) {
    return <div className="pl-plus-availability" data-plus-purchase="web">
      <p role="status">{plan === 'plushplus' ? 'PlushLife Plus is on for your account.' : 'You can get PlushLife Plus in the PlushLife Android app.'}</p>
    </div>;
  }

  return <section className="pl-plus-availability" aria-label="Get PlushLife Plus" data-plus-purchase="android">
    {plan === 'plushplus' ? (
      <>
        <p role="status"><strong>PlushLife Plus is on.</strong> Thank you for supporting PlushLife.</p>
        <button type="button" className="pl-plus-purchase" onClick={manage}>Manage subscription</button>
      </>
    ) : (
      <>
        {plans.length === 0 && !message && <p role="status">Loading plans…</p>}
        {plans.map((item) => (
          <button type="button" key={item.basePlanId} className="pl-plus-purchase" disabled={Boolean(busy)} onClick={() => buy(item.basePlanId)}>
            {busy === item.basePlanId ? 'Opening Google Play…' : `${PLAN_NAMES[item.basePlanId] || 'Plus'} · ${item.price} a ${periodWord(item.period)}`}
            {item.freeTrialPeriod ? ` · no charge for the first ${periodWord(item.freeTrialPeriod)}` : ''}
          </button>
        ))}
        <p className="pl-studio-muted" style={{ fontSize: 12, margin: '6px 0 0' }}>
          Paid through Google Play. It renews until you cancel, and you can cancel anytime in Google Play.
        </p>
      </>
    )}
    <button type="button" className="pl-plus-back" disabled={Boolean(busy)} onClick={restore}>
      {busy === 'restore' ? 'Checking…' : 'Restore purchase'}
    </button>
    {message && <p role="status" aria-live="polite">{message}</p>}
  </section>;
}
