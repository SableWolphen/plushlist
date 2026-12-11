# PlushLife Plus: Google Play subscription

**Status: built, switched off.** The pieces below can sell a PlushLife Plus
subscription through Google Play, but buying stays closed until three
switches are turned on together (see "Turning buying on"). With the switches
off, the Plus screen still says "Purchases aren't open yet", every billing
method rejects, and the server function answers "not open". Everything in the
app stays unlocked for everyone.

## What exists

| Piece | Where | What it does |
| --- | --- | --- |
| Android plugin | `android/app/src/main/java/com/PlushLife/PlushBillingPlugin.java` | Opens Google Play's own purchase sheet, lists the plans and Play's local prices, reads the subscriptions on this phone, opens Play's subscription settings. Never acknowledges a purchase itself. |
| Play Billing Library | `android/app/build.gradle` (`playBillingVersion` in `android/variables.gradle`) | Google's library. It adds Play's `com.android.vending.BILLING` permission to the merged manifest. |
| App billing layer | `assets/plush-billing.js` | Calls the plugin, tags each purchase with a SHA-256 hash of the account id, sends the purchase token to the server, and reports success only after the server confirms it. Switch: `PLUS_BILLING_ENABLED`. |
| Plus screen | `src/components/plus-purchase-panel.jsx`, shown by `plush-gold-preview.jsx` | Monthly and yearly buttons with Play's price, Restore purchase, Manage subscription. Shown only when `PLUSH_GOLD_BILLING_ENABLED` is true. |
| Server check | `supabase/functions/verify-play-subscription/` | Asks the Google Play Developer API about the token, checks it is `plushlife_plus` and belongs to the signed-in account, writes `public.entitlements` with the service role, and acknowledges the purchase. Switch: secret `PLUS_BILLING_ENABLED`. |
| Rules | `supabase/functions/_shared/play-subscription-rules.mjs`, `src/subscription-policy.mjs` | Which Play states count as paid (active, grace period, cancelled-but-not-yet-expired) and turning entitlement rows into a plan. Tested in `scripts/test-play-subscription-rules.mjs`. |
| Purchase records | `public.entitlements` (already live) | Only the server can write it; each person can read only their own rows. No schema change was needed. |

A purchase the server never confirms is not acknowledged, so Google refunds
it automatically after 3 days. Nobody can be charged for Plus they didn't get.

## Product IDs (must match Play Console exactly)

- Subscription product ID: `plushlife_plus`
- Base plan `plus-monthly`: auto-renewing, every 1 month
- Base plan `plus-yearly`: auto-renewing, every 1 year

Prices are set only in Play Console; the app shows whatever Play returns.

## Owner steps in Play Console and Google Cloud

1. **Payments profile:** Play Console > Settings > Payments profile. Link or
   create a payments profile with the bank account for payouts and tax
   details (US: W-9 information). Play won't allow paid products without it.
2. **Create the subscription:** Monetize with Play > Products > Subscriptions >
   Create subscription with ID `plushlife_plus`, then add the two base plans
   above and set prices. Activate the base plans.
3. **License testers:** Settings > License testing. Add the Google account on
   the test phone so test purchases are never charged.
4. **Service account for the server check:** in Google Cloud, create a service
   account and a JSON key. In Play Console > Users and permissions, invite the
   service account's email and give it "View financial data" and "Manage
   orders and subscriptions" for PlushLife.
5. **Supabase secrets:** set `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` (the key file's
   contents) on the PlushList project. Never commit the key.
6. **Data safety form:** App content > Data safety. Add "Purchase history"
   (collected, not shared, used for app functionality).

## Before turning buying on

- Decide which features need Plus (today every Plus feature is unlocked for
  everyone through `PLUSH_GOLD_ACCESS_MODE = "free_preview"`), and keep early
  testers unlocked. Changing what is locked is its own reviewed change.
- Publish the price, renewal, cancellation and refund terms in `legal.html`
  and the account-deletion page (deleting an account does not cancel a Play
  subscription; people cancel in Google Play).
- Ship an Android build that contains the plugin (web changes go live
  through Pages, native code only through a Play release).
- Deploy `verify-play-subscription` to Supabase.
- Test with a license tester: buy monthly, buy yearly, cancel, restore on a
  second phone, let a test subscription lapse.

## Turning buying on

All three, in one reviewed change:

1. `PLUS_BILLING_ENABLED = true` in `assets/plush-billing.js`
2. `PLUSH_GOLD_BILLING_ENABLED = true` in `src/plush-gold.js`
3. Supabase secret `PLUS_BILLING_ENABLED=true` for `verify-play-subscription`

`test-plush-billing.js` and `test-product-quality.js` check that the first two
are off, so turning them on also means updating those checks on purpose.

## Later

- Google Play real-time developer notifications (Pub/Sub) so renewals and
  refunds update without the app asking. Today the app rechecks through
  Restore and the server's `refresh` action.
- Apple StoreKit, using the same `BillingProvider` shape and the same
  `entitlements` table.
