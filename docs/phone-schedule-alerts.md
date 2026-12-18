# Phone schedule alerts

In the Android app, enable notifications at **Settings → Notifications & Reminders**, then turn on **Remind me about my schedule**. That choice belongs to this account on this phone. It does not upload the schedule to a push service.

- **At each item** sends a phone reminder for an upcoming timed weekly entry or temporary extra at its local start. Untimed entries do not alert. A supported individual notification offers **Snooze 10 min** once. Android may open the app for a notification action; snooze does not navigate to the calendar. Tap the notification itself to open the named calendar day, whether it is the original reminder or the snoozed one.
- **Morning summary** replaces the weekly-schedule item alerts. It summarizes up to the next three timed names only when names are allowed, with no alert on an empty morning. Existing task reminders from Add/Edit and dated Reminder Calendar alarms remain separate.
- Quiet hours still apply. Discreet mode does not put schedule names in the system notification title, body or action payload. Turning reminders off or signing out cancels pending notifications. A changed or removed entry cannot be snoozed from a stale notification.

## Before release

The JavaScript browser tour with a fake native bridge tests the actual Settings/app calendar and scheduled native data shape. That is not proof of Android delivery or background behavior. On a signed Android test build, use fictional entries to verify: phone display off with app closed, normal tap from cold/warm start, Android action button and ten-minute delivery, no repeat snooze, quiet-hours and discreet lock-screen copy, morning/individual exclusivity, a device timezone change, schedule edit/deletion, permission denied then granted, and sign-out before delivery. If saving preference fails, leave the previous behavior intact. Existing native export and all other protected release checks still apply.
