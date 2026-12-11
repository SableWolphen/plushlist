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
