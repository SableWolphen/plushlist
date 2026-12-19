import { RoomContext } from "./companion-contexts.js";
import { charms, gift, memoryPages, recap, returnRun } from "../day-guide.mjs";
import { summarize, stickerFor } from "../companion-journey.mjs";

export function WeeklyReview({write,inline=false}) {
  const room=React.useContext(RoomContext);
  const [hide,dismiss]=React.useState("");

  if(!room)return null;
  const {today,saved,update}=room;
  const r=recap(saved.days,today);
  if(hide===r.start || saved.dismissedReview===r.start)return null;
  const days=n=>n===1?"1 day":n+" days";
  const Wrapper=inline?"section":"details";
  return <Wrapper className="pl-guide-item">
    {inline?<h2>My weekly review</h2>:<summary>My weekly review</summary>}
    {r.steps || r.calm ? <p>So far this week, you finished tasks on {days(r.steps)} and took a quiet pause on {days(r.calm)}.</p> : <p>No finished steps or quiet pauses recorded this week yet.</p>}
    {r.comparison&&<p>Through the same weekday last week, you recorded task wins on {days(r.last)}.</p>}
    <p>{r.suggestion}</p>

    <div className="pl-guide-options">
      <button type="button" onClick={()=>write(r.suggestion)}>Review in my intention</button>
      <button type="button" onClick={()=>{dismiss(r.start);update({dismissedReview:r.start})}}>Dismiss this week</button>
    </div>
  </Wrapper>;
}

export function CharmShelf(){
  const {today,saved,commitReward,failed}=React.useContext(RoomContext);
  const symbol=gift(today);
  const owned=saved.charms?.includes(symbol) || saved.giftDate===today;
  return <section className="rh-group tb-charm" aria-labelledby="rh-charms">
    <div className="tb-charm-art" aria-hidden="true">
      <svg width="168" height="94" viewBox="0 0 168 94" fill="none">
        <path d="M19 34l3 8 8 3-8 3-3 8-3-8-8-3 8-3zm128 20l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM134 8l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#fff7db"/>
        <g transform="rotate(-12 84 47)">
          <path d="M32 28q7 19 0 38h104q-7-19 0-38z" fill="#bf6f88" stroke="#743b65" strokeWidth="2"/>
          <rect x="48" y="28" width="72" height="38" rx="4" fill="#ef9ab2" stroke="#743b65" strokeWidth="2"/>
          <rect x="52" y="32" width="64" height="30" rx="3" stroke="#fff3da" strokeDasharray="2 2"/>
          <path d="M84 56c-23-13-11-23 0-13 10-10 23 0 0 13z" fill="#fff1ca" stroke="#a45575"/>
        </g>
      </svg>
    </div>
    <div className="tr-row"><h2 id="rh-charms">Daily charm</h2><strong>{owned?"Already yours":"Free to claim"}</strong></div>
    <p role="status">{owned?symbol+" Today’s charm is already yours.":"Designs come back. No rush, and no Stitches needed."}</p>
    {!owned && <button type="button" className="tr-buy" disabled={failed} onClick={()=>commitReward(old=>
      old.giftDate===today || old.charms?.includes(symbol)?old:
        {...old,giftDate:today,charms:[...(old.charms||[]),symbol]})}>Unwrap free charm</button>}
  </section>;
}

export function CharmCollection(){
  const {saved}=React.useContext(RoomContext);
  const collection=charms.filter(c=>saved.charms?.includes(c));
  return collection.length>0?<details className="rh-group"><summary>Charms · {collection.length} owned</summary><p>{collection.join(" ")}</p></details>:null;
}

export function MemoryBook({today,saved,inline=false}){
  const pages=memoryPages(saved.days,today);
  const months=Object.keys(pages);
  const [chosen,setMonth]=React.useState("");
  const month=months.includes(chosen)?chosen:months[0];
  const stats=month&&summarize(saved.days,month);
  const run=returnRun(saved.days,today);
  const Wrapper=inline?"section":"details";
  return <Wrapper className="tr-card">{inline?<h2>Monthly memory book</h2>:<summary>Monthly memory book</summary>}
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
  </Wrapper>;
}

export function ProgressMemories({inline=false}={}){
  const room=React.useContext(RoomContext);
  return room?<MemoryBook key={room.userId} saved={room.saved} today={room.today} inline={inline}/>:null;
}
