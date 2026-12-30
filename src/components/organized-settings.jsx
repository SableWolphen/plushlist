import { syncPresentation } from "../sync-presentation.mjs";
import { CozyComfortContext } from "./cozy-space.jsx";
import { HomeLayoutEditor } from "./home-layout-editor.jsx";
import { ToolPanel } from "./shared.jsx";
import { PLUS_SUMMARY } from "../plush-gold.js";
import { PlushGoldPreview } from "./plush-gold-preview.jsx";
import { RecommendationSettings } from "./recommendation-settings.jsx";
import { SafetyPanel } from "./info-panels.jsx";

const LazyWidgetSettings = React.lazy(() => import("./widget-settings.jsx").then(module => ({ default: module.WidgetSettings })));
const LazyInviteFriendCard = React.lazy(() => import("./invite-friend-card.jsx").then((module) => ({ default: module.InviteFriendCard })));
const LazyPrivateExportPanel = React.lazy(() => import("./private-export-panel.jsx"));
const LazyAppearanceThemePicker = React.lazy(() => import("./appearance-theme-picker.jsx").then((module) => ({ default: module.AppearanceThemePicker })));

const cardStyle = {
  background: "var(--pl-theme-surface)",
  border: "1px solid var(--pl-theme-line,#E9DDF6)",
  borderRadius: 20,
  overflow: "hidden",
  boxShadow: "0 8px 22px rgba(25,18,31,.10)",
};

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "11px 12px",
  borderRadius: 13,
  border: "1px solid var(--pl-theme-line,#E9DDF6)",
  background: "var(--pl-theme-surface)",
  color: "var(--pl-theme-ink,#51425E)",
  fontSize: 14,
};

const primaryButton = {
  padding: "10px 13px",
  borderRadius: 13,
  border: 0,
  background: "var(--pl-theme-accent)",
  color: "var(--pl-theme-on-accent,#fff)",
  fontWeight: 900,
  cursor: "pointer",
};

const secondaryButton = {
  padding: "9px 12px",
  borderRadius: 13,
  border: "1px solid var(--pl-theme-line,#E9DDF6)",
  background: "var(--pl-theme-surface)",
  color: "var(--pl-theme-ink,#755D82)",
  fontWeight: 800,
  cursor: "pointer",
};

function SectionTitle({ icon, title, description }) {
  return (
    <header className="pl-workspace-heading pl-settings-heading">
      <h1><span aria-hidden="true">{icon}</span> {title}</h1>
      {description && <p>{description}</p>}
    </header>
  );
}

function Card({ children, style }) {
  // Settings cards use the same card look as every other screen (pl-design-card); only spacing stays here.
  return <div className="pl-design-card pl-settings-card" style={{ ...cardStyle, padding: 15, marginBottom: 12, ...style }}>{children}</div>;
}

function SettingsHomeRow({ icon, title, description, onClick, badge, featured = false, tile = false }) {
  return (
    <button type="button" onClick={onClick} className={tile ? "pl-walk-settings-tile" : undefined} style={{
      width: "100%", border: 0, borderBottom: "1px solid var(--pl-theme-line,#E9DDF6)", background: featured ? "var(--pl-theme-surface-2)" : "transparent",
      padding: "14px", minHeight: 64, display: "grid", gridTemplateColumns: "38px minmax(0,1fr) auto", gap: 10,
      alignItems: "center", textAlign: "left", cursor: "pointer", color: "inherit",
    }}>
      <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 13, display: "grid", placeItems: "center", background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line,#E9DDF6)", boxShadow: "0 4px 10px rgba(102,66,119,.05)", fontSize: 19 }}>{icon}</span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 14.5, fontWeight: 900, color: "var(--pl-theme-ink,#5B4B6B)" }}>{title}</span>
        <span style={{ display: "block", marginTop: 3, fontSize: 13, lineHeight: 1.45, color: "var(--pl-theme-muted,#8A7895)" }}>{description}</span>
      </span>
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {badge && <span style={{ padding: "3px 7px", borderRadius: 999, background: "var(--pl-theme-surface-2,#EEF8F4)", color: "var(--pl-theme-ink,#38816F)", fontSize: 10, fontWeight: 900 }}>{badge}</span>}
        <span aria-hidden="true" style={{ color: "var(--pl-theme-muted,#A997B2)", fontSize: 22 }}>›</span>
      </span>
    </button>
  );
}

function ToggleRow({ checked, onChange, title, description }) {
  return (
    <label style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 12, alignItems: "center", minHeight: 48, padding: "12px 0", borderBottom: "1px solid var(--pl-theme-line,#E9DDF6)", cursor: "pointer" }}>
      <span>
        <span style={{ display: "block", fontSize: 13.5, fontWeight: 850, color: "var(--pl-theme-ink,#5B4B6B)" }}>{title}</span>
        {description && <span style={{ display: "block", marginTop: 3, fontSize: 13, lineHeight: 1.5, color: "var(--pl-theme-muted,#8A7895)" }}>{description}</span>}
      </span>
      <input type="checkbox" checked={!!checked} onChange={onChange} style={{ width: 22, height: 22, accentColor: "var(--pl-theme-accent)" }} />
    </label>
  );
}

function DetailHeader({ title, onBack, parent }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
      <button type="button" onClick={onBack} aria-label={parent ? "Back to " + parent : "Back to settings"} style={{ ...secondaryButton, padding: "7px 10px", minWidth: 44 }}>‹ {parent || "All settings"}</button>
      <div style={{ fontSize: 16, fontWeight: 900, color: "var(--pl-theme-ink,#5B4B6B)" }}>{title}</div>
    </div>
  );
}

const ProgressWaiting=React.lazy(()=>import("./progress-waiting.jsx").then(module=>({default:module.ProgressWaiting})).catch(()=>({default:()=> <p>Waiting changes are kept. Connect to review.</p>})));

