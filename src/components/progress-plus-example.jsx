// Every visual and sentence is fictional. No private input or payment action.
const blocks=[4,7,3,5,6,2,4];
export function ProgressPlusExample({accessGranted=false,onHistory,onOpenPlans,showTitle=true}) {
  const [open,show]=React.useState(false);
  const id=React.useId();
  if(accessGranted)return null;
  return <section className="pl-notebook-plus pl-felt-dive-card" aria-labelledby={showTitle?id+"-title":undefined} aria-label={showTitle?undefined:"Deep Dive example"}>
    <div className="pl-felt-dive-intro">
      {showTitle&&<h3 id={id+"-title"}>Deep Dive <span className="pl-felt-plus-patch">Plus</span></h3>}
      <p>Get a weekly recap and spot habit patterns.</p>
    </div>
    <div className="pl-felt-preview-patch">
      <div className="pl-notebook-plus-decor" aria-hidden="true">
        {blocks.map((height,i)=><div key={i}><i style={{height:height*5}}/></div>)}
      </div>
      <small>Sample data</small>
    </div>
    <button className="pl-felt-dive-action" type="button" aria-expanded={open} aria-controls={id+"-body"} onClick={()=>show(v=>!v)}>{open?"Hide example":"Preview Deep Dive"}</button>
    {onOpenPlans&&<button className="pl-felt-dive-action" style={{gridColumn:"1 / -1"}} type="button" onClick={onOpenPlans}>Explore Plus</button>}
    <div className="pl-felt-dive-expanded" id={id+"-body"} hidden={!open}>
        <p><strong>Example:</strong> Reading showed up more in the morning.</p>
        <ul className="pl-dive-example-tools" aria-label="What’s inside Plus Deep Dive">
          <li>Habits &amp; trends</li>
          <li>My story</li>
          <li>Care areas</li>
        </ul>
        {onHistory&&<button type="button" onClick={onHistory}>See my activity history</button>}
    </div>
  </section>;
}
