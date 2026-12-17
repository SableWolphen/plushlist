import { RoomContext } from "./companion-contexts.js";
import { charms, gift, memoryPages, recap, returnRun, tale } from "../day-guide.mjs";
import { summarize, stickerFor } from "../companion-journey.mjs";

export function WeeklyReview({write}) {
  const room=React.useContext(RoomContext);
  const [hide,dismiss]=React.useState("");

  if(!room)return null;
  const {today,saved,update}=room;
  const r=recap(saved.days,today);
  if(hide===r.start || saved.dismissedReview===r.start)return null;
  const days=n=>n===1?"1 day":n+" days";
  return <details className="pl-guide-item">
    <summary>My weekly review</summary>
    <p>So far this week, you finished tasks on {days(r.steps)} and took a quiet pause on {days(r.calm)}.</p>
    {r.comparison&&<p>Through the same weekday last week, you recorded task wins on {days(r.last)}.</p>}
    <p>{r.suggestion}</p>

    <div className="pl-guide-options">
      <button type="button" onClick={()=>write(r.suggestion)}>Review in my intention</button>
      <button type="button" onClick={()=>{dismiss(r.start);update({dismissedReview:r.start})}}>Dismiss this week</button>
    </div>
  </details>;
}

export function CharmShelf(){
  const {today,saved,commitReward,failed}=React.useContext(RoomContext);
  const symbol=gift(today);
  const collection=charms.filter(c=>saved.charms?.includes(c));
  const owned=collection.includes(symbol) || saved.giftDate===today;
  return <section className="rh-group" aria-labelledby="rh-charms">
    <h2 id="rh-charms">Charms</h2>
    <p>These little keepsakes are free. Designs come back, so there’s no rush to collect them.</p>
    <p role="status">{owned?symbol+" Today’s charm is already yours.":symbol+" Today’s free charm"}</p>
    {!owned && <button type="button" disabled={failed} onClick={()=>commitReward(old=>
      old.giftDate===today || old.charms?.includes(symbol)?old:
        {...old,giftDate:today,charms:[...(old.charms||[]),symbol]})}>Keep this charm</button>}
    {collection.length>0&&<details><summary>My charms · {collection.length}</summary><p>{collection.join(" ")}</p></details>}
  </section>;
}

export function StoryCorner({storyOnly=false}) {
  const {today,saved,stats,update,failed}=React.useContext(RoomContext);
  const [variant,change]=React.useState(0);
  const [voice,setVoice]=React.useState(saved.storyVoice||"Gentle");
  const story=tale(today,saved.days,voice,variant);
  return <div className={storyOnly?"pl-extra-story":"tr-card"}>
    <details><summary>Bedtime story</summary>
      <label>Story voice <select value={voice} onChange={e=>{setVoice(e.target.value);if(saved.storyVoice)update({storyVoice:e.target.value})}}>
        {["Gentle","Quiet","Playful"].map(v=><option key={v}>{v}</option>)}</select></label>
      <label><input type="checkbox" checked={!!saved.storyVoice} disabled={failed} onChange={e=>update({storyVoice:e.target.checked?voice:null})}/> Remember my voice choice on this device</label>
      <h3>{story.title}</h3>
      <p>{story.greeting} {stats.level>=5?"By now we knew the way without a map.":"It was our first time down this path."}</p>
      {story.text.map(t=><p key={t}>{t}</p>)}
      <button type="button" onClick={()=>change((variant+1)%4)}>Another path</button>
    </details>
  </div>;
}
export function MemoryBook({today,saved}){
  const pages=memoryPages(saved.days,today);
  const months=Object.keys(pages);
  const [chosen,setMonth]=React.useState("");
  const month=months.includes(chosen)?chosen:months[0];
  const stats=month&&summarize(saved.days,month);
  const run=returnRun(saved.days,today);
  return <details className="tr-card"><summary>Monthly memory book</summary>
    <p>Current run · {run} active days. One missed day is protected. Your keepsakes always stay.</p>
    {month?<div className="tr-panel">
      <label>Month <select value={month} onChange={e=>setMonth(e.target.value)}>{months.map(m=><option key={m}>{m}</option>)}</select></label>
      <strong>{stats.count} active days · {stats.notes} journal days · {stats.pauses} quiet days</strong>
      {pages[month].map(d=>{
        const day=saved.days[d];
        return <div className="tr-card" key={d}><strong>{stickerFor(d)} {d}</strong>
          <small>{[day.steps&&"Task wins",day.journal&&"Journal",day.hello&&"Check-in",day.calm&&"Pause",day.focus&&"Focus",day.adventure&&"Adventure"].filter(Boolean).join(" · ")||"Time together"}</small>
        </div>;
      })}
    </div>:<p>Your first shared moment will start a new page.</p>}
  </details>;
}

export function CareStory(){
  const room=React.useContext(RoomContext);
  return room?<StoryCorner key={room.userId} storyOnly/>:null;
}
export function ProgressMemories(){
  const room=React.useContext(RoomContext);
  return room?<MemoryBook key={room.userId} saved={room.saved} today={room.today}/>:null;
}
