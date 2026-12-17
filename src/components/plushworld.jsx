import { trails, quilts, missionList, worldSummary } from "../plushworld.mjs";
import { RoomContext, HabitStudioContext } from "./companion-contexts.js";
import { HabitStudio } from "./habit-studio.jsx";
import { startFocusTimer } from "./focus-timer.jsx";
import { companionAccountKey } from "../companion-account-storage.mjs";
import { WorldMap, PatchIcon } from "./world-map.jsx";
import { QuiltBook, Tailor } from "./workshop.jsx";
import { Quilt } from "./textiles.jsx";
import { ReadAloud } from "./read-aloud.jsx";
import { Story, Mixer } from "./companion-calm.jsx";
import { CareGuide } from "./wellness-guide.jsx";
import { seasonFor, skyNotes, interests, companionLetter } from "../world-friend.mjs";

function Garden({room}){
  const studio=React.useContext(HabitStudioContext);
  const [selected,select]=React.useState("");
  const tasks=studio?.tasks||[];
  const task=tasks.find(t=>t.task_key===selected)||tasks[0];
  const days=task?new Set(studio.history.filter(h=>h.progress_date<=room.today&&h.completed_keys?.includes(task.task_key)).map(h=>h.progress_date)):new Set();
  if(task)for(const [date,logs] of Object.entries(studio.state.logs)){
    if(date<=room.today&&logs[task.task_key]?.minimum)days.add(date);
  }
  const n=days.size;
  return <>
    <div className="pw-landscape" data-time="day">
      <span aria-hidden="true">{n>=10?"🌳":n>=5?"🌻":n>=2?"🌿":n?"🌱":"🪴"}</span>
      <strong>{n} {n===1?"day":"days"} of growth</strong>
    </div>
    {task?<><label>My plant<select value={task.task_key} onChange={e=>select(e.target.value)}>
      {tasks.map(t=><option key={t.task_key} value={t.task_key}>{t.task}</option>)}
    </select></label><p>{n>=10?"Your tree is flowering.":"Your next change comes at "+[1,2,5,10].find(x=>x>n)+" days."} Days with a checkmark or a logged minimum count once. Breaks are fine.</p>
    {studio.editableDay&&studio.rows.some(r=>r.key===task.task_key)&&!studio.done[task.task_key]&&
      <button type="button" className="pw-cta" onClick={()=>startFocusTimer({minutes:2,taskKey:task.task_key,taskLabel:task.task,date:studio.date})}>Start together · 2 minutes</button>}
      <HabitStudio compact/></>:<button type="button" onClick={()=>room.go("today")}>Add your first step in Today</button>}
  </>;
}

function Forest({room}){
  const {focus}=worldSummary(room.saved,room.stats.dates);
  const trees=Math.floor(focus/300);
  const remaining=300-focus%300;
  let resume=false;
  try {
    const data=JSON.parse(localStorage.getItem(companionAccountKey("focus-resume:v1",room.userId)));
    resume=!!data && data.remaining>0 && data.remaining<data.minutes*60;
  }catch{}
  return <>
    <div className="pw-woods" role="img" aria-label={trees+" trees in your forest"}>
      {Array.from({length:Math.min(trees,15)},(_,i)=><span key={i} aria-hidden="true">{["🌲","🌳","🌴"][i%3]}</span>)}<span>{remaining===300?"🌰":"🌱"}</span>
    </div>
    <h3>{trees} {trees===1?"tree":"trees"} · {Math.floor(focus/60)} min {focus%60}s</h3>
    <progress max={300} value={focus%300} aria-label="Time toward the next tree"/>
    <p>Every five minutes grows a tree. Finish early to keep the time you spent. You can always take a break.</p>
    {resume&&<button className="pw-cta" type="button" onClick={()=>startFocusTimer({resume:true})}>Continue saved timer</button>}
    <div className="pw-grid">{[2,5,10,25].map(minutes=><button key={minutes} type="button" onClick={()=>startFocusTimer({minutes})}>{minutes} minutes</button>)}</div>
    <details><summary>Background sounds</summary><Mixer/></details>
  </>;
}

function Camp({room,visit}){
  const {stats,saved,update}=room;
  const quests=missionList(saved,stats.dates);
  return <>
    <p>Each quest brings a new friend. Any days count, even months apart.</p>
    {quests.map(q=>{
      const earned=saved.claimedQuests?.includes(q.id);
      const active=saved.buddy===q.id;
      return <article key={q.id} className="pw-section">
        <div className="pw-row"><strong>{q.art} {q.title}</strong><small>{q.name}</small></div>
        <p>{q.description}</p><progress aria-label={q.title} value={Math.min(q.value,q.target)} max={q.target}/>
        {earned?<button type="button" aria-pressed={active} onClick={()=>update({buddy:active?null:q.id})}>{active?"Visiting · send home":"Invite "+q.name+" to stay"}</button>:
         q.value>=q.target?<button type="button" className="pw-cta" disabled={room.failed} onClick={()=>update(old=>({claimedQuests:[...new Set([...(old.claimedQuests||[]),q.id])],buddy:q.id}))}>Meet {q.name}</button>:
         <button type="button" onClick={()=>visit(q.route)}>{q.id==="firefly"?Math.ceil((q.target-q.value)/60)+" minutes":q.target-q.value+" more days"} · Start</button>}
      </article>;
    })}
    <button type="button" onClick={()=>room.setTab("Journey")}>This month’s adventure</button>
  </>;
}

