// Deny paths of the manage-review-account and notify-new-note edge functions.
// The rules live in supabase/functions/_shared/*.mjs and run here against
// stub clients; the Deno entry points only wire them to Supabase.
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  handleManageReviewAccount,
  isReviewAccountFor,
  listAllUsers,
  reviewAccountMetadata,
} from "../supabase/functions/_shared/review-account-rules.mjs";
import {
  decideNotePush,
  isAcceptedNoteLink,
  NOTE_FRESH_MS,
  NOTE_PUSH_LIMIT,
  pruneLedger,
} from "../supabase/functions/_shared/note-notify-rules.mjs";

// ---------------------------------------------------------------------------
// manage-review-account
// ---------------------------------------------------------------------------
const cozy = { id: "cozy-id", email: "cozy.review@example.com", app_metadata: reviewAccountMetadata("cozy") };
const guardian = { id: "guardian-id", email: "guardian.review@example.com", app_metadata: reviewAccountMetadata("guardian") };
const ordinary = { id: "person-id", email: "someone@example.com", app_metadata: { provider: "email" } };
const owner = { id: "owner-id", email: "owner@example.com", app_metadata: { provider: "google" } };

function reviewDeps(users, overrides = {}) {
  const calls = { created: [], updated: [] };
  const deps = {
    callerId: "admin-id",
    isAdmin: async () => true,
    listUsers: async ({ page, perPage }) => ({ data: { users: users.slice((page - 1) * perPage, page * perPage) }, error: null }),
    createUser: async (attributes) => { calls.created.push(attributes); return { data: { user: { id: "new-id" } }, error: null }; },
    updateUserById: async (id, attributes) => { calls.updated.push({ id, attributes }); return { data: { user: { id } }, error: null }; },
    ...overrides,
  };
  return { deps, calls };
}
const goodBody = (patch = {}) => ({ role: "cozy", email: "cozy.review@example.com", password: "long enough pw", ...patch });

assert.equal(isReviewAccountFor(cozy, "cozy"), true);
assert.equal(isReviewAccountFor(cozy, "guardian"), false);
assert.equal(isReviewAccountFor({ app_metadata: { review_role: "cozy" } }, "cozy"), false, "the play_review_account flag is required too");
assert.equal(isReviewAccountFor(ordinary, "cozy"), false);

