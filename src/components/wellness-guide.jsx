import { courses, moments, suggestedMoment } from "../wellness-activities.mjs";
import { careStep, rateCare } from "../plushworld.mjs";
import { ReadAloud } from "./read-aloud.jsx";
import { startFocusTimer } from "../focus-event.js";
import { SafetyPanel } from "./info-panels.jsx";
import { RoomContext } from "./companion-contexts.js";

export function UrgentHelp(){
  const [safety,setSafety]=React.useState(false);
  return <div className="pw">
    <button className="pw-safety" type="button" onClick={()=>setSafety(true)}>Urgent help & crisis resources</button>
    {safety&&<SafetyPanel open onClose={()=>setSafety(false)}/>}
  </div>;
}

export function CareDoor(){
  const room=React.useContext(RoomContext);
  return room?<CareGuide compact room={room}/>:null;
}

export function CareGuide({room,compact=false}){
  const [view,setView]=React.useState(compact?"closed":"choose");
  const [selected,setSelected]=React.useState(null);
  const [part,setPart]=React.useState(0);
  const {saved,update,go,today}=room;
  const suggested=suggestedMoment(saved);
  const moment=moments.find(m=>m[0]===selected);
  const course=courses.find(c=>c[0]===selected);
  const position=id=>Math.min(5,Math.max(0,Math.floor(Number(saved.courses?.[id]?.count)||0)));
  const choose=id=>{setSelected(id);setView("moment");};
  const begin=id=>{setSelected(id);setPart(Math.min(position(id),4));setView("course");};
  const back=()=>{setSelected(null);setView(compact?"closed":"choose");};
  const active=courses.find(([id])=>saved.activeCourse===id && position(id)<5);
  const ratingId=course?selected+"-"+part:selected;
  const rated=saved.helpfulness?.[today+"/"+ratingId];
  function finish(){
    if(course && part===position(selected)){
      update(old=>careStep(old,today,selected,part,course[2].length));
    }else room.calm();
    setView("rate");
  }
  const rate=answer=>{
    update(old=>rateCare(old,today,ratingId,answer));
    setView("thanks");
  };
  return <section className="pw pw-care" aria-label="Guided care">
    {view==="closed"&&<div className="pw-grid">
      <button type="button" onClick={()=>setView("choose")}>A quiet minute</button>
      <button type="button" onClick={()=>setView("courses")}>Guided programs</button>
    </div>}
    {view==="choose"&&<>
      <h3>What feels closest?</h3>
      {suggested&&<button type="button" onClick={()=>choose(suggested[0])}>Helped before · {suggested[2]}</button>}
      <div className="pw-grid">{moments.map(([id,title])=><button key={id} type="button" onClick={()=>choose(id)}>{title}</button>)}</div>
      <button type="button" onClick={()=>setView("courses")}>Browse guided programs</button>
    </>}
    {view==="courses"&&<>
      <h3>Five small practices</h3><p>Go at your own pace. You can switch or stop at any time.</p>
      {courses.map(([id,title])=><button type="button" className="pw-ritual" key={id} onClick={()=>begin(id)}>
        <strong>{title}</strong><span>{position(id)===5?"Revisit":position(id)+" of 5"} ›</span>
      </button>)}
    </>}
    {view==="closed"&&active&&<button type="button" onClick={()=>begin(active[0])}>Continue · {active[1]} · {position(active[0])+1} of 5</button>}
    {view==="moment"&&moment&&<article className="pw-letter">
      <h3>{moment[2]}</h3><p>{moment[3]}</p>
      <ReadAloud text={moment[3]}/>
      {moment[4]==="focus"&&<button type="button" onClick={()=>startFocusTimer({minutes:2})}>Try a two-minute start</button>}
      {moment[4]==="guardian"&&<button type="button" onClick={()=>go("guardian")}>Open my human Guardian</button>}
      {moment[4]==="sleep"&&<button type="button" onClick={()=>room.open("Dream")}>Stories and sounds</button>}
      <button type="button" className="pw-cta" onClick={finish}>I took a moment</button>
      <button type="button" onClick={()=>setView("choose")}>Try something else</button>
    </article>}
    {view==="course"&&course&&<article className="pw-letter">
      <small>Practice {part+1} of 5 · {position(selected)} completed</small>
      <h3>{course[1]}</h3><p>{course[2][part]}</p>
      <ReadAloud text={course[2][part]}/>
      <div className="pw-row">
        {part>0&&<button type="button" onClick={()=>setPart(part-1)}>Previous</button>}
        {part<position(selected)&&part<4&&<button type="button" onClick={()=>setPart(part+1)}>Next</button>}
        <button type="button" className="pw-cta" onClick={finish}>I tried it</button>
      </div>
      <button type="button" onClick={()=>setView("courses")}>See all programs</button>
    </article>}
    {view==="rate"&&<div className="pw-section"><h3>Was this helpful?</h3>
      {rated?<p>You already answered for this practice today.</p>:<>
        <p>Optional and private on this device. Either answer earns the same credit.</p>
        <div className="pw-row"><button type="button" onClick={()=>rate("yes")}>Yes</button><button type="button" onClick={()=>rate("no")}>Not today</button></div>
      </>}
      <button type="button" onClick={()=>rate("skip")}>{rated?"Continue":"Skip"}</button>
    </div>}
    {view==="thanks"&&<>
      <h3>{course&&position(selected)===5?"You finished all five practices.":"That’s enough for now."}</h3>
      {course&&position(selected)<5&&<button type="button" onClick={()=>begin(selected)}>Next practice</button>}
      <button type="button" onClick={()=>setView("choose")}>Choose another moment</button>
    </>}
    {view!=="closed"&&!(view==="choose"&&!compact)&&<button type="button" onClick={back}>{compact?"Close guide":"Back to choices"}</button>}
    {room.failed&&<small role="alert">Changes could not be saved on this device.</small>}
    {!compact && <UrgentHelp/>}
    {view!=="closed"&&<small>For everyday self-care. If you need treatment or symptoms persist, reach out to a qualified professional.</small>}
  </section>;
}
