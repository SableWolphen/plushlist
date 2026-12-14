import { ratingPromptVisible } from "./rating-moment.jsx";
import { RoomContext } from "./room-context.jsx";

// A quiet, optional way to tell a friend about PlushLife. It shares only a
// short line and the Play Store link: no name, tasks or progress.
export function InviteFriendCard() {
  const [status, setStatus] = React.useState("");
  const invite = async () => {
    // Loaded on tap so the share-card code stays out of the settings bundle.
    let result = "failed";
    try {
      const { buildInviteText, shareText } = await import("./share-card.js");
      result = await shareText({ text: buildInviteText(), title: "PlushLife" });
    } catch (_error) {}
    setStatus(result === "copied" ? "Link copied. Paste it wherever you like 💜" : result === "failed" ? "Couldn't open sharing on this device just now." : "");
  };
  return (
    <div className="pl-design-card pl-settings-card" style={{ background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line,#E9DDF6)", borderRadius: 20, overflow: "hidden", boxShadow: "0 8px 22px rgba(25,18,31,.10)", padding: 15, marginBottom: 12 }}>
      <div style={{ fontWeight: 900, color: "var(--pl-theme-ink,#5F4A6B)", fontSize: 13 }}>💜 Know someone who'd like PlushLife?</div>
      <div style={{ marginTop: 4, fontSize: 11.5, lineHeight: 1.45, color: "var(--pl-theme-muted,#8A7895)" }}>Send them the link. Nothing about your tasks or progress is shared.</div>
      <button type="button" onClick={invite} style={{ marginTop: 9, padding: "9px 12px", borderRadius: 13, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#755D82)", fontWeight: 800, cursor: "pointer" }}>Tell a friend</button>
      {status && <div role="status" style={{ marginTop: 7, color: "var(--pl-theme-ink,#755D82)", fontSize: 11.5 }}>{status}</div>}
    </div>
  );
}

const GOOD_DAY_INVITE_KEY = "plushlife:good-day-invite:v1";
const DAY_MS = 24 * 60 * 60 * 1000;

function readGoodDayInviteState() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(GOOD_DAY_INVITE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_error) {
    return {};
  }
}

// After a good day (three or more things done), a small optional nudge to
// tell a friend. It never shows alongside the rating prompt, "Not now" quiets
// it for three weeks and sharing quiets it for two months. Only the invite
// line and link are shared: no name, tasks or progress.
export function GoodDayInvite({ completedCount = 0 }) {
  const room = React.useContext(RoomContext);
  const caringDays = room?.stats?.dates?.length ?? 0;
  const [state, setState] = React.useState(readGoodDayInviteState);
  const [status, setStatus] = React.useState("");
  const now = Date.now();
  const quietUntil = Number(state.quietUntil || 0);
  if (!status && (completedCount < 3 || quietUntil > now || ratingPromptVisible(completedCount, caringDays))) return null;

  const save = (next) => {
    setState(next);
    try { window.localStorage.setItem(GOOD_DAY_INVITE_KEY, JSON.stringify(next)); } catch (_error) {}
  };
  const invite = async () => {
    let result = "failed";
    try {
      const { buildInviteText, shareText } = await import("./share-card.js");
      result = await shareText({ text: buildInviteText(), title: "PlushLife" });
    } catch (_error) {}
    if (result === "failed") { setStatus("Couldn't open sharing on this device just now."); return; }
    save({ ...state, quietUntil: now + 60 * DAY_MS, sharedAt: new Date().toISOString() });
    setStatus(result === "copied" ? "Link copied. Paste it wherever you like 💜" : "Thank you for sharing PlushLife 💜");
  };
  const later = () => save({ ...state, quietUntil: now + 21 * DAY_MS });

  return (
    <div role="region" aria-label="Tell a friend about PlushLife" style={{ marginTop: 10, padding: "10px 11px", borderRadius: 12, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)" }}>
      {status ? (
        <div role="status" style={{ fontSize: 11.5, fontWeight: 800, color: "var(--pl-theme-ink,#755D82)" }}>{status}</div>
      ) : (
        <>
          <div style={{ fontSize: 11.5, fontWeight: 900, color: "var(--pl-theme-ink,#5F4A6B)" }}>💜 Good day! Know someone who'd like this?</div>
          <div style={{ marginTop: 3, fontSize: 10.8, lineHeight: 1.4, color: "var(--pl-theme-muted,#8A7895)" }}>Send them the link. Nothing about your tasks or progress is shared.</div>
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={invite} style={{ minHeight: 44, padding: "8px 11px", borderRadius: 10, border: 0, background: "var(--pl-theme-accent,#A65DC1)", color: "var(--pl-theme-on-accent,white)", fontWeight: 900, cursor: "pointer" }}>Tell a friend</button>
            <button type="button" onClick={later} style={{ minHeight: 44, padding: "8px 11px", borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-muted,#8A7895)", fontWeight: 800, cursor: "pointer" }}>Not now</button>
          </div>
        </>
      )}
    </div>
  );
}