{
  // Updating the real review account works and touches only its id.
  const { deps, calls } = reviewDeps([owner, ordinary, cozy, guardian]);
  const r = await handleManageReviewAccount(goodBody({ email: " COZY.review@example.com " }), deps);
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "updated");
  assert.deepEqual(calls.updated, [{ id: "cozy-id", attributes: { password: "long enough pw" } }], "only the password of the tagged account changes");
  assert.equal(calls.created.length, 0);
}
{
  // Any other email, existing or not, is refused while the role has its account.
  for (const email of [ordinary.email, owner.email, guardian.email, "brand-new@example.com"]) {
    const { deps, calls } = reviewDeps([owner, ordinary, cozy, guardian]);
    const r = await handleManageReviewAccount(goodBody({ email }), deps);
    assert.equal(r.status, 403, `${email} must be refused for the cozy role`);
    assert.equal(calls.updated.length + calls.created.length, 0, "nothing changes");
  }
}
{
  // Request fields like user_id are ignored.
  const { deps, calls } = reviewDeps([owner, cozy]);
  const r = await handleManageReviewAccount(goodBody({ user_id: "owner-id", id: "owner-id" }), deps);
  assert.equal(r.status, 200);
  assert.deepEqual(calls.updated.map((c) => c.id), ["cozy-id"]);
}
{
  // No review account yet: an existing untagged user is never taken over.
  const { deps, calls } = reviewDeps([owner, ordinary]);
  const r = await handleManageReviewAccount(goodBody({ email: "Someone@example.com" }), deps);
  assert.equal(r.status, 403);
  assert.equal(calls.updated.length + calls.created.length, 0);
}
{
  // No review account yet and a new email: a new tagged user is created.
  const { deps, calls } = reviewDeps([owner, ordinary]);
  const r = await handleManageReviewAccount(goodBody({ role: "guardian", email: "new.review@example.com" }), deps);
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "created");
  assert.deepEqual(calls.created, [{ email: "new.review@example.com", password: "long enough pw", email_confirm: true, app_metadata: { play_review_account: true, review_role: "guardian" } }]);
}
{
  // Create races with an existing account: refused, not updated.
  const { deps, calls } = reviewDeps([owner], { createUser: async () => ({ data: null, error: { message: "A user with this email address has already been registered" } }) });
  const r = await handleManageReviewAccount(goodBody({ email: "late@example.com" }), deps);
  assert.equal(r.status, 403);
  assert.equal(calls.updated.length, 0);
}
{
  // Fail closed.
  const twoCozy = { ...cozy, id: "cozy-2", email: "other@example.com" };
  let { deps, calls } = reviewDeps([cozy, twoCozy]);
  assert.equal((await handleManageReviewAccount(goodBody(), deps)).status, 409, "two accounts claiming one role: change nothing");
  assert.equal(calls.updated.length, 0);

  ({ deps, calls } = reviewDeps([cozy], { listUsers: async () => ({ data: null, error: { message: "down" } }) }));
  assert.equal((await handleManageReviewAccount(goodBody(), deps)).status, 503, "user list unreadable: change nothing");
  assert.equal(calls.updated.length + calls.created.length, 0);

  ({ deps, calls } = reviewDeps([cozy], { listUsers: async () => { throw new Error("network"); } }));
  assert.equal((await handleManageReviewAccount(goodBody(), deps)).status, 503);

  ({ deps } = reviewDeps([cozy], { isAdmin: async () => false }));
  assert.equal((await handleManageReviewAccount(goodBody(), deps)).status, 403, "non-admins are refused");
  ({ deps } = reviewDeps([cozy], { isAdmin: async () => { throw new Error("rpc failed"); } }));
  assert.equal((await handleManageReviewAccount(goodBody(), deps)).status, 403, "an admin check that fails refuses");
  ({ deps } = reviewDeps([cozy], { isAdmin: async () => "yes" }));
  assert.equal((await handleManageReviewAccount(goodBody(), deps)).status, 403, "only a strict true counts");
  ({ deps } = reviewDeps([cozy], { callerId: "" }));
  assert.equal((await handleManageReviewAccount(goodBody(), deps)).status, 401);

  ({ deps, calls } = reviewDeps([cozy]));
  for (const body of [goodBody({ role: "admin" }), goodBody({ role: "" }), goodBody({ email: "no-at-sign" }), goodBody({ password: "short" }), goodBody({ password: 12345678 }), goodBody({ password: "x".repeat(73) })]) {
    assert.equal((await handleManageReviewAccount(body, deps)).status, 400);
  }
  assert.equal(calls.updated.length, 0);
}
{
  // The user list is read past the first page, and an endless list fails closed.
  const many = Array.from({ length: 450 }, (_, i) => ({ id: `u${i}`, email: `u${i}@example.com`, app_metadata: {} }));
  const { deps, calls } = reviewDeps([...many, cozy]);
  assert.equal((await handleManageReviewAccount(goodBody(), deps)).status, 200);
  assert.deepEqual(calls.updated.map((c) => c.id), ["cozy-id"]);
  const endless = await listAllUsers(async ({ perPage }) => ({ data: { users: Array.from({ length: perPage }, () => ({})) }, error: null }), { pageSize: 2, maxPages: 3 });
  assert.equal(endless, null);
}

// ---------------------------------------------------------------------------
// notify-new-note
// ---------------------------------------------------------------------------
const OWNER = "11111111-1111-4111-8111-111111111111";
const GUARDIAN = "22222222-2222-4222-8222-222222222222";
const now = Date.parse("2026-12-12T18:00:00Z");
const acceptedLink = { owner_user_id: OWNER, caregiver_email: "Guardian@Example.com", label: "Mum", active: true, accepted_at: "2026-12-01T00:00:00Z", can_send_notes: true };
const freshNote = { id: "note-1", body: "Proud of you today", created_at: new Date(now - 30_000).toISOString() };
const decide = (patch = {}) => decideNotePush({
  callerId: GUARDIAN, callerEmail: "guardian@example.com", ownerUserId: OWNER,
  links: [acceptedLink], latestNote: freshNote, ledger: [], now, ...patch,
});

assert.equal(isAcceptedNoteLink(acceptedLink, "GUARDIAN@example.com"), true, "email matched case-insensitively");
for (const patch of [{ active: false }, { accepted_at: null }, { can_send_notes: false }, { caregiver_email: "someone-else@example.com" }]) {
  assert.equal(isAcceptedNoteLink({ ...acceptedLink, ...patch }, "guardian@example.com"), false, JSON.stringify(patch));
}