function Letters({room,petName}){
  const {stats,saved}=room;
  const count=Math.max(1,Math.min(12,Math.ceil(stats.dates.length/3)));
  const [index,open]=React.useState(count-1);
  const letter=companionLetter(index,saved);
  return <>
    <button type="button" className="pw-cta" onClick={room.onJournal}>Write in my journal</button>
    <article className="pw-letter"><small>Letter {index+1} of {count}</small>
      <h3>{letter[0]}</h3><p>{letter[1]}</p><p>With love, {petName}</p>
      <ReadAloud text={letter.join(". ")}/>
      <div className="pw-row"><button type="button" disabled={!index} onClick={()=>open(index-1)}>Previous</button><button type="button" disabled={index>=count-1} onClick={()=>open(index+1)}>Next</button></div>
    </article>
    <p>New letters arrive as your friendship grows, up to twelve. Your journal stays private.</p>
    <button type="button" onClick={()=>room.setTab("Journey")}>Open my scrapbook</button>
  </>;
}

export function Favorites({room}){
  return <section className="pw-section">
    <h3>Our favorite things</h3>
    <p>{skyNotes[room.saved.sky]||seasonFor(room.today).message}</p>
    {Object.entries(interests).map(([key,[label,...options]])=><label key={key}>{label}
      <select value={room.saved[key]||""} onChange={e=>room.update({[key]:e.target.value})}>
        <option value="">{key==="sky"?"Follow the seasons":"Choose together"}</option>
        {options.map(item=><option key={item} value={item}>{item}</option>)}
      </select></label>)}
    <small>Pick the weather you want. No location access needed.</small>
  </section>;
}

export default function PlushWorld({petName}){
  const room=React.useContext(RoomContext);
  const {stats,saved}=room;
  const [page,setPage]=React.useState(({Dream:"dream",Quilt:"quilt",Workshop:"shop",Camp:"camp"})[room.tab]||"map");
  const [hour,setHour]=React.useState(()=>new Date().getHours());
  const heading=React.useRef(null);
  const moved=React.useRef(false);
  React.useEffect(()=>{
    const id=setInterval(()=>setHour(new Date().getHours()),60000);
    return ()=>clearInterval(id);
  },[]);
  React.useEffect(()=>{
    if(moved.current)heading.current?.focus();
  },[page]);
  const visit=id=>{
    if(id==="today"||id==="guardian"){room.go(id);return;}
    moved.current=true;setPage(id);
  };
  const place=trails.find(p=>p.id===page);
  const q=quilts(stats.dates,saved);
  const season=seasonFor(room.today);
  const ritual=hour<12?["Morning hello","Pick how much you have today",room.onCheck]:
    hour<18?["Afternoon pause","Take two minutes to focus",()=>startFocusTimer({minutes:2})]:
    ["Evening wind-down","Settle in with a story",()=>visit("dream")];
  const title=place?.title||({map:"PlushWorld",quilt:"Memory Quilt",shop:"Stitch workshop"})[page];
  return <section className="pw" aria-label="PlushWorld">
    <div className="pw-row">
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {page!=="map"?<button type="button" onClick={()=>visit("map")}>‹ Map</button>:<small>{season.name} · Level {stats.level}</small>}
    </div>
    {page==="map"?<>
      <button type="button" className="pw-ritual" onClick={ritual[2]}><strong>{ritual[0]}</strong><span>{ritual[1]} ›</span></button>
      <WorldMap onChoose={visit}/>
      <button type="button" className="pw-door" onClick={()=>visit("quilt")}>
        <Quilt index={q.sewn} size={q.ready?5:q.progress}/>
        <span><strong>Memory Quilt</strong><small>{q.ready?"Your last patch is ready":q.progress+" of 6 patches · "+q.sewn+" finished"}</small></span><b>›</b>
      </button>
      <button type="button" onClick={()=>visit("shop")}>Stitch workshop{!room.failed && room.balance>=0?" · "+room.balance+" stitches":""}</button>
    </>:<>
      {place&&<div className="pw-banner" data-scene={place.scene}><img src={"./assets/worlds/"+place.scene+".svg"} alt=""/><PatchIcon id={page}/></div>}
      {page==="cottage"&&<><button type="button" className="pw-cta" onClick={()=>room.setTab("Room")}>Visit {petName} and decorate</button><Favorites room={room}/><button type="button" onClick={()=>visit("shop")}>Make something together</button></>}
      {page==="garden"&&<Garden room={room}/>}
      {page==="forest"&&<Forest room={room}/>}
      {page==="camp"&&<Camp room={room} visit={visit}/>}
      {page==="library"&&<Letters room={room} petName={petName}/>}
      {page==="shop"&&<Tailor room={room}/>}
      {page==="quilt"&&<QuiltBook room={room}/>}
      {page==="beach"&&<CareGuide room={room}/>}
      {page==="dream"&&<>
        <p>Pick a bedtime story or set a sound timer. Close this view to end playback.</p>
        <Story name={petName}/><Mixer/>
        <button type="button" onClick={()=>visit("quilt")}>Read a quilt story</button>
        <button type="button" className="pw-cta" onClick={()=>{room.calm();room.setTab("Room");room.update({tuckedDate:room.today});}}>Tuck my plush in</button>
      </>}
      {page==="park"&&<>
        <h3>Spend time with someone you trust</h3>
        <p>Choose a connected Guardian or invite someone you trust. In Time together, try a shared quest, send a hug or start a timer. Each of you can join at your own pace.</p>
        <p>No notes, moods or activities are shared from this page.</p>
        <button type="button" className="pw-cta" onClick={room.visitTogether}>Open Guardian</button>
      </>}
    </>}
  </section>;
}
