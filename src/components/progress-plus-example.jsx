// Fixed fictional entries only. The preview never loads personal data.
const sampleDays=[
  ["Monday",2,"Reading, a short walk"],["Tuesday",1,"Reading"],["Wednesday",0,"No check-offs"],
  ["Thursday",2,"Reading, stretching"],["Friday",1,"A short walk"],["Saturday",0,"Rest day"],["Sunday",1,"Reading"],
];

export function ProgressPlusExample({accessGranted=false,onHistory,onOpenPlans,showTitle=true}) {
  const [open,show]=React.useState(false);
  const [day,pick]=React.useState(0);
  const id=React.useId();
  if(accessGranted)return null;
  return <section className="pl-notebook-plus pl-felt-dive-card" aria-labelledby={showTitle?id+"-title":undefined} aria-label={showTitle?undefined:"Deep Dive example"}>
    <div className="pl-felt-dive-intro">
      {showTitle&&<h3 id={id+"-title"}>Deep Dive <span className="pl-felt-plus-patch">Plus</span></h3>}
      <p>See a weekly recap, mood patterns, and month comparisons.</p>
    </div>
    <div className="pl-felt-preview-patch">
      <div className="pl-notebook-plus-decor" aria-hidden="true">
        {sampleDays.map(([name,checked])=><div key={name}><i style={{height:8+checked*13}}/></div>)}
      </div>
      <small>Sample data</small>
    </div>
    <button className="pl-felt-dive-action" type="button" aria-expanded={open} aria-controls={id+"-body"} onClick={()=>show(v=>!v)}>{open?"Hide sample week":"Try a sample week"}</button>
    {onOpenPlans&&<button className="pl-felt-dive-action" style={{gridColumn:"1 / -1"}} type="button" onClick={onOpenPlans}>Explore Plus</button>}
    <div className="pl-felt-dive-expanded" id={id+"-body"} hidden={!open}>
      <p><strong>Example:</strong> Reading was checked off on 4 days.</p>
      <div className="pl-dive-sample-days" role="group" aria-label="Sample week check-off days">
        {sampleDays.map(([name,count],index)=><button key={name} type="button"
          aria-label={`${name}, ${count} sample ${count===1?"check-off":"check-offs"}`} aria-pressed={index===day} onClick={()=>pick(index)}>{name.slice(0,2)}</button>)}
      </div>
      <p role="status">{sampleDays[day][0]} · {sampleDays[day][2]}</p>
      <small>Fictional check-offs, not your activity.</small>
      {onHistory&&<button type="button" onClick={onHistory}>See my activity history</button>}
    </div>
  </section>;
}
