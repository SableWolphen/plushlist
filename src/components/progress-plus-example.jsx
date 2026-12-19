// Every visual and sentence is fictional. No private input or payment action.
const blocks=[["M",4],["T",7],["W",3],["T",5],["F",6],["S",2],["S",4]];
export function ProgressPlusExample({accessGranted=false,onHistory,onSeasonalSet,onOpenPlans,plansAvailable=false}) {
  const [pane,setPane]=React.useState("sample");
  const [open,show]=React.useState(false);
  const id=React.useId();
  if(accessGranted)return null;
  const close=()=>{setPane("sample");show(false);};
  return <section className={"pl-notebook-plus pl-felt-dive-card"+(pane==="plans"?" pl-notebook-plans":"")} aria-labelledby={id+"-title"}>
    {pane==="plans"?<div>
      <small>NO PURCHASE HERE</small>
      <h3 id={id+"-title"}>Compare Free &amp; Plus</h3>
      <div className="pl-member-pair">
        <article><strong>Free</strong><p>Your calendar, history &amp; journals.</p></article>
        <article><strong>Plus</strong><p>Weekly recaps, habit trends &amp; care insights.</p></article>
      </div>
      <button type="button" onClick={close}>Keep using Free</button>
      <button type="button" onClick={()=>setPane("sample")}>Back to Plus example</button>
      {onSeasonalSet&&<button type="button" onClick={onSeasonalSet}>See the seasonal set</button>}
    </div>:<>
      <div className="pl-felt-dive-intro">
        <h3 id={id+"-title"}>Deep Dive <span className="pl-felt-plus-patch">Plus</span></h3>
        <p>Get a weekly recap and spot habit patterns.</p>
      </div>
      <div className="pl-felt-preview-patch">
        <div className="pl-notebook-plus-decor" aria-hidden="true">
          {blocks.map(([name,height],i)=><div key={i}><i style={{height:height*5}}/></div>)}
        </div>
        <small>Sample data</small>
      </div>
      <button className="pl-felt-dive-action" type="button" aria-expanded={open} aria-controls={id+"-body"} onClick={()=>show(v=>!v)}>{open?"Hide example":"Preview Deep Dive"}</button>
      {onOpenPlans&&<button className="pl-felt-dive-action" style={{gridColumn:"1 / -1"}} type="button" onClick={onOpenPlans}>{plansAvailable?"See Plus plans":"About PlushLife Plus"}</button>}
      <div className="pl-felt-dive-expanded" id={id+"-body"} hidden={!open}>
          <p><strong>Example:</strong> Reading showed up more in the morning.</p>
          <ul className="pl-dive-example-tools" aria-label="What’s inside Plus Deep Dive">
            <li>Habits &amp; trends</li>
            <li>My story</li>
            <li>Care areas</li>
          </ul>
          {!plansAvailable&&<button type="button" onClick={()=>setPane("plans")}>See Plus</button>}
          {onHistory&&<button type="button" onClick={onHistory}>See my free history</button>}
      </div>
    </>}
  </section>;
}
