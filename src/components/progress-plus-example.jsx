// Every visual and sentence is fictional. No private input or payment action.
const blocks=[["M",4],["T",7],["W",3],["T",5],["F",6],["S",2],["S",4]];
export function ProgressPlusExample({accessGranted=false,onHistory,onSeasonalSet}) {
  const [pane,setPane]=React.useState("sample");
  const [open,show]=React.useState(false);
  const id=React.useId();
  if(accessGranted)return null;
  const close=()=>{setPane("sample");show(false);};
  return <section className={"pl-notebook-plus pl-felt-dive-card"+(pane==="plans"?" pl-notebook-plans":"")} aria-labelledby={id+"-title"}>
    {pane==="plans"?<div>
      <small>OPTIONAL · NO SUBSCRIPTION STARTS HERE</small>
      <h3 id={id+"-title"}>Compare Free &amp; Plus</h3>
      <div className="pl-member-pair">
        <article><strong>Free</strong><p>Calendar, care map, check-ins, journals, scrapbook, habit goals, and weekly reflection.</p></article>
        <article><strong>Plus</strong><p>Deep Dive: Habits & trends, My story, and Care areas. Compare weeks and months and look for patterns.</p></article>
      </div>
      <p>Annual and monthly prices and renewal terms come from the store if plans are available. No prices or checkout in this preview.</p>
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
      <div className="pl-felt-dive-expanded" id={id+"-body"} hidden={!open}>
          <h4>Notice your rhythm</h4>
          <p>A sample reader logged four of five mornings and one of four evenings. Trying breakfast as a cue might feel easier. This is fictional, not evidence about your records.</p>
          <p>Habit Deep Dive lets you choose a saved habit and look at equal date ranges. Your own history still opens below, without a membership.</p>
          <p>Your journal, checkmarks and basic history don’t require Plus. Neither do your care map or scrapbook.</p>
          <ul className="pl-dive-example-tools" aria-label="What’s inside Plus Deep Dive">
            <li><strong>Habits &amp; trends</strong> · Compare weeks and months.</li>
            <li><strong>My story</strong> · A weekly recap, one small suggestion, and optional mood insights.</li>
            <li><strong>Care areas</strong> · Look closer at your care patterns.</li>
          </ul>
          <button type="button" onClick={()=>setPane("plans")}>See Plus</button>
          {onHistory&&<button type="button" onClick={onHistory}>See my free history</button>}
      </div>
    </>}
  </section>;
}
