import { RoomContext } from "./companion-contexts.js";
import { GuardianSpaceHeader } from "./guardian-space-header.jsx";
import { CozySharing, SharedCozyCard } from "./cozy-space.jsx";
import { CozyRewardWishlist } from "./cozy-reward-wishlist.jsx";
const LazyTogetherCorner = React.lazy(() => import("./together-corner.jsx").then((module) => ({ default: module.TogetherCorner })));
const LazyGuardianAgreements = React.lazy(() => import("./guardian-agreements.jsx").then((module) => ({ default: module.GuardianAgreements })));
// The inline Guardian/support ToolPanel — module split phase 7,
// eighth slice, last of the "big four" (see docs/module-split-plan.md).
// Covers both roles of the Guardian relationship: managing Guardians
// who support you, and viewing/supporting someone you're a Guardian
// for (progress, notes, rewards, task suggestions, permissions, care
// agreements). DAYS/COMFORT_TOOLS read from window.PlushLifeContent,
// formatRelativeTime from window.PlushLifeHelpers, daysBetweenDates
// from window.PlushLifeSchedule — all inside this file, same as
// app-source.jsx itself. GUARDIAN_ROLE_PRESETS is passed as a prop
// since it's a plain literal defined in app-source.jsx, not exported
// as a window global.
import { ToolPanel } from "./shared.jsx";
import { resolveSupportAction } from "../guardian-action-selection.mjs";
import { activeHumanGuardians, guardianMode, guardianPersonName } from "../guardian-mode.mjs";

// What a Guardian can see, and what they can do, in plain words.
const SEE_PERMISSIONS = [["can_view_progress","Progress"],["can_view_tasks","Today's tasks"],["can_view_schedule","Schedule"],["can_view_mood","Mood summary"]];
const DO_PERMISSIONS = [["can_send_notes","Send notes"],["can_add_rewards","Add rewards"],["can_suggest_tasks","Suggest to-dos"],["can_use_together","Do things together · Plus"]];
const listOn = (link, list) => list.filter(([key]) => link?.[key]).map(([, label]) => label).join(", ");
const REQUEST_TYPES = [["encouragement","Encourage me"],["company","Stay with me"],["practical_help","Help me start"],["space","Give me space"],["call","Let’s talk"],["body_double","Quiet company"]];

