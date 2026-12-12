export function RewardMoment({ outfit, onWear, onDismiss }) {
  const ref = React.useRef(null);
  // The note sits under the checklist, often below the fold. Only one pop-up
  // shows at a time, so a reward nobody can see would hold up the rest; bring
  // it into view when it arrives.
  React.useEffect(() => {
    if (!outfit || !ref.current || typeof ref.current.scrollIntoView !== "function") return;
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => { try { ref.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }); } catch (_error) {} }, 120);
    return () => window.clearTimeout(timer);
  }, [outfit?.id]);
  if (!outfit) return null;
  return <section ref={ref} className="pl-reward-moment" style={{paddingInline:20}} aria-label="New plush reward">
    <div role="status" aria-live="polite"><strong><span aria-hidden="true">{outfit.badge}</span> You earned {outfit.name}!</strong><p>{outfit.id === 'bow' ? 'Your first completed step. A little counts.' : outfit.hint}</p></div>
    <div className="pl-reward-actions"><button type="button" onClick={()=>onWear(outfit)}>Wear it</button><button type="button" onClick={onDismiss}>Later</button></div>
  </section>;
}
