import { MissedOneTimeTasks } from "./missed-one-time-tasks.jsx";
import { HabitGoalCaption, HabitStudio } from "./habit-studio.jsx";
import { ToyboxRoutine } from "./toybox-routine.jsx";
// The "Change my tasks" ToolPanel — module split phase 7, seventh
// slice, third of the "big four" (see docs/module-split-plan.md).
// Task creation (with natural-language schedule parsing, starter
// packs, and bulk import) plus the editable/draggable task list
// itself. The edit-task modal, delete-confirmation dialog, and
// ask-for-help modal are separate always-in-tree overlays elsewhere
// in GlowUpTracker (not inside this ToolPanel), so this only needed
// the setters/handlers that open them (setPendingTaskDelete,
// startEditingTask), not the modals themselves.
import { ToolPanel, HabitTypeIcon, habitTypeForRow } from "./shared.jsx";
import { QuickCapture } from "./quick-capture.jsx";
import { RoutineStarter } from "./cozy-day-experience.jsx";
import { ThemeScene, DesignIcon } from "./theme-world.jsx";
import { useCompletedTaskFlow } from "./completed-task-flow.jsx";

// Plan groups a day's list by when it happens, using each task's reminder time.
const TIME_GROUPS = [["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"], ["anytime", "Anytime"]];
const TIME_GROUP_ICONS = { morning: "☀️", afternoon: "⛅", evening: "🌙", anytime: "✨" };
export function timeOfDay(task) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(String(task?.reminder_time || ""));
  if (!match) return "anytime";
  const hour = Number(match[1]);
  return hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
}
// Plan cards get a small picture from their time: sun, lunch, afternoon cloud, moon, or a sparkle for anytime.
const PLAN_TIME_ICONS = { morning: "sun", lunch: "fork", afternoon: "cloud", evening: "moon", anytime: "sparkle" };
export function planTime(task) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(String(task?.reminder_time || ""));
  return match && Number(match[1]) >= 11 && Number(match[1]) < 14 ? "lunch" : timeOfDay(task);
}
export function groupByTimeOfDay(rows = []) {
  return TIME_GROUPS.map(([id, label]) => ({ id, label, rows: rows.filter(row => timeOfDay(row?.sourceTask) === id) })).filter(group => group.rows.length);
}