{
  const ok = decide();
  assert.equal(ok.send, true);
  assert.equal(ok.payload.title, "💌 A note from Mum", "title uses the owner's own label for the Guardian");
  assert.equal(ok.payload.body, "Proud of you today", "text comes from the saved note");
  assert.deepEqual(ok.ledger, [{ id: "note-1", at: now }]);
}
assert.equal(decide({ links: [{ ...acceptedLink, accepted_at: null }] }).status, 403, "invited but not accepted: no push");
assert.equal(decide({ links: [{ ...acceptedLink, active: false }] }).status, 403, "paused link: no push");
assert.equal(decide({ links: [{ ...acceptedLink, can_send_notes: false }] }).status, 403, "notes not allowed: no push");
assert.equal(decide({ links: [] }).status, 403, "no link: no push");
assert.equal(decide({ callerEmail: "" }).status, 403);
assert.equal(decide({ links: [{ ...acceptedLink, accepted_at: null }, { ...acceptedLink, caregiver_email: "other@example.com" }] }).status, 403, "another person's accepted link does not count");
assert.equal(decide({ links: [{ ...acceptedLink, accepted_at: null }, acceptedLink] }).send, true, "one accepted link among older rows is enough");
assert.equal(decide({ callerId: "" }).status, 401);
assert.equal(decide({ ownerUserId: "not-a-uuid" }).status, 400);
assert.equal(decide({ latestNote: null }).status, 403, "no saved note from this sender: no push");
assert.equal(decide({ latestNote: { ...freshNote, created_at: new Date(now - NOTE_FRESH_MS - 1000).toISOString() } }).status, 403, "old notes are not announced again");

// The owner may announce their own note; no Guardian link needed.
{
  const self = decide({ callerId: OWNER, callerEmail: "owner@example.com", links: [] });
  assert.equal(self.send, true);
  assert.equal(self.payload.title, "💌 A new note in PlushLife");
}

// Caller-chosen text never reaches the title; labels are cleaned.
{
  const r = decide({ links: [{ ...acceptedLink, label: "Trusted adult" }] });
  assert.equal(r.payload.title, "💌 A note from your Guardian");
  const odd = decide({ links: [{ ...acceptedLink, label: "Dad\n\u0007" + "x".repeat(80) }] });
  assert.ok(!/[\u0000-\u001f]/.test(odd.payload.title));
  assert.ok(odd.payload.title.length <= "💌 A note from ".length + 40);
  const long = decide({ latestNote: { ...freshNote, body: "a".repeat(400) } });
  assert.equal(long.payload.body.length, 141);
}

// Each note is announced once; at most NOTE_PUSH_LIMIT pushes per sender an hour.
{
  assert.deepEqual(decide({ ledger: [{ id: "note-1", at: now - 1000 }] }).body, { sent: 0, reason: "already notified" });
  const full = Array.from({ length: NOTE_PUSH_LIMIT }, (_, i) => ({ id: `old-${i}`, at: now - (i + 1) * 60_000 }));
  assert.equal(decide({ ledger: full }).status, 429, `push ${NOTE_PUSH_LIMIT + 1} within an hour is refused`);
  const expired = full.map((entry) => ({ ...entry, at: now - 2 * 60 * 60 * 1000 }));
  assert.equal(decide({ ledger: expired }).send, true, "older pushes no longer count");
  assert.equal(decide({ ledger: "garbage" }).send, true, "a damaged ledger is treated as empty");
  assert.equal(pruneLedger([{ id: "x", at: now + 10 * 60_000 }], now).length, 0, "future-dated entries are dropped");
  // Five quick notes then a sixth: the sixth is refused.
  let ledger = [];
  const outcomes = [];
  for (let i = 0; i < NOTE_PUSH_LIMIT + 1; i += 1) {
    const r = decide({ latestNote: { ...freshNote, id: `n${i}` }, ledger, now: now + i * 1000 });
    outcomes.push(r.status);
    if (r.send) ledger = r.ledger;
  }
  assert.deepEqual(outcomes, [...Array(NOTE_PUSH_LIMIT).fill(200), 429]);
}

// The Deno entry points must use these rules and not trust the request.
{
  const review = fs.readFileSync(new URL("../supabase/functions/manage-review-account/index.ts", import.meta.url), "utf8");
  assert.ok(review.includes('from "../_shared/review-account-rules.mjs"') && review.includes("handleManageReviewAccount("));
  assert.ok(review.includes('rpc("is_app_admin")'), "admin check uses the database's own admin list");
  assert.ok(review.includes('req.method === "OPTIONS"'), "the app's browser call needs CORS");
  assert.ok(!/updateUserById\(\s*(body|existing)/.test(review));

  const notify = fs.readFileSync(new URL("../supabase/functions/notify-new-note/index.ts", import.meta.url), "utf8");
  assert.ok(notify.includes('from "../_shared/note-notify-rules.mjs"') && notify.includes("decideNotePush("));
  assert.ok(!/body\??\.(caregiver_name|message)/.test(notify) && !/\{\s*owner_user_id,\s*caregiver_name/.test(notify), "request name and message are ignored");
  assert.ok(notify.indexOf("updateUserById(caller.id") < notify.indexOf("await sendFcmPush("), "the push is recorded before it is sent");
  assert.ok(notify.includes('req.method === "OPTIONS"'));
}

console.log("Edge function guard checks passed: review-account changes only the tagged review account and fails closed; note pushes need an active accepted link or the owner, use the saved note, announce once and stop after the hourly limit.");
