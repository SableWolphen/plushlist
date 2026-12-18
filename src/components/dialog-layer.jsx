// Focus the dialog itself, not the first text input: opening a welcome
// screen should not pop up the keyboard and hide the primary action.
export function DialogLayer({ children, ...props }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const layer = ref.current;
    if (!layer) return;
    const previous = document.activeElement;
    layer.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected) previous.focus?.({ preventScroll: true });
    };
  }, []);
  const keepFocus = event => {
    if (event.key !== "Tab" || event.defaultPrevented) return;
    const layer = event.currentTarget;
    const available = [...layer.querySelectorAll("input, select, button, summary, a[href], [tabindex]")]
      .filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);
    const first = available[0] || layer;
    const last = available[available.length-1] || layer;
    const atEdge = document.activeElement === (event.shiftKey ? first : last);
    if (atEdge || document.activeElement === layer) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
  return <div {...props} ref={ref} tabIndex={-1} role="dialog" aria-modal="true" onKeyDown={keepFocus}>
    {children}
  </div>;
}
