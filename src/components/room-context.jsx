import { roomLoad, roomPurchase, recordFocus } from "../plushworld.mjs";
import { companionAccountKey } from "../companion-account-storage.mjs";
import { isQuietMinute } from "../daily-return.mjs";
import { earn, score } from "../room-model.mjs";
import { RoomContext } from "./companion-contexts.js";
export { RoomContext };
const Room = React.lazy(()=>import("./plush-room.jsx"));
export function RoomPanel(){
  const room=React.useContext(RoomContext);
  return room ? <React.Suspense fallback={<p>Opening your room…</p>}><Room {...room}/></React.Suspense> : null;
}
export function RoomProvider({userId,today,history,checks,reflections,done,checked,quiet,quietStart,quietEnd,care,go,onJournal,onCheck,accountStart,badges=0,children}){
  const key=companionAccountKey("room:v1",userId);
  const [initial]=React.useState(()=>roomLoad({getItem:k=>localStorage.getItem(k)},key));
  const [failed,setFailed]=React.useState(!!initial.blocked);
  const togetherRequest=React.useRef(false);
  function visitTogether(){
    togetherRequest.current=true;
    go("guardian");
  }
  const [tab,setTab]=React.useState("Room");
  const [saved,setSaved]=React.useState(initial.value);
  const persisted=React.useRef(initial.raw??null);
  const [conflict,setConflict]=React.useState(false);
  React.useEffect(()=>{
    const root=document.documentElement;
    if(saved.haptics===false)root.dataset.taskVibration="off";
    return ()=>{delete root.dataset.taskVibration};
  },[saved.haptics]);
  const canChime=React.useCallback(()=>{
    const now=new Date();
    return !isQuietMinute(now.getHours()*60+now.getMinutes(),quietStart,quietEnd);
  },[quietStart,quietEnd]);
  const doneCount=done.size;
  const days=React.useMemo(()=>earn(saved.days,today,history,checks,reflections,done,checked,care),[saved.days,today,history,checks,reflections,doneCount,checked,care]);
  const stats=React.useMemo(()=>score(days,today,badges),[days,today,badges]);
  const balance=stats.earned-(saved.spent||0);
  React.useEffect(()=>{
    if(days!==saved.days){
      setSaved(old=>({...old,days:earn(old.days,today,history,checks,reflections,done,checked,care)}));
      return;
    }
    if (initial.blocked || conflict) return;
    try {
      const current=localStorage.getItem(key);
      if(current!==persisted.current){setConflict(true);setFailed(true);return;}
      const next=JSON.stringify(saved);
      if(next!==current) localStorage.setItem(key,next);
      persisted.current=next;
      setFailed(false);
    }catch{setFailed(true)}
  },[key,saved,days]);
  function update(change){setSaved(old=>({...old,...(typeof change==="function"?change(old):change)}))}
  function open(name="Room"){setTab(name);go("plush")}
  function calm(){
    update(old=>({days:{...old.days,[today]:{...old.days[today],calm:1}}}));
  }
  function buy(id,cost){
    if(!failed)setSaved(old=>roomPurchase(old,stats.earned,id,cost));
  }
  function finishFocus(seconds,id){
    update(old=>recordFocus(old,today,seconds,id));
  }
  function rest(){
    update(old=>({days:{...old.days,[today]:{...old.days[today],rest:1}}}));
  }
  return <RoomContext.Provider value={{saved,stats,balance,togetherRequest,visitTogether,update,buy,failed,conflict,finishFocus,rest,today,quiet,userId,accountStart,canChime,tab,setTab,open,go,onJournal,onCheck,calm}}>{children}</RoomContext.Provider>;
}
export function RoomLink({open}){
  const room=React.useContext(RoomContext);
  if(!room || !open)return null;
  const {balance,stats,saved,today}=room;
  const goal=saved.goal && !saved.owned.includes(saved.goal) && saved.goalInfo;
  return <button type="button" className="tr-link" onClick={()=>room.open("Room")}>
    <span>My Plush · Lv {stats.level}</span><span>{saved.days[today]?"✓ ":""}{balance} stitches ›</span>
    {goal&&<small>{goal.name} · {balance>=goal.cost?"Ready in Shop":goal.cost-balance+" stitches to go"}</small>}
  </button>;
}

export function JourneyLink(){
  const room=React.useContext(RoomContext);
  if (!room)return null;
  const {stats,open}=room;
  return <button type="button" className="tr-route" onClick={()=>open("Journey")}>
    <span><strong>{stats.title} · Level {stats.level}</strong><small>{3-stats.dates.length%3} more active days to level up</small></span>
    <span className="tr-track">{[0,1,2].map(i=><i key={i} data-lit={i<stats.dates.length%3}/>)}</span>
    <span>Scrapbook ›</span>
  </button>;
}

export function WelcomeRoom(){
  const room=React.useContext(RoomContext);
  if(!room)return null;
  return <details style={{marginTop:12}}>
    <summary style={{minHeight:44,fontWeight:800}}>Pick a room for your plush · optional</summary>
    <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
      {[["","Automatic"],["garden","Garden"],["ocean","Ocean"],["galaxy","Galaxy"]].map(([id,label])=>
        <button type="button" key={id} aria-pressed={(room.saved.scene||"")===id}
          style={{color:"inherit",background:"transparent",borderRadius:14,padding:6,border:(room.saved.scene||"")===id?"2px solid currentColor":"2px solid transparent"}}
          onClick={()=>room.update({scene:id})}>
          <img alt="" src={"./assets/worlds/"+(id||"cloud")+".svg"} style={{width:"100%",borderRadius:10}}/>{label}
        </button>)}
    </div>
    <small>Your first check-in earns enough stitches for a fern. Open My Plush on Today to decorate.</small>
  </details>;
}

export function CalmLink(){
  const room=React.useContext(RoomContext);
  return room?<button type="button" className="tr-route" onClick={()=>room.open("Calm")}><strong>I need help</strong><span>Comfort with my plush ›</span></button>:null;
}
