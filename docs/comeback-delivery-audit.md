# Audit 63: device alerts and comeback email
- **Android schedule alerts** are generated on the device, with OS notification permission and personal schedule settings. Morning summary is an alternative to per-item alarms, not another email. Push registration is distinct from the local alert itself.
- **Gentle comeback nudges** in Settings are a separate Android notification after inactivity; they require the local preference, master notification preference and OS permission. They do not authorize email.
- **Comeback emails** are backend re-engagement, not transactional email for sign-in. At the audited revision, both scheduled-send implementations treated confirmed email and absent opt-out as sufficient, ignoring the device toggle. Repository migrations direct an older job to Resend; the Gmail job can exist through deployment configuration. A cron run marked successful only proves the SQL job ran (HTTP is queued separately): it does not prove provider delivery.
- **Patch:** Authorized endpoint calls fail closed unless the deployment selects exactly one transport with `COMEBACK_EMAIL_TRANSPORT`, and a recipient must explicitly opt in with server-managed `app_metadata.comeback_email_opt_in === true`; explicit unsubscribe overrides it. No account or user interface writes consent in this patch; do not infer consent from sign-up, phone notifications, or inactivity. The current account/address is rechecked before delivery and an unsubscribe link is required. A dry run invokes neither provider nor database. The mobile copy explicitly names the on-device scope. Transactional sign-in email is unaffected.
- **Later, before any restart:** Keep both jobs paused until current endpoint revisions, one-click opt-in/out flow, provider configuration, test-recipient allowlist and delivery are verified. Deduplication checks persisted state but does not guarantee exactly-once after a provider succeeds and the write fails, or across concurrent executions; verify durable reservation/provider idempotency before turning on a future campaign. This patch deliberately does not schedule, enable, or send anything and does not update prod.
- Test locally with `node scripts/run-tests.mjs comeback-delivery edge-function-guards`. Mocks replace every external call. No real email or push is sent.

## Read-only production checks (no endpoint calls)

These read operational aggregates only. Do not select cron command bodies, vault values, auth addresses, tokens or message IDs. Jobs may be deployed outside versioned migrations.

```sql
select jobname, active, schedule,
  case when position('/functions/v1/send-comeback-gmail' in command)>0 then 'gmail'
       when position('/functions/v1/send-comeback-emails' in command)>0 then 'resend'
       when position('/functions/v1/send-winback-notifications' in command)>0 then 'obsolete'
       else 'other' end as target
from cron.job where jobname ~* '(winback|comeback)' order by jobname;

select j.jobname, d.status, count(*) as runs, max(d.start_time) as last_run
from cron.job j join cron.job_run_details d using (jobid)
where j.jobname ~* '(winback|comeback)' and d.start_time >= now() - interval '30 days'
group by j.jobname,d.status order by j.jobname,d.status;

select
  count(*) filter (where email_confirmed_at is not null
    and raw_app_meta_data->'comeback_email_opt_in' = 'true'::jsonb
    and raw_app_meta_data->'comeback_email_opt_out' is distinct from 'true'::jsonb) as confirmed_opted_in,
  count(*) filter (where raw_app_meta_data->'comeback_email_opt_out' = 'true'::jsonb) as opted_out,
  count(*) filter (where raw_app_meta_data ? 'comeback_email_state') as accounts_with_recorded_comeback
from auth.users;

select platform, count(*) as registrations, max(updated_at) as newest_registration
from public.push_subscriptions group by platform;
```

An opt-in count or local push registration does not itself prove receipt. Use delivery metrics for the chosen test sender, never a real-user dry run.
