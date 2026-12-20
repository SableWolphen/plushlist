import { MemoryBook } from "./keepsakes.jsx";
import {badges,friendship,stickerFor,stickerSet,summarize,validDate} from "../companion-journey.mjs";
import LivingPlush from "./living-plush.jsx";

function TimeCapsule({saved,today,update}){
  const [note,setNote]=React.useState("");
  const [date,setDate]=React.useState("");
  const [message,setMessage]=React.useState("");
  const capsule=saved.capsule;
  return <details className="tr-card"><summary>Letter to my future self</summary>
    {capsule?<div>
      {capsule.date<=today?<p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{capsule.text}</p>:<p>Opens here on {capsule.date}.</p>}
      <button type="button" onClick={()=>{if(window.confirm("Discard this letter from this device?"))update({capsule:null})}}>Discard letter</button></div>:
    <div className="tr-panel">
      <small>Saved privately to your account. The date hides your letter in the app. It doesn’t encrypt it.</small>
      <label>Open on<input className="tr-ink" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label>Something to remember<textarea className="tr-ink" maxLength={800} rows="4" value={note} onChange={e=>setNote(e.target.value)}/></label>
      {message&&<small role="status">{message}</small>}
      <button type="button" onClick={()=>{
        if(!validDate(date)||date<=today||!note.trim()){setMessage("Pick a future day and write a little note.");return}
        update({capsule:{date,text:note.trim()}});setNote("");setDate("");setMessage("");
      }}>Seal my letter</button>
    </div>}
  </details>;
}
function Photo({saved,update}){
  const [error,setError]=React.useState("");
  const latest=React.useRef(0);
  React.useEffect(()=>()=>{latest.current++},[]);
  async function add(file){
    if(!file)return;
    setError("");
    const id=++latest.current;
    try{
      if(!/^image\/(png|webp|jpeg)$/.test(file.type)||file.size>12*1024*1024)throw Error();
      const picture=await createImageBitmap(file);
      const factor=Math.min(1,480/Math.max(picture.width,picture.height));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(picture.width*factor));
      canvas.height=Math.max(1,Math.round(picture.height*factor));
      canvas.getContext("2d").drawImage(picture,0,0,canvas.width,canvas.height);
      picture.close();
      const thumb=canvas.toDataURL("image/jpeg",.68);
      if(id===latest.current)update({photo:thumb});
    }catch{if(id===latest.current)setError("Try a JPEG, PNG or WebP image under 12 MB.")}
  }
  return <details className="tr-card"><summary>My favorite photo</summary>
    <div className="tr-panel"><small>A small private copy is saved to your account. It never appears on a shared card.</small>
      {saved.photo&&<><img alt="Saved memory" style={{width:"100%",borderRadius:12}} src={saved.photo}/><button type="button" onClick={()=>{latest.current++;update({photo:null})}}>Remove photo</button></>}
      <label>Choose a picture<input className="tr-ink" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value="";add(file)}}/></label>
      {error&&<small role="alert">{error}</small>}
    </div>
  </details>;
}
function Recap({stats,saved,today}){
  const years=Array.from(new Set([today.slice(0,4),...stats.dates.map(d=>d.slice(0,4)).reverse()]));
  const [year,setYear]=React.useState(years[0]);
  const [message,setMessage]=React.useState("");
  const counts=summarize(saved.days,year);
  const months=Array.from({length:12},(_,i)=>year+"-"+String(i+1).padStart(2,"0"));
  const copy="My "+year+" in PlushLife · "+counts.count+" active days · "+counts.steps+" rewarded steps · "+counts.pauses+" calm days.";
  async function share(){
    setMessage("");
    try{
      if(navigator.share)await navigator.share({text:copy});
      else {await navigator.clipboard.writeText(copy);setMessage("Copied your recap.")}
    }catch(err){if(err.name!=="AbortError")setMessage("Select the recap above to copy it.")}
  }
  return <details className="tr-card"><summary>My year in PlushLife</summary>
    <div className="tr-panel">
      <label>Year <select value={year} onChange={e=>{setYear(e.target.value);setMessage("")}}>{years.map(y=><option key={y}>{y}</option>)}</select></label>
      <div className="tr-months">{months.map((m,i)=>{
        const n=summarize(saved.days,m).count;
        return <span key={m} aria-label={m+" · "+n+" active days"}><i style={{height:Math.max(2,n*2)}}/>{'JFMAMJJASOND'[i]}</span>;
      })}</div>
      <p style={{userSelect:"text"}}>{copy}</p>
      <small>Only this sentence will be shared. No dates, notes or photos.</small>
      <button type="button" onClick={share}>{navigator.share?"Share recap":"Copy recap"}</button>
      {message&&<small role="status">{message}</small>}
    </div>
  </details>;
}
export default function Book({today,stats,saved,update}){
  const totals=summarize(saved.days,"");
  const stickers=new Set(stats.dates.map(stickerFor));
  return <div className="tr-panel">
    {saved.flower&&<div className="tr-card"><strong>My flower</strong><svg viewBox="0 0 220 220" style={{width:128,margin:"auto"}} aria-label="Your coloring page">{Array.from({length:8},(_,i)=><ellipse key={i} transform={"rotate("+i*45+" 110 110)"} cx="110" cy="49" rx="22" ry="40" stroke="#775375" fill={saved.flower[i]||"white"}/>)}<circle cx="110" cy="110" r="31" fill="#ffe29b"/></svg></div>}
    <details className="tr-card"><summary>Friendship trail · Level {stats.level}</summary>
      {friendship.map(([n,title,reward])=><div className="tr-stop" key={title} data-lit={stats.level>=n}><strong>{stats.level>=n?"✓ ":""}Level {n} · {title}</strong><small>{reward}</small></div>)}
    </details>
    <details className="tr-card"><summary>Sticker album · {stickers.size} of {stickerSet.length}</summary>
      <small>One per active day. Missed designs return in later months.</small>
      <div className="tr-stickers">{stickerSet.map(s=><span key={s}>{stickers.has(s)?s:"·"}</span>)}</div>
    </details>
    <details className="tr-card"><summary>Personal milestones</summary><div className="tr-grid">
      {badges.map(([title,met])=><span key={title} className="tr-card">{met(totals)?"★":"◇"} {title}</span>)}
    </div></details>
    <MemoryBook today={today} saved={saved}/>
    <Recap stats={stats} today={today} saved={saved}/>
    <Photo saved={saved} update={update}/>
    <TimeCapsule saved={saved} update={update} today={today}/>
    <details className="tr-card"><summary>Looks I’ve worn</summary>
      <div className="tr-grid">{(saved.looks||[]).map(id=><div key={id} className="tr-card"><LivingPlush outfit={{id}} preview="" playing/><span>{window.PlushLifeContent?.MASCOT_OUTFITS?.find(o=>o.id===id)?.name||id}</span></div>)}</div>
    </details>
  </div>;
}
