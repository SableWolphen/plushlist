// The Android queue retains the head until this exact operation is acknowledged.
// A receipt is written before dispatch, separately from the task-specific CAS
// outbox. Killing the app between those two writes makes the outcome ambiguous:
// never reinterpret the tap as a later action or replay over a subsequent Undo.
const TAP_ID = /^[0-9a-f-]{36}-[0-2]$/i;
const RECEIPT = "plushlife:widget-receipt:v1";

export function widgetActionScope(action, state) {
  if (!state || !state.owner) return "wait";
  if (!TAP_ID.test(action.id) || action.owner !== state.owner || action.day !== state.today() ||
      typeof action.taskKey !== "string" || !action.taskKey ||
      typeof action.previous !== "boolean" || action.completed !== !action.previous) return "reject";
  if (!state.ready) return "wait";
  return "accept";
}

export async function drainWidgetActions(bridge, getState, storage) {
  if (!bridge?.peekWidgetAction || !bridge?.acknowledgeWidgetAction) return;
  for (let i = 0; i < 24; i++) {
    const { action } = await bridge.peekWidgetAction() || {};
    if (!action?.id) return;
    const state = getState();
    const scope = widgetActionScope(action, state);
    if (scope === "wait") return;
    let saved = false;
    const receiptKey = `${RECEIPT}:${action.id}`;
    if (scope === "accept") {
      try {
        const receipt = storage.getItem(receiptKey);
        if (receipt === "saved") saved = true;
        else if (receipt === null && state.hasTask(action)) {
          if (state.isDone(action.taskKey) === action.completed) saved = true;
          else {
            storage.setItem(receiptKey, "started");
            saved = await state.commit(action.taskKey, action.day, action.completed) === true;
            if (saved) storage.setItem(receiptKey, "saved");
          }
        }
      } catch (_error) { /* stop uncertain acceptance from turning into another write */ }
    }
    const result = await bridge.acknowledgeWidgetAction({ id: action.id, saved });
    if (!result?.removed) return;
    try { storage.removeItem(receiptKey); } catch (_error) {}
    if (!saved && getState()?.owner === state.owner) {
      getState().notice("A widget check wasn’t confirmed. Check Today before trying again.");
    }
  }
}

export function connectWidgetActions(bridge, getState, win = window, doc = document) {
  let active = true, running = false, again = false;
  const consume = async () => {
    if (running) { again = true; return; }
    if (!active || doc.hidden) return;
    running = true;
    try { await drainWidgetActions(bridge, () => active && getState(), win.localStorage); }
    catch (_error) { /* Keep the native queue for the next foreground opening. */ }
    finally { running = false; if (again) { again = false; void consume(); } }
  };
  doc.addEventListener("plushlife-widget-action", consume);
  doc.addEventListener("visibilitychange", consume);
  win.addEventListener("pageshow", consume);
  void consume();
  return () => {
    active = false;
    doc.removeEventListener("plushlife-widget-action", consume);
    doc.removeEventListener("visibilitychange", consume);
    win.removeEventListener("pageshow", consume);
  };
}
