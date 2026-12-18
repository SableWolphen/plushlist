# PlushLife Plus: Google Play subscription

**Status: built, switched off.** The pieces below can sell a PlushLife Plus
subscription through Google Play, but buying stays closed until three
switches are turned on together (see "Turning buying on"). The public buying flags stay off. Existing
preview-eligible testers can reach the store UI but cannot open a Play sheet if
the authenticated verifier preflight is unavailable. This check validates local
verifier configuration only; it does not prove Play Console permission or
replace an on-device license test.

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
it automatically after 3 days in the ordinary Play purchase lifecycle. Do not treat this as a guarantee of an immediate refund or charge reversal.

## Product IDs (must match Play Console exactly)

- Subscription product ID: `plushlife_plus`
- Base plan `plus-monthly`: auto-renewing, every 1 month
- Base plan `plus-yearly`: auto-renewing, every 1 year

Prices are set only in Play Console. A deliberate **Check Google Play prices**
tap can show the localized price, ISO currency, and monthly or annual renewal
interval of plain auto-renewing base plans. This version does not offer
introductory/trial-only pricing. The native handoff rechecks the quoted amount,
currency, interval and displayed price before starting the Play sheet.
Opening the Plus screen alone makes no Play query.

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

- Pass each person's plan and account creation time into `hasGoldFeature`
  where Plus features are used (today the calls pass nothing, which is fine
  only while `PLUSH_GOLD_ACCESS_MODE = "free_preview"` unlocks everything).
- Publish the price, renewal, cancellation and refund terms in `legal.html`
  and the account-deletion page (deleting an account does not cancel a Play
  subscription; people cancel in Google Play).
- Ship an Android build that contains the plugin (web changes go live
  through Pages, native code only through a Play release).
- Deploy `verify-play-subscription` to Supabase.
- Test with a license tester: buy monthly, buy yearly, cancel, restore on a
  second phone, let a test subscription lapse.
- Confirm the Play account is a license tester before any purchase, verify the
  monthly and yearly local prices/currency from the Console and Play sheet,
  and exercise pending payment, cancellation without purchase, valid restore,
  wrong PlushLife account, and renewal/cancellation/refund revocation.
- Verify automatic lifecycle reconciliation (such as a tested RTDN/refresh
  path) and acknowledgment failure/retry before public sale. The verifier
  currently ignores the acknowledgment return value; a readiness result
  does not certify successful acknowledgment or later entitlement refresh.

## Which features are in Plus

Set by `tier` in `src/plush-gold.js`. Owner decision (Dec 13, 2026): Plus is
extra themes, deeper Progress insights and Guardian extras. Everyday care
stays free.

| In Plus | Stays free for everyone |
| --- | --- |
| Extra themes: Ocean, Autumn, Snow Day, Galaxy, Lemonade (`extra_themes`, `PLUS_THEME_IDS`) | Tasks, routines, habits, Focus Habit, Today, Plan |
| Deeper Progress insights and longer history | Smarter Next Step, coaching, reminders, planning, guided PlushPaths |
| Guardian extras (`guardian_extras`, reserved: the owner picks which extras) | Check-ins, basic progress, care tools, Baby Mode, accessibility |
| Plus reports (reserved) | Guardian help and Do It Together, comeback help, sync and history protection |

Plus themes can always be previewed. Without Plus, the picker shows "· Plus"
and the preview says the theme comes with Plus instead of applying it. While
`PLUSH_GOLD_ACCESS_MODE = "free_preview"`, nothing is locked.

Founding members: every account created before Plus launches keeps Plus free.
`PLUS_FOUNDING_MEMBER_CUTOFF` in `src/plush-gold.js` holds the launch time.

## Turning buying on

All of these, in one reviewed change:

1. `PLUS_BILLING_ENABLED = true` in `assets/plush-billing.js`
2. `PLUSH_GOLD_BILLING_ENABLED = true` in `src/plush-gold.js`
3. Supabase secret `PLUS_BILLING_ENABLED=true` for `verify-play-subscription`
4. `PLUS_FOUNDING_MEMBER_CUTOFF` set to the launch time, so everyone who
   already has an account keeps Plus
5. `PLUSH_GOLD_ACCESS_MODE` changed from `"free_preview"` to `"paid"`

`test-plush-billing.js` and `test-product-quality.js` check that the first two
are off, so turning them on also means updating those checks on purpose.

## Later

- Google Play real-time developer notifications (Pub/Sub) so renewals and
  refunds update without the app asking. Today the app rechecks through
  Restore and the server's `refresh` action.
- Apple StoreKit, using the same `BillingProvider` shape and the same
  `entitlements` table.
