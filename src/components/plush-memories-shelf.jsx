import { ProgressMemories } from "./keepsakes.jsx";
import { WorldReview } from "./world-review.jsx";
import { JourneyLink } from "./room-context.jsx";
import { DesignIcon } from "./design-icon.jsx";

const GrowthMoments=React.lazy(()=>import("./growth-moments.jsx").then(module=>({default:module.GrowthMoments})));

export function PlushMemoriesShelf({user,littleWinsTotal=0,earnedBadges=[],children}) {
  return <div className="pl-memories-shelf">
    <style>{`
      .pl-memories-shelf{display:grid;gap:8px;color:var(--pl-theme-ink)}
      .pl-memories-shelf>.tr-card,.pl-memories-shelf>.pw-review{padding:12px;border:1px solid var(--pl-theme-line);border-radius:14px;background:var(--pl-theme-surface)}
      .pl-memories-shelf :is(.tr-card,.pw-review)>h2{font-size:1.05rem;margin:0 0 5px;color:var(--pl-theme-ink)}
      .pl-memories-shelf .tr-panel{display:grid;gap:5px}
      .pl-memories-shelf .tr-panel .tr-card{padding:6px 8px;border-radius:9px;background:var(--pl-theme-surface-2);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
      .pl-memories-shelf .tr-panel label{display:flex;align-items:center;gap:6px}
    `}</style>
    {littleWinsTotal>0&&<section className="pl-mockup-wins" aria-label="Little wins"><DesignIcon name="trophy"/><div><strong>{littleWinsTotal} little {littleWinsTotal===1?"win":"wins"}</strong><p>Across your saved history.</p></div></section>}
    {earnedBadges.length>0&&<section className="pl-mockup-achievements" aria-label="My achievements"><h2>My achievements</h2><div>{earnedBadges.map(item=><div key={item.id} className="pl-mockup-achievement"><span aria-hidden="true">{item.badge}</span><b>{item.name}</b></div>)}</div></section>}
    <JourneyLink/><WorldReview inline/>
    {children}
    <ProgressMemories inline/>
    <React.Suspense fallback={<p role="status">Loading milestones…</p>}><GrowthMoments user={user} inline showKeepsake={false}/></React.Suspense>
  </div>;
}
