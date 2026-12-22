// Shared UI primitives used across many screens — the first real
// components moved out of the monolithic app-source script (module
// split phase 5 — see docs/module-split-plan.md).
//
// These read from window.PlushLifeXxx globals (set by assets/*.js, which
// load as plain <script> tags before this bundle runs) rather than
// import()-ing those files directly — importing would make esbuild bundle
// their entire content a second time, duplicating what the separate
// <script> tags already loaded.
const { useEffect } = React;

// Mobile safety rules live with the shared UI layer so every dashboard/tool
// inherits the same protections without each panel having to remember them.
if (typeof document !== "undefined" && !document.getElementById("plushlife-mobile-ux-safety")) {
  const style = document.createElement("style");
  style.id = "plushlife-mobile-ux-safety";
  style.textContent = `
    html, body, #root { max-width: 100%; overflow-x: clip; }
    img, svg, video, canvas { max-width: 100%; }
    button, input, select, textarea { min-width: 0; max-width: 100%; }
    button:focus-visible, a:focus-visible, summary:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline: 3px solid var(--pl-theme-accent); outline-offset: 3px; }
    button, [role="button"], [role="tab"], summary { overflow-wrap: anywhere; touch-action: manipulation; }
    .pl-guardian-content button, .pl-guardian-content summary, .pl-calendar-cozy button { min-height:44px; }
    .pl-guardian-content input, .pl-guardian-content select, .pl-guardian-content textarea { background:var(--pl-theme-surface); color:var(--pl-theme-ink); }
    @media (pointer: coarse) {
      button, [role="button"], [role="tab"], summary { min-height: 44px; }
    }
    @media (max-width: 380px) {
      input, select, textarea { font-size: 16px !important; }
      [role="tablist"] { gap: 4px !important; }
      [role="tab"] { padding-left: 4px !important; padding-right: 4px !important; }
    }
    .pl-tool-backdrop{background:rgba(68,43,78,.40)!important;backdrop-filter:blur(9px) saturate(1.05)!important;-webkit-backdrop-filter:blur(9px) saturate(1.05)!important}
    .pl-tool-panel{position:relative;background:var(--pl-theme-surface)!important;border:1px solid var(--pl-theme-line)!important;box-shadow:0 24px 70px rgba(71,42,88,.28),inset 0 1px 0 rgba(255,255,255,.95)!important}
    .pl-tool-panel:before{content:"";position:absolute;inset:0 0 auto auto;width:130px;height:130px;border-radius:0 22px 0 100%;background:radial-gradient(circle at 65% 25%,rgba(255,192,228,.28),rgba(219,206,255,.13) 55%,transparent 73%);pointer-events:none}
    .pl-tool-header{background:var(--pl-theme-surface)!important;border-bottom:1px solid var(--pl-theme-line)!important}
    .pl-tool-title{font-size:15.5px!important;color:var(--pl-theme-ink)!important;letter-spacing:-.01em}
    .pl-tool-close{border-radius:999px!important;border-color:var(--pl-theme-line)!important;background:var(--pl-theme-surface)!important;color:var(--pl-theme-ink)!important;box-shadow:0 4px 12px rgba(92,59,110,.06)}
    .pl-tool-body{position:relative}
    .pl-tool-body>div>section,.pl-tool-body>section{border-radius:20px}
    .pl-tool-body button{transition:transform .15s ease,box-shadow .15s ease,filter .15s ease}
    .pl-tool-body button:active{transform:scale(.985)}
    .pl-tool-body input,.pl-tool-body select,.pl-tool-body textarea{border-color:var(--pl-theme-line)!important;background:var(--pl-theme-surface)!important;color:var(--pl-theme-ink)!important;box-shadow:inset 0 1px 2px rgba(90,57,105,.035)!important}
    .pl-tool-body summary{border-radius:14px}
    .pl-tool-body ::selection{background:var(--pl-theme-surface);color:var(--pl-theme-ink)}
    .pl-tool-panel::-webkit-scrollbar{width:8px}.pl-tool-panel::-webkit-scrollbar-thumb{background:var(--pl-theme-surface);border-radius:999px;border:2px solid #FFF7FC}.pl-tool-panel::-webkit-scrollbar-track{background:transparent}

    /* PlushLife visual language: soft, playful, compact, and consistent. */
    .pl-tool-panel{
      --pl-ink:var(--pl-theme-ink);--pl-muted:var(--pl-theme-muted);--pl-accent:var(--pl-theme-accent);--pl-accent-2:var(--pl-theme-accent-2);
      --pl-line:var(--pl-theme-line);--pl-soft:var(--pl-theme-surface-2);--pl-lilac:var(--pl-theme-surface-2);--pl-mint:var(--pl-theme-surface-2);
      --pl-shadow:0 8px 24px rgba(94,58,111,.07);
    }
    .pl-tool-header:after{
      content:"✦";margin-left:auto;margin-right:4px;color:var(--pl-theme-ink);font-size:12px;
      filter:drop-shadow(0 2px 4px rgba(194,101,199,.14));
    }
    .pl-tool-title{display:flex!important;align-items:center!important;gap:6px!important}
    .pl-tool-body :is(h1,h2,h3){color:var(--pl-theme-ink)}
    .pl-tool-body :is(p,small){color:var(--pl-muted)}
    .pl-tool-body :is(button,[role="button"]){-webkit-tap-highlight-color:transparent}
    .pl-tool-body :is(button,[role="button"]):not(:disabled):hover{filter:brightness(1.015);box-shadow:0 6px 16px rgba(102,62,119,.07)}
    .pl-tool-body :is(input,select,textarea):focus{outline:0!important;border-color:var(--pl-theme-line)!important;box-shadow:0 0 0 3px rgba(194,105,207,.10)!important}
    .pl-tool-body :is(input,select,textarea):focus-visible{outline:3px solid var(--pl-theme-accent)!important;outline-offset:3px}
    .pl-tool-body [role="tablist"]{box-shadow:inset 0 1px 0 rgba(255,255,255,.8)}
    .pl-tool-body [role="tab"][aria-selected="true"]{box-shadow:0 5px 14px rgba(155,79,180,.09)!important}
    .pl-tool-body details[open]>summary{color:var(--pl-theme-ink)!important}

    /* Older utility screens inherit the same cozy card treatment without changing their behavior. */
    [aria-label="🌷 Add & organize"] .pl-tool-body>div>div,
    [aria-label="🧸 Plush & Keepsakes"] .pl-tool-body>div>div,
    [aria-label="Guardian"] .pl-tool-body>div>div,
    [aria-label="My Guardians"] .pl-tool-body>div>div{
      border-color:var(--pl-line)!important;
      box-shadow:var(--pl-shadow)!important;
    }
    [aria-label="🌷 Add & organize"] .pl-tool-body>div>div{
      border-radius:18px!important;
    }
    [aria-label="🧸 Plush & Keepsakes"] .pl-tool-body>div>div{
      border-radius:20px!important;
    }

    [aria-label="🌷 Add & organize"] .pl-tool-body button[aria-pressed="true"],
    [aria-label="🧸 Plush & Keepsakes"] .pl-tool-body button[aria-pressed="true"],
    [aria-label="Settings"] .pl-tool-body button[aria-pressed="true"]{
      border-color:var(--pl-theme-line)!important;background:var(--pl-theme-surface)!important;color:var(--pl-theme-ink)!important;
    }

    @keyframes plSoftPop{0%{transform:scale(.96)}70%{transform:scale(1.025)}100%{transform:scale(1)}}
    @keyframes plTinyFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
    .pl-tool-body button:focus-visible{outline:2px solid var(--pl-theme-accent)!important;outline-offset:2px}
    .pl-tool-body button[aria-pressed="true"],.pl-tool-body [role="tab"][aria-selected="true"]{animation:plSoftPop .2s ease-out}
    @media(max-width:520px){.pl-tool-backdrop{padding:8px 7px max(8px,var(--pl-safe-bottom,0px))!important}.pl-tool-panel{border-radius:22px!important;max-height:calc(100dvh - 16px)!important}.pl-tool-header{padding:11px 12px!important}.pl-tool-body{padding:11px!important}}
  `;
  document.head.appendChild(style);
}

class PanelErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    try {
      window.dispatchEvent(new CustomEvent("plushlife:panel-error", {
        detail: {
          panel: this.props.label || "Panel",
          message: String(error?.message || error || "Unknown panel error"),
          componentStack: String(info?.componentStack || "").slice(0, 1800),
        },
      }));
    } catch (_error) {}
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{ margin: "12px 0", padding: 14, borderRadius: 14, border: "1px solid var(--pl-theme-line)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink)" }}>
        <div style={{ fontWeight: 900, fontSize: 13 }}>This section hit a snag.</div>
        <div style={{ marginTop: 4, fontSize: 11.5, lineHeight: 1.5 }}>Your saved data was not changed. Close this panel and try opening it again.</div>
        <button type="button" onClick={() => this.setState({ failed: false })} style={{ marginTop: 9, minHeight: 44, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--pl-theme-line)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink)", fontWeight: 900, cursor: "pointer" }}>Try this section again</button>
      </div>
    );
  }
}

export function SafePanelRegion({ label, children }) {
  return <PanelErrorBoundary label={label}>{children}</PanelErrorBoundary>;
}

export function ToolPanel({ title, displayTitle, onClose, children, inline = false, hideClose = false, hideHeader = false }) {
  const onCloseRef = React.useRef(onClose);
  const panelRef = React.useRef(null);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (inline) return undefined;
    const previousActive = document.activeElement;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", closeOnEscape);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Both focus moves below wait a tick, so each first checks that the person
    // hasn't already moved on; otherwise a quick key press lands on the wrong button.
    const openFocus = window.setTimeout(() => {
      if (panelRef.current?.contains(document.activeElement)) return;
      const firstFocusable = panelRef.current?.querySelector?.("button, input, select, textarea, [tabindex]:not([tabindex='-1'])");
      firstFocusable?.focus?.({ preventScroll: true });
    }, 0);
    return () => {
      window.clearTimeout(openFocus);
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = previousOverflow;
      if (previousActive && typeof previousActive.focus === "function") {
        window.setTimeout(() => {
          const now = document.activeElement;
          if (!now || now === document.body) previousActive.focus({ preventScroll: true });
        }, 0);
      }
    };
  }, [inline]);

  return (
    <div
      role={inline ? "region" : "dialog"}
      aria-modal={inline ? undefined : "true"}
      aria-label={title}
      data-plush-panel={title}
      onMouseDown={(event) => {
        if (!inline && event.target === event.currentTarget) onClose();
      }}
      className={inline ? "pl-inline-tool" : "pl-tool-backdrop"}
      style={inline ? { margin: "0 0 18px" } : {
        position: "fixed", inset: 0, zIndex: 2000,
        padding: "max(12px, var(--pl-safe-top,0px)) 12px max(12px, var(--pl-safe-bottom,0px))",
        display: "grid", placeItems: "center", background: "rgba(55,38,64,.48)", backdropFilter: "blur(5px)",
      }}
    >
      <div
        ref={panelRef}
        className="pl-tool-panel"
        onMouseDown={(event) => event.stopPropagation()}
        style={inline ? {
          width: "100%", borderRadius: 22, background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line)",
          boxShadow: "0 10px 28px rgba(62,35,75,.12)",
        } : {
          width: "min(760px,100%)", maxHeight: "calc(100dvh - max(12px, var(--pl-safe-top,0px)) - max(12px, var(--pl-safe-bottom,0px)))", overflowY: "auto", boxSizing: "border-box",
          borderRadius: 22, background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line)",
          boxShadow: "0 24px 70px rgba(62,35,75,.34)", overscrollBehavior: "contain",
        }}
      >
        {!hideHeader && <div className="pl-tool-header" style={{
          position: "sticky", top: 0, zIndex: 2, display: "flex", justifyContent: "space-between", alignItems: "center",
          gap: 12, padding: "13px 15px", background: "var(--pl-theme-surface)", borderBottom: "1px solid var(--pl-theme-line)",
          backdropFilter: "blur(8px)",
        }}>
          <div className="pl-tool-title" role={inline ? "heading" : undefined} aria-level={inline ? 1 : undefined} style={{ minWidth: 0, fontSize: 15, fontWeight: 900, color: "var(--pl-theme-ink)" }}>{displayTitle || title}</div>
          {!hideClose && <button type="button" className="pl-tool-close" onClick={onClose} aria-label={`Close ${title}`} style={{
            minWidth: 58, minHeight: 48, padding: "7px 11px", borderRadius: 11, border: "1px solid var(--pl-theme-line)",
            background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink)", fontWeight: 900, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0, overflowWrap: "normal",
          }}>{inline ? "Back" : "Close"}</button>}
        </div>}
        <div className="pl-tool-body" style={{ padding: "16px" }}><PanelErrorBoundary label={title}>{children}</PanelErrorBoundary></div>
      </div>
    </div>
  );
}

