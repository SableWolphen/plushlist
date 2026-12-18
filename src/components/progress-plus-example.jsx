// Every visual and sentence is fictional. No private input or payment action.
const blocks=[["M",4],["T",7],["W",3],["T",5],["F",6],["S",2],["S",4]];
export function ProgressPlusExample({previewIncluded=false,accessGranted=false,onHistory,onSeasonalSet}) {
  const [pane,setPane]=React.useState("sample");
  const [open,show]=React.useState(false);
  const id=React.useId();
  if(accessGranted)return null;
  const close=()=>{setPane("sample");show(false);};
  return <section className={"pl-notebook-plus"+(pane==="plans"?" pl-notebook-plans":"")} aria-labelledby={id+"-title"}>
    {pane==="plans"?<div>
      <small>OPTIONAL · NO SUBSCRIPTION STARTS HERE</small>
      <h3 id={id+"-title"}>Compare Free &amp; Plus</h3>
      <div className="pl-member-pair">
        <article><strong>Free</strong><p>Checkmarks, rest, habits, journal, Care, and your saved history. Your usual Stitch Shop stays.</p></article>
        <article><strong>Plus</strong><p>Habit Deep Dive, longer comparisons, weekly observations, and optional coordinated collections.</p></article>
      </div>
      <p>Annual and monthly prices and renewal terms come from the store if plans are available. No prices or checkout in this preview.</p>
      <button type="button" onClick={close}>Keep using Free</button>
      <button type="button" onClick={()=>setPane("sample")}>Back to Plus example</button>
      {onSeasonalSet&&<button type="button" onClick={onSeasonalSet}>See the seasonal set</button>}
    </div>:<>
      <div className="pl-notebook-plus-decor" aria-hidden="true">
        {blocks.map(([name,height],i)=><div key={i}><i style={{height:height*5}}/><span>{name}</span></div>)}
      </div>
      <div>
        <small>PLUS EXAMPLE · MADE-UP DATA</small>
        <h3 id={id+"-title"}>Deeper patterns</h3>
        <p>{previewIncluded?"Your existing Progress tools are included in the free preview.":"Optional insights can give you a longer view."}</p>
        <button type="button" aria-expanded={open} aria-controls={id+"-body"} onClick={()=>show(v=>!v)}>{open?"Hide example":"See a Plus example"}</button>
        <div id={id+"-body"} hidden={!open}>
          <h4>Notice your rhythm</h4>
          <p>A sample reader logged four of five mornings and one of four evenings. Trying breakfast as a cue might feel easier. This is fictional, not evidence about your records.</p>
          <p>Habit Deep Dive lets you choose a saved habit and look at equal date ranges. Your own history still opens below, without a membership.</p>
          <p>Your journal, checkmarks and basic history don’t require Plus.</p>
          <button type="button" onClick={()=>setPane("plans")}>See Plus</button>
          {onHistory&&<button type="button" onClick={onHistory}>See my free history</button>}
        </div>
      </div>
    </>}
  </section>;
}
