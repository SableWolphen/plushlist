import {CozyComfortContext} from "./cozy-space.jsx";
import {WeeklyKeepsake} from "./weekly-keepsake.jsx";
import {ThemeScene} from "./theme-world.jsx";

const seasons=["Snowy Snuggles","Sweetheart Cottage","Little Garden","Rainy Day Friends","Strawberry Picnic","Beach Babies","Cozy Camping","Little Adventures","Storybook School","Spooky Stuffies","Pumpkin Patch","Winter Wonderland"];
const art=["snow","blossom","garden","cloud","strawberry","ocean","night","dino","nursery","galaxy","autumn","snow"];
const stories=[
  "Two tiny footprints appeared beside the snow fort.","Someone had tucked a heart into the mitten basket.",
  "A green shoot poked through the blanket of leaves.","The puddle reflected a little boat made of paper.",
  "The picnic basket wobbled under a strawberry leaf.","A shell whispered the tune of a faraway lullaby.",
  "A firefly lit up the smallest tent.","The folded map had a paw print where the treasure should be.",
  "An acorn rolled out of a library book.","A shy ghost asked to borrow a blanket.",
  "The pumpkin had a little round door.","A silver bell rang under the tree."
];
const tokens=Array.from("⛄💝🌱☔🍓🐚⛺🎒📚👻🎃🎄");
const pieces=[
  ["plant","Fern","🪴",25],["bear","Honey bear","🧸",50],["lamp","Night light","🏮",75],
  ["chair","Reading chair","🪑",90],["pup","Pip","🐶",120],["cat","Bean","🐈",120],
  ["bed","Cloud bed","🛏️",150],["rabbit","Mallow","🐇",180],
  ...seasons.map((name,i)=>["season"+i,name,tokens[i],100])
];
const voices={
  Gentle:"One small thing is plenty.",Playful:"Last one to the pillow pile is a potato!",
  Nurturing:"You can take a breather here, sweetheart.",Sleepy:"Blankets first. Then a little stretch.",
  Encouraging:"You showed up. That counts.",Silly:"Have you seen my left sock?",Structured:"Let's pick one step for today."
};
const tabs=["Room","Shop","Journey"];
export default function PlushRoom({saved,stats,balance,update,buy,failed,today,quiet}){
  const cozy=React.useContext(CozyComfortContext);
  const profile=cozy?.profile;
  const [draft,setDraft]=React.useState(null);
  const [pin,setPin]=React.useState("");
  async function requestWidget(){
    const fallback="Press and hold your Home screen, choose Widgets, then PlushLife.";
    setPin("Opening Home screen options…");
    try {
      const result=await window.Capacitor.Plugins.WidgetBridge.requestHomeWidget();
      setPin(result?.requested?"Check your launcher for the placement request.":fallback);
    }catch{setPin(fallback)}
  }
  const petName=profile?.pet_name || "Your plush";
  const [tab,setTab]=React.useState("Room");
  const [hug,setHug]=React.useState(0);
  const [hour,setHour]=React.useState(()=>new Date().getHours());
  React.useEffect(()=>{const timer=setInterval(()=>setHour(new Date().getHours()),60000);return ()=>clearInterval(timer)},[]);
  const month=Number(today.slice(5,7))-1;
  const night=hour>=21||hour<6;
  const scene=saved.scene || (night?"night":hour>=17?"peach":art[month]);
  const slot=saved.slot||"A";
  const layout=saved.layout[slot]||{};
  const goal=pieces.find(([id])=>id===saved.goal);
  const owned=pieces.filter(([id])=>saved.owned.includes(id));
  const voice=saved.voice||"Gentle";
  function place(id,position){
    const next={...layout};
    for(const k of Object.keys(next))if(next[k]===id)delete next[k];
    if(position)next[position]=id;
    update({layout:{...saved.layout,[slot]:next}});
  }
  const drag=React.useRef(null);
  function movePiece(e){
    const start=drag.current;
    if(!start || start.pointer!==e.pointerId)return;
    e.currentTarget.style.transform="translate("+(e.clientX-start.x)+"px,"+(e.clientY-start.y)+"px)";
  }
  function dropPiece(e){
    const start=drag.current;
    drag.current=null;
    e.currentTarget.style.transform="";
    if(!start||e.type==="pointercancel")return;
    const bounds=e.currentTarget.parentElement.getBoundingClientRect();
    const x=(e.clientX-bounds.left)/bounds.width,y=(e.clientY-bounds.top)/bounds.height;
    if(x>=0&&x<=1&&y>=0&&y<=1)place(start.id,positions[(x>.5?1:0)+(y>.5?2:0)]);
  }
  const positions=["Left shelf","Right shelf","Left floor","Right floor"];
  const active=stats.dates.includes(today);
  const intro=stats.dates.length===0?"Welcome home. Try a check-in to earn your first 25 stitches.":voices[voice];
  return <section className="threadroom" aria-label="My plush room">
    <style>{`
    .threadroom{display:grid;gap:12px;min-width:0;font-size:15px;line-height:1.45}
    .threadroom .tr-row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
    .threadroom button,.threadroom select{border:1px solid var(--pl-theme-line,#dbbdca);border-radius:15px;background:var(--pl-theme-surface,#fff);color:inherit;padding:9px;font:inherit;font-weight:700;min-height:44px;max-width:100%}
    .threadroom button[aria-pressed=true],.threadroom button.tr-buy{background:#814260;color:white}
    .threadroom .tr-scene{height:226px;position:relative;overflow:hidden;border-radius:24px;background-size:cover;background-position:center;background-color:#fae8dd;isolation:isolate}
    .tr-scene:before{content:"";position:absolute;inset:72% 0 0;background:repeating-linear-gradient(93deg,#e8c1a5 0 48px,#dcae91 49px 50px);border-top:7px solid #fff2e0;z-index:-1}
    .tr-scene:after{content:"";position:absolute;inset:74% 16% 5%;border:5px double #efc2cb;background:#fff4e8;border-radius:50%;z-index:-1}
    .threadroom .tr-pat{position:absolute;left:24%;width:52%;height:72%;bottom:16%;transform:scale(.74);padding:0;background:transparent!important;border:0;display:grid;place-items:center}
    .threadroom .tr-pat .pl-theme-scene{display:block;position:relative;overflow:visible!important;background:transparent!important;box-shadow:none!important;width:100px!important;height:100px!important;max-width:100%}
    .threadroom .tr-piece{position:absolute;width:23%;text-align:center;font-size:36px;line-height:1.25;filter:drop-shadow(0 3px 2px #63352733)}
    .tr-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .tr-card{padding:12px;border-radius:18px;border:1px solid var(--pl-theme-line,#dab6c1);display:grid;gap:7px;align-content:start;overflow-wrap:anywhere}
    .threadroom progress{width:100%;accent-color:#a34f75}
    @keyframes tr-hop{50%{transform:translateY(-12px) rotate(-6deg)}}
    @media(prefers-reduced-motion:no-preference){.tr-hop{animation:tr-hop .45s ease-out}}
    `}</style>
    <div className="tr-row"><strong>Lv {stats.level} · {stats.title}</strong><span role="status">{balance} stitches</span></div>
    <div className="tr-scene" style={{backgroundImage:'url("./assets/worlds/'+scene+'.svg")'}}>
      {positions.map((pos,i)=>{
        const item=owned.find(([id])=>id===layout[pos]);
        return <span key={pos} className="tr-piece"
          onPointerDown={e=>{
            if(!item||drag.current)return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current={id:item[0],x:e.clientX,y:e.clientY,pointer:e.pointerId};
          }} onPointerMove={movePiece} onPointerUp={dropPiece} onPointerCancel={dropPiece}
          style={{touchAction:item?"none":"auto",userSelect:"none",cursor:item?"grab":"default",zIndex:2,[i%2?"right":"left"]:"3%",bottom:i<2?"55%":"10%",borderBottom:i<2?"7px solid #c59982":""}} title={item?.[1]}>{item?.[2]}</span>
      })}
      <button className="tr-pat" type="button" aria-label="Give your plush a hug" onClick={()=>setHug(n=>n+1)}><span key={hug} className={hug&&!quiet?"tr-hop":""}><ThemeScene focus mood={hug?"happy":"neutral"}/></span></button>
    </div>
    <div aria-live="polite"><strong>{petName}</strong> · {hug%2?"A big, soft hug for you!":intro}</div>
    {failed&&<strong role="alert">This room cannot save on this device right now.</strong>}
    {goal&&<div>{goal[2]} {goal[1]} · {balance>=goal[3]?"Ready in Shop":(goal[3]-balance)+" stitches to go"}<progress aria-label={goal[1]} max={goal[3]} value={Math.min(balance,goal[3])}/></div>}
    <div className="tr-row">{tabs.map(t=><button style={{flex:1}} key={t} type="button" aria-pressed={t===tab} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {tab==="Room"&&<>
      <div className="tr-card"><strong>{active?"✓ Daily adventure complete":"Today’s adventure"}</strong>{active?"You earned 20 bonus stitches today.":"Check in, finish a step or write a reflection."}
      <span>{stats.week} of 7 days this week · {stats.week>=4?"50 bonus stitches earned":"Visit on 4 days for 50 extra stitches"}</span></div>
      {cozy?.status==="ready"&&<details>
        <summary style={{minHeight:44,cursor:"pointer"}}>Name your plush</summary>
        <label className="tr-row">Plush name<input style={{width:"100%",padding:10,boxSizing:"border-box",fontSize:16}} maxLength={40} value={draft??profile.pet_name??""} onChange={e=>setDraft(e.target.value)}/></label>
        <button type="button" disabled={draft===null||cozy.busy} onClick={async()=>{
          if(await cozy.save({...profile,pet_name:draft.trim()}))setDraft(null);
        }}>Save name</button>
        <div role="status">{cozy.message}</div>
      </details>}
      <label className="tr-row">Personality<select value={voice} onChange={e=>{setHug(0);update({voice:e.target.value})}}>{Object.keys(voices).map(v=><option key={v}>{v}</option>)}</select></label>
      <label className="tr-row">Window<select value={saved.scene||""} onChange={e=>update({scene:e.target.value})}><option value="">Time of day</option>{[...new Set([...art,"lavender","peach","mint"])].map(a=><option value={a} key={a}>{a[0].toUpperCase()+a.slice(1)}</option>)}</select></label>
      <div className="tr-row">Layout {["A","B","C"].map(v=><button type="button" key={v} aria-pressed={slot===v} onClick={()=>update({slot:v})}>{v}</button>)}</div>
      {active && window.Capacitor?.isNativePlatform?.() && <details>
        <summary style={{minHeight:44,cursor:"pointer"}}>Keep your next step on your Home screen</summary>
        <p>Task titles can be visible to anyone who sees the widget.</p>
        <button type="button" onClick={requestWidget}>Add Android widget</button>
        <p role="status">{pin}</p>
      </details>}
      {!owned.length&&<button type="button" onClick={()=>setTab("Shop")}>Pick your first decoration</button>}
      {owned.length>0&&<small>Drag a decoration to either shelf or the floor, or choose a spot below.</small>}
      {owned.map(([id,name,icon])=><label className="tr-row" key={id}>{icon} {name}<select value={positions.find(k=>layout[k]===id)||""} onChange={e=>place(id,e.target.value)}><option value="">Put away</option>{positions.map(p=><option key={p}>{p}</option>)}</select></label>)}
    </>}
    {tab==="Shop"&&<><small>10 per step (first five), 5 for a check-in and 10 for a reflection each day. No real money. Decorate in Room.</small>
      <div className="tr-grid">{pieces.map(([id,name,icon,cost])=><div key={id} className="tr-card"><span style={{fontSize:30}}>{icon}</span><strong>{name}</strong>
      {saved.owned.includes(id)?"Owned":balance>=cost?<button type="button" className="tr-buy" onClick={()=>buy(id,cost)}>Buy · {cost}</button>:<><span>{cost} stitches</span><button type="button" aria-pressed={saved.goal===id} onClick={()=>update({goal:saved.goal===id?null:id})}>{saved.goal===id?"Saving ✓":"Save toward"}</button></>}</div>)}</div></>}
    {tab==="Journey"&&<>
      <div className="tr-card"><strong>{tokens[month]} {seasons[month]}</strong>{stats.month} active {stats.month===1?"day":"days"} this month · {stats.year} this year
      <progress value={stats.dates.length%3} max="3" aria-label="Friendship level progress"/>{3-stats.dates.length%3} more active days to level up. Breaks are fine.</div>
      <article className="tr-card"><strong>{seasons[month]} · A little story</strong>
        {stories[month]}
        {stats.month>=2&&<span>{petName} took a closer look. A tiny rabbit in a blue scarf was holding a handful of sparkling thread.</span>}
        {stats.month>=4&&<span>“I’m stitching the stars back on my blanket,” said the rabbit. “Would you hold this corner?”</span>}
        {stats.month>=7?<span>That night, two friends tucked in under a sky they had sewn together. One star glowed all the way home.</span>:<small>Next page on active day {stats.month<2?2:stats.month<4?4:7} this month.</small>}
      </article>
      <WeeklyKeepsake memories={profile?.memories || []} petName={petName}/>
      <strong>My monthly postcards</strong>
      {[...new Set(stats.dates.map(d=>d.slice(0,7)))].reverse().map(key=>{
        const i=Number(key.slice(5))-1;
        return <div key={key} className="tr-card"><img style={{width:"100%",borderRadius:12}} alt="" src={"./assets/worlds/"+art[i]+".svg"}/><strong>{seasons[i]} · {key.slice(0,4)}</strong>Active days · {stats.dates.filter(d=>d.startsWith(key)).length}</div>
      })}
    </>}
    <small>Room and stitches are saved on this device for this account.</small>
  </section>;
}