export function habitTypeForRow(row) {
  if (["build", "reduce"].includes(row?.habitType)) return row.habitType;
  const type=window.PlushLifeSchedule?.habitTypeForTask?.(row?.sourceTask || row);
  return ["build", "reduce"].includes(type) ? type : "regular";
}

export const HabitTypeIcon = React.memo(function HabitTypeIcon({ task, habitType: explicitType }) {
  const habitType = explicitType || habitTypeForRow(task);
  if (habitType === "regular") return null;
  return (
    <span className="pl-habit-tag" data-habit-kind={habitType}>
      <span aria-hidden="true">{habitType === "build" ? "🌱" : "🍂"}</span>
      {habitType === "build" ? "Build habit" : "Reduce habit"}
    </span>
  );
});

// Promise-based replacement for window.confirm(). Call `ask({ title, message,
// confirmLabel, cancelLabel, danger })` from any async event handler and
// `await` the boolean result. Renders one app-styled, accessible dialog.
export function useConfirmation() {
  const [request, setRequest] = React.useState(null);
  const resolverRef = React.useRef(null);
  const cancelButtonRef = React.useRef(null);

  const ask = React.useCallback(({ title, message, confirmLabel = "Continue", cancelLabel = "Never mind", danger = false }) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setRequest({ title, message, confirmLabel, cancelLabel, danger });
    });
  }, []);

  const answer = React.useCallback((value) => {
    setRequest(null);
    const resolve = resolverRef.current;
    resolverRef.current = null;
    if (resolve) resolve(value);
  }, []);

  React.useEffect(() => {
    if (!request) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") answer(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    window.setTimeout(() => cancelButtonRef.current?.focus?.({ preventScroll: true }), 0);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [request, answer]);

  const dialog = request ? (
    <div role="dialog" aria-modal="true" aria-labelledby="plushlife-confirm-title" aria-describedby="plushlife-confirm-message" onMouseDown={(event) => { if (event.target === event.currentTarget) answer(false); }} style={{ position: "fixed", inset: 0, zIndex: 4000, display: "grid", placeItems: "center", padding: 18, background: "rgba(45,32,56,.45)", backdropFilter: "blur(4px)" }}>
      <div style={{ position: "relative", width: "min(100%, 390px)", padding: 20, borderRadius: 22, background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line)", boxShadow: "0 24px 70px rgba(45,32,56,.25)" }}>
        <button type="button" aria-label="Close" onClick={() => answer(false)} style={{ position: "absolute", top: 10, right: 10, width: 44, height: 44, borderRadius: 999, border: "1px solid var(--pl-theme-line)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink)", fontSize: 20, fontWeight: 900, cursor: "pointer" }}>×</button>
        <div id="plushlife-confirm-title" style={{ paddingRight: 48, fontSize: 19, fontWeight: 900, color: "var(--pl-theme-ink)" }}>{request.title}</div>
        <div id="plushlife-confirm-message" style={{ marginTop: 8, fontSize: 13, lineHeight: 1.55, color: "var(--pl-theme-ink)", whiteSpace: "pre-wrap" }}>{request.message}</div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
          <button ref={cancelButtonRef} type="button" onClick={() => answer(false)} style={{ minHeight: 44, padding: "8px 14px", borderRadius: 10, border: "1px solid var(--pl-theme-line)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink)", fontWeight: 900, cursor: "pointer" }}>{request.cancelLabel}</button>
          <button type="button" onClick={() => answer(true)} style={{ minHeight: 44, padding: "8px 14px", borderRadius: 10, border: 0, background: request.danger ? "var(--pl-theme-accent)" : "var(--pl-theme-accent)", color: "var(--pl-theme-on-accent)", fontWeight: 900, cursor: "pointer" }}>{request.confirmLabel}</button>
        </div>
      </div>
    </div>
  ) : null;

  return [ask, dialog];
}
