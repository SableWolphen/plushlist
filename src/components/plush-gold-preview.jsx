import { PLUSH_GOLD_BILLING_ENABLED, PLUSH_GOLD_FEATURES, plusBuyingOpen } from '../plush-gold.js';
import { ThemeScene } from './theme-world.jsx';
// Loaded only when buying is switched on, so the Settings chunk stays small.
const PlusPurchasePanel=React.lazy(()=>import('./plus-purchase-panel.jsx').then(module=>({default:module.PlusPurchasePanel})));

const tools=[
  {id:'themes',icon:'🎨',title:'Extra themes',text:'Five extra worlds for your plush: Ocean, Autumn, Snow Day, Galaxy and Lemonade.',steps:['Preview any of them first','Your whole app follows the world you pick','Switch back anytime']},
  {id:'insights',icon:'🌷',title:'Deeper Progress insights',text:'See what helps you most, over a longer stretch of time.',steps:['Your mood next to your steps','Your best time of day','A longer history of your progress']},
  {id:'guardian',icon:'💛',title:'Guardian extras',text:'Little extras for you and the person in your corner. More arrive as Plus grows.',steps:['Guardian help itself always stays free','Extras build on what you already share','You stay in control of what they see']},
];

export function PlushGoldPreview({ user = null, supabaseClient = null } = {}){
  const [preview,setPreview]=React.useState('');
  const tool=tools.find(item=>item.id===preview);
  return <section className="pl-plus-page pl-plus-simple" aria-label="PlushLife Plus plan">
    <header className="pl-plus-hero">
      <div className="pl-plus-hero-copy">
        <h2>PlushLife <em>Plus</em></h2>
        <p>Extra themes, deeper insights and Guardian extras.</p>
        <span className="pl-plus-preview-badge">{plusBuyingOpen(user) ? "Plans & benefits" : "Free preview · no subscription"}</span>
      </div>
      <ThemeScene focus decorative/>
    </header>

    {tool ? (
      <section className="pl-plus-benefits" aria-label={tool.title + " preview"} style={{marginTop:12}}>
        <button type="button" className="pl-plus-back" onClick={()=>setPreview('')}>← Back to Plus</button>
        <div style={{marginTop:10,padding:14,borderRadius:16,background:'var(--pl-theme-surface-2,#F4FBF8)',border:'1px solid var(--pl-theme-line,#E9DDF6)'}}>
          <div style={{fontSize:26}} aria-hidden="true">{tool.icon}</div>
          <h3 style={{margin:'6px 0 4px'}}>{tool.title}</h3>
          <p className="pl-studio-muted" style={{margin:0}}>{tool.text}</p>
          <div style={{display:'grid',gap:7,marginTop:12}}>
            {tool.steps.map((step,index)=><div key={step} style={{display:'flex',gap:8,alignItems:'center',padding:'8px 10px',borderRadius:11,background:'var(--pl-theme-surface,#FFF)',border:'1px solid var(--pl-theme-line,#E9DDF6)',fontSize:15,fontWeight:800,color:'var(--pl-theme-ink,#5B4B6B)'}}><span aria-hidden="true" style={{width:22,height:22,display:'grid',placeItems:'center',borderRadius:999,background:'var(--pl-theme-surface-2,#EEF9F6)',fontSize:11}}>{index+1}</span><span>{step}</span></div>)}
          </div>
        </div>
      </section>
    ) : (
      <>
        <section className="pl-plus-benefits" aria-label="What you get">
          <h3>What Plus adds</h3><p className="pl-studio-muted">Explore each feature before deciding what fits your day.</p>
          <div className="pl-plus-tool-list">
            {tools.map(item=><button type="button" className="pl-plus-tool-row" key={item.id} onClick={()=>setPreview(item.id)} aria-label={"Try " + item.title.toLowerCase()}><span className="pl-plus-tool-icon" aria-hidden="true">{item.icon}</span><span><strong>{item.title}</strong><small>{item.text}</small></span><span aria-hidden="true">›</span></button>)}
          </div>
        </section>
        {plusBuyingOpen(user) ? (
          <React.Suspense fallback={<div className="pl-plus-availability"><p role="status">Loading plans…</p></div>}>
            <PlusPurchasePanel user={user} supabaseClient={supabaseClient} />
          </React.Suspense>
        ) : (
          <div className="pl-plus-availability">
            <button type="button" className="pl-plus-purchase" disabled>Purchases aren’t open yet</button>
            <p role="status">Everything remains unlocked. No payment needed.</p>
          </div>
        )}
        <details className="pl-plus-free"><summary>What stays free?</summary><p>Everything you need every day: tasks and habits, Next up and smarter suggestions, calendar and planning, reminders, care tools, Guardian support and Do It Together, comeback help after a slip, privacy, backups, the regular themes, and plush rewards.</p></details>
      </>
    )}
  </section>;
}

export {PLUSH_GOLD_FEATURES};
