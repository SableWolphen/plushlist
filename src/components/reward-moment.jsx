export function RewardMoment({ outfit, onWear, onDismiss }) {
  const ref = React.useRef(null);
  // Show the reward near the greeting. Scroll only if the actions are offscreen.
  React.useEffect(() => {
    if (!outfit || !ref.current || typeof ref.current.scrollIntoView !== "function") return;
    const rect=ref.current.getBoundingClientRect?.();
    if(rect && rect.top>=0 && rect.bottom<=window.innerHeight-88)return;
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => { try { ref.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }); } catch (_error) {} }, 120);
    return () => window.clearTimeout(timer);
  }, [outfit?.id]);
  if (!outfit) return null;
  return <section ref={ref} className="pl-reward-moment" aria-label="New plush reward">
    <div role="status" aria-live="polite" style={{paddingInline:6}}><strong><span aria-hidden="true">{outfit.badge}</span> You earned {outfit.name}!</strong><p>{outfit.id === 'bow' ? 'Your first completed step. A little counts.' : outfit.hint}</p></div>
    <div className="pl-reward-actions"><button type="button" onClick={()=>onWear(outfit)}>Wear it</button><button type="button" onClick={onDismiss}>Later</button></div>
  </section>;
}