export function SettingsPanel({ scheduleAlertsAvailable=false, scheduleAlertsEnabled=false, onToggleScheduleAlerts, scheduleAlertMode="each", onChangeScheduleAlertMode, open, onClose, onOpenGuardian, guardianInviteCount=0, openWhatsChanged, openProgressTools, openDailyCheckIn, dailyCheckIn, pct, rows, viewDone, weeklyOverallPct, widgetSyncMsg, setWidgetSyncMsg, displayNameDraft, setDisplayNameDraft, saveDisplayName, comfortItemDraft, setComfortItemDraft, saveComfortItem, preferences, appearanceTheme, selectAppearanceTheme, dinoTheme, updatePreference, enableNotifications, smartReminderSuggestion, restDatesSet, period, restRangeDraft, setRestRangeDraft, saveRestRange, restDates, feedbackText, setFeedbackText, submitFeedback, feedbackMessage, progressReview,onDownloadPendingProgress,onDiscardHeldProgress,restoreFileInputRef, restoreFromBackup, deleteAllCheckIns, deleteAllReflections, user, online, syncStatus, lastSyncedAt, syncNow, emailChangeDraft, setEmailChangeDraft, requestEmailChange, signingOut, handleSignOut, signOutOtherDevices, deleteMyAccount, deviceBackupStatus, refreshDeviceBackup, deviceBackupBusy, verifyDeviceBackupNow, deviceBackupVerifyBusy, settingsMessage, supabaseClient = null }) {
  const [section, setSection] = React.useState("home");
  const [quietBack, setQuietBack] = React.useState("notifications");
  const [search, setSearch] = React.useState("");
  const [safetyOpen, setSafetyOpen] = React.useState(false);
  const settingsTop = React.useRef(null);
  React.useEffect(() => { if (section !== "home") settingsTop.current?.focus(); }, [section]);
  const cozy = React.useContext(CozyComfortContext);
  const [preferredNameDraft, setPreferredNameDraft] = React.useState("");
  const [plushNameDraft, setPlushNameDraft] = React.useState("");
  React.useEffect(() => {
    if (!open || cozy?.status !== "ready") return;
    setPreferredNameDraft(String(cozy?.profile?.fields?.nickname || ""));
    setPlushNameDraft(String(cozy?.profile?.pet_name || ""));
  }, [open, cozy?.status, cozy?.profile?.fields?.nickname, cozy?.profile?.pet_name]);
  const [scheduleAlertError,setScheduleAlertError]=React.useState("");
  React.useEffect(()=>setScheduleAlertError(""),[user?.id]);
  const [nameSaveStatus, setNameSaveStatus] = React.useState({ field: "", text: "" });
  const showNameSaveStatus = (field, text) => setNameSaveStatus({ field, text });
  const saveCozyName = async (field, next) => {
    if (!cozy || cozy.status !== "ready") return;
    showNameSaveStatus(field, "");
    try {
      const saved = await cozy.save(next);
      showNameSaveStatus(field, saved === false ? "Couldn't save. Please try again." : "Saved");
    } catch (_error) {
      showNameSaveStatus(field, "Couldn't save. Please try again.");
    }
  };
  const savePreferredName = () => saveCozyName("preferred", {...cozy?.profile, fields:{...cozy?.profile?.fields, nickname:preferredNameDraft.trim()}});
  const savePlushName = () => saveCozyName("plush", {...cozy?.profile, pet_name:plushNameDraft.trim()});
  const [comebackOptOut, setComebackOptOut] = React.useState(() => {
    try { return !!window.PlushLifeComebackReminder?.isOptedOut?.(); } catch (_error) { return false; }
  });
  React.useEffect(() => {
    const resync = () => {
      try { setComebackOptOut(!!window.PlushLifeComebackReminder?.isOptedOut?.()); } catch (_error) {}
    };
    window.addEventListener("plushlife:comeback-reminder-optout-changed", resync);
    return () => window.removeEventListener("plushlife:comeback-reminder-optout-changed", resync);
  }, []);
  const [reviewOtherSessionsFor, setReviewOtherSessionsFor] = React.useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = React.useState("");
  const [deletingAccount, setDeletingAccount] = React.useState(false);
  const deleteOpenerRef = React.useRef(null);
  const deleteInputRef = React.useRef(null);
  const openDeleteDialog = (event) => {
    deleteOpenerRef.current = event?.currentTarget || (typeof document !== "undefined" ? document.activeElement : null);
    setDeleteConfirmation("");
    setDeleteDialogOpen(true);
  };
  React.useEffect(() => {
    if (!deleteDialogOpen) return undefined;
    try { deleteInputRef.current?.focus?.(); } catch (_error) {}
    return () => {
      const opener = deleteOpenerRef.current;
      deleteOpenerRef.current = null;
      if (opener && opener.isConnected && typeof opener.focus === "function") {
        try { opener.focus({ preventScroll: true }); } catch (_error) {}
      }
    };
  }, [deleteDialogOpen]);
  React.useEffect(() => {
    if (!deleteDialogOpen || deletingAccount) return undefined;
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault?.();
      setDeleteDialogOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [deleteDialogOpen, deletingAccount]);

  React.useEffect(() => {
    if (!open) {
      setSection("home");
      setSearch("");
    }
  }, [open]);

  React.useEffect(() => { setSection("home"); setSearch(""); setDeleteDialogOpen(false); setDeleteConfirmation(""); }, [user?.id]);

  React.useEffect(() => { setReviewOtherSessionsFor(null); }, [open, section, user?.id]);

  if (!open) return null;

  const categories = [
    ...(onOpenGuardian?[["guardian", "♡", "Guardian", guardianInviteCount ? "Review incoming Guardian invitations" : "Manage people you trust and what you share", "guardian sharing support invite"]]:[]),
    ["personalize", "🎨", "Appearance & comfort", "Names, themes and Today layout", "name profile theme dark baby mommy daddy nursery dino appearance comfort"],
    ["themes", "🎨", "Themes", "Preview a look before applying it", "color background dark light"],
    ["names", "🧸", "Names & comfort item", "What Plush calls you, your tracker name, and your Plush", "preferred name profile comfort"],
    ["today-layout", "☀️", "Customize Today", "Choose how your daily list appears", "layout list checks"],
    ["quiet", "🌙", "Quiet hours & wording", "Choose quiet times and lock-screen text", "reminders privacy discreet quiet"],
    ["notifications", "🔔", "Notifications & Reminders", "Reminder times, quiet hours, rest & vacation", "notifications reminders quiet push nurturing discreet"],
    ["experience", "✨", "Text & accessibility", "Text size, contrast and reduced motion", "focus accessibility text motion contrast simple insights colorblind consistency"],
    ["recommendations", "🧠", "Recommendations", "Suggestion boundaries and learned-pattern corrections", "recommendations learning profile boundaries forget correction"],
    ["devices", "📱", "Phone widget", "Home-screen widget and phone controls", "widget phone devices"],
    ["rest", "🌴", "Rest & Vacation", "Pause tasks and reminders without losing progress", "rest vacation illness pause"],
    ["privacy", "🔐", "Privacy & Data", "Backup, restore, suggestion privacy & data controls", "privacy data backup restore export delete reflections check-ins"],
    ["support", "💬", "Help & Feedback", "Send feedback or find urgent help resources", "feedback help support bug urgent crisis emergency safety 988 hotline plushsafety"],
    ["gold", "✨", "PlushLife Plus Preview", PLUS_SUMMARY, "gold premium plus preview subscription intelligence"],
    ["account", "🔑", "Account & sync", "Email, sync, membership & sign out", "account email sync sign out delete account"],
  ];

  const query = search.trim().toLowerCase();
  const visibleCategories = query ? categories.filter((item) => `${item[2]} ${item[3]} ${item[4]}`.toLowerCase().includes(query)) : categories;
  const homeGroups = [
    ["Make it yours", ["themes", "experience", "personalize", "notifications"]],
    ["Account & support", ["account", "privacy", "guardian", "support"]],
  ];
  const rowFor = ([id, icon, title, description], layout) => <SettingsHomeRow key={id} icon={icon} title={title} description={description}
    featured={layout === "featured"} tile={layout === "tile"} onClick={id === "guardian" ? onOpenGuardian : () => setSection(id)}
    badge={id === "guardian" && guardianInviteCount ? String(guardianInviteCount) : id === "account" && (!online || syncStatus === "offline") ? "Offline" : null} />;

  const settingsRoutes = (label, ids) => <div role="group" aria-label={label} className="pl-design-card pl-settings-card" style={{...cardStyle,marginBottom:12}}>
    {ids.map(id=>categories.find(option=>option[0]===id)).filter(Boolean).map(([id,icon,title,description])=>
      <SettingsHomeRow key={id} icon={icon} title={title} description={description} onClick={()=>{if(id==="quiet")setQuietBack(section);setSection(id);}} />)}
  </div>;

  const home = (
    <>
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 13, color: "var(--pl-theme-muted,#8A7895)", lineHeight: 1.45 }}>Find a setting by name or choose a category.</div>
        <div style={{ position: "relative", marginTop: 11 }}>
          <span aria-hidden="true" style={{ position: "absolute", left: 12, top: 11, color: "var(--pl-theme-muted,#A493AD)" }}>⌕</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search settings" aria-label="Search settings" style={{ ...inputStyle, paddingLeft: 35, background: "var(--pl-theme-surface,#FFFCFE)" }} />
        </div>
      </div>
      <style>{`
        .pl-settings-workspace .pl-walk-settings-group{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:14px}
        .pl-settings-workspace .pl-walk-settings-tile{display:flex!important;flex-direction:column;align-items:flex-start!important;border:1px solid var(--pl-theme-line)!important;border-radius:15px;background:var(--pl-theme-surface)!important;overflow-wrap:anywhere;padding:11px!important}
        .pl-settings-workspace .pl-walk-settings-tile>span:last-child{margin-top:auto}
        .pl-settings-workspace .pl-walk-settings-tile>span:last-child>span[aria-hidden]{display:none}
        .pl-settings-workspace .pl-walk-settings-heading{margin:12px 0 7px;font-size:17px;color:var(--pl-theme-ink)}
        .pl-settings-workspace .pl-walk-settings-plus{margin:0 0 11px;overflow:hidden}
      `}</style>
      {query ? <div className="pl-design-card pl-settings-card" style={cardStyle}>
        {visibleCategories.map(item=>rowFor(item))}
        {visibleCategories.length === 0 && <p role="status" style={{padding:18}}>No settings match “{search}”.</p>}
      </div> : <>
        <div className="pl-design-card pl-settings-card pl-walk-settings-plus" style={cardStyle}>{rowFor(categories.find(([id])=>id==="gold"),"featured")}</div>
        {homeGroups.map(([heading,ids])=><section key={heading} aria-label={heading}><h2 className="pl-walk-settings-heading">{heading}</h2><div className="pl-walk-settings-group">
          {ids.map(id=>categories.find(item=>item[0]===id)).filter(Boolean).map(item=>rowFor(item,"tile"))}
        </div></section>)}
      </>}
      {settingsMessage && <div role="status" style={{ marginTop: 12, padding: "10px 12px", borderRadius: 11, background: "var(--pl-theme-surface-2,#F0FAF6)", color: "var(--pl-theme-ink,#347865)", fontSize: 12, fontWeight: 800 }}>{settingsMessage}</div>}
    </>
  );

  const personalize = (
    <>
      <DetailHeader title="Appearance & comfort" onBack={() => setSection("home")} />
      <SectionTitle icon="👤" title="Make PlushLife yours" description="Your name, comfort wording, and visual style live here." />
      {settingsRoutes("Appearance options", ["themes","names","today-layout","experience","devices"])}
    </>
  );
  const names = (
    <>
      <DetailHeader title="Names & comfort item" parent="Appearance" onBack={()=>setSection("personalize")}/>
      <Card>
        <label style={{ display: "grid", gap: 6, fontSize: 11.5, fontWeight: 900, color: "var(--pl-theme-ink,#745D81)" }}>
          WHAT PLUSH CALLS YOU
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8 }}>
            <input type="text" value={preferredNameDraft} onChange={(event) => { setPreferredNameDraft(event.target.value); if (nameSaveStatus.field === "preferred") showNameSaveStatus("", ""); }} onKeyDown={(event) => { if (event.key === "Enter") savePreferredName(); }} maxLength={40} placeholder="What your Plush should call you" style={inputStyle} />
            <button type="button" onClick={savePreferredName} disabled={cozy?.status !== "ready"} style={primaryButton}>Save</button>
          </div>
        </label>
        <div role="status" style={{ minHeight: 16, marginTop: 4, fontSize: 11.5, fontWeight: 800, color: "var(--pl-theme-ink,#347865)" }}>{nameSaveStatus.field === "preferred" ? nameSaveStatus.text : ""}</div>
        <label style={{ display: "grid", gap: 6, marginTop: 15, fontSize: 11.5, fontWeight: 900, color: "var(--pl-theme-ink,#745D81)" }}>
          PLUSH NAME · OPTIONAL
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8 }}>
            <input type="text" value={plushNameDraft} onChange={(event) => { setPlushNameDraft(event.target.value); if (nameSaveStatus.field === "plush") showNameSaveStatus("", ""); }} onKeyDown={(event) => { if (event.key === "Enter") savePlushName(); }} maxLength={40} placeholder="Name your companion" style={inputStyle} />
            <button type="button" onClick={savePlushName} disabled={cozy?.status !== "ready"} style={primaryButton}>Save</button>
          </div>
        </label>
        <div role="status" style={{ minHeight: 16, marginTop: 4, fontSize: 11.5, fontWeight: 800, color: "var(--pl-theme-ink,#347865)" }}>{nameSaveStatus.field === "plush" ? nameSaveStatus.text : ""}</div>
      </Card>
      <Card>
        <label style={{ display: "grid", gap: 6, fontSize: 11.5, fontWeight: 900, color: "var(--pl-theme-ink,#745D81)" }}>
          TRACKER NAME
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8 }}>
            <input type="text" value={displayNameDraft} onChange={(event) => setDisplayNameDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveDisplayName(); }} maxLength={40} placeholder="Your name" style={inputStyle} />
            <button type="button" onClick={saveDisplayName} style={primaryButton}>Save</button>
          </div>
        </label>
        <div style={{ marginTop: 5, fontSize: 11, color: "var(--pl-theme-muted,#95859E)" }}>Shown on your tracker: “{displayNameDraft.trim() || "Name"}’s PlushLife.”</div>
        <label style={{ display: "grid", gap: 6, marginTop: 15, fontSize: 11.5, fontWeight: 900, color: "var(--pl-theme-ink,#745D81)" }}>
          COMFORT ITEM · OPTIONAL
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8 }}>
            <input type="text" value={comfortItemDraft} onChange={(event) => setComfortItemDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveComfortItem(); }} maxLength={80} placeholder="Favorite plush, blanket…" style={inputStyle} />
            <button type="button" onClick={saveComfortItem} style={primaryButton}>Save</button>
          </div>
        </label>
      </Card>
    </>
  );
  const todayLayout = (
    <>
      <DetailHeader title="Customize Today" parent="Appearance" onBack={()=>setSection("personalize")}/>
      <Card><HomeLayoutEditor value={preferences.home_layout} onSave={home_layout => updatePreference({ home_layout })} /></Card>
    </>
  );
  const themes = (
    <>
      <DetailHeader title="Theme" parent="Appearance" onBack={()=>setSection("personalize")}/>
      <Card>
        <React.Suspense fallback={<div style={{ minHeight: 120, display: "grid", placeItems: "center", color: "var(--pl-theme-muted,#8A7895)", fontSize: 12.5 }}>Loading themes…</div>}>
          <LazyAppearanceThemePicker
            preferences={preferences}
            appearanceTheme={appearanceTheme}
            selectAppearanceTheme={selectAppearanceTheme}
            dinoTheme={dinoTheme}
            updatePreference={updatePreference}
          />
        </React.Suspense>
      </Card>
    </>
  );

  const notifications = (
    <>
      <DetailHeader title="Notifications & Reminders" onBack={() => setSection("home")} />
      <SectionTitle icon="🔔" title="PlushReminders" description="Choose when PlushLife can gently check in with you." />
      {settingsRoutes("Planning and privacy", ["quiet","rest"])}
      <Card>
        <div role="status" style={{ marginBottom: 9, fontSize: 12.5, fontWeight: 900, color: "var(--pl-theme-ink,#5B4B6B)" }}>{preferences.notifications_enabled ? "Reminders are on" : "Reminders are off"}</div>
        {preferences.notifications_enabled ? (
          <button type="button" onClick={() => updatePreference({ notifications_enabled: false })} style={secondaryButton}>Turn off reminders</button>
        ) : (
          <button type="button" onClick={enableNotifications} style={{ ...primaryButton, background: "var(--pl-theme-accent,#388C79)" }}>🔔 Enable push notifications</button>
        )}
        <div style={{ marginTop: 7, fontSize: 11.5, lineHeight: 1.45, color: "var(--pl-theme-muted,#8A7895)" }}>{preferences.notifications_enabled ? "Turning reminders off stops daily, task and schedule reminders. To stop every PlushLife alert, also turn off notifications in this device's settings." : "Push notifications can arrive while PlushLife is closed."}</div>
      </Card>
      <Card>
        <strong>Schedule reminders</strong>
        <p style={{fontSize:13,margin:"5px 0 8px"}}>Choose an alert at each timed item, or one morning summary. Quiet hours still apply.</p>
        {scheduleAlertsAvailable ? <>
          <label style={{minHeight:44,display:"flex",alignItems:"center",gap:8}}>
            <input type="checkbox" style={{width:22,height:22,accentColor:"var(--pl-theme-accent)"}} checked={scheduleAlertsEnabled} disabled={!preferences.notifications_enabled}
              onChange={event=>setScheduleAlertError(onToggleScheduleAlerts?.(event.target.checked) ? "" : "Couldn’t save your choice on this device.")}/>
            Remind me about my schedule
          </label>
          {scheduleAlertsEnabled && <fieldset disabled={!preferences.notifications_enabled} style={{border:0,padding:0,margin:"4px 0 8px"}}>
            <legend>Schedule alert timing</legend>
            <label style={{minHeight:44,display:"flex",alignItems:"center",gap:8}}>
              <input type="radio" name="schedule-alert-mode" style={{width:22,height:22,accentColor:"var(--pl-theme-accent)"}} checked={scheduleAlertMode==="each"}
                onChange={()=>setScheduleAlertError(onChangeScheduleAlertMode?.("each") ? "" : "Couldn’t save your choice on this device.")}/>
              At each item
            </label>
            <label style={{minHeight:44,display:"flex",alignItems:"center",gap:8}}>
              <input type="radio" name="schedule-alert-mode" style={{width:22,height:22,accentColor:"var(--pl-theme-accent)"}} checked={scheduleAlertMode==="morning"}
                onChange={()=>setScheduleAlertError(onChangeScheduleAlertMode?.("morning") ? "" : "Couldn’t save your choice on this device.")}/>
              Morning summary
            </label>
            {scheduleAlertMode==="morning" && <small>One alert around 8:00 AM on days with timed items still ahead. No individual schedule alerts.</small>}
          </fieldset>}
          <small>{preferences.notifications_enabled ? "This choice applies only to this phone." : "Enable notifications above first."}</small>
          {scheduleAlertError && <p role="status">{scheduleAlertError}</p>}
        </> : <small>Schedule alerts are available in the Android app.</small>}
      </Card>
      <Card>
        <div style={{ fontSize: 11.5, fontWeight: 900, color: "var(--pl-theme-ink,#665474)" }}>REMINDER TIMES</div>
        <div style={{ marginTop: 5, fontSize: 11.5, color: "var(--pl-theme-muted,#8A7895)" }}>Tap a time to change it. Remove reminders you don't need.</div>
        <div style={{ marginTop: 8 }}>
          {(preferences.reminder_times || []).map((time, index) => (
            <div key={index} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
              <input aria-label={`Reminder ${index + 1}`} type="time" value={time} onChange={(event) => updatePreference({ reminder_times: preferences.reminder_times.map((item, itemIndex) => itemIndex === index ? event.target.value : item) })} style={{ ...inputStyle, padding: "9px 11px" }} />
              {preferences.reminder_times.length > 1 && <button type="button" onClick={() => updatePreference({ reminder_times: preferences.reminder_times.filter((_, itemIndex) => itemIndex !== index) })} style={{ ...secondaryButton, color: "var(--pl-theme-muted,#A65F70)" }}>Remove</button>}
            </div>
          ))}
        </div>
        {(preferences.reminder_times || []).length < 8 && <button type="button" onClick={() => updatePreference({ reminder_times: [...(preferences.reminder_times || []), "12:00"] })} style={{ ...secondaryButton, marginTop: 10 }}>＋ Add reminder</button>}
        {(preferences.reminder_times || []).length >= 5 && <div style={{ marginTop: 10, padding: "9px 10px", borderRadius: 10, background: "var(--pl-theme-surface-2,#FFF9E9)", border: "1px solid var(--pl-theme-line,#E9DDF6)", color: "var(--pl-theme-ink,#6B5A3D)", fontSize: 11.5, lineHeight: 1.45 }}><strong>REMINDER LOAD:</strong> You have {(preferences.reminder_times || []).length} daily reminders. If they start blending into the background, keeping fewer high-value times usually makes each one easier to notice.</div>}
        {smartReminderSuggestion && (preferences.reminder_times || []).length < 8 && (
          <div style={{ marginTop: 12, padding: 11, borderRadius: 12, background: "var(--pl-theme-surface-2,#F0FAF6)", border: "1px solid var(--pl-theme-line,#E9DDF6)", color: "var(--pl-theme-ink,#347865)", fontSize: 11.5, lineHeight: 1.45 }}>
            💡 You tend to check in around <strong>{smartReminderSuggestion.label}</strong>. <span style={{ opacity: .82 }}>This suggestion comes from your own recent check-in timing.</span>
            <div style={{ display: "flex", gap: 7, marginTop: 8 }}>
              <button type="button" onClick={() => updatePreference({ reminder_times: [...preferences.reminder_times, smartReminderSuggestion.suggestedTime] })} style={{ ...primaryButton, padding: "7px 10px", background: "var(--pl-theme-accent,#388C79)" }}>Add it</button>
              <button type="button" onClick={() => updatePreference({ smart_reminder_hint_dismissed_at: new Date().toISOString() })} style={{ ...secondaryButton, padding: "7px 10px" }}>No thanks</button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
  const quiet = (
    <>
      <DetailHeader title="Quiet hours & wording" parent={quietBack==="experience"?"Accessibility":"Reminders"} onBack={()=>setSection(quietBack)}/>
      <Card>
        <div style={{ fontSize: 11.5, fontWeight: 900, color: "var(--pl-theme-ink,#665474)" }}>QUIET HOURS</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
          <label style={{ fontSize: 11.5, fontWeight: 800, color: "var(--pl-theme-ink,#745D81)" }}>Starts<input type="time" value={preferences.quiet_start || ""} onChange={(event) => updatePreference({ quiet_start: event.target.value })} style={{ ...inputStyle, marginTop: 5, padding: "9px 10px" }} /></label>
          <label style={{ fontSize: 11.5, fontWeight: 800, color: "var(--pl-theme-ink,#745D81)" }}>Ends<input type="time" value={preferences.quiet_end || ""} onChange={(event) => updatePreference({ quiet_end: event.target.value })} style={{ ...inputStyle, marginTop: 5, padding: "9px 10px" }} /></label>
        </div>
        <ToggleRow checked={preferences.discreet_notifications} onChange={(event) => updatePreference({ discreet_notifications: event.target.checked })} title="Discreet lock-screen wording" description="Also hides Guardian note previews." />
        <ToggleRow checked={preferences.nurturing_checkins} onChange={(event) => updatePreference({ nurturing_checkins: event.target.checked })} title="Nurturing check-ins" description="Allow PlushLife to use the warmer check-in style." />
        <ToggleRow checked={!!cozy?.profile.return_reminders && !comebackOptOut} onChange={async (event) => { const enabled=event.target.checked; if (await cozy?.save({...cozy.profile,return_reminders:enabled})) { try { window.PlushLifeComebackReminder?.setOptOut?.(!enabled); } catch (_error) {} setComebackOptOut(!enabled); } }} title="Gentle comeback nudges" description="A notification on this device after a few days away. This does not sign you up for email." />
      </Card>
    </>
  );

  // Experience section: shown in the menu as "Text & accessibility".
  const experience = (
    <>
      <DetailHeader title="Text & accessibility" onBack={() => setSection("home")} />
      <SectionTitle icon="✨" title="How PlushLife feels" description="These options save automatically." />
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", paddingBottom: 12, marginBottom: 4, borderBottom: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 900, color: "var(--pl-theme-ink,#6E5480)" }}>🎯 Today's check-in</div>
            <div style={{ marginTop: 3, fontSize: 11, lineHeight: 1.4, color: "var(--pl-theme-muted,#8A7895)" }}>Reopen today's check-in.</div>
          </div>
          <button type="button" onClick={openDailyCheckIn} style={{ ...secondaryButton, flexShrink: 0 }}>Change</button>
        </div>
        {/* Reading and seeing come first; the switches about how PlushLife behaves wait one tap down. */}
        {[
          ["large_text", "Larger text", "Increase readability throughout the tracker."],
          ["high_contrast", "Higher contrast", "Increase separation between text and backgrounds."],
          ["colorblind_mode", "Colorblind-friendly colors", "Use cues that rely less on color alone."],
          ["reduced_motion", "Reduce animation", "Use less movement and celebration animation."],
        ].map(([key, title, description]) => <ToggleRow key={key} checked={preferences[key]} onChange={(event) => updatePreference({ [key]: event.target.checked })} title={title} description={description} />)}
      </Card>
      {settingsRoutes("Quiet hours shortcut", ["quiet"])}
      <details className="pl-settings-related"><summary>Focus, insights & quieter layout</summary>
      <Card>
        <ToggleRow checked={preferences.focus_mode} onChange={(event) => updatePreference({ focus_mode: event.target.checked })} title="🎯 PlushFocus — one task at a time" description="Show only your next task on Today when a full list feels like too much." />
        {[
          ["gentle_streaks", "Use gentle consistency tracking", "Keep progress language softer and less streak-focused."],
          ["simple_mode", "Simpler, quieter layout", "Reduce visual decisions, ambient theme effects, and extra decoration."],
          ["pattern_insights_enabled", "Show PlushInsights", "Private mood and energy pattern suggestions."],
        ].map(([key, title, description]) => <ToggleRow key={key} checked={preferences[key]} onChange={(event) => updatePreference({ [key]: event.target.checked })} title={title} description={description} />)}
      </Card>
      </details>
    </>
  );

  const devices = (
    <>
      <DetailHeader title="Phone widget" onBack={() => setSection("home")} />
      <SectionTitle icon="📱" title="Home-screen widget" description="Your phone widget settings live here." />
      <React.Suspense fallback={<p role="status">Loading widget settings…</p>}>
        <LazyWidgetSettings rows={rows} viewDone={viewDone} dailyCheckIn={dailyCheckIn} pct={pct} weeklyOverallPct={weeklyOverallPct} />
      </React.Suspense>
    </>
  );

  const recommendations = (
    <>
      <DetailHeader title="Recommendations" onBack={() => setSection("home")} />
      <SectionTitle icon="🧠" title="How suggestions fit you" description="The learning stays in the background. Use these controls only when you want to correct or limit it." />
      <RecommendationSettings user={user} />
    </>
  );

  const rest = (
    <>
      <DetailHeader title="Rest & Vacation" onBack={() => setSection("home")} />
      <SectionTitle icon="🌴" title="Protected rest" description="Pause the list and reminders without erasing progress." />
      <Card>
        <div style={{ fontSize: 13.5, fontWeight: 900, color: "var(--pl-theme-ink,#4F756A)" }}>Plan a rest range</div>
        <p style={{fontSize:12,margin:"5px 0",lineHeight:1.45}}>Pauses your usual checklist and reminders for these dates. Saved steps and Stitches stay.</p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 9 }}>
          <label style={{ fontSize: 11.5, fontWeight: 800, color: "var(--pl-theme-muted,#6B817B)" }}>From<input type="date" value={restRangeDraft.start} onChange={(event) => setRestRangeDraft((current) => ({ ...current, start: event.target.value }))} style={{ ...inputStyle, marginTop: 5 }} /></label>
          <label style={{ fontSize: 11.5, fontWeight: 800, color: "var(--pl-theme-muted,#6B817B)" }}>To<input type="date" value={restRangeDraft.end} onChange={(event) => setRestRangeDraft((current) => ({ ...current, end: event.target.value }))} style={{ ...inputStyle, marginTop: 5 }} /></label>
        </div>
        <button type="button" onClick={saveRestRange} style={{ ...primaryButton, marginTop: 10, background: "var(--pl-theme-accent,#388C79)" }}>Mark as resting</button>
        {restDates.length > 0 && <div style={{ marginTop: 8, color: "var(--pl-theme-muted,#81928D)", fontSize: 11.5 }}>{restDates.length} rest {restDates.length === 1 ? "day" : "days"} marked.</div>}
      </Card>
    {settingsMessage && <p role="status" style={{fontSize:12}}>{settingsMessage}</p>}
    </>
  );

  const privacy = (
    <>
      <DetailHeader title="Privacy & Data" onBack={() => setSection("home")} />
      <SectionTitle icon="🔐" title="Your data stays yours" description="Download a copy, restore supported records, or manage what you keep." />
      <Card>
        <strong>Switching devices?</strong>
        <p style={{fontSize:12,margin:"5px 0",lineHeight:1.45}}>Just sign in on the new device. Habit goals and amounts, routines, room items, outfits and Stitches are saved to your account and come back automatically.</p>
        <button type="button" onClick={()=>setSection("account")} style={secondaryButton}>Check account sync</button>
      </Card>
      <Card>{section === "privacy" && <React.Suspense fallback={<p role="status">Opening download options…</p>}><LazyPrivateExportPanel key={user?.id} client={supabaseClient} userId={user?.id} buttonStyle={secondaryButton} /></React.Suspense>}</Card>
      <Card>
        <div style={{ display: "grid", gap: 8 }}>
          <button type="button" onClick={() => restoreFileInputRef.current?.click()} style={{ ...secondaryButton, textAlign: "left" }}>⬆️ Restore from backup</button>
          <input ref={restoreFileInputRef} type="file" accept="application/json" style={{ display: "none" }} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) restoreFromBackup(file); }} />
        </div>
        <div style={{ marginTop: 8, color: "var(--pl-theme-muted,#8A7895)", fontSize: 11.5, lineHeight: 1.45 }}>Choose a compatible PlushLife JSON and review it before restoring. It can add or update supported account records, like tasks and progress. It won’t bring back local habits, routines, room items, or Guardian connections.</div>
      </Card>
      <details className="pl-settings-related"><summary>On-device backup</summary>
      <Card style={{ background: "var(--pl-theme-surface,#F5FBF9)", borderColor: "var(--pl-theme-line,#CFE7DF)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 900, color: "var(--pl-theme-ink,#347865)" }}>📱 On-device backup</div>
            <div style={{ marginTop: 4, color: "var(--pl-theme-muted,#6E817B)", fontSize: 11.5, lineHeight: 1.45 }}>PlushLife keeps a second copy of your independently restorable data on this device. Cloud sync stays on so a new phone can still recover your account.</div>
            <div style={{ marginTop: 6, color: deviceBackupStatus?.stale ? "#A56D14" : "#56756C", fontSize: 11, fontWeight: 800 }}>
              {deviceBackupStatus?.savedAt ? (deviceBackupStatus.stale ? "Backup needs refreshing · last saved " : "Last saved ") + new Date(deviceBackupStatus.savedAt).toLocaleString() : deviceBackupStatus?.unavailable ? "On-device backup unavailable on this device" : "Waiting for the first on-device backup"}
            </div>
            {deviceBackupStatus?.exists && <div style={{ marginTop: 3, color: "var(--pl-theme-muted,#71857F)", fontSize: 10.5, lineHeight: 1.4 }}>{deviceBackupStatus.verified ? "✓ Latest backup verified" : "Verification recommended"} · Recovery snapshots: {deviceBackupStatus.snapshotCount || 1}/3</div>}
          </div>
          <div style={{ display: "grid", gap: 6, flexShrink: 0 }}>
            <button type="button" disabled={deviceBackupBusy} onClick={refreshDeviceBackup} style={{ ...secondaryButton, color: "var(--pl-theme-ink,#347865)", opacity: deviceBackupBusy ? .65 : 1 }}>{deviceBackupBusy ? "Saving…" : "Back up now"}</button>
            <button type="button" disabled={deviceBackupVerifyBusy || !deviceBackupStatus?.exists} onClick={verifyDeviceBackupNow} style={{ ...secondaryButton, color: "var(--pl-theme-muted,#3F78B8)", opacity: (deviceBackupVerifyBusy || !deviceBackupStatus?.exists) ? .55 : 1 }}>{deviceBackupVerifyBusy ? "Verifying…" : "Verify backup"}</button>
          </div>
        </div>
        <div style={{ marginTop: 9, padding: "8px 9px", borderRadius: 10, background: "rgba(255,255,255,.7)", color: "var(--pl-theme-muted,#71857F)", fontSize: 10.8, lineHeight: 1.45 }}>PlushLife keeps up to 3 recent recovery snapshots on this device. Nothing is deleted from the cloud automatically. Relationship, payment, push-token, and device-pairing records are deliberately not copied into the restorable device backup.</div>
      </Card>
      </details>
      {settingsRoutes("Other privacy controls", ["recommendations"])}
      <details className="pl-settings-related"><summary>Delete some of my data</summary>
      <Card>
        <div style={{ fontSize: 12, fontWeight: 900, color: "var(--pl-theme-muted,#A65F70)" }}>DELETE SOME OF MY DATA</div>
        <div style={{ marginTop: 4, fontSize: 11.5, color: "var(--pl-theme-muted,#8A7895)" }}>These leave your account, tasks, and routines in place.</div>
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          <button type="button" onClick={deleteAllCheckIns} style={{ ...secondaryButton, color: "var(--pl-theme-muted,#A65F70)" }}>Delete all check-ins</button>
          <button type="button" onClick={deleteAllReflections} style={{ ...secondaryButton, color: "var(--pl-theme-muted,#A65F70)" }}>Delete all reflections</button>
        </div>
      </Card>
      </details>
    </>
  );

  const support = (
    <>
      <DetailHeader title="Help & Feedback" onBack={() => setSection("home")} />
      <Card>
        <div style={{ fontSize: 12, fontWeight: 900, color: "var(--pl-theme-ink,#665474)" }}>NEED HELP RIGHT NOW?</div>
        <div style={{ marginTop: 4, fontSize: 11.5, lineHeight: 1.45, color: "var(--pl-theme-muted,#8A7895)" }}>Crisis lines and emergency numbers.</div>
        <button type="button" onClick={() => setSafetyOpen(true)} style={{ ...secondaryButton, marginTop: 9 }}>Urgent help & crisis resources</button>
      </Card>
      <SectionTitle icon="💬" title="Tell us what feels off" description="Bug reports and feedback go straight to the person maintaining PlushLife." />
      <Card>
        <textarea aria-label="Your feedback" value={feedbackText} onChange={(event) => setFeedbackText(event.target.value)} maxLength={2000} placeholder="What's going on?" style={{ ...inputStyle, minHeight: 120, resize: "vertical", fontFamily: "inherit" }} />
        <button type="button" onClick={submitFeedback} style={{ ...primaryButton, marginTop: 9 }}>💌 Send feedback</button>
        {feedbackMessage && <div role="status" style={{ marginTop: 7, color: "var(--pl-theme-ink,#755D82)", fontSize: 11.5 }}>{feedbackMessage}</div>}
      </Card>
      <SafetyPanel open={safetyOpen} onClose={() => setSafetyOpen(false)} />
      <React.Suspense fallback={null}><LazyInviteFriendCard /></React.Suspense>
    </>
  );

  const gold = (
    <>
      <DetailHeader title="PlushLife Plus Preview" onBack={() => setSection("home")} />
      {openProgressTools&&<button type="button" style={secondaryButton} onClick={openProgressTools}>Find Deep Dive in Progress</button>}
      <PlushGoldPreview user={user} supabaseClient={supabaseClient} />
    </>
  );

  const accountSync = syncPresentation(online, syncStatus, lastSyncedAt);
  const account = (
    <>
      <DetailHeader title="Account" onBack={() => setSection("home")} />
      <SectionTitle icon="🔑" title="Account & sync" description="Manage your email, sessions, and account controls." />
      <Card>
        <div style={{ fontSize: 11.5, color: "var(--pl-theme-muted,#8A7895)" }}>SIGNED IN AS</div>
        <div style={{ marginTop: 3, fontSize: 14, fontWeight: 900, color: "var(--pl-theme-ink,#5B4B6B)", overflowWrap: "anywhere" }}>{user?.email || "—"}</div>
        <div role="status" style={{ marginTop: 10, padding: "10px 11px", borderRadius: 11, background: "var(--pl-theme-surface-2)", color: "var(--pl-theme-ink)", fontSize: 14, fontWeight: 750 }}><strong>Account sync:</strong> {accountSync.label}
          {accountSync.previousSync && <div>Last confirmed: {new Date(accountSync.previousSync).toLocaleString()}</div>}
        </div>
        <dl style={{ fontSize: 12, lineHeight: 1.4 }}>
          <dt><strong>Syncs with your account</strong></dt><dd style={{ margin: "2px 0 7px" }}>Tasks, schedules, completion history, and private reflections sync when a connection is available.</dd>
          <dt><strong>Also saved to your account</strong></dt><dd style={{ margin: "2px 0 0" }}>Habit goals and amounts, Habit Studio routines, room items, outfits, Stitches and your other PlushLife choices.</dd>
        </dl>
        <button type="button" disabled={syncStatus === "syncing"} onClick={syncNow} style={{ ...secondaryButton, marginTop: 8 }}>{syncStatus === "syncing" ? "Syncing…" : syncStatus === "error" ? "Retry sync" : "Sync now"}</button>
        <button type="button" onClick={()=>setSection("privacy")} style={{...secondaryButton,marginTop:8}}>See backup and restore options</button>
        {progressReview && (progressReview.ops.length || progressReview.legacy || progressReview.unavailable) ? <React.Suspense fallback={<p role="status">Loading waiting changes…</p>}>
          <ProgressWaiting key={user?.id} review={progressReview} onDownload={onDownloadPendingProgress} onClear={onDiscardHeldProgress} buttonStyle={secondaryButton}/>
        </React.Suspense> : null}
        {openWhatsChanged && <button type="button" onClick={openWhatsChanged} style={{ ...secondaryButton, marginTop: 8 }}>What’s new in PlushLife</button>}
      </Card>
      <details className="pl-settings-related"><summary>Change email</summary>
      <Card>
        <div style={{ fontSize: 12, fontWeight: 900, color: "var(--pl-theme-ink,#665474)" }}>CHANGE EMAIL</div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 8, marginTop: 8 }}>
          <input type="email" autoComplete="email" aria-label="New email address" value={emailChangeDraft} onChange={(event) => setEmailChangeDraft(event.target.value)} placeholder="New email address" style={inputStyle} />
          <button type="button" onClick={requestEmailChange} style={{ ...primaryButton, background: "var(--pl-theme-accent,#4C8FE8)" }}>Send links</button>
        </div>
        <div style={{ marginTop: 6, fontSize: 11, lineHeight: 1.4, color: "var(--pl-theme-muted,#8A7895)" }}>Changing email for <span style={{overflowWrap:"anywhere"}}>{user?.email || "this account"}</span>. Confirm from both inboxes.</div>
      </Card>
      </details>
      <Card>
        <div style={{ display: "grid", gap: 8 }}>
          <button type="button" disabled={signingOut} onClick={() => { void handleSignOut(); }} style={{ ...secondaryButton, textAlign: "left", opacity: signingOut ? .6 : 1 }}>🚪 {signingOut ? "Signing out…" : "Sign out"}</button>
          {reviewOtherSessionsFor === user?.id && user?.id ? <div>
            <p style={{fontSize:12,lineHeight:1.45,overflowWrap:"anywhere"}}>Sign {user.email || "this account"} out everywhere else? This device stays signed in.</p>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              <button type="button" style={secondaryButton} onClick={()=>setReviewOtherSessionsFor(null)}>Cancel</button>
              <button type="button" style={primaryButton} onClick={()=>{setReviewOtherSessionsFor(null); void signOutOtherDevices();}}>Confirm sign out</button>
            </div>
          </div> : <button type="button" disabled={!user?.id} onClick={()=>setReviewOtherSessionsFor(user.id)} style={{ ...secondaryButton, textAlign: "left", color: "var(--pl-theme-muted,#A65F70)" }}>Sign out other devices</button>}
        </div>
      </Card>
      {settingsRoutes("Membership", ["gold"])}
      <details className="pl-settings-related"><summary>Delete my account</summary>
      <Card style={{ borderColor: "var(--pl-theme-line,#EACFD6)" }}>
        <div style={{ fontSize: 12, fontWeight: 900, color: "var(--pl-theme-muted,#A65F70)" }}>DANGER ZONE</div>
        <div style={{ marginTop: 4, fontSize: 11.5, color: "var(--pl-theme-muted,#8A7895)" }}>Deleting your account requires confirmation and cannot be undone.</div>
        <button type="button" onClick={openDeleteDialog} style={{ ...secondaryButton, marginTop: 9, color: "var(--pl-theme-muted,#A65F70)", borderColor: "var(--pl-theme-line,#E6C2CB)" }}>Delete account</button>
      </Card>
      </details>
      {settingsMessage && <div role="status" style={{ marginTop: 10, color: "var(--pl-theme-ink,#347865)", fontSize: 12, fontWeight: 800 }}>{settingsMessage}</div>}
    </>
  );

  const pages = { home, personalize, themes, names, "today-layout":todayLayout, quiet, notifications, experience, recommendations, devices, rest, privacy, support, gold, account };

  return (
    <ToolPanel inline title="Settings" onClose={onClose}>
      <div className="pl-settings-workspace" ref={settingsTop} tabIndex={-1} aria-label="Settings page" style={{ maxWidth: 620, margin: "0 auto" }}>
        {pages[section] || home}
      </div>
      {deleteDialogOpen && (
        <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deletingAccount) setDeleteDialogOpen(false); }} style={{ position: "fixed", inset: 0, zIndex: 10040, display: "grid", placeItems: "center", padding: 18, background: "rgba(47,32,53,.48)" }}>
          <div role="dialog" aria-modal="true" aria-labelledby="delete-account-title" aria-describedby="delete-account-description" style={{ width: "min(440px,100%)", padding: 20, borderRadius: 20, background: "white", border: "1px solid var(--pl-theme-line,#E9DDF6)", boxShadow: "0 24px 70px rgba(47,32,53,.24)" }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
              <div><div id="delete-account-title" style={{ fontSize: 18, fontWeight: 900, color: "var(--pl-theme-ink,#8E4057)" }}>Permanently delete this account?</div><div id="delete-account-description" style={{ marginTop: 7, fontSize: 12, lineHeight: 1.55, color: "var(--pl-theme-ink,#725F68)" }}>This permanently deletes your PlushLife account, tasks, progress, schedules, and private reflections. This cannot be undone.</div></div>
              <button type="button" aria-label="Close account deletion confirmation" disabled={deletingAccount} onClick={() => setDeleteDialogOpen(false)} style={{ minWidth: 44, minHeight: 44, border: 0, borderRadius: 12, background: "var(--pl-theme-surface-2,#F8F1F3)", color: "var(--pl-theme-ink,#8E4057)", fontSize: 20, cursor: deletingAccount ? "default" : "pointer" }}>×</button>
            </div>
            <label htmlFor="delete-account-confirmation" style={{ display: "grid", gap: 6, marginTop: 16, fontSize: 12, fontWeight: 900, color: "var(--pl-theme-ink,#66515A)" }}>Type DELETE MY ACCOUNT to continue<input id="delete-account-confirmation" ref={deleteInputRef} autoFocus autoComplete="off" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} disabled={deletingAccount} style={{ ...inputStyle, borderColor: "var(--pl-theme-line,#D8AEB9)" }} /></label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              <button type="button" disabled={deletingAccount} onClick={() => setDeleteDialogOpen(false)} style={secondaryButton}>Cancel</button>
              <button type="button" disabled={deleteConfirmation !== "DELETE MY ACCOUNT" || deletingAccount} onClick={async () => { setDeletingAccount(true); try { await deleteMyAccount(); } finally { setDeletingAccount(false); } }} style={{ ...primaryButton, background: "var(--pl-theme-accent,#A65F70)", opacity: deleteConfirmation === "DELETE MY ACCOUNT" && !deletingAccount ? 1 : .5, cursor: deleteConfirmation === "DELETE MY ACCOUNT" && !deletingAccount ? "pointer" : "not-allowed" }}>{deletingAccount ? "Deleting…" : "Delete my account"}</button>
            </div>
          </div>
        </div>
      )}
    </ToolPanel>
  );
}
