import { companionAccountKey } from "../companion-account-storage.mjs";
import { earn, score } from "../room-model.mjs";
export const RoomContext = React.createContext(null);
const Room = React.lazy(()=>import("./plush-room.jsx"));
export function RoomPanel(){
  const room=React.useContext(RoomContext);
  return room ? <React.Suspense fallback={<p>Opening your room…</p>}><Room {...room}/></React.Suspense> : null;
}
export function RoomProvider({userId,today,history,checks,reflections,done,checked,quiet,children}){
  const key=companionAccountKey("room:v1",userId);
  const [failed,setFailed]=React.useState(false);
  const [saved,setSaved]=React.useState(()=>{
    try {
      const data=JSON.parse(key && localStorage.getItem(key));
      if(data?.days && Array.isArray(data.owned))return data;
    }catch{}
    return {days:{},owned:[],layout:{}};
  });
  const doneCount=done.size;
  const days=React.useMemo(()=>earn(saved.days,today,history,checks,reflections,done,checked),[saved.days,today,history,checks,reflections,doneCount,checked]);
  const stats=React.useMemo(()=>score(days,today),[days,today]);
  const balance=stats.earned-(saved.spent||0);
  React.useEffect(()=>{
    if(JSON.stringify(days)!==JSON.stringify(saved.days)){
      setSaved(old=>({...old,days}));
      return;
    }
    try{if(!key)throw Error();localStorage.setItem(key,JSON.stringify(saved));setFailed(false)}catch{setFailed(true)}
  },[key,saved,days]);
  function update(change){setSaved(old=>({...old,...change}))}
  function buy(id,cost){
    setSaved(old=>{
      if(old.owned.includes(id)||stats.earned-(old.spent||0)<cost)return old;
      return {...old,owned:[...old.owned,id],spent:(old.spent||0)+cost,goal:old.goal===id?null:old.goal};
    });
  }
  return <RoomContext.Provider value={{saved,stats,balance,update,buy,failed,today,quiet}}>{children}</RoomContext.Provider>;
}
export function RoomLink({open}){
  const room=React.useContext(RoomContext);
  const [cheer,setCheer]=React.useState(false);
  React.useEffect(()=>{
    if(typeof window==="undefined" || !window.addEventListener)return;
    let timer;
    function celebrate(event){
      if(!event.detail?.completed)return;
      setCheer(true);
      clearTimeout(timer);
      timer=setTimeout(()=>setCheer(false),1350);
    }
    window.addEventListener("plushlife:task-completion-feedback",celebrate);
    return ()=>{clearTimeout(timer);window.removeEventListener("plushlife:task-completion-feedback",celebrate)};
  },[]);
  if(!room || !open)return null;
  const {balance,stats,saved,today}=room;
  return <button type="button" onClick={open} style={{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",border:"1px solid var(--pl-theme-line,#d9bac6)",borderRadius:18,padding:"10px 14px",background:"var(--pl-theme-surface,#fff)",color:"inherit",minHeight:48,fontSize:14,fontWeight:800}}>
    <span>{cheer?"★ Little win!":"My Plush · Lv "+stats.level}</span><span aria-live="polite">{saved.days[today]?"✓ ":""}{balance} stitches ›</span>
  </button>;
}
