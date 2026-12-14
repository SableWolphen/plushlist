// The timer dialog is opened by dispatching this event (home header button,
// Shape-my-day card, …). Keeping the trigger as an event means the floating
// button never has to overlap page content.
export function startFocusTimer(detail = {}) {
  window.dispatchEvent(new CustomEvent("plushlife:start-focus-timer", {detail}));
}

