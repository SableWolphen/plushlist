import { plusBuyingOpen } from "../plush-gold.js";
import { SHOP_DETAILS, currentShopGoalInfo } from "../stitch-shop-catalog.mjs";
import { canUnlockPlusShopItem,loadRoomSceneAccess } from "../plus-room-scenes.mjs";
import { availableInShop,shopDate } from "../stitch-shop-rules.mjs";
import { roomLoad, roomPurchase, recordFocus } from "../plushworld.mjs";
import { companionAccountKey } from "../companion-account-storage.mjs";
import { isQuietMinute } from "../daily-return.mjs";
import { earn, score, todayReceipt } from "../room-model.mjs";
import { RoomContext } from "./companion-contexts.js";
export { RoomContext };
const Room = React.lazy(()=>import("./plush-room.jsx"));
export function RoomPanel({collection}){
  const room=React.useContext(RoomContext);
  return room ? <React.Suspense fallback={<p>Opening My Plush…</p>}><Room {...room} collection={collection}/></React.Suspense> : null;
}
export function RoomProvider({userId,plusUser,roomSceneClient,today,history,checks,reflections,done,checked,quiet,quietStart,quietEnd,care,go,onJournal,onCheck,accountStart,accountCreatedAt,badges=0,children}){
  const key=companionAccountKey("room:v1",userId);
  const recheckPlus=!!userId&&plusUser?.id===userId&&plusBuyingOpen(plusUser);
  React.useEffect(()=>{
    if(!recheckPlus||!roomSceneClient)return;
    const check=()=>{
      if(document.visibilityState==="hidden")return;
      const billing=window.PlushLifeBilling?.getBillingProvider?.();
      billing?.getSubscriptionStatus({supabase:roomSceneClient,userId,enabled:true})?.catch(()=>{});
    };
    check();
    document.addEventListener("visibilitychange",check);
    return ()=>document.removeEventListener("visibilitychange",check);
  },[userId,roomSceneClient,recheckPlus]);
  const [initial]=React.useState(()=>{
    const loaded=roomLoad({getItem:k=>localStorage.getItem(k)},key);
    // No inference from an empty ledger: old accounts on a new device keep
    // their original default. Only a new account with no stored room starts bare.
    if(!loaded.blocked&&loaded.raw==null&&typeof accountCreatedAt==="string"&&
      Date.parse(accountCreatedAt)>=Date.parse("2026-12-18T12:25:26.597Z"))
      return {...loaded,value:{...loaded.value,roomStyle:"bare",wear:""}};
    return loaded;
  });
  const [failed,setFailed]=React.useState(!!initial.blocked);
  const togetherRequest=React.useRef(false);
  const giftRequest=React.useRef(false);
  function visitGifts(){
    giftRequest.current=true;
    go("guardian");
  }
  function visitTogether(){
    togetherRequest.current=true;
    go("guardian");
  }
  const [tab,setTab]=React.useState("Room");
  const shopRequest=React.useRef(null);
  const shopScope=React.useRef(null);
  shopScope.current={userId,roomSceneClient,tab};
  React.useLayoutEffect(()=>{shopScope.current={userId,roomSceneClient,tab};return ()=>{shopScope.current=null;};},[userId,roomSceneClient,tab]);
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
  const receipt=React.useMemo(()=>todayReceipt(days,today,stats),[days,today,stats]);
  function persist(value){
    if(initial.blocked || conflict) return false;
    try {
      const current=localStorage.getItem(key);
      if(current!==persisted.current){setConflict(true);setFailed(true);return false;}
      const next=JSON.stringify(value);
      if(next!==current) localStorage.setItem(key,next);
      persisted.current=next;
      setFailed(false);
      return true;
    }catch{setFailed(true);return false;}
  }
  React.useEffect(()=>{
    if(days!==saved.days){
      setSaved(old=>({...old,days:earn(old.days,today,history,checks,reflections,done,checked,care)}));
      return;
    }
    persist(saved);
  },[key,saved,days]);
  function update(change){setSaved(old=>({...old,...(typeof change==="function"?change(old):change)}))}
  function open(name="Room"){setTab(name);go("plush")}
  function calm(){
    update(old=>({days:{...old.days,[today]:{...old.days[today],calm:1}}}));
  }
  // Never announce a purchase, keepsake or saved goal until the complete
  // account record is written. A stale callback cannot undo a newer spend.
  function commitReward(change){
    if(failed || days!==saved.days || persisted.current!==JSON.stringify(saved))return false;
    const next=change(saved);
    if(!next || next===saved || !persist(next))return false;
    setSaved(next);
    return true;
  }
  function buy(id,cost){
    if(SHOP_DETAILS[id]?.plusCollection)return false;
    return commitReward(old=>roomPurchase(old,stats.earned,id,cost));
  }
  async function buyPlus(id,stillConfirming){
    const detail=SHOP_DETAILS[id], scope=shopScope.current;
    if(!detail?.plusCollection||scope?.tab!=="Shop"||shopRequest.current||navigator.onLine===false)return "unavailable";
    shopRequest.current=scope;
    try{
      const fresh=await loadRoomSceneAccess(scope.roomSceneClient,scope.userId);
      const current=shopScope.current;
      if(!stillConfirming()||!current||current.userId!==scope.userId||current.roomSceneClient!==scope.roomSceneClient||current.tab!=="Shop")return "cancelled";
      if(!canUnlockPlusShopItem(fresh,{online:navigator.onLine!==false}))return fresh.status==="preview"?"locked":"unavailable";
      if(!availableInShop(id,detail,shopDate()))return "unavailable";
      return commitReward(old=>roomPurchase(old,stats.earned,id,detail.plusCost))?"saved":"not_saved";
    }finally{if(shopRequest.current===scope)shopRequest.current=null;}
  }
  function finishFocus(seconds,id){
    update(old=>recordFocus(old,today,seconds,id));
  }
  function rest(){
    update(old=>({days:{...old.days,[today]:{...old.days[today],rest:1}}}));
  }
  return <RoomContext.Provider value={{saved,stats,balance,receipt,badges,giftRequest,visitGifts,togetherRequest,visitTogether,update,buy,buyPlus,commitReward,failed,conflict,finishFocus,rest,today,quiet,userId,accountStart,canChime,tab,setTab,open,go,roomSceneClient,plusUser,onJournal,onCheck,calm}}>{children}</RoomContext.Provider>;
}
export function RoomLink({open,style}){
  const room=React.useContext(RoomContext);
  if(!room || !open)return null;
  const {balance,receipt,failed,saved,stats}=room;
  const unavailable=failed || !Number.isSafeInteger(balance) || balance<0;
  const goal=saved.goal && !saved.owned.includes(saved.goal) && !(saved.goal==="mint" && stats.level>=10) && currentShopGoalInfo(saved.goal,saved.goalInfo);
  return <button type="button" className="tr-link" style={style} onClick={()=>room.open("Rewards")}>
    <strong>Rewards</strong><span>{unavailable?"View details":balance+" stitches"} ›</span>
    <small aria-live="polite">{unavailable?"Your balance is unavailable.":receipt.total
      ? "+"+receipt.total+" from today’s activities · View details"
      : "Earn stitches and pick a reward"}</small>
    {!unavailable && typeof goal?.name==="string" && Number.isSafeInteger(goal.cost) && <small>{goal.name} · {balance>=goal.cost?"Ready in the shop":(goal.cost-balance)+" stitches to go"}</small>}
  </button>;
}

export function MyPlushButton({children,beforeOpen,...props}){
  const room=React.useContext(RoomContext);
  return <button type="button" {...props} onClick={()=>{beforeOpen?.();room?.open("Room");}}>{children}</button>;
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
    <small>Your first check-in earns enough stitches for a fern. Open My rewards on Today to decorate.</small>
  </details>;
}

export function CalmLink(){
  const room=React.useContext(RoomContext);
  return room?<button type="button" className="tr-route" onClick={()=>room.open("Calm")}><strong>I need help</strong><span>Comfort with my plush ›</span></button>:null;
}
