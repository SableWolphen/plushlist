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

## No-charge pilot before public checkout

Leave both app-wide buying switches and the server's public billing switch off.
The existing tester-only screen can be used once the verifier is deployed and
configured with a least-privilege Play API service account plus the explicit
tester's PlushLife account UUID in `PLUS_BILLING_TESTER_USER_IDS`. Never put the
credential or the actual tester UUID in Git. The server denies other users,
and accepts only a test purchase marked by the Play API; the Android tester
must still confirm the Play sheet says “Test card, always approves” before
submitting. No production payment method should be used.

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

## Past-expiry repair vs. real-time Play notifications

The signed-in app can recheck a cached Play Plus row after its recorded expiry
when the account opens or returns to the foreground. It uses the existing
`verify-play-subscription` Edge Function and passes only `action: "refresh_expired"`.
The server authenticates the caller, preserves the purchase/tester gates, and
uses that account’s stored Play references. The client never reads, sends, or
receives the stored token on this path. This does not launch checkout, restore,
create a row, or acknowledge a purchase. The app continues to deny Plus after
the stored expiry unless verification confirms valid access under the existing
rules. If verification is unreachable, the cached row is not rewritten just
because a device clock says it lapsed.

This is **not** a real-time notification receiver. Closing the app can still
leave the ledger stale until the next eligible return. For server-side updates
with nobody logged in:

1. Confirm the existing Play Console app currently has an RTDN topic and a
   consumer. If not, create a private Pub/Sub topic in the approved Google
   Cloud project, grant topic-level publish permission to
   `google-play-developer-notifications@system.gserviceaccount.com`, and bind
   that topic under Play Console > Monetize with Play > Monetization setup >
   Real-time developer notifications. Do not change public billing switches.
2. Deploy a separate, authenticated worker with subscription-only IAM
   permissions (private pull, or authenticated push with verified Google OIDC
   issuer, audience, service account and verified email). The user-session
   verifier is not a Pub/Sub endpoint. Never use a public unauthenticated
   webhook or log raw tokens.
3. Validate event/package and deduplicate deliveries. Use the purchase
   reference only to locate an existing authorized owner and query the
   [Play subscriptionsv2 API](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2/get);
   do not grant or revoke from the event label alone. Apply the existing
   ownership, test-mode and timestamp rules. Verify delivery/permissions
   with Play Console’s test notification and use an approved no-charge
   license tester for expiry and restore before any public launch.

See Google’s [RTDN setup](https://developer.android.com/google/play/billing/getting-ready),
[subscription lifecycle](https://developer.android.com/google/play/billing/lifecycle/subscriptions)
and [authenticated Pub/Sub push](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions).
Cloud/Play IAM, authenticated receiver deployment, and a real tester expiry
are separate steps; they are not completed by merging the app code.

## Later

- Apple StoreKit, using the same `BillingProvider` shape and the same
  `entitlements` table.