export function GuardianPanel({ client, open, onClose, isGuardianAccount, hasOwnGuardian, supportViewMode, setSupportViewMode, isSupportAdult, selectedSupportName, guardianSupportRequests, supportOwnerId, updateGuardianSupportRequest, pendingSupportInvites, supportPeople, acceptSupportInvitation, declineSupportInvitation, canUseCaretakerDashboard, invitedSupportLinks, loadSupportOwner, loadSupportData, user, supportAchievements, period, ownerIsRestingToday, restDatesSet, todayRequiredDone, supportProgress, activeSupportLink, canViewSupportProgress, canViewSupportTasks, canViewSupportSchedule, canViewSupportMood, supportTrackerTasks = [], supportSchedules = [], supportScheduleExceptions = [], supportMoodSummary, supportProgressView, setSupportProgressView, supportTodayDayLabel, supportProgressReady = true, supportProgressLoading = false, supportDailyEssentialCount, supportScheduledTodayCount, displayedSupportPercent, displayedSupportCompleted, displayedSupportPossible, supportDailyEssentialCompleted, supportDailyEssentialKeys, supportScheduledTodayCompleted, supportScheduledTodayKeys, canSendSupportNotes, newNote, setNewNote, addSupportNote, suggestComfortTool, canAddSupportRewards, rewardTitle, setRewardTitle, rewardDetails, setRewardDetails, rewardTarget, setRewardTarget, rewardTargetPeriod, setRewardTargetPeriod, rewardApprovalRequired, setRewardApprovalRequired, addSupportReward, suggestedTask, setSuggestedTask, suggestedTaskDay, setSuggestedTaskDay, submitTaskSuggestion, inviteEmail, setInviteEmail, inviteSupportAdult, GUARDIAN_ROLE_PRESETS = [], guardianRolePreset, setGuardianRolePreset, ownedSupportLinks, supportRelationships, setSupportAdultActive, removeSupportAdult, updateCaretakerPermission, updateCareAgreement, supportRequestType, setSupportRequestType, supportRequestText, setSupportRequestText, sendGuardianSupportRequest, taskSuggestions, suggestionSectionsById, setSuggestionSectionsById, taskSectionsForDay, decideTaskSuggestion, supportMessage, supportRewards, supportWeeklyPercent, supportPercent, updateRewardStatus, supportNotes, setComfortToolOpen, deleteSupportNote, onOpenSettings, guardianLinksReady = false, onRetryGuardian, onOpenTasks }) {
  const [checkInDelay, setCheckInDelay] = React.useState("0");
  const room=React.useContext(RoomContext);
  const [requestTo, setRequestTo] = React.useState(null);
  const inviteField = React.useRef(null);
  const [chosenGuardianArea, setGuardianArea] = React.useState(null);
  const [permissionId, setPermissionId] = React.useState(null);
  const invitePermissions = (GUARDIAN_ROLE_PRESETS.find(role => role.id === guardianRolePreset) || GUARDIAN_ROLE_PRESETS[0])?.permissions;
  const permissionLink = guardianLinksReady && supportViewMode === "mine"
    ? ownedSupportLinks.find(link => String(link.id) === permissionId) || (permissionId == null && ownedSupportLinks.length === 1 ? ownedSupportLinks[0] : null)
    : null;
  const personLabel = link => {
    const name = guardianPersonName(link);
    const duplicate = ownedSupportLinks.some(other => other.id !== link.id && guardianPersonName(other) === name);
    return duplicate && link.caregiver_email && link.caregiver_email !== name ? name + " · " + link.caregiver_email : name;
  };
  const guardianArea = chosenGuardianArea || (pendingSupportInvites.length > 0 ? "support" : "home");
  React.useEffect(() => { setGuardianArea(null); setPermissionId(null); setRequestTo(null); setCheckInDelay("0"); setSupportAction("note"); }, [user?.id, supportViewMode]);
  const [supportAction, setSupportAction] = React.useState("note");
  // Each send button stays disabled while its own request is still running.
  const busySendsRef = React.useRef(new Set());
  const [busySends, setBusySends] = React.useState([]);
  const runSend = async (id, handler, ...args) => {
    if (busySendsRef.current.has(id) || typeof handler !== "function") return;
    busySendsRef.current.add(id);
    setBusySends([...busySendsRef.current]);
    try {
      await handler(...args);
    } finally {
      busySendsRef.current.delete(id);
      setBusySends([...busySendsRef.current]);
    }
  };
  const sendBusy = (id) => busySends.includes(id);
  const mode = guardianMode(ownedSupportLinks, user?.id, guardianLinksReady ? user?.id : null);
  React.useEffect(()=>{
    if (!open || !room?.togetherRequest?.current || room.userId!==user?.id || !guardianLinksReady) return;
    room.togetherRequest.current=false;
    if ((supportViewMode==="mine" && mode==="person") ||
        (supportViewMode==="caretaker" && activeSupportLink?.active && activeSupportLink.accepted_at)) setGuardianArea("together");
  },[open,guardianLinksReady,room?.togetherRequest,mode,supportViewMode,user?.id,activeSupportLink?.id]);
  React.useEffect(()=>{
    if (!open || !room?.giftRequest?.current || room.userId!==user?.id || !guardianLinksReady) return;
    room.giftRequest.current=false;
    if (mode==="person" && supportViewMode==="mine" && hasOwnGuardian) setGuardianArea("rewards");
  },[open,guardianLinksReady,room?.giftRequest,mode,supportViewMode,user?.id,hasOwnGuardian]);
  const activePeople = guardianLinksReady ? activeHumanGuardians(ownedSupportLinks, user?.id) : [];
  const recipient = activePeople.find(link => link.id === requestTo?.id && link.caregiver_email === requestTo.caregiver_email);
  const chooseRecipient = link => setRequestTo(link ? {id:link.id, caregiver_email:link.caregiver_email} : null);
  // A refresh must not switch a private draft to another person.
  const beginRequest = () => {
    if (!requestTo && !supportRequestText && activePeople.length === 1) chooseRecipient(activePeople[0]);
    setSupportAction("note"); setGuardianArea("support");
  };
  const guardianDisplayName = mode === "person"
    ? guardianPersonName(activePeople[0]) + (activePeople.length > 1 ? ` +${activePeople.length - 1}` : "")
    : "No Guardian connected";
  // The Rewards page only adds rewards; the help page sends notes and to-do ideas.
  const onSupportPage = guardianArea !== "rewards";
  const allowedSupportActions = {
    note: onSupportPage && canSendSupportNotes,
    reward: !onSupportPage && canAddSupportRewards,
    task: onSupportPage && !!activeSupportLink?.can_suggest_tasks,
  };
  const availableSupportActions = [["note", "💌", "Note"], ["task", "🌱", "To-do idea"], ["reward", "🎁", "Reward"]].filter(([id]) => allowedSupportActions[id]);
  const visibleSupportAction = resolveSupportAction(supportAction, allowedSupportActions);
  if (!open) return null;
  if (!guardianLinksReady) return <section className="pl-design-card" aria-label="Guardian status">
    <h1>Guardians</h1>
    <p role="status">{supportMessage || "Checking your connections…"}</p>
    {onRetryGuardian && <button type="button" className="pl-calm-refresh" onClick={onRetryGuardian}>Refresh connections</button>}
  </section>;
  const { DAYS, COMFORT_TOOLS } = window.PlushLifeContent;
  const { formatRelativeTime } = window.PlushLifeHelpers;
  const { daysBetweenDates, dayIdForDate, legacyScheduleToEntries, formatTime12 } = window.PlushLifeSchedule;

  // Pending invitations have no expiry in the schema; derive a gentle age
  // from created_at so users know how long an invite has been waiting.
  const formatInviteAge = (iso) => {
    if (!iso) return "recently";
    const diffMs = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(diffMs) || diffMs < 0) return "recently";
    const days = Math.floor(diffMs / 86400000);
    if (days <= 0) {
      const hours = Math.floor(diffMs / 3600000);
      return hours <= 0 ? "just now" : `${hours} hour${hours === 1 ? "" : "s"} ago`;
    }
    return days === 1 ? "yesterday" : `${days} days ago`;
  };
  const sharedTaskKeys = new Set([...(supportDailyEssentialKeys || []), ...(supportScheduledTodayKeys || [])]);
  const sharedTodayTasks = (supportTrackerTasks || []).filter((task) => sharedTaskKeys.has(task.task_key));
  const supportDayId = dayIdForDate?.(period.date);
  const sharedSchedule = (supportSchedules || []).find((item) => item.day_id === supportDayId) || null;
  const sharedScheduleEntries = [
    ...(sharedSchedule?.entries?.length ? sharedSchedule.entries : (legacyScheduleToEntries?.(sharedSchedule) || [])),
    ...(supportScheduleExceptions || []).flatMap((item) => (item.entries || []).map((entry) => ({ ...entry, isException: true }))),
  ].sort((a, b) => String(a.time || "99:99").localeCompare(String(b.time || "99:99")));
  const rewardReady = reward => (reward.week_start ? supportWeeklyPercent : supportPercent) >= Number(reward.target_percent || 100) && (!reward.approval_required || !!reward.approved_at);
  const rewardCards = rewards => rewards.map((reward) => {
                const rewardUsesWeeklyProgress = !!reward.week_start;
                const rewardProgressPercent = rewardUsesWeeklyProgress ? supportWeeklyPercent : supportPercent;
                const rewardUnlocked = rewardProgressPercent >= Number(reward.target_percent || 100);
                return (
                <div key={reward.id} style={{ marginTop: 7, padding: 11, borderRadius: 11, background: rewardUnlocked ? "var(--pl-theme-surface-2)" : "var(--pl-theme-surface-2)", border: rewardUnlocked ? "1px solid #A9E3BF" : "1px solid #F2DFB0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span style={{ fontWeight: 800 }}>{reward.title}</span>
                    <span style={{ fontSize: 14, fontWeight: 900, color: rewardUnlocked ? "#2A9D5B" : "#C28A19" }}>{rewardUnlocked ? reward.approval_required && !reward.approved_at ? "AWAITING APPROVAL" : "READY TO USE ✨" : `AT ${reward.target_percent}% ${rewardUsesWeeklyProgress ? "WEEKLY" : "TODAY"}`}</span>
                  </div>
                  {reward.details && <div style={{ marginTop: 4, fontSize: 14, color: "var(--pl-theme-muted,#8C6B9E)" }}>{reward.details}</div>}
                  {reward.week_start && <div style={{ marginTop: 4, fontSize: 14, color: "var(--pl-theme-muted,#9A86A7)" }}>Goal week: {new Date(`${reward.week_start}T12:00:00`).toLocaleDateString()}</div>}
                  {isSupportAdult && reward.approval_required && !reward.approved_at && rewardUnlocked && <button onClick={() => updateRewardStatus(reward, "approve")} style={{ marginTop: 7, padding: "6px 9px", borderRadius: 8, border: 0, background: "var(--pl-theme-accent,#318C79)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 800 }}>Approve reward</button>}
                  {!isSupportAdult && rewardUnlocked && (!reward.approval_required || reward.approved_at) && <button onClick={() => updateRewardStatus(reward, "claim")} style={{ marginTop: 7, padding: "6px 9px", borderRadius: 8, border: 0, background: "var(--pl-theme-accent,#A65DC1)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 800 }}>Use reward 🎁</button>}
                  {!isSupportAdult && reward.approval_required && !reward.approved_at && rewardUnlocked && <div style={{ marginTop: 6, fontSize: 14, color: "var(--pl-theme-ink,#C28A19)", fontWeight: 800 }}>Goal reached · waiting for guardian approval</div>}
                </div>
              )});
  const permissionCard = link => {
    const pending = !link.accepted_at;
    const mutual = supportRelationships.find((rel) => rel.they_support_me_link_id === link.id && rel.i_support_them);
    const statusLabel = pending ? "Invite sent" : link.active ? "Connected" : "Paused";
    return (
    <div key={link.id} className="pl-guardian-access">
      <div className="pl-guardian-identity">
        <strong>{guardianPersonName(link)}</strong>
        <span>{statusLabel}</span>
        {guardianPersonName(link) !== link.caregiver_email && <small>{link.caregiver_email}</small>}
      </div>
      {mutual && (
        <div style={{ marginTop: 6, padding: "7px 9px", borderRadius: 8, background: "var(--pl-theme-surface,#FFF9FD)", border: "1px solid var(--pl-theme-line,#E9DDF6)", fontSize: 14, color: "var(--pl-theme-muted,#8D5CA5)" }}>
          💛 You're also {mutual.partner_display_name ? `${mutual.partner_display_name}'s` : "their"} Guardian.
          {mutual.i_support_them_accepted ? (
            <button type="button" onClick={() => { setSupportViewMode("caretaker"); loadSupportOwner(mutual.partner_user_id); }} style={{ marginLeft: 6, padding: "3px 7px", borderRadius: 7, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-muted,#8D5CA5)", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>View</button>
          ) : (
            <span style={{ marginLeft: 4, fontStyle: "italic" }}>Waiting on your acceptance of their invite.</span>
          )}
        </div>
      )}
      <div className="pl-guardian-preview">
        {pending ? <p>Sent {formatInviteAge(link.created_at)}. No activity is shared until they accept.</p> : !link.active ? <p>Sharing is paused. These settings apply if you turn it back on.</p> : null}
        <div><strong>They can see:</strong> {listOn(link, SEE_PERMISSIONS) || "No activity"}</div>
        <div><strong>They can:</strong> {listOn(link, DO_PERMISSIONS) || "No actions"}</div>
        {!pending && <small>Last looked: {formatRelativeTime(link.last_viewed_at)}</small>}
      </div>
      <div className="pl-guardian-access-actions">
        {!pending && <button type="button" disabled={sendBusy(link.id)} onClick={() => runSend(link.id, setSupportAdultActive, link.id, !link.active)}>{link.active ? "Pause" : "Turn back on"}</button>}
        <button type="button" disabled={sendBusy(link.id)} onClick={() => runSend(link.id, removeSupportAdult, link.id)}>{pending ? "Cancel invite" : "Remove Guardian"}</button>
      </div>
      <details className="pl-guardian-permissions">
        <summary>Change what they can see and do</summary>
        <p>{link.active ? "Each change saves right away for this person only." : "These settings are read-only while sharing is paused."}</p>
      {[["They can see", SEE_PERMISSIONS], ["They can", DO_PERMISSIONS]].map(([heading, list]) => <fieldset key={heading} className="pl-guardian-permission-group" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, margin: "9px 0 0", padding: "8px 0 0", border: 0, borderTop: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
        <legend style={{ fontSize: 14, fontWeight: 800, color: "var(--pl-theme-ink)", padding: 0 }}>{heading}</legend>
        {list.map(([permission, label]) => (
          <label key={permission} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 700 }}>
            <input type="checkbox" checked={!!link[permission]} disabled={!link.active || sendBusy(link.id)} onChange={(event) => runSend(link.id, updateCaretakerPermission, link, permission, event.target.checked)} />
            {label}
          </label>
        ))}
      </fieldset>)}
      <label style={{ display: "grid", gap: 5, marginTop: 10, paddingTop: 9, borderTop: "1px solid var(--pl-theme-line,#E9DDF6)", fontSize: 14, fontWeight: 800, color: "var(--pl-theme-ink)" }}>
        What helps me, and what to avoid
        <textarea defaultValue={link.care_agreement || ""} disabled={!link.active} onBlur={(event) => updateCareAgreement(link, event.target.value)} maxLength={1000} placeholder="Example: If I say overwhelmed, send one supportive message and wait. Please offer practical help before advice." style={{ minHeight: 70, padding: 9, borderRadius: 9, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: link.active ? "var(--pl-theme-surface)" : "var(--pl-theme-surface-2)", color: "var(--pl-theme-ink,#5B4B6B)", resize: "vertical" }} />
        <span style={{ color: "var(--pl-theme-muted,#8C6B9E)", fontWeight: 600 }}>Saves when you tap away. Only this Guardian sees it.</span>
      </label>
      </details>
      {!pending && onOpenSettings && <button type="button" className="pl-calm-text-button" onClick={onOpenSettings}>Manage notification privacy</button>}
    </div>
    );
  };
  return (
          <ToolPanel inline title="💛 PlushSupport" displayTitle="Guardians" onClose={onClose}>
          <div className="pl-guardian-content pl-calm-guardian">
          {canUseCaretakerDashboard && (
            <div className="pl-guardian-person-switcher" role="group" aria-label="Guardian views">
              <button type="button" aria-pressed={supportViewMode === "mine"} onClick={() => { setSupportViewMode("mine"); loadSupportOwner(user?.id); }}>My Guardians</button>
              <button type="button" aria-pressed={supportViewMode === "caretaker"} onClick={() => { setSupportViewMode("caretaker"); if (invitedSupportLinks[0]) loadSupportOwner(invitedSupportLinks[0].owner_user_id); }}>People I support</button>
            </div>
          )}
          {supportViewMode === "caretaker" && invitedSupportLinks.length > 0 && <label className="pl-design-card" style={{display:"grid",gap:8}}>Who you’re supporting<select aria-label="Who you’re supporting" value={supportOwnerId || invitedSupportLinks[0].owner_user_id} onChange={event=>loadSupportOwner(event.target.value)} style={{minHeight:44,width:"100%"}}>{invitedSupportLinks.map(link=><option key={link.id} value={link.owner_user_id}>{supportPeople.find(person=>person.user_id===link.owner_user_id)?.display_name || link.label || "Someone you support"}</option>)}</select></label>}
          <GuardianSpaceHeader area={guardianArea} onSelect={setGuardianArea} loading={mode === "checking"}
            relationshipLabel={supportViewMode === "caretaker" ? `Supporting ${selectedSupportName || "your trusted person"}` : mode === "person" ? `You & ${guardianDisplayName}` : "Support from people you trust."}
            caretaker={supportViewMode === "caretaker"}
            onSupport={beginRequest}
            onRewards={() => { setSupportAction(canAddSupportRewards ? "reward" : "task"); setGuardianArea("rewards"); }}
            name={supportViewMode === "caretaker" ? selectedSupportName : ""}
            connected={supportViewMode === "caretaker" ? !!(activeSupportLink?.active && activeSupportLink.accepted_at) : mode === "person"} hasPeople={guardianLinksReady && ownedSupportLinks.length > 0} inviteCount={pendingSupportInvites.length}
            quote={mode === "person" && supportViewMode === "mine" && supportOwnerId === user?.id ? (supportNotes || []).filter(note => note?.body && !String(note.body).startsWith("[Together:")).sort((a,b)=>String(b.created_at || "").localeCompare(String(a.created_at || "")))[0]?.body : ""}>
          {supportViewMode === "mine" && guardianLinksReady && ownedSupportLinks.length > 0 && <section className="pl-design-card pl-guardian-people" aria-label="My Guardians">
            <h2>Your people</h2>
            <p>Choose a name to review or change access.</p>
            {ownedSupportLinks.map(link => (
              <button key={link.id} type="button" className="pl-guardian-person-row" onClick={()=>{setPermissionId(String(link.id));setGuardianArea("overview");}}>
                <strong>{personLabel(link)}</strong>
                <span>{!link.accepted_at ? "Invite sent" : link.active ? "Connected" : "Paused"}</span>
                <small>{!link.accepted_at ? "Waiting for them to accept. No access yet." : !link.active ? "Sharing is off." : listOn(link, SEE_PERMISSIONS) || "No activity shared"}</small>
              </button>
            ))}
            <button type="button" className="pl-calm-primary" onClick={()=>setGuardianArea("invite")}>＋ Add a Guardian</button>
          </section>}
          {supportViewMode === "caretaker" && <section className="pl-design-card" aria-label="Today's shared progress">
            <h2>Today with {selectedSupportName || "them"}</h2>
            {isSupportAdult && activeSupportLink?.active && activeSupportLink?.accepted_at ? <>
              {canViewSupportProgress && supportProgressReady && !supportProgressLoading ? <p><strong>{supportDailyEssentialCompleted ?? 0}/{supportDailyEssentialCount ?? supportDailyEssentialKeys?.length ?? 0}</strong> daily essentials done</p> : <p>{canViewSupportProgress ? "Progress is not available yet." : "They don’t share progress."}</p>}
              {canViewSupportMood && <p>{supportMoodSummary?.mood ? "Shared mood: " + supportMoodSummary.mood : "No mood shared today."}</p>}
            </> : <p>Nothing to show yet. This starts once their connection is on.</p>}
            {isSupportAdult && <button type="button" className="pl-calm-primary" onClick={()=>setGuardianArea("support")}>{canSendSupportNotes ? "See updates and send a note" : "See shared updates"}</button>}
          </section>}
          </GuardianSpaceHeader>
            {supportMessage && <div role="status" style={{ marginTop: 10, fontSize: 14, color: "var(--pl-theme-muted,#8C6B9E)" }}>{supportMessage}</div>}
          {supportViewMode === "caretaker" && guardianArea === "tasks" && !!activeSupportLink?.can_suggest_tasks && <button type="button" className="pl-calm-primary" onClick={()=>{setSupportAction("task");setGuardianArea("support");}}>Suggest a to-do for their list</button>}
          {((guardianArea === "care" && (mode === "person" || isSupportAdult)) || ["tasks","checkins","behavior","reference","agreement"].includes(guardianArea)) && <React.Suspense fallback={<p role="status">Opening your relationship workspace…</p>}>
            <LazyGuardianAgreements embedded area={({care:"overview",tasks:"tasks",checkins:"moods",behavior:"behavior",reference:"reference",agreement:"agreement"})[guardianArea]} key={user?.id + ":" + supportViewMode + ":" + supportOwnerId} client={client} user={user} ready={guardianLinksReady} links={supportViewMode === "mine" ? ownedSupportLinks : activeSupportLink ? [activeSupportLink] : []}/>
          </React.Suspense>}
          {["overview","invite"].includes(guardianArea) && <section aria-label="Guardian sharing" className="pl-design-card">
            {!guardianLinksReady ? <p role="status">Checking your connections…</p> : supportViewMode === "mine" ? guardianArea === "invite" ? <>
                <label className="pl-guardian-invite" style={{ display: "grid", gap: 7 }}>Guardian email address
                  <input ref={inviteField} type="email" autoComplete="off" autoCapitalize="none" required disabled={sendBusy("invite")} spellCheck={false} aria-label="Guardian email address" aria-describedby="guardian-invite-email-help" value={inviteEmail} onChange={event => {
                    if (inviteEmail?.trim() && !event.target.value.trim()) setGuardianRolePreset("view_only");
                    setInviteEmail(event.target.value);
                  }} placeholder="guardian@example.com" style={{ minHeight:44, minWidth:0, padding:9, borderRadius:10, border:"1px solid var(--pl-theme-line)" }}/>
                </label>
                <p id="guardian-invite-email-help">They’ll find your invitation in PlushLife when they sign in with this email.</p>
                <fieldset disabled={sendBusy("invite")} style={{border:0, padding:0, margin:0, minWidth:0}}>
                  <legend style={{fontWeight:800}}>How can they help?</legend>
                  <div style={{display:"grid", gridTemplateColumns:"repeat(2,minmax(0,1fr))", gap:6, margin:"6px 0 10px"}}>
                    {GUARDIAN_ROLE_PRESETS.map(role => (
                      <button key={role.id} type="button" onClick={() => setGuardianRolePreset(role.id)} aria-pressed={guardianRolePreset === role.id}
                        style={{ minHeight:48, padding:8, borderRadius:12, border:"1px solid var(--pl-theme-line)", background:guardianRolePreset === role.id ? "var(--pl-theme-accent)" : "var(--pl-theme-surface-2)", color:guardianRolePreset === role.id ? "var(--pl-theme-on-accent,#fff)" : "var(--pl-theme-ink)", fontWeight:800 }}>
                        <span aria-hidden="true">{guardianRolePreset === role.id ? "✓ " : ""}</span>{role.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="pl-guardian-preview" role="status" aria-live="polite">
                  <strong>After they accept:</strong>
                  <div><strong>They can see:</strong> {listOn(invitePermissions, SEE_PERMISSIONS) || "None of your activity"}</div>
                  <div><strong>They can do:</strong> {listOn(invitePermissions, DO_PERMISSIONS) || "View only"}</div>
                </div>
                <p>Your journal stays private. You can change access in Permissions.</p>
                <button type="button" className="pl-calm-primary" onClick={()=>{if (inviteField.current?.reportValidity()) runSend("invite",inviteSupportAdult);}} disabled={!inviteEmail?.trim() || !invitePermissions || sendBusy("invite")} style={{marginTop:12}}>{sendBusy("invite") ? "Sending…" : "Send invite"}</button>
            </> : <>
                {ownedSupportLinks.length === 0 ? <>
                  <p>Nothing is shared. Add a Guardian to choose what they can see and do.</p>
                  <button type="button" className="pl-calm-primary" onClick={()=>setGuardianArea("invite")}>Add a Guardian</button>
                </> : <>
                  {(ownedSupportLinks.length > 1 || !permissionLink) && <label style={{display:"grid",gap:6}}>Choose a Guardian
                    <select value={permissionLink?.id ?? ""} onChange={event=>setPermissionId(event.target.value)}>
                      {!permissionLink && <option value="" disabled>Select a person</option>}
                      {ownedSupportLinks.map(link=><option key={link.id} value={link.id}>{personLabel(link)}</option>)}
                    </select>
                  </label>}
                  {permissionLink && permissionCard(permissionLink)}
                </>}
              <details><summary style={{minHeight:44,cursor:"pointer",fontWeight:800}}>My Cozy card · choose who can see it</summary><CozySharing links={ownedSupportLinks} /></details>
            </> : <>
              <p className="pl-guardian-intro">{activeSupportLink?.active && activeSupportLink?.accepted_at ? `Only ${selectedSupportName || "they"} can change this.` : "Nothing is shared until they accept and their connection is on."}</p>
              {activeSupportLink?.active && activeSupportLink.accepted_at && <><p><strong>You can see:</strong> {listOn(activeSupportLink, SEE_PERMISSIONS) || "nothing yet"}</p>
              <p><strong>You can:</strong> {listOn(activeSupportLink, DO_PERMISSIONS) || "nothing yet"}</p>
              <SharedCozyCard client={client} ownerId={supportOwnerId} userId={user?.id} /></>}
            </>}
          </section>}
          {guardianArea === "together" && !isSupportAdult && mode==="choose" && <button type="button" className="pl-calm-primary" onClick={()=>setGuardianArea("home")}>Invite a Guardian</button>}
          {guardianArea === "together" && guardianLinksReady && <React.Suspense fallback={<div role="status" style={{padding:14,color:"var(--pl-theme-muted)"}}>Opening Together…</div>}><LazyTogetherCorner
            client={client}
            user={user}
            supportOwnerId={supportOwnerId}
            isSupportAdult={isSupportAdult}
            canSendSupportNotes={canSendSupportNotes}
            activeSupportLink={activeSupportLink}
            ownedSupportLinks={ownedSupportLinks}
            selectedSupportName={selectedSupportName}
            supportNotes={supportNotes}
            loadSupportData={loadSupportData}
            loadSupportOwner={loadSupportOwner}
          /></React.Suspense>}
          {(guardianArea === "support" || guardianArea === "rewards") && <div className="pl-guardian-support-card" style={{ marginBottom: 18, padding: 18, borderRadius: 20, background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line,#E9DDF6)", boxShadow: "0 8px 24px rgba(92,57,108,0.07)" }}>
            {onSupportPage && supportViewMode === "caretaker" && guardianSupportRequests.filter((request) => request.owner_user_id === supportOwnerId && request.status !== "resolved" && request.status !== "cancelled").length > 0 && (
              <div style={{ marginBottom: 14, padding: 13, borderRadius: 13, background: "var(--pl-theme-surface,#FFF9FD)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#A65DC1)" }}>{selectedSupportName || "They"} asked for help</div>
                {guardianSupportRequests.filter((request) => request.owner_user_id === supportOwnerId && request.status !== "resolved" && request.status !== "cancelled").map((request) => (
                  <div key={request.id} style={{ marginTop: 8, padding: 10, borderRadius: 11, background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                    <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-ink,#5B4B6B)" }}>{REQUEST_TYPES.find(([value]) => value === request.request_type)?.[1] || request.request_type.replace(/_/g, " ")}</div>
                    {request.message && <div style={{ marginTop: 4, color: "var(--pl-theme-ink,#6B5A7D)", fontSize: 14, lineHeight: 1.45 }}>{request.message}</div>}
                    <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                      {request.status === "open" && <button type="button" onClick={() => updateGuardianSupportRequest(request.id, "acknowledged")} style={{ padding: "6px 9px", borderRadius: 8, border: 0, background: "var(--pl-theme-accent,#4C8FE8)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>I saw this</button>}
                      <button type="button" onClick={() => updateGuardianSupportRequest(request.id, "resolved")} style={{ padding: "6px 9px", borderRadius: 8, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#318C79)", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>Mark done</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {onSupportPage && pendingSupportInvites.length > 0 && (
              <div style={{ marginBottom: 14, display: "grid", gap: 8 }}>
                {pendingSupportInvites.map((invite) => {
                  const inviter = supportPeople.find((person) => person.user_id === invite.owner_user_id);
                  return (
                    <div key={invite.id} style={{ padding: 12, borderRadius: 13, background: "var(--pl-theme-surface-2,#FFF9E9)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                      <div style={{ fontSize: 14, letterSpacing: "0.1em", fontWeight: 900, color: "var(--pl-theme-ink,#A56D14)" }}>💌 Guardian invite</div>
                      <div style={{ marginTop: 4, fontSize: 14, lineHeight: 1.45, color: "var(--pl-theme-ink,#5B4B6B)" }}>
                        {inviter?.display_name || "Someone"} asked you to be their Guardian. You’ll only see what they choose to share.
                      </div>
                      <div className="pl-guardian-preview">
                        <div><strong>You could see:</strong> {listOn(invite, SEE_PERMISSIONS) || "No activity"}</div>
                        <div><strong>You could do:</strong> {listOn(invite, DO_PERMISSIONS) || "View only"}</div>
                        <div>Accepting doesn’t share your activity with them.</div>
                      </div>
                      <div style={{ display: "flex", gap: 7, marginTop: 9 }}>
                        <button type="button" disabled={sendBusy(invite.id)} onClick={() => runSend(invite.id, acceptSupportInvitation, invite.id)} style={{ padding: "7px 12px", borderRadius: 9, border: 0, background: "var(--pl-theme-accent,#318C79)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>Accept</button>
                        <button type="button" disabled={sendBusy(invite.id)} onClick={() => runSend(invite.id, declineSupportInvitation, invite.id)} style={{ padding: "7px 12px", borderRadius: 9, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#A56D14)", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>Decline</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10 }}>
              <button onClick={() => loadSupportData(user)} style={{ padding: "7px 9px", borderRadius: 9, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface,#F5FAFF)", color: "var(--pl-theme-muted,#4C8FE8)", fontWeight: 800, cursor: "pointer" }}>↻ Refresh</button>
            </div>

            {onSupportPage && isSupportAdult && <details style={{ marginTop: 12, border: "1px solid var(--pl-theme-line,#E9DDF6)", borderRadius: 12, background: "var(--pl-theme-surface,#FFF9FD)", overflow: "hidden" }}>
              <summary style={{ minHeight: 44, padding: "0 11px", display: "list-item", alignContent: "center", cursor: "pointer", fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#8D5CA5)" }}>What {selectedSupportName} shared with you</summary>
              <div style={{ padding: "0 11px 11px", display: "grid", gap: 8 }}>
                <div style={{ fontSize: 13, lineHeight: 1.45, color: "var(--pl-theme-muted,#806B8D)" }}>You only see what they chose to share.</div>
              {canViewSupportTasks ? <div style={{ padding: 11, borderRadius: 12, background: "var(--pl-theme-surface,#F7FBFF)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#4C8FE8)" }}>Today’s tasks</div>
                {sharedTodayTasks.length ? <div style={{ display: "grid", gap: 5, marginTop: 7 }}>{sharedTodayTasks.slice(0, 8).map((task) => <div key={task.task_key} style={{ padding: "7px 8px", borderRadius: 8, background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#5B4B6B)", fontSize: 14, fontWeight: 750 }}>{task.task}</div>)}</div> : <div style={{ marginTop: 6, fontSize: 14, color: "var(--pl-theme-muted,#71839A)" }}>No shared tasks are scheduled for today.</div>}
              </div> : null}
              {canViewSupportSchedule ? <div style={{ padding: 11, borderRadius: 12, background: "var(--pl-theme-surface,#F7FBFF)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#4C8FE8)" }}>Today’s schedule</div>
                {sharedScheduleEntries.length ? <div style={{ display: "grid", gap: 5, marginTop: 7 }}>{sharedScheduleEntries.slice(0, 8).map((entry, index) => <div key={(entry.time || "any") + index} style={{ display: "grid", gridTemplateColumns: entry.time ? "62px 1fr" : "1fr", gap: 6, padding: "7px 8px", borderRadius: 8, background: entry.isException ? "var(--pl-theme-surface-2)" : "var(--pl-theme-surface)", fontSize: 14 }}>
                  {entry.time && <strong style={{ color: "var(--pl-theme-muted,#4C8FE8)" }}>{formatTime12?.(entry.time) || entry.time}</strong>}<span style={{ color: "var(--pl-theme-ink,#5B4B6B)" }}>{entry.text || entry.label || entry.title || "Scheduled item"}</span>
                </div>)}</div> : <div style={{ marginTop: 6, fontSize: 14, color: "var(--pl-theme-muted,#71839A)" }}>No schedule items are shared for today.</div>}
              </div> : null}
              {canViewSupportMood ? <div style={{ padding: 11, borderRadius: 12, background: "var(--pl-theme-surface,#F7FBFF)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#4C8FE8)" }}>Mood today</div>
                {supportMoodSummary ? <div style={{ marginTop: 6, fontSize: 14, lineHeight: 1.5, color: "var(--pl-theme-ink,#5B4B6B)" }}>{[supportMoodSummary.mood && "Mood: " + supportMoodSummary.mood, supportMoodSummary.energy && "Energy: " + supportMoodSummary.energy, supportMoodSummary.capacity && "Capacity: " + supportMoodSummary.capacity, supportMoodSummary.day_type && "Day: " + supportMoodSummary.day_type, supportMoodSummary.support_preference && "Support: " + supportMoodSummary.support_preference].filter(Boolean).join(" · ")}</div> : <div style={{ marginTop: 6, fontSize: 14, color: "var(--pl-theme-muted,#71839A)" }}>No mood shared today. Private notes are never shared.</div>}
              </div> : null}
              </div>
            </details>}

            {onSupportPage && isSupportAdult && canViewSupportProgress && supportAchievements?.last_celebrated_date && daysBetweenDates(supportAchievements.last_celebrated_date, period.date) !== null && daysBetweenDates(supportAchievements.last_celebrated_date, period.date) <= 2 && (
              <div style={{ marginTop: 12, padding: "12px 14px", borderRadius: 13, background: "var(--pl-theme-surface-2,#FFF9E9)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-ink,#A56D14)" }}>🎉 {selectedSupportName} just reached a new milestone!</div>
                <div style={{ marginTop: 3, fontSize: 14, color: "var(--pl-theme-ink,#8A6A21)" }}>A little cheer from you could mean a lot right now. 💛</div>
              </div>
            )}

            {onSupportPage && isSupportAdult && canViewSupportProgress && ownerIsRestingToday && (
              <div style={{ marginTop: 12, padding: "12px 14px", borderRadius: 13, background: "var(--pl-theme-surface-2,#EAF6F1)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-ink,#268A50)" }}>
                  {restDatesSet.has(period.date) ? `🌴 You're both resting today` : `🌴 ${selectedSupportName} is resting today`}
                </div>
                <div style={{ marginTop: 3, fontSize: 14, color: "var(--pl-theme-ink,#2F6E48)" }}>{restDatesSet.has(period.date) ? "No pressure on either of you today." : "Nothing they do or don't do today needs to worry you — it's a planned rest."}</div>
              </div>
            )}

            {onSupportPage && isSupportAdult && canViewSupportProgress && !ownerIsRestingToday && todayRequiredDone > 0 && supportProgress.length > 0 && (
              <div style={{ marginTop: 12, padding: "12px 14px", borderRadius: 13, background: "var(--pl-theme-surface-2,#FFF4E3)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-ink,#A56D14)" }}>🤝 You're both showing up today</div>
                <div style={{ marginTop: 3, fontSize: 14, color: "var(--pl-theme-ink,#8A6A21)" }}>You've taken care of something today too — not a competition, just good company. 💛</div>
              </div>
            )}

            {isSupportAdult ? (
              <div>
                {!onSupportPage ? null : canViewSupportProgress && !supportProgressReady ? <div role="status" style={{ marginTop: 14, padding: 14 }}>{supportProgressLoading ? "Loading progress…" : <>Progress could not be refreshed. <button type="button" onClick={() => loadSupportOwner(supportOwnerId)}>Retry progress</button></>}</div> : canViewSupportProgress ? <div style={{ marginTop: 14, padding: 14, borderRadius: 14, background: "var(--pl-theme-surface-2,#F4FAFF)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                  <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                    {[["daily", "Today"], ["weekly", "This week"]].map(([value, label]) => (
                      <button key={value} type="button" aria-pressed={supportProgressView === value} onClick={() => setSupportProgressView(value)} style={{ padding: "6px 10px", borderRadius: 999, border: supportProgressView === value ? "2px solid #4C8FE8" : "1px solid #B9DCF6", background: supportProgressView === value ? "var(--pl-theme-surface-2)" : "var(--pl-theme-surface)", color: "var(--pl-theme-muted,#4C78A8)", fontSize: 14, fontWeight: 900 }}>{label}</button>
                    ))}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <span style={{ fontWeight: 800 }}>{supportProgressView === "weekly" ? "This week’s progress" : `Today’s progress`}</span>
                    <span style={{ fontSize: 24, fontWeight: 900, color: "var(--pl-theme-muted,#4C8FE8)" }}>{displayedSupportPercent}%</span>
                  </div>
                  <div style={{ height: 10, marginTop: 9, borderRadius: 8, background: "var(--pl-theme-surface-2,#E3F0FA)", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${displayedSupportPercent}%`, background: "var(--pl-theme-accent)", transition: "width .3s" }} />
                  </div>
                  <div style={{ marginTop: 6, fontSize: 14, color: "var(--pl-theme-muted,#8C6B9E)" }}>{displayedSupportCompleted} of {displayedSupportPossible} done</div>
                  {supportProgressView === "daily" && <div style={{ marginTop: 5, fontSize: 14, lineHeight: 1.45, color: "var(--pl-theme-muted,#8C6B9E)" }}>Daily essentials: {supportDailyEssentialCompleted}/{supportDailyEssentialCount ?? supportDailyEssentialKeys.length} · {supportTodayDayLabel} schedule: {supportScheduledTodayCompleted}/{supportScheduledTodayCount ?? supportScheduledTodayKeys.length}</div>}
                </div> : <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: "var(--pl-theme-surface-2,#F6F3F8)", color: "var(--pl-theme-muted,#75677D)", fontSize: 14 }}>{selectedSupportName || "They"} doesn’t share progress with you.</div>}

                {!onSupportPage && !canAddSupportRewards && <p style={{ marginTop: 14 }}>{selectedSupportName || "They"} hasn’t turned on rewards from you.</p>}
                {availableSupportActions.length > 0 && (
                  <section aria-label="Ways to help" style={{ marginTop: 14, borderTop: "1px solid var(--pl-theme-line,#E9DDF6)", paddingTop: 10 }}>
                    <h3 style={{ fontSize: 16, margin: "0 0 8px" }}>{onSupportPage ? "Send something kind" : "Add a reward"}</h3>
                    <div style={{ paddingTop: 8 }}>
                      {availableSupportActions.length > 1 && <div className="pl-guardian-action-switcher" role="group" aria-label="Support actions">
                        {availableSupportActions.map(([id, icon, label]) => (
                          <button key={id} type="button" aria-pressed={visibleSupportAction === id} onClick={() => setSupportAction(id)}>
                            <span aria-hidden="true">{icon}</span><span>{label}</span>
                          </button>
                        ))}
                      </div>}
                {visibleSupportAction === "note" && canSendSupportNotes && <>
                <div style={{ marginTop: 14, fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#4C8FE8)" }}>Send a note</div>
                <textarea value={newNote} onChange={(event) => setNewNote(event.target.value)} maxLength={1000} placeholder="How are you doing? I'm proud of your progress…" style={{ width: "100%", boxSizing: "border-box", minHeight: 74, marginTop: 7, padding: 10, borderRadius: 11, border: "1px solid var(--pl-theme-line,#E9DDF6)", color: "var(--pl-theme-ink,#5B4B6B)", resize: "vertical" }} />
                <button disabled={sendBusy("note")} aria-busy={sendBusy("note")} onClick={() => runSend("note", addSupportNote)} style={{ opacity: sendBusy("note") ? .6 : 1, marginTop: 7, padding: "8px 12px", borderRadius: 10, border: 0, background: "var(--pl-theme-accent,#4C8FE8)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 800, cursor: "pointer" }}>Send note 💛</button>
                <details style={{ marginTop: 12 }}>
                <summary style={{ minHeight: 44, cursor: "pointer", fontSize: 14, fontWeight: 800 }}>Suggest a calming activity</summary>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginTop: 7 }}>
                  {COMFORT_TOOLS.map((tool) => (
                    <button key={tool.id} type="button" onClick={() => suggestComfortTool(tool.id)} style={{ padding: "8px 4px", borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", textAlign: "center", cursor: "pointer" }}>
                      <div style={{ fontSize: 16 }}>{tool.icon}</div>
                      <div style={{ marginTop: 2, fontSize: 14, fontWeight: 800, color: "var(--pl-theme-ink,#4C6E8E)" }}>{tool.name}</div>
                    </button>
                  ))}
                </div>
                </details>
                </>}

                {visibleSupportAction === "reward" && canAddSupportRewards && <>
                <div style={{ marginTop: 16, fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#A65DC1)" }}>Add a reward</div>
                <div style={{ display: "grid", gap: 7, marginTop: 7 }}>
                  <input value={rewardTitle} onChange={(event) => setRewardTitle(event.target.value)} maxLength={120} placeholder="Reward, e.g. Favorite dinner" aria-label="Reward title" style={{ padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)" }} />
                  <input value={rewardDetails} onChange={(event) => setRewardDetails(event.target.value)} maxLength={500} placeholder="Optional details" aria-label="Reward details" style={{ padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)" }} />
                  <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 14, color: "var(--pl-theme-muted,#8C6B9E)" }}>
                    Unlock at
                    <input type="number" min="1" max="100" value={rewardTarget} onChange={(event) => setRewardTarget(event.target.value)} style={{ width: 68, padding: 7, borderRadius: 9, border: "1px solid var(--pl-theme-line,#E9DDF6)" }} />
                    %
                    <select value={rewardTargetPeriod} onChange={(event) => setRewardTargetPeriod(event.target.value)} aria-label="Reward progress period" style={{ minWidth: 0, padding: 7, borderRadius: 9, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)" }}>
                      <option value="daily">Today</option>
                      <option value="weekly">This week</option>
                    </select>
                    progress
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 14, color: "var(--pl-theme-muted,#8C6B9E)" }}><input type="checkbox" checked={rewardApprovalRequired} onChange={(event) => setRewardApprovalRequired(event.target.checked)} /> I approve it before they can use it</label>
                </div>
                <button disabled={sendBusy("reward")} aria-busy={sendBusy("reward")} onClick={() => runSend("reward", addSupportReward)} style={{ opacity: sendBusy("reward") ? .6 : 1, marginTop: 7, padding: "8px 12px", borderRadius: 10, border: 0, background: "var(--pl-theme-accent,#A65DC1)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 800, cursor: "pointer" }}>Add reward 🎁</button>
                </>}
                {visibleSupportAction === "task" && !!activeSupportLink?.can_suggest_tasks && <>
                  <div style={{ marginTop: 16, fontSize: 14, fontWeight: 900, color: "var(--pl-theme-ink,#318C79)" }}>Suggest a to-do</div>
                  {supportViewMode === "caretaker" && <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:8}} aria-label="Task templates">{["Morning routine","Drink water","Tidy your space","Bedtime routine"].map(template=><button key={template} type="button" onClick={()=>setSuggestedTask(template)} style={{minHeight:44}}>{template}</button>)}</div>}
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 7, marginTop: 7 }}>
                    <input value={suggestedTask} onChange={(event) => setSuggestedTask(event.target.value)} maxLength={240} placeholder="A small to-do idea" aria-label="Task suggestion" style={{ minWidth: 0, padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)" }} />
                    <select value={suggestedTaskDay} onChange={(event) => setSuggestedTaskDay(event.target.value)} style={{ padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)" }}><option value="daily">Daily</option>{DAYS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
                  </div>
                  <button disabled={sendBusy("task")} aria-busy={sendBusy("task")} onClick={() => runSend("task", submitTaskSuggestion)} style={{ opacity: sendBusy("task") ? .6 : 1, marginTop: 7, padding: "8px 12px", borderRadius: 10, border: 0, background: "var(--pl-theme-accent,#318C79)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 800 }}>Send idea</button>
                </>}

                    </div>
                  </section>
                )}
              </div>
            ) : (
              <div>
                {onSupportPage && supportViewMode === "mine" && requestTo && !recipient && <p role="alert">That person is no longer connected. Nothing was sent. {activePeople.length ? "Choose another Guardian below." : "Check People for your connections."}</p>}
                {onSupportPage && supportViewMode === "mine" && activePeople.length > 0 && (
                  <div style={{ marginTop: 14, padding: 13, borderRadius: 13, background: "var(--pl-theme-surface,#FFF9FD)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                    <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#A65DC1)" }}>💛 Ask for help</div>
                    <div style={{ marginTop: 4, fontSize: 14, lineHeight: 1.45, color: "var(--pl-theme-muted,#7B6888)" }}>Tell your Guardian what would help right now. This is not an emergency alert.</div>
                    <label className="pl-guardian-recipient">Send only to
                      <select value={recipient?.id || ""} disabled={sendBusy("request")} onChange={event => chooseRecipient(activePeople.find(link => String(link.id) === event.target.value))} aria-label="Choose Guardian for support request">
                        <option value="" disabled>Choose a Guardian</option>
                        {activePeople.map(link => <option key={link.id} value={link.id}>{personLabel(link)}</option>)}
                      </select>
                      {recipient && <small>{recipient.caregiver_email}</small>}
                    </label>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                      {REQUEST_TYPES.map(([value,label]) => <button key={value} type="button" onClick={() => setSupportRequestType(value)} aria-pressed={supportRequestType === value} style={{ padding: "6px 8px", borderRadius: 999, border: supportRequestType === value ? "2px solid #A65DC1" : "1px solid #E3C9EC", background: supportRequestType === value ? "var(--pl-theme-surface-2)" : "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#76558A)", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>{label}</button>)}
                    </div>
                    <details style={{marginTop:8}}><summary style={{minHeight:44,cursor:"pointer",fontWeight:800}}>Add a note or check-in time</summary><label style={{display:"grid",gap:6,fontSize:14,marginTop:10}}>When would a check-in help?<select value={checkInDelay} onChange={event=>setCheckInDelay(event.target.value)} style={{minHeight:44,padding:9,borderRadius:12,border:"1px solid var(--pl-theme-line)",background:"var(--pl-theme-surface)",color:"var(--pl-theme-ink)"}}><option value="0">Now / whenever they can</option><option value="30">Ask them to check on me in 30 minutes</option><option value="60">Ask them to check on me in an hour</option></select></label><p style={{fontSize:13,color:"var(--pl-theme-muted)"}}>This sends your request now with your preferred time. It doesn’t create an automatic reminder.</p>
                    <textarea value={supportRequestText} onChange={(event) => setSupportRequestText(event.target.value)} maxLength={500} placeholder="Optional note — e.g. I'm safe, but I need quiet company instead of advice." aria-label="Support request note" style={{ width: "100%", boxSizing: "border-box", minHeight: 66, marginTop: 8, padding: 9, borderRadius: 9, border: "1px solid var(--pl-theme-line,#E9DDF6)", resize: "vertical" }} />
                    </details><button type="button" disabled={!recipient || sendBusy("request")} aria-busy={sendBusy("request")} onClick={() => recipient && runSend("request", sendGuardianSupportRequest, {linkId:recipient.id, email:recipient.caregiver_email, delayMinutes:Number(checkInDelay)})} style={{ opacity: sendBusy("request") ? .6 : 1, marginTop: 8, padding: "8px 11px", borderRadius: 9, border: 0, background: "var(--pl-theme-accent,#A65DC1)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 900, fontSize: 14, cursor: "pointer" }}>Send support request</button>
                  </div>
                )}
                {onSupportPage && taskSuggestions.filter((item) => item.status === "pending").length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <div style={{ fontSize: 14, fontWeight: 900, color: "var(--pl-theme-ink,#318C79)" }}>To-do ideas from your Guardian</div>
                    <div style={{ fontSize: 14, color: "var(--pl-theme-muted)" }}>Nothing is added unless you accept.</div>
                    {taskSuggestions.filter((item) => item.status === "pending").map((suggestion) => (
                      <div key={suggestion.id} style={{ marginTop: 7, padding: 10, borderRadius: 10, background: "var(--pl-theme-surface-2,#F2FFFB)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                        <div style={{ fontSize: 14, fontWeight: 800 }}>{suggestion.task}</div>
                        <div style={{ marginTop: 3, fontSize: 14, color: "var(--pl-theme-muted,#8C6B9E)" }}>From {suggestion.caregiver_name} · {DAYS.find((day) => day.id === suggestion.suggested_day_id)?.label || "Every day"}</div>
                        <label style={{ display: "grid", gap: 4, marginTop: 7, fontSize: 14, fontWeight: 900, color: "var(--pl-theme-ink,#318C79)" }}>
                          Add it to
                          <select value={suggestionSectionsById[suggestion.id] || taskSectionsForDay(suggestion.suggested_day_id)[0] || "My tasks"} onChange={(event) => setSuggestionSectionsById((current) => ({ ...current, [suggestion.id]: event.target.value }))} style={{ minWidth: 0, padding: 7, borderRadius: 8, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)" }}>
                            {taskSectionsForDay(suggestion.suggested_day_id).map((section) => <option key={section} value={section}>{section}</option>)}
                            {taskSectionsForDay(suggestion.suggested_day_id).length === 0 && <option value="My tasks">My tasks</option>}
                          </select>
                        </label>
                        <div style={{ display: "flex", gap: 6, marginTop: 7 }}><button onClick={() => decideTaskSuggestion(suggestion, "accepted")} style={{ padding: "6px 9px", borderRadius: 8, border: 0, background: "var(--pl-theme-accent,#318C79)", color: "var(--pl-theme-on-accent,#FFFFFF)", fontWeight: 800 }}>Accept</button><button onClick={() => decideTaskSuggestion(suggestion, "declined")} style={{ padding: "6px 9px", borderRadius: 8, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink,#76558A)", fontWeight: 800 }}>Decline</button></div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!onSupportPage && supportViewMode === "mine" && <details className="pl-guardian-wishlist-details"><summary style={{minHeight:44,cursor:"pointer",fontWeight:800}}>💝 Rewards I’d love</summary><CozyRewardWishlist userId={user?.id} /></details>}


            {!onSupportPage && <><div className="pl-human-guardian-rewards" style={{ marginTop: 16, scrollMarginTop: 80, fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#A65DC1)" }}>{supportViewMode === "caretaker" ? `🎁 Rewards for ${selectedSupportName || "them"}` : "🎁 My rewards"}</div>
            <p style={{fontSize:13,color:"var(--pl-theme-muted)"}}>Guardian gifts use shared goals, not stitches. A reward stays here until it’s used.</p>
            {supportRewards.length === 0 && <p>No rewards added yet.</p>}
            {rewardCards(supportRewards.filter(rewardReady))}
            {supportRewards.some(reward => !rewardReady(reward)) && <details><summary style={{minHeight:44,cursor:"pointer",fontWeight:800}}>Locked & pending rewards</summary>{rewardCards(supportRewards.filter(reward => !rewardReady(reward)))}</details>}

            </>}
            {onSupportPage && <><div style={{ marginTop: 16, fontSize: 14, fontWeight: 900, color: "var(--pl-theme-muted,#4C8FE8)" }}>{supportViewMode === "caretaker" ? "💌 Notes" : "💌 Notes from your Guardian"}</div>
            {supportNotes.filter((note) => !String(note.body || "").startsWith("[Together:")).length === 0 ? <div style={{ marginTop: 7, fontSize: 14, color: "var(--pl-theme-muted,#8C6B9E)" }}>No notes yet.</div> :
              supportNotes.filter((note) => !String(note.body || "").startsWith("[Together:")).map((note) => (
                <div key={note.id} style={{ marginTop: 7, padding: 11, borderRadius: 11, background: note.suggested_tool_id ? "var(--pl-theme-surface-2)" : "var(--pl-theme-surface-2)", border: note.suggested_tool_id ? "1px solid #F0D5E8" : "1px solid #D9ECFA" }}>
                  <div style={{ fontSize: 14, lineHeight: 1.45 }}>{note.body}</div>
                  {note.suggested_tool_id && (
                    <button type="button" onClick={() => setComfortToolOpen(note.suggested_tool_id)} style={{ marginTop: 7, padding: "6px 10px", borderRadius: 8, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-muted,#A65DC1)", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>Open this tool</button>
                  )}
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", marginTop: 7, flexWrap: "wrap" }}>
                    <div style={{ fontSize: 14, color: "var(--pl-theme-muted,#9A86A7)" }}>From {note.caregiver_name} · {new Date(note.created_at).toLocaleDateString()}</div>
                    {supportOwnerId === user?.id && (
                      <button onClick={() => deleteSupportNote(note.id)} style={{ padding: "5px 8px", borderRadius: 8, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface,#FFF7F9)", color: "var(--pl-theme-muted,#C45D74)", fontSize: 14, fontWeight: 800, cursor: "pointer" }}>Delete note</button>
                    )}
                  </div>
                </div>
              ))
            }</>}
          </div>}
          </div>
          </ToolPanel>
  );
}
