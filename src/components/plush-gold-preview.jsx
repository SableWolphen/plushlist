import { PLUSH_GOLD_FEATURES, plusBuyingOpen } from '../plush-gold.js';
import { ThemeScene } from './theme-world.jsx';
// Loaded only when buying is switched on, so the Settings chunk stays small.
const PlusPurchasePanel=React.lazy(()=>import('./plus-purchase-panel.jsx').then(module=>({default:module.PlusPurchasePanel})));

const tools=[
  {id:'insights',icon:'🌷',title:'Your weekly recap',text:'What went well, what had less room, and one small thing to try.',steps:['Find it in Progress → Deep Dive → My Story','Optional mood and energy comparisons']},
  {id:'themes',icon:'🎨',title:'Extra themes',text:'Ocean, Autumn, Snow Day, Galaxy and Lemonade.',steps:['Preview any first','Switch back anytime']},
  {id:'guardian',icon:'💛',title:'Guardian extras',text:'A future idea. Guardian support and privacy controls stay free.',steps:['You choose what they see']},
];

export function PlushGoldPreview({ user = null, supabaseClient = null } = {}){
  const [preview,setPreview]=React.useState('');
  const tool=tools.find(item=>item.id===preview);
  return <section className="pl-plus-page pl-plus-simple" aria-label="PlushLife Plus plan">
    <header className="pl-plus-hero">
      <div className="pl-plus-hero-copy">
        <h2>PlushLife <em>Plus</em></h2>
        <p>A personal weekly recap and a closer look at your routines.</p>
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
          <h3>Explore Plus</h3><p className="pl-studio-muted">Optional extras. Your daily routine works without a subscription.</p>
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
            <p role="status">You can explore Plus without subscribing. No payment needed.</p>
          </div>
        )}
        <details className="pl-plus-free"><summary>What stays free?</summary><p>Today, Plan, Tiny versions, basic Care, urgent help, human Guardian support, and your saved Progress history. You keep the items you already own and can export your data without Plus.</p>
          {!plusBuyingOpen(user)&&<p><strong>Ideas for later:</strong> More room and wardrobe collections, specialty Care and Sleep collections.</p>}
        </details>
      </>
    )}
  </section>;
}

export {PLUSH_GOLD_FEATURES};
