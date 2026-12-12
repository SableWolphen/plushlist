// Rules for the notify-new-note edge function, kept in plain JavaScript so
// Node tests can run them with stub data.
//
// A push about a new note is only sent when:
// - the caller is the owner, or has an ACTIVE and ACCEPTED Guardian link to
//   the owner that allows notes (caregiver email matched case-insensitively),
//   the same rule the support_notes insert policy uses;
// - the caller saved a note for that owner in the last few minutes (the push
//   text comes from that saved note, never from the request);
// - that note has not been announced already, and the caller has sent fewer
//   than NOTE_PUSH_LIMIT pushes in the last hour.
//
// The per-sender ledger is a short list of { id, at } entries kept in the
// sender's server-only auth app_metadata, so the limit survives cold starts
// without a new table or a paid service.

export const NOTE_PUSH_LIMIT = 5;
export const NOTE_PUSH_WINDOW_MS = 60 * 60 * 1000;
export const NOTE_FRESH_MS = 10 * 60 * 1000;
export const NOTE_LEDGER_KEY = "plushlife_note_pushes";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isAcceptedNoteLink(link, callerEmail) {
  const email = String(callerEmail || "").trim().toLowerCase();
  if (!link || !email) return false;
  return (
    String(link.caregiver_email || "").trim().toLowerCase() === email &&
    link.active === true &&
    !!link.accepted_at &&
    link.can_send_notes === true
  );
}

export function pruneLedger(ledger, now) {
  if (!Array.isArray(ledger)) return [];
  return ledger
    .filter((entry) => entry && typeof entry.id === "string" && Number.isFinite(entry.at))
    .filter((entry) => entry.at > now - NOTE_PUSH_WINDOW_MS && entry.at <= now + 60_000)
    .slice(-NOTE_PUSH_LIMIT);
}

function cleanLabel(value) {
  const label = String(value || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!label || label.toLowerCase() === "trusted adult") return "your Guardian";
  return label;
}

export function notePushPayload({ isOwner, link, note }) {
  const text = String(note?.body || "").replace(/\s+/g, " ").trim();
  const preview = text.length > 140 ? `${text.slice(0, 140)}…` : text;
  return {
    title: isOwner ? "💌 A new note in PlushLife" : `💌 A note from ${cleanLabel(link?.label)}`,
    body: preview || "Open PlushLife to read it.",
    url: "https://sablewolphen.github.io/plushlist/",
  };
}

// input: { callerId, callerEmail, ownerUserId, links, latestNote, ledger, now }
//   links       caregiver_links rows for ownerUserId
//   latestNote  newest support_notes row by the caller for ownerUserId
//               ({ id, body, created_at }), or null
//   ledger      the caller's stored push ledger
// Returns { status, body } to answer with, or { status: 200, send: true,
// payload, ledger } when a push should go out (ledger already includes it).
export function decideNotePush({ callerId, callerEmail, ownerUserId, links, latestNote, ledger, now }) {
  if (!callerId) return { status: 401, body: { error: "Not signed in." } };
  const owner = String(ownerUserId || "");
  if (!UUID.test(owner)) return { status: 400, body: { error: "Invalid request." } };

  const isOwner = owner === callerId;
  const link = isOwner ? null : (Array.isArray(links) ? links : []).find((row) => isAcceptedNoteLink(row, callerEmail));
  if (!isOwner && !link) return { status: 403, body: { error: "Not authorized." } };

  const createdAt = Date.parse(latestNote?.created_at || "");
  if (!latestNote?.id || !Number.isFinite(createdAt) || createdAt < now - NOTE_FRESH_MS) {
    return { status: 403, body: { error: "No new note to announce." } };
  }

  const recent = pruneLedger(ledger, now);
  if (recent.some((entry) => entry.id === latestNote.id)) {
    return { status: 200, body: { sent: 0, reason: "already notified" } };
  }
  if (recent.length >= NOTE_PUSH_LIMIT) {
    return { status: 429, body: { error: "Too many notes this hour. The note is saved; no push was sent." } };
  }

  return {
    status: 200,
    send: true,
    payload: notePushPayload({ isOwner, link, note: latestNote }),
    ledger: [...recent, { id: latestNote.id, at: now }],
  };
}
