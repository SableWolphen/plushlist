import { guardianOneAsks, findGuardianOneAsk, guardianOneAskLabel } from "../guardian-one-ask.mjs";

export function GuardianOneAsk({ recipient, label, busy, send }) {
  const [askChoice, setAskChoice] = React.useState("");
  const [review, setReview] = React.useState(null);
  const askPreset = findGuardianOneAsk(askChoice);
  const canConfirmAsk = !!(askPreset && review && recipient &&
    review.preset === askPreset.id && review.linkId === recipient.id && review.email === recipient.caregiver_email);
  const confirmOneAsk = async () => {
    if (canConfirmAsk && await send(review)) { setAskChoice(""); setReview(null); }
  };
  return (
    <section aria-label="Ask for one thing" style={{ margin: "12px 0", display: "grid", gap: 8 }}>
      <strong>Ask for one thing</strong>
      {!canConfirmAsk && <>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {guardianOneAsks.map(ask => <button key={ask.id} type="button" className="pl-calm-refresh" aria-pressed={askChoice === ask.id} disabled={busy} onClick={() => { setAskChoice(ask.id); setReview(null); }}>{ask.label}</button>)}
        </div>
        <button type="button" className="pl-calm-refresh" disabled={!askPreset || !recipient || busy} onClick={() => recipient && askPreset && setReview({ preset: askPreset.id, linkId: recipient.id, email: recipient.caregiver_email })}>Review ask</button>
      </>}
      {canConfirmAsk && <div role="group" aria-label="Review your ask" style={{ display: "grid", gap: 6, overflowWrap: "anywhere" }}>
        <strong>Only to {label}</strong>
        <small>{review.email}</small>
        <p style={{ margin: 0 }}>{askPreset.text}</p>
        <small>They can read this in PlushLife Support. No alert, reminder, or habit activity is sent.</small>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button type="button" className="pl-calm-refresh" disabled={busy} onClick={() => setReview(null)}>Back to choices</button>
          <button type="button" className="pl-calm-refresh" disabled={busy} aria-busy={busy} onClick={confirmOneAsk}>Send this ask</button>
        </div>
      </div>}
    </section>
  );
}

export function GuardianInbox({ requests, name, update, types }) {
  return (
    <div style={{ marginBottom: 14, padding: 13, borderRadius: 13, background: "var(--pl-theme-surface,#FFF9FD)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
      <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#A65DC1)" }}>{name || "They"} asked for help</div>
      {requests.map((request) => (
        <div key={request.id} style={{ marginTop: 8, padding: 10, borderRadius: 11, background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
          <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-ink,#5B4B6B)" }}>{guardianOneAskLabel(request.request_type, request.message) || types.find(([value]) => value === request.request_type)?.[1] || request.request_type.replace(/_/g, " ")}</div>
          {request.message && <div style={{ marginTop: 4, color: "var(--pl-theme-ink,#6B5A7D)", fontSize: 14, lineHeight: 1.45 }}>{request.message}</div>}
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            {request.status === "open" && <button type="button" onClick={() => update(request.id, "acknowledged")} style={{ padding: "6px 9px", borderRadius: 8, border: 0, background: "var(--pl-theme-accent,#4C8FE8)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>I saw this</button>}
            <button type="button" onClick={() => update(request.id, "resolved")} style={{ padding: "6px 9px", borderRadius: 8, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#318C79)", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>Mark done</button>
          </div>
        </div>
      ))}
    </div>
  );
}