// Someday quick-adds are parked as paused until 2099-12-31 (see quickAddTrackerTask).
const SOMEDAY_PAUSE_DATE = "2099-12-31";
export function isSomedayTask(task) {
  return String(task?.paused_until || "") >= SOMEDAY_PAUSE_DATE;
}
// "2026-12-31" -> "Dec 31" (adds the year only when it isn't this year), parsed at local noon.
function friendlyDate(isoDate) {
  const value = new Date(`${String(isoDate).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(value.getTime())) return String(isoDate);
  const sameYear = value.getFullYear() === new Date().getFullYear();
  return value.toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}
function pausedLabel(task) {
  if (isSomedayTask(task)) return "Someday";
  return task?.paused_until ? `⏸ Paused until ${friendlyDate(task.paused_until)}` : "⏸ Paused";
}

export function TasksPanel({ open, onClose, inline = false, initialView = "today", viewRequest = 0, rows = [], viewDone = {}, toggle, newTaskDay, setNewTaskDay, taskSectionsForDay, setNewTaskSection, setNewTaskCustomSection, starterPackId, setStarterPackId, trackerTasks, setStarterPackMessage, addStarterPack, starterPackMessage, importOpen, setImportOpen, newTaskSection, importText, setImportText, importTasksFromText, importMessage, selectedProgressDate, taskSearchQuery, setTaskSearchQuery, isTaskPausedOnDate, period, startPointerTaskDrag, movePointerTaskDrag, endPointerTaskDrag, cancelPointerTaskDrag, moveTaskToSection, startEditingTask, resumeTrackerTask, pauseTrackerTask, archiveTrackerTask, setPendingTaskDelete, showArchivedTasks, setShowArchivedTasks, restoreArchivedTask, quickAddTrackerTask, quickAddMessage, onOpenSchedule, moveTrackerTask, onStartRoutine, plusTemplates, missedOwner, missedClient }) {
  const [taskView, setTaskView] = React.useState("today");
  const [showAllToday, setShowAllToday] = React.useState(false);
  const [showDoneToday, setShowDoneToday] = React.useState(false);
  const [plushHappy, setPlushHappy] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const [templatesOpen, setTemplatesOpen] = React.useState(false);
  const templatesButton=React.useRef(null), templatesHeading=React.useRef(null);
  const showTemplates=()=>{setTemplatesOpen(true);requestAnimationFrame(()=>templatesHeading.current?.focus());};
  const hideTemplates=()=>{setTemplatesOpen(false);requestAnimationFrame(()=>templatesButton.current?.focus());};
  const focusQuickAdd = () => window.requestAnimationFrame(() => window.requestAnimationFrame(() => document.querySelector('input[aria-label^="Quickly add a"]')?.focus?.()));
  const openAdd = () => { setAddOpen(true); focusQuickAdd(); };
  const plushTimer = React.useRef(null);
  const { unifiedToggle } = useCompletedTaskFlow(toggle, viewDone, rows);
  const cheer = () => {
    setPlushHappy(true);
    if (plushTimer.current) window.clearTimeout(plushTimer.current);
    plushTimer.current = window.setTimeout(() => setPlushHappy(false), 2200);
  };
  React.useEffect(() => () => { if (plushTimer.current) window.clearTimeout(plushTimer.current); }, []);
  React.useEffect(() => { if (open) { setTaskView(initialView); setShowAllToday(false); setShowDoneToday(false); setAddOpen(false); setTemplatesOpen(false); } }, [open, inline, initialView, viewRequest]);
  React.useEffect(() => {
    if (!open) return undefined;
    const showCapture = () => { setTemplatesOpen(false);setAddOpen(true); focusQuickAdd(); };
    window.addEventListener("plushlife:open-quick-add", showCapture);
    return () => window.removeEventListener("plushlife:open-quick-add", showCapture);
  }, [open]);
  if (!open) return null;
  const { DAYS, TEMPLATE_PACKS } = window.PlushLifeContent;
  const { scheduleLabelForTask, taskIsScheduledForDate, offsetDate } = window.PlushLifeSchedule;
  // A row only gets a second line when it has something to say (a time, a length, or when it is due).
  const taskCaption = (row) => row.later ? (isSomedayTask(row.sourceTask) ? "Someday" : row.sourceTask?.one_time_date ? `Due ${friendlyDate(row.sourceTask.one_time_date)}` : `Due another day · ${scheduleLabelForTask(row.sourceTask)}`) : row.sourceTask?.reminder_time && window.PlushLifeSchedule?.formatTime12 ? `${window.PlushLifeSchedule.formatTime12(String(row.sourceTask.reminder_time).slice(0, 5))}${row.sourceTask?.estimated_minutes ? ` · ${row.sourceTask.estimated_minutes} minutes` : ""}` : row.sourceTask?.estimated_minutes ? `${row.sourceTask.estimated_minutes} minutes` : "";
  // Keep the composer next to the date it will use.
  const planDay = inline && taskView === "today";
  const planDate = selectedProgressDate || period?.date || "";
  const planDateLabel = /^\d{4}-\d{2}-\d{2}$/.test(planDate) ? new Date(planDate + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : "Today";
  const composer = <section className="pl-task-composer" aria-label={taskView === "habits" ? "Add a habit" : "Add a task"}>
              <QuickCapture key={planDay ? planDate : taskView} isTomorrow={taskView === "later" || (planDay && !!period?.date && planDate === offsetDate(period.date, 1))} selectedDate={planDay ? planDate : ""} today={period?.date} habit={taskView === "habits"} onQuickAdd={quickAddTrackerTask} quickAddMessage={quickAddMessage} onCancel={inline ? ()=>{setAddOpen(false);requestAnimationFrame(()=>document.querySelector(".pl-plan-add-round")?.focus());}:undefined} />
            </section>;
  return (
          <ToolPanel title="🌷 Add & organize" displayTitle="Tasks" inline={inline} hideClose={inline} hideHeader={inline} onClose={onClose}>
          <style>{`
            .pl-toybox-plan .pl-template-link {min-height:44px;padding:6px 12px;background:var(--pl-theme-surface-2);border:1px solid var(--pl-theme-line);color:var(--pl-theme-ink);border-radius:12px;font:inherit;font-weight:800;cursor:pointer}
            .pl-toybox-plan .pl-plan-templates {display:grid;justify-items:start;gap:8px}
            .pl-toybox-plan .pl-plan-templates > :is(details,.pl-plan-box,.pl-next-routine) {width:100%;box-sizing:border-box;min-width:0}
            .pl-toybox-plan .pl-plan-templates > :is(h2,p) {margin:0}
          `}</style>
          <div className={planDay ? "pl-task-page is-plan-day pl-toybox-plan" : "pl-task-page pl-toybox-plan"}>
            {!inline && <div className="pl-design-tabs" role="tablist" aria-label="Task views">
              {[["today", "Today"], ["habits", "Habits"], ["later", "Later"]].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={taskView === id} onClick={() => setTaskView(id)}>{label}{id === "habits" ? ` (${trackerTasks.filter(task=>!task.archived_at && habitTypeForRow(task)!=="regular").length})` : ""}</button>)}
            </div>}
            {!templatesOpen && <>
            {!inline && composer}
            <section className="pl-design-card" aria-label="Your task list">
              <div className="pl-task-title"><button type="button" className={`pl-mascot-pat ${plushHappy ? "pl-mascot-happy-hop" : ""}`} onClick={cheer} aria-label="Say hi to your plush"><ThemeScene focus decorative mood={plushHappy ? "happy" : "neutral"} /></button><h2>{planDay ? planDateLabel : taskView === "habits" ? "Habits" : taskView === "later" ? "Later" : "Tasks for the day"}</h2>{inline && <button type="button" className="pl-plan-add-round" aria-label={addOpen ? "Close quick add" : "Quick add a task"} aria-expanded={addOpen} onClick={addOpen ? () => setAddOpen(false) : openAdd}><span aria-hidden="true">{addOpen ? "×" : "＋ Quick add"}</span></button>}</div>
              {inline && <button type="button" className="pl-template-link" ref={templatesButton} onClick={showTemplates}>Templates</button>}
              {inline && addOpen && composer}

              {/* On the Plan tab, "Find anything" above already searches tasks, so
                  this list-only search is shown just when the task list opens as a popup. */}
              {!inline && <details style={{ marginTop: 8 }}>
                <summary style={{ cursor: "pointer", fontSize: 12, fontWeight: 800, color: "var(--pl-theme-muted,#806B8D)" }}>Find a task</summary>
                <input style={{ marginTop: 7 }} value={taskSearchQuery} onChange={(event) => setTaskSearchQuery(event.target.value)} placeholder="Search your little list" aria-label="Search today's tasks" />
              </details>}
              {(() => {
                const query = taskSearchQuery.trim().toLowerCase();
                const visible = taskView === "later"
                  // Later is relative to today, not the last date viewed in Day.
                  ? trackerTasks.filter(task => !task.archived_at && (isSomedayTask(task) ||
                      (!taskIsScheduledForDate(task, period.date) && (task.one_time_date > period.date ||
                        Array.from({length:7}, (_, index) => offsetDate(period.date, index + 1)).some(date => taskIsScheduledForDate(task, date))))))
                    .map(task => ({ key: task.task_key, label: task.task, sourceTask: task, later: true }))
                  : taskView === "habits"
                    ? trackerTasks.filter(task => !task.archived_at && habitTypeForRow(task) !== "regular").map(task => ({ key: task.task_key, label: task.task, sourceTask: task, later: !rows.some(row => row.key === task.task_key) }))
                    : rows.filter(Boolean);
                const matching = visible.filter(row => String(row.label || "").toLowerCase().includes(query));
                const todayDefault = taskView === "today" && !query;
                const finishedToday = todayDefault ? matching.filter(row => viewDone[row.key]) : [];
                const todayPool = todayDefault && !showDoneToday ? matching.filter(row => !viewDone[row.key]) : matching;
                const displayRows = todayDefault && !showAllToday ? todayPool.slice(0, 5) : todayPool;
                const hiddenCount = todayDefault ? Math.max(0, todayPool.length - displayRows.length) : 0;
                const doneToggle = finishedToday.length > 0 && (
                  <button type="button" className="pl-task-list-link" aria-pressed={showDoneToday} onClick={() => setShowDoneToday(value => !value)}>
                    {showDoneToday ? "Hide done" : `Show done (${finishedToday.length})`}
                  </button>
                );
                if (!displayRows.length) return <>
                  <p className="pl-design-empty">{query ? "No tasks match that search." : taskView === "today" && matching.length ? "You’re caught up for now ✨" : taskView === "today" ? "No tasks for this day. Use + to add one." : taskView === "later" ? "Add a task for tomorrow, or choose Someday for no date." : "Nothing here yet. A small start is enough."}</p>
                  {doneToggle && <div className="pl-task-list-more">{doneToggle}</div>}
                </>;
                const grouped = taskView === "today" && !query ? groupByTimeOfDay(displayRows) : [{ id: "all", label: "", rows: displayRows }];
                const showGroupLabels = grouped.length > 1 || (grouped[0] && grouped[0].id !== "anytime" && grouped[0].id !== "all");
                return <>
                  {grouped.map(group => <React.Fragment key={group.id}>
                  {showGroupLabels && <h4 className="pl3-time-group">{TIME_GROUP_ICONS[group.id] && <span className="pl3-time-icon" aria-hidden="true">{TIME_GROUP_ICONS[group.id]}</span>}{group.label}</h4>}
                  {group.rows.map(row => <div className="pl-design-task" key={row.key} data-habit-kind={habitTypeForRow(row)}>
                    <button type="button" className="pl-task-toggle" aria-label={row.later ? `Edit ${row.label || "Untitled task"}` : `${viewDone[row.key] ? "Undo" : "Complete"} ${row.label || "Untitled task"}`} aria-pressed={row.later ? undefined : !!viewDone[row.key]} onClick={() => { if (row.later) { startEditingTask(row.sourceTask); return; } if (!viewDone[row.key]) cheer(); unifiedToggle(row.key); }}>
                      {planDay && <span className="pl-plan-icon" data-plan-time={planTime(row.sourceTask)} aria-hidden="true"><DesignIcon name={PLAN_TIME_ICONS[planTime(row.sourceTask)]} /></span>}<span className={`pl-task-box ${!row.later && viewDone[row.key] ? "is-done" : ""}`} aria-hidden="true">{!row.later && viewDone[row.key] ? "✓" : ""}</span>
                      <span><HabitTypeIcon task={row.sourceTask || row} habitType={habitTypeForRow(row)}/><strong>{row.label || "Untitled task"}</strong><HabitGoalCaption taskKey={row.key} fallbackGoal={row.goal} compact={taskView==="habits"}/>{taskView!=="habits"&&taskCaption(row) && <small>{taskCaption(row)}</small>}</span>
                    </button>
                    {row.sourceTask && (
                      <div className="pl-task-row-actions">
                        {!row.later && <button type="button" className="pl-task-edit-direct" aria-label={`Edit ${row.label || "Untitled task"}`} title="Edit" onClick={() => startEditingTask(row.sourceTask)}><span aria-hidden="true">✎</span></button>}
                        <details className="pl-plan-relative">
                        <summary className="pl-task-edit" aria-label={`More options for ${row.label || "Untitled task"}`}>⋯</summary>
                        <div className="pl-plan-menu">
                          <button type="button" onClick={() => setPendingTaskDelete({ key: row.sourceTask.task_key, label: row.sourceTask.task, section: row.sourceTask.section })} className="pl-plan-menu-delete">🗑️ Delete</button>
                        </div>
                        </details>
                      </div>
                    )}
                  </div>)}
                  </React.Fragment>)}
                  {/* "See the rest" and "Show done" sit together as one quiet line under the list. */}
                  {((todayDefault && todayPool.length > 5) || doneToggle) && <div className="pl-task-list-more">
                    {todayDefault && todayPool.length > 5 && (
                      <button type="button" className="pl-task-list-link" onClick={() => setShowAllToday(value => !value)}>
                        {showAllToday ? "Show just 5" : `See the rest (${hiddenCount})`}
                      </button>
                    )}
                    {doneToggle}
                  </div>}
                </>;
              })()}
            </section>
            {taskView==="habits"&&<HabitStudio compact toolsOnly onEditHabit={startEditingTask}/> }
            {taskView==="later"&&missedOwner&&<MissedOneTimeTasks key={missedOwner} client={missedClient} owner={missedOwner} tasks={trackerTasks} today={period?.date} editTask={startEditingTask}/>}
            {!inline && <div className="pl-edit-shortcuts pl-edit-shortcuts-tasks" role="group" aria-label="Manage tasks and schedule">
              <button type="button" onClick={onOpenSchedule}>📅 Edit schedule</button>
              <button type="button" ref={templatesButton} onClick={showTemplates}>Templates</button>
            </div>}
            <details className="pl-design-card pl-plan-more pl-task-management"><summary>Manage saved tasks & archives</summary>
          <div className="pl-plan-box pl-plan-box-saved">
            <div style={{ fontSize: 13, fontWeight: 900, color: "var(--pl-theme-ink,#318C79)" }}>MANAGE MY {(newTaskDay === "daily" ? "EVERY DAY" : DAYS.find((day) => day.id === newTaskDay)?.label || newTaskDay.toUpperCase())} TASKS</div>
            <input value={taskSearchQuery} onChange={(event) => setTaskSearchQuery(event.target.value)} placeholder="🔎 Search all your tasks by name…" aria-label="Search tasks" style={{ width: "100%", boxSizing: "border-box", marginTop: 8, padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)" }} />
            <label style={{display:"grid",gap:4,marginTop:8}}>Saved list
              <select aria-label="Saved list" value={newTaskDay} onChange={event=>{const day=event.target.value;setNewTaskDay(day);setNewTaskSection(taskSectionsForDay(day)[0]||"My tasks");setNewTaskCustomSection("");}}>
                {[{id:"daily",label:"Every day"},...DAYS].map(day=><option key={day.id} value={day.id}>{day.label}</option>)}
              </select>
            </label>
            {(() => {
              const query = taskSearchQuery.trim().toLowerCase();
              const isSearching = query.length > 0;
              const visibleTasks = isSearching
                ? trackerTasks.filter((task) => !task.archived_at && task.task.toLowerCase().includes(query))
                : trackerTasks.filter((task) => !task.archived_at && task.day_id === newTaskDay);
              if (visibleTasks.length === 0) {
                return <div style={{ marginTop: 10, padding: 10, borderRadius: 10, background: "var(--pl-theme-surface-2,#F4FAF8)", color: "var(--pl-theme-muted,#6B7F78)", fontSize: 12 }}>{isSearching ? "No tasks match that search." : "No tasks are saved for this list yet. Add a task or choose another day."}</div>;
              }
              const groupedTasks = [...visibleTasks]
                .sort((a, b) => (a.section || "").localeCompare(b.section || "") || Number(a.sort_order) - Number(b.sort_order))
                .reduce((groups, task) => {
                  const section = task.section || "My tasks";
                  if (!groups.has(section)) groups.set(section, []);
                  groups.get(section).push(task);
                  return groups;
                }, new Map());
              return (
                <div data-plushlife-task-drag-scope style={{ display: "grid", gap: 10, marginTop: 11 }}>
                  {!isSearching && <div style={{ padding: "8px 10px", borderRadius: 10, background: "var(--pl-theme-surface-2,#F8F2FB)", border: "1px solid var(--pl-theme-line,#E9DDF6)", color: "var(--pl-theme-ink,#76558A)", fontSize: 11.5, lineHeight: 1.45, userSelect: "none", WebkitUserSelect: "none" }}>↕️ <strong>Drag the ⋮⋮ handle</strong> to move a task{moveTrackerTask ? ", or tap ⋯ to move it up, down or to another group" : ""}. Changes save automatically.</div>}
                  {[...groupedTasks.entries()].map(([section, sectionTasks]) => (
                    <section
                      key={section}
                      data-plushlife-task-drop-section={section}
                      style={{ padding: 9, borderRadius: 14, background: "var(--pl-theme-surface,#FAF7FC)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, margin: "0 2px 7px" }}>
                        <div style={{ fontSize: 11, fontWeight: 900, color: "var(--pl-theme-ink,#76558A)", letterSpacing: ".06em", overflowWrap: "anywhere", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>{section.toUpperCase()}</div>
                        <div style={{ fontSize: 10, color: "var(--pl-theme-muted,#9A86A7)" }}>{sectionTasks.length} {sectionTasks.length === 1 ? "task" : "tasks"}</div>
                      </div>
                      <div data-plushlife-task-row-container style={{ display: "grid", gap: 7 }}>
                        {sectionTasks.map((task, taskIndex) => (
                          <div
                            key={task.task_key}
                            data-plushlife-task-drop-key={task.task_key}
                            data-plushlife-task-drop-label={task.task}
                            data-plushlife-task-drop-section={section}
                            style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "9px 10px", borderRadius: 11, background: "#FFFFFFD9", border: isTaskPausedOnDate(task, period.date) ? "1px solid #E9C96E" : "1px solid #DDEBE7", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", transition: "transform .12s ease, box-shadow .12s ease" }}
                          >
                            {!isSearching && <button
                              type="button"
                              draggable={false}
                              aria-label={`Reorder ${task.task}`}
                              title={moveTrackerTask ? "Drag to move, or use the arrow keys" : "Drag to move"}
                              onClick={(event) => { event.preventDefault(); event.stopPropagation(); }}
                              onKeyDown={(event) => {
                                if (!moveTrackerTask || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
                                event.preventDefault();
                                event.stopPropagation();
                                const direction = event.key === "ArrowUp" ? -1 : 1;
                                const nextIndex = taskIndex + direction;
                                if (nextIndex < 0 || nextIndex >= sectionTasks.length) return;
                                moveTrackerTask(task.task_key, direction);
                              }}
                              onPointerDown={(event) => startPointerTaskDrag(event, task.task_key, task.task)}
                              onPointerMove={movePointerTaskDrag}
                              onPointerUp={endPointerTaskDrag}
                              onPointerCancel={cancelPointerTaskDrag}
                              onContextMenu={(event) => event.preventDefault()}
                              onSelect={(event) => event.preventDefault()}
                              style={{ flex: "0 0 auto", width: 30, height: 34, minHeight: 34, padding: 0, borderRadius: 8, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface,#FBF7FD)", color: "var(--pl-theme-ink,#76558A)", fontWeight: 900, fontSize: 15, lineHeight: 1, cursor: "grab", touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
                            >⋮⋮</button>}
                            <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                              <div style={{ fontSize: 12.5, fontWeight: 900, color: "var(--pl-theme-ink,#5B4B6B)", overflowWrap: "anywhere" }}><HabitTypeIcon task={task} />{task.task}{isTaskPausedOnDate(task, period.date) && <span style={{ marginLeft: 6, padding: "2px 7px", borderRadius: 999, background: "var(--pl-theme-surface-2,#FFFBF2)", color: "var(--pl-theme-ink,#A56D14)", fontSize: 10, fontWeight: 900 }}>{pausedLabel(task)}</span>}</div>
                              <div style={{ marginTop: 2, fontSize: 10.5, color: "var(--pl-theme-muted,#8C6B9E)" }}>{scheduleLabelForTask(task)} · {task.section || "My tasks"}</div>
                            </div>
                            {/* One quiet ⋯ per saved task; Edit, move, pause, archive and delete wait inside it. */}
                            <details className="pl-manage-task-menu pl-plan-relative">
                              <summary className="pl-task-edit" aria-label={`Options for ${task.task}`}>⋯</summary>
                              <div className="pl-manage-task-menu-list pl-plan-menu pl-plan-menu-wide">
                                <button type="button" onClick={() => startEditingTask(task)} aria-label={`Edit ${task.task}`}>✏️ Edit</button>
                                {!isSearching && moveTrackerTask && [[-1, "↑", "Move up"], [1, "↓", "Move down"]].map(([direction, arrow, verb]) => {
                                  const blocked = taskIndex + direction < 0 || taskIndex + direction >= sectionTasks.length;
                                  return <button key={direction} type="button" disabled={blocked} aria-label={`${verb} ${task.task}`} onClick={() => moveTrackerTask(task.task_key, direction)} style={{ opacity: blocked ? 0.45 : 1 }}>{arrow} {verb}</button>;
                                })}
                                {!isSearching && taskSectionsForDay(task.day_id).length > 1 && <select
                                  defaultValue=""
                                  aria-label={`Move ${task.task} to another group`}
                                  onChange={(event) => {
                                    const targetSection = event.target.value;
                                    event.target.value = "";
                                    if (targetSection) moveTaskToSection(task.task_key, targetSection);
                                  }}
                                  style={{ width: "100%", minHeight: 44, padding: "6px 8px", borderRadius: 9, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface,#FFF)", color: "var(--pl-theme-ink,#76558A)", fontWeight: 800, fontSize: 13 }}
                                >
                                  <option value="">Move to group…</option>
                                  {taskSectionsForDay(task.day_id).filter((name) => name !== task.section).map((name) => <option key={name} value={name}>{name}</option>)}
                                </select>}
                                {isTaskPausedOnDate(task, period.date) ? (
                                  <button type="button" onClick={() => resumeTrackerTask(task.task_key)} aria-label={`Resume ${task.task}`}>▶️ Resume</button>
                                ) : (
                                  <button type="button" onClick={() => pauseTrackerTask(task.task_key)} aria-label={`Pause ${task.task}`}>⏸ Pause</button>
                                )}
                                <button type="button" onClick={() => archiveTrackerTask(task.task_key)} aria-label={`Archive ${task.task}`}>📦 Archive</button>
                                <button type="button" className="is-danger" onClick={() => setPendingTaskDelete({ key: task.task_key, label: task.task, section: task.section })} aria-label={`Delete ${task.task}`}>🗑️ Delete</button>
                              </div>
                            </details>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              );
            })()}
            {trackerTasks.some((task) => task.archived_at) && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                <button type="button" onClick={() => setShowArchivedTasks((shown) => !shown)} aria-expanded={showArchivedTasks} style={{ padding: "6px 9px", borderRadius: 9, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "white", color: "var(--pl-theme-ink,#76558A)", fontWeight: 900, fontSize: 11.5, cursor: "pointer" }}>📦 {showArchivedTasks ? "Hide" : "Show"} archived tasks ({trackerTasks.filter((task) => task.archived_at).length})</button>
                {showArchivedTasks && <div style={{ display: "grid", gap: 7, marginTop: 8 }}>
                  {trackerTasks.filter((task) => task.archived_at).sort((a, b) => String(b.archived_at).localeCompare(String(a.archived_at))).map((task) => (
                    <div key={task.task_key} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 10, background: "var(--pl-theme-surface,#FAF7FC)", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                      <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 12, fontWeight: 900, color: "var(--pl-theme-ink,#6B5A7D)" }}>{task.task}</div><div style={{ marginTop: 2, fontSize: 10.5, color: "var(--pl-theme-muted,#9A86A7)" }}>History preserved · no longer scheduled</div></div>
                      <button type="button" onClick={() => restoreArchivedTask(task.task_key)} aria-label={`Restore ${task.task}`} style={{ padding: "6px 9px", borderRadius: 8, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "var(--pl-theme-surface-2,#F4FBF8)", color: "var(--pl-theme-ink,#318C79)", fontWeight: 900, cursor: "pointer" }}>Restore</button>
                    </div>
                  ))}
                </div>}
              </div>
            )}
          </div>
            </details>
            </>}
            {templatesOpen && <section className="pl-design-card pl-plan-templates" aria-labelledby="pl-plan-templates-heading">
              <button type="button" className="pl-template-link" onClick={hideTemplates}>‹ Back to Plan</button>
              <h2 id="pl-plan-templates-heading" ref={templatesHeading} tabIndex={-1}>Templates</h2>
              <p>Start with a list or build your own routine.</p>
          <div className="pl-plan-box">
            <div style={{ fontSize: 13, fontWeight: 900, color: "var(--pl-theme-ink,#318C79)" }}>Starter packs</div>
            <div style={{ marginTop: 5, fontSize: 11.5, lineHeight: 1.45, color: "var(--pl-theme-muted,#6B7F78)" }}>Add missing daily tasks. Nothing in your current list changes.</div>
            {(() => {
              const selectedPack = TEMPLATE_PACKS.find((pack) => pack.id === starterPackId) || TEMPLATE_PACKS[0];
              const existingTaskNames = new Set(trackerTasks.filter((item) => item.day_id === "daily" && !item.archived_at).map((item) => item.task.trim().toLocaleLowerCase()));
              const missingTasks = selectedPack.tasks.filter((item) => !existingTaskNames.has(item.task.trim().toLocaleLowerCase()));
              return <>
                <label style={{ display: "block", marginTop: 11, fontSize: 11, fontWeight: 900, color: "var(--pl-theme-ink,#3E746A)" }}>
                  Choose a starter pack
                  <select aria-label="Choose a starter pack" value={starterPackId} onChange={(event) => { setStarterPackId(event.target.value); setStarterPackMessage(""); }} style={{ width: "100%", marginTop: 5, padding: "10px 11px", borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)", background: "white", color: "var(--pl-theme-ink,#285F55)", fontWeight: 800, fontSize: 12.5 }}>
                    {TEMPLATE_PACKS.map((pack) => <option key={pack.id} value={pack.id}>{pack.emoji} {pack.label}</option>)}
                  </select>
                </label>
                <div style={{ marginTop: 10, padding: "10px 11px", borderRadius: 11, background: "white", border: "1px solid var(--pl-theme-line,#E9DDF6)" }}>
                  <div style={{ fontSize: 11, fontWeight: 900, color: "var(--pl-theme-ink,#318C79)" }}>{missingTasks.length ? `This will add ${missingTasks.length} missing ${missingTasks.length === 1 ? "task" : "tasks"}` : "You already have every task in this pack"}</div>
                  {missingTasks.length > 0 && <div style={{ marginTop: 6, display: "grid", gap: 4, fontSize: 11.5, lineHeight: 1.35, color: "var(--pl-theme-ink,#5E766F)" }}>{missingTasks.map((item) => <div key={item.task}>○ {item.task}</div>)}</div>}
                </div>
                <button type="button" disabled={missingTasks.length === 0} onClick={addStarterPack} style={{ marginTop: 9, padding: "8px 12px", borderRadius: 10, border: 0, background: missingTasks.length ? "#318C79" : "#AFC8C1", color: "white", fontWeight: 900, cursor: missingTasks.length ? "pointer" : "not-allowed" }}>Add {selectedPack.label}</button>
              </>;
            })()}
            {starterPackMessage && <div role={starterPackMessage.includes("Couldn't") ? "alert" : "status"} aria-live="polite" style={{ marginTop: 8, fontSize: 11.5, lineHeight: 1.45, color: starterPackMessage.includes("Couldn't") ? "#B24D65" : "#318C79", fontWeight: 700 }}>{starterPackMessage}</div>}
          </div>

          <RoutineStarter onChoose={template => {
            setNewTaskDay("daily");
            setImportText(template.tasks.join("\n"));
            setImportOpen(true);
            window.requestAnimationFrame(() => {const target=document.getElementById("pl-routine-import");target?.scrollIntoView?.({block:"start"});});
          }} />
              {plusTemplates}
              <ToyboxRoutine builder goToday={onStartRoutine}/>
          {importOpen && <div className="pl-plan-box pl-plan-box-time">
            <div style={{ fontSize: 13, fontWeight: 900, color: "var(--pl-theme-ink,#76558A)" }}>Choose an import list</div>
            <div style={{ marginTop: 5, fontSize: 11.5, lineHeight: 1.45, color: "var(--pl-theme-muted,#7B6888)" }}>Pick where the imported tasks belong.</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 7, marginTop: 10 }}>
              {[{ id: "daily", label: "Every day" }, ...DAYS].map((item) => {
                const selected = newTaskDay === item.id;
                return (
                  <button key={item.id} type="button" aria-pressed={selected} onClick={() => {
                    const nextSections = taskSectionsForDay(item.id);
                    setNewTaskDay(item.id);
                    setNewTaskSection(nextSections[0] || "My tasks");
                    setNewTaskCustomSection("");
                  }} style={{ minWidth: 0, padding: "8px 5px", borderRadius: 11, border: selected ? "2px solid #A65DC1" : "1px solid #DCC9E8", background: selected ? "#F2DEFA" : "#FFFFFFCC", color: selected ? "#7E3D99" : "#6B5A7D", fontWeight: 900, fontSize: item.id === "daily" ? 10.5 : 11.5, cursor: "pointer" }}>
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>}

          <div id="pl-routine-import" className="pl-plan-box">
            <button type="button" onClick={() => setImportOpen((open) => !open)} aria-expanded={importOpen} style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "none", border: 0, padding: 0, cursor: "pointer" }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: "var(--pl-theme-muted,#9A57AC)" }}>📥 Import a list of tasks</span>
              <span style={{ color: "var(--pl-theme-muted,#9A57AC)", fontSize: 12, transform: importOpen ? "rotate(180deg)" : "none", transition: "transform .2s" }}>▾</span>
            </button>
            {importOpen && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11.5, color: "var(--pl-theme-muted,#7B6888)", lineHeight: 1.45 }}>Paste one task per line — switching from another app? Just paste your list here. They'll all go into "{newTaskDay === "daily" ? "Every day" : DAYS.find((d) => d.id === newTaskDay)?.label}" under {newTaskSection || "your first section"}.</div>
                <textarea value={importText} onChange={(event) => setImportText(event.target.value)} placeholder={"Drink water\nTake medication\nStretch for 5 minutes"} style={{ width: "100%", boxSizing: "border-box", minHeight: 90, marginTop: 8, padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line,#E9DDF6)", resize: "vertical" }} />
                <button type="button" onClick={importTasksFromText} style={{ marginTop: 8, padding: "8px 12px", borderRadius: 10, border: 0, background: "var(--pl-theme-accent)", color: "var(--pl-theme-on-accent,#fff)", fontWeight: 900, cursor: "pointer" }}>Import tasks</button>
                {importMessage && <div style={{ marginTop: 8, fontSize: 12, color: "var(--pl-theme-muted,#8C6B9E)" }}>{importMessage}</div>}
              </div>
            )}
          </div>
            </section>}
          </div>
          </ToolPanel>
  );
}
