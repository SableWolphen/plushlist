const assert = require("node:assert/strict");
const billing = require("../assets/plush-billing.js");

(async () => {
  const provider = billing.getBillingProvider();
  assert.equal(provider.provider, "google_play");
  assert.equal(provider, billing.GooglePlayBillingProvider);
  assert.equal(billing.PLUS_BILLING_ENABLED, false, "PlushLife Plus buying stays switched off until it is deliberately opened");
  assert.equal(billing.PLUS_PRODUCT_ID, "plushlife_plus");

  // Switched off: every purchase-shaped method rejects, nothing is called.
  let touched = false;
  const spy = new Proxy({}, { get() { touched = true; return async () => ({}); } });
  for (const method of ["getProducts", "purchase", "restorePurchases", "manageSubscription"]) {
    await assert.rejects(() => provider[method]("plus-monthly", { plugin: spy, userId: "u1" }), /aren't open yet/, `${method} must reject while buying is off`);
  }
  assert.equal(touched, false, "no native billing call while switched off");
  assert.equal(await provider.getSubscriptionStatus(), null);
  assert.equal(await provider.getSubscriptionStatus({ supabase: {}, userId: "u1" }), null);

  // Switched on (test only): purchases count only after the server confirms them.
  const calls = [];
  const fakeSupabase = (answer) => ({
    functions: { invoke: async (name, { body }) => { calls.push({ name, body }); return answer; } },
  });
  const plugin = (purchaseResult, owned = []) => ({
    getProducts: async () => ({ plans: [
      { basePlanId: "plus-monthly", offerId: null, pricingPhases: [{ formattedPrice: "$4.99", billingPeriod: "P1M", priceAmountMicros: 4990000 }] },
      { basePlanId: "plus-yearly", offerId: "trial", pricingPhases: [{ formattedPrice: "Free", billingPeriod: "P1W", priceAmountMicros: 0 }, { formattedPrice: "$39.99", billingPeriod: "P1Y", priceAmountMicros: 39990000 }] },
      { basePlanId: "something-else", pricingPhases: [] },
    ] }),
    purchase: async (args) => { calls.push({ name: "native.purchase", args }); return purchaseResult; },
    queryPurchases: async () => ({ purchases: owned }),
    manageSubscription: async () => {},
  });
  const on = (extra) => ({ enabled: true, userId: "user-123", ...extra });

  const products = await provider.getProducts(on({ plugin: plugin({}) }));
  assert.deepEqual(products.map((p) => p.basePlanId).sort(), ["plus-monthly", "plus-yearly"]);
  const yearly = products.find((p) => p.basePlanId === "plus-yearly");
  assert.equal(yearly.price, "$39.99");
  assert.equal(yearly.freeTrialPeriod, "P1W");

  // Cancelled in Google Play: no server call, no success.
  calls.length = 0;
  let result = await provider.purchase("plus-monthly", on({ plugin: plugin({ status: "cancelled" }), supabase: fakeSupabase({ data: { ok: true, plan: "plushplus" } }) }));
  assert.equal(result.success, false);
  assert.ok(!calls.some((c) => c.name === "verify-play-subscription"));
  const nativeCall = calls.find((c) => c.name === "native.purchase");
  assert.match(nativeCall.args.accountHash, /^[0-9a-f]{64}$/, "purchase is tagged with a hash of the account id, not the id itself");
  assert.notEqual(nativeCall.args.accountHash, "user-123");

  // Pending payment: not success.
  result = await provider.purchase("plus-monthly", on({ plugin: plugin({ status: "pending", purchaseToken: "x".repeat(30) }), supabase: fakeSupabase({ data: { ok: true, plan: "plushplus" } }) }));
  assert.equal(result.success, false);
  assert.equal(result.status, "pending");

  // Purchased and confirmed by the server.
  calls.length = 0;
  result = await provider.purchase("plus-yearly", on({ plugin: plugin({ status: "purchased", purchaseToken: "tok_" + "a".repeat(30) }), supabase: fakeSupabase({ data: { ok: true, plan: "plushplus" } }) }));
  assert.equal(result.success, true);
  assert.deepEqual(calls.find((c) => c.name === "verify-play-subscription").body, { action: "verify", purchaseToken: "tok_" + "a".repeat(30) });

  // Purchased but the server could not confirm: never reported as success.
  await assert.rejects(() => provider.purchase("plus-monthly", on({ plugin: plugin({ status: "purchased", purchaseToken: "t".repeat(30) }), supabase: fakeSupabase({ data: null, error: new Error("down") }) })), /couldn't confirm/);
  result = await provider.purchase("plus-monthly", on({ plugin: plugin({ status: "purchased", purchaseToken: "t".repeat(30) }), supabase: fakeSupabase({ data: { ok: true, plan: "free" } }) }));
  assert.equal(result.success, false);

  // Unknown plan and signed-out purchases are refused.
  await assert.rejects(() => provider.purchase("plus-lifetime", on({ plugin: plugin({}) })), /Unknown/);
  await assert.rejects(() => provider.purchase("plus-monthly", { enabled: true, plugin: plugin({}) }), /Sign in/);

  // Restore only sends PlushLife Plus purchases to the server.
  calls.length = 0;
  result = await provider.restorePurchases(on({
    plugin: plugin({}, [{ purchaseToken: "p".repeat(30), products: ["plushlife_plus"] }, { purchaseToken: "q".repeat(30), products: ["other"] }]),
    supabase: fakeSupabase({ data: { ok: true, plan: "plushplus" } }),
  }));
  assert.equal(result.success, true);
  assert.equal(result.restoredCount, 1);
  assert.equal(calls.filter((c) => c.name === "verify-play-subscription").length, 1);

  // A lapsed cache is rechecked once across concurrent reads; never sends
  // the user's token, exposes other owners, or starts native billing.
  const old = {provider:"google_play",product_id:"plushlife_plus:plus-yearly",status:"active",expires_at:"2001-01-01T00:00:00Z"};
  const fresh = {...old,expires_at:"2300-01-01T00:00:00Z"};
  let refreshed = false, checks = 0;
  const selectedOwners = [];
  const lapsedClient = {
    from(table) {
      assert.equal(table,"entitlements");
      return {
        select(fields) {assert.ok(!fields.includes("purchase_token"));return this;},
        eq(field,value) {assert.equal(field,"user_id");selectedOwners.push(value);this.owner=value;return this;},
        order(){return this;},
        async limit(){return {data:[this.owner==="someone-else"?fresh:refreshed?{...old,status:"expired"}:old]};},
      };
    },
    functions:{async invoke(name,{body}){assert.equal(name,"verify-play-subscription");assert.deepEqual(body,{action:"refresh_expired"});checks++;await new Promise(resolve=>setTimeout(resolve,5));refreshed=true;return {data:{ok:true}};}},
  };
  const [first,second] = await Promise.all([provider.getSubscriptionStatus(on({supabase:lapsedClient})),provider.getSubscriptionStatus(on({supabase:lapsedClient}))]);
  assert.equal(checks,1);
  assert.equal(first[0].status,"expired");
  assert.equal(second[0].status,"expired");
  assert.ok(selectedOwners.every(owner=>owner==="user-123"));
  await provider.getSubscriptionStatus(on({userId:"someone-else",supabase:lapsedClient}));
  assert.equal(checks,1,"valid cache is not refreshed");
  const unsuccessful={...lapsedClient,functions:{async invoke(){throw new Error("offline");}}};
  refreshed=false;
  assert.deepEqual(await provider.getSubscriptionStatus(on({supabase:unsuccessful})),[old],"transient API error keeps the prior cache available; expiry policy rejects it");

  // Web (no native plugin): buying is not offered.
  await assert.rejects(() => provider.getProducts({ enabled: true }), /Android app/);

  console.log("plush-billing tests passed");
})().catch((error) => { console.error(error); process.exit(1); });
