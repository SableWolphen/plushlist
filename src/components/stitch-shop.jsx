import { RAINY_DAY_PREVIEW,rainyDayInSeason } from "../rainy-day-preview.mjs";
import {RoomContext} from "./companion-contexts.js";
import {WARDROBE_GROUPS,roomWearable} from "../room-wardrobe.mjs";
import {availableInShop,itemPlacement,itemPositions,seasonalLabel,shopDate,wardrobePair} from "../stitch-shop-rules.mjs";
import { PlusPlansSheet, plusPlansAvailable } from "./plus-plans-sheet.jsx";
import {canUnlockPlusShopItem,loadRoomSceneAccess} from "../plus-room-scenes.mjs";
import {PLUS_SHOP_COLLECTIONS,SHOP_DETAILS} from "../stitch-shop-catalog.mjs";
import {ShopItemArt,hasShopItemArt} from "./stitch-shop-art.jsx";
import {Goal} from "./reward-hub.jsx";

const roomFilters=[["","All"],["furniture","Furniture"],["decor","Decor"],["friends","Friends"],["wall","Wallpaper"],["floor","Floors"],["window","Windows"]];
const baseCategories={chair:"furniture",bed:"furniture",bear:"friends",pup:"friends",cat:"friends",rabbit:"friends"};
const seasonalTones={winter:"Winter",spring:"Spring",summer:"Summer",fall:"Fall"};
function ProductArt({id,icon}) {
  if(id.startsWith("wardrobe-stitch-")||!roomWearable(id)&&hasShopItemArt(id))return <ShopItemArt id={id}/>;
  if(roomWearable(id)) {
    if(id.startsWith("wardrobe-"))return <svg aria-hidden="true" viewBox={({hats:"0 -12 100 68",clips:"5 0 95 55",cozy:"0 46 100 70"})[roomWearable(id)[4]]||"0 0 100 100"}><use href={"./assets/plush-wardrobe-v1.svg#"+id+"-front"} width="100" height="100"/></svg>;
    return <span aria-hidden="true">{icon}</span>;
  }
  return <span aria-hidden="true">{icon}</span>;
}

export default function RewardShop({pieces,wearables,ownedLooks,goal,showOwned,shopStart,onBuy,backLabel="Rewards",onBack,renderRoom,renderPlush,roomLayout}) {
  const room=React.useContext(RoomContext);
  const {saved,balance,failed,commitReward,setTab,userId,plusUser,roomSceneClient}=room;
  const initialItem=shopStart||goal?.[0];
  const [collection,setCollection]=React.useState(()=>SHOP_DETAILS[initialItem]?.plusCollection||"");
  const [access,setAccess]=React.useState({status:"checking",until:0});
  const [plansOpen,setPlansOpen]=React.useState(false);
  const [verifying,setVerifying]=React.useState(false);
  const confirming=React.useRef(null);
  const plusLaunch=React.useRef(null);
  React.useEffect(()=>()=>{confirming.current=null;},[]);
  React.useEffect(()=>{
    if(!collection||plansOpen)return;
    let active=true, generation=0;
    const refresh=async()=>{
      const attempt=++generation;
      const next=navigator.onLine===false?{status:"unavailable",until:0}:await loadRoomSceneAccess(roomSceneClient,userId);
      if(active&&attempt===generation)setAccess(next);
    };
    void refresh();
    const timer=setInterval(refresh,60_000);
    window.addEventListener("focus",refresh);
    window.addEventListener("online",refresh);
    window.addEventListener("offline",refresh);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);window.removeEventListener("online",refresh);window.removeEventListener("offline",refresh)};
  },[!!collection,plansOpen,roomSceneClient,userId]);
  React.useEffect(()=>{
    if(!access.until)return;
    const timer=setTimeout(()=>setAccess({status:"preview",until:0}),Math.max(0,Math.min(2_000_000_000,access.until-Date.now())));
    return ()=>clearTimeout(timer);
  },[access.until]);
  const [notice,setNotice]=React.useState("");
  const [mode,setMode]=React.useState(()=>initialItem&&!roomWearable(initialItem)?"room":"wear");
  const [group,setGroup]=React.useState("");
  const [seasonalOnly,setSeasonalOnly]=React.useState(false);
  const [chosen,setChosen]=React.useState(()=>initialItem||null);
  const [position,setPosition]=React.useState("");
  const [showOwnedOnly,setShowOwnedOnly]=React.useState(()=>!!shopStart&&
    (saved.owned.includes(shopStart)||ownedLooks.some(([id])=>id===shopStart))&&
    !availableInShop(shopStart,SHOP_DETAILS[shopStart],shopDate()));
  const [affordable,setAffordable]=React.useState(false);
  const [limit,setLimit]=React.useState(4);
  const [review,setReview]=React.useState(null);
  const [browseAll,setBrowseAll]=React.useState(false);
  const gesture=React.useRef(null);
  const swipeClick=React.useRef(false);
  const browseHeading=React.useRef(null);
  const [expanded,setExpanded]=React.useState(false);
  const [date,setDate]=React.useState(shopDate);
  const descriptionId=React.useId();
  const dialog=React.useRef(null);
  const enlarge=React.useRef(null);
  const stage=React.useRef(null);
  const buyButton=React.useRef(null);
  const confirmButton=React.useRef(null);
  const ready=!failed&&Number.isSafeInteger(balance)&&balance>=0;
  const have=id=>saved.owned.includes(id)||ownedLooks.some(([key])=>id===key);
  const seasonOpen=(id,now=date)=>availableInShop(id,SHOP_DETAILS[id],now);
  React.useEffect(()=>{
    const refresh=()=>setDate(shopDate()), timer=setInterval(refresh,10000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",refresh)};
  },[]);
  React.useEffect(()=>{
    if(!expanded)return;
    const node=dialog.current;
    node.showModal();
    return ()=>{if(node.open)node.close()};
  },[expanded]);
  React.useEffect(()=>{if(review)confirmButton.current?.focus()},[review]);
  const featured=[...new Set([...(shopStart?[shopStart]:[]),
    ...(mode==="wear"?["wardrobe-clip","wardrobe-beanie","wardrobe-scarf","wardrobe-beret"]:["decor-cushion","decor-little-lamp","plant","lamp","chair","bear"])])];
  const pool=collection?[...wearables,...pieces]:(mode==="wear"?wearables:pieces);
  const items=[...pool.filter(x=>featured.includes(x[0])).sort((a,b)=>featured.indexOf(a[0])-featured.indexOf(b[0])),...pool.filter(x=>!featured.includes(x[0]))].filter(([id,,,cost,category])=>{
    const itemCollection=SHOP_DETAILS[id]?.plusCollection;
    if(collection?itemCollection!==collection:itemCollection&&!have(id))return false;
    const kind=mode==="wear"?category:SHOP_DETAILS[id]?.surface||category||baseCategories[id]||"decor";
    return (showOwnedOnly?have(id):seasonOpen(id)) && (!seasonalOnly||!!seasonalLabel(id,SHOP_DETAILS[id])) && (!group||group===kind) && (!affordable||ready&&cost<=balance||have(id));
  });
  const item=items.find(([id])=>id===chosen)||items[0];
  const [id,name,,cost]=item||[];
  const itemIndex=item?items.indexOf(item):-1;
  const owned=id&&have(id);
  const plusItem=!!SHOP_DETAILS[id]?.plusCollection;
  const plusAllowed=canUnlockPlusShopItem(access,{online:navigator.onLine!==false});
  const viewMode=collection?(roomWearable(id)?"wear":"room"):mode;
  const itemPositionsHere=item&&!SHOP_DETAILS[id]?.surface&&viewMode==="room"?itemPositions(itemPlacement(id,SHOP_DETAILS[id])):[];
  const currentSpot=itemPositionsHere.find(key=>roomLayout[key]===id);
  const firstSpot=currentSpot||itemPositionsHere.find(key=>!roomLayout[key])||itemPositionsHere[0];
  const spot=itemPositionsHere.includes(position)?position:firstSpot;
  const reviewOpen=review?.id===id&&review?.balance===balance&&ready&&!owned;
  const tryWear=id&&viewMode==="wear"?wardrobePair(saved.wear,have(saved.wearExtra)?saved.wearExtra:null,id,roomWearable):null;
  const retained=tryWear&&(tryWear.wear===id?tryWear.wearExtra:tryWear.wear);
  const replaced=viewMode==="wear"&&id&&id!==saved.wear&&id!==saved.wearExtra&&saved.wear&&!retained&&roomWearable(saved.wear)?.[1];
  const displaces=!!(spot&&roomLayout[spot]&&roomLayout[spot]!==id);
  function changeMode(next) {
    setCollection("");setMode(next);setGroup("");setChosen(null);setPosition("");setLimit(4);setReview(null);setNotice("");
  }
  function selectItem(selected) {
    setChosen(selected);setPosition("");setReview(null);setNotice("");
    const here=stage.current?.getBoundingClientRect();
    if(here&&here.bottom<160)stage.current.scrollIntoView({block:"nearest"});
  }
  function browseBy(delta) {
    const next=items[itemIndex+delta]?.[0];
    if(!next||itemIndex<0||verifying||reviewOpen)return;
    selectItem(next);
  }
  function toggleBrowse() {
    setBrowseAll(!browseAll);
    if(!browseAll)requestAnimationFrame(()=>{
      browseHeading.current?.focus({preventScroll:true});
      browseHeading.current?.scrollIntoView({block:"nearest"});
    });
  }
  function startSwipe(event) {
    if(!event.isPrimary||event.button!==0||verifying||reviewOpen||event.target.closest("button,input,select,a"))return;
    gesture.current={pointer:event.pointerId,x:event.clientX,y:event.clientY};
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function endSwipe(event) {
    const start=gesture.current;
    gesture.current=null;
    if(!start||event.pointerId!==start.pointer)return;
    const dx=event.clientX-start.x,dy=event.clientY-start.y;
    if(Math.abs(dx)<42||Math.abs(dx)<Math.abs(dy)*1.4)return;
    swipeClick.current=true;
    window.setTimeout(()=>{swipeClick.current=false},0);
    browseBy(dx<0?1:-1);
  }
  function toggleGoal() {
    if(!item||!ready||plusItem&&!plusAllowed||!seasonOpen(id,shopDate()))return;
    const remove=saved.goal===id;
    if(commitReward(old=>({...old,goal:remove?null:id,goalInfo:remove?null:{cost,name}})))
      setNotice(remove?"Goal removed. Your balance is unchanged.":"Saving for "+name+". No Stitches spent.");
  }
  async function purchase(){
    if(!item||!reviewOpen||confirming.current)return;
    const now=shopDate();
    if(!seasonOpen(id,now)){
      setDate(now);setReview(null);
      setNotice("This collection has ended. No Stitches spent.");
      return;
    }
    setReview(null);
    if(plusItem){
      const action={id};
      confirming.current=action;setVerifying(true);
      const result=await room.buyPlus(id,()=>confirming.current===action);
      if(confirming.current!==action)return;
      confirming.current=null;setVerifying(false);
      if(result!=="saved"){
        if(result==="locked")setAccess({status:"preview",until:0});
        if(result!=="cancelled")setNotice(result==="locked"||result==="unavailable"?"Plus could not be verified. No Stitches spent.":"Couldn’t save this item. No Stitches spent.");
        return;
      }
    }else if(!room.buy(id,cost)){
      setNotice("Couldn’t save this item. No Stitches spent.");
      buyButton.current?.focus();
      return;
    }
    setNotice(name+" is yours. "+(balance-cost)+" stitches left.");
    onBuy?.();
  }
  function showGoal(){
    if(!goal)return;
    changeMode(roomWearable(goal[0])?"wear":"room");
    setCollection(SHOP_DETAILS[goal[0]]?.plusCollection||"");setShowOwnedOnly(false);setAffordable(false);setSeasonalOnly(false);setChosen(goal[0]);setLimit(pieces.length+wearables.length);
    stage.current?.scrollIntoView({block:"nearest"});
  }
  function previewArtwork(){
    return viewMode==="wear"?<div className="ss-plush">{renderPlush(id)}</div>:renderRoom({id,position:spot,onPosition:spot?setPosition:null,shopHero:true});
  }
  function placementControls(){
    return !!itemPositionsHere.length&&<div className="ss-spots" role="group" aria-label="Preview placement">
      {itemPositionsHere.map(key=><button key={key} type="button" aria-pressed={spot===key} onClick={()=>setPosition(key)}>{key}</button>)}
    </div>;
  }
  function pickCollection(next){
    changeMode("wear");setShowOwnedOnly(false);setSeasonalOnly(false);setAffordable(false);setCollection(next);
  }
  return <div className="ss-shop" aria-busy={verifying||undefined}>
    <style>{`
      .ss-shop{display:grid;gap:7px}.ss-shop .ss-top{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:8px;margin:0;padding:2px 0 5px}
      .ss-shop .ss-wallet{padding:7px 9px}
      .ss-shop .ss-move{display:grid;grid-template-columns:44px 1fr 44px;gap:8px;align-items:center;text-align:center}
      .ss-shop .ss-move button{width:44px;min-height:44px;font-size:1.35rem;line-height:1;padding:0}
      .ss-shop .ss-move button[aria-disabled=true]{opacity:.55;cursor:default}
      .ss-shop .ss-move p{margin:0;font-size:.83rem}
      .ss-shop .ss-browser{display:grid;gap:8px;padding-top:5px}
      .ss-shop .ss-browser h2{margin:0;font-size:1.15rem}
      .ss-shop .ss-browser .ss-products{grid-template-columns:repeat(2,minmax(0,1fr))}
      .ss-shop .ss-stage{display:grid;gap:4px;padding:7px;outline:none!important;box-shadow:0 2px 0 var(--wt-edge,var(--pl-theme-line,#decfac))!important}
      .ss-shop .ss-stage-art{--ss-art-height:clamp(238px,69vw,344px);position:relative;isolation:isolate;touch-action:pan-y;overflow:hidden;border-radius:13px;border:1px solid var(--pl-theme-line,#decfac)}
      .ss-shop .ss-stage-art .tr-shop-scene,.ss-shop .ss-stage-art .ss-plush{height:var(--ss-art-height)}
      .ss-shop .ss-stage-art .tr-shop-scene[data-shop-side] .tr-pat{transform:scale(.92)}
      .ss-shop .ss-stage-art .tr-shop-scene[data-shop-side="left"] .tr-pat{left:38%}
      .ss-shop .ss-stage-art .tr-shop-scene[data-shop-side="right"] .tr-pat{left:10%}
      .ss-shop .ss-stage-art .tr-shop-scene .tr-piece[data-shop-featured="true"][data-room-item-scale="floor"]{width:34%;max-width:145px}
      .ss-shop .ss-stage-art .tr-shop-scene .tr-piece[data-shop-featured="true"][data-room-item-scale="floor"] svg{max-height:none}
      .ss-shop .ss-stage:focus-visible{outline:2px solid currentColor!important;outline-offset:2px}

      @media(min-width:800px){.ss-shop .ss-browser .ss-products{grid-template-columns:repeat(3,minmax(0,1fr))}}
      .ss-shop .ss-top h1{margin:0;font-family:Quicksand,Nunito,system-ui,sans-serif;color:var(--wt-ink,var(--pl-theme-ink));font-size:clamp(1.45rem,6vw,2rem);line-height:1.06}.ss-shop .ss-back{display:block;width:max-content;max-width:100%;padding-inline:3px;border:0;background:transparent;min-height:44px;font-size:.83rem}
      .ss-wallet{background:var(--pl-theme-soft,#f5ead6);border:1px solid var(--pl-theme-line,#decfac);border-radius:14px;padding:8px;font-weight:800}
      .ss-wallet{white-space:nowrap;background:var(--pl-theme-surface,#fff9ed);color:var(--pl-theme-ink,#473827)}#main-content .threadroom .ss-shop .ss-chips button[aria-pressed=true],#main-content .threadroom .ss-shop .ss-primary{background:var(--pl-theme-accent,#713d66)!important;color:var(--pl-theme-on-accent,#fff)!important;border-color:var(--pl-theme-accent,#713d66)!important}
      #main-content .threadroom .ss-shop .ss-primary{box-shadow:0 2px 0 color-mix(in srgb,var(--pl-theme-accent,#713d66) 68%,#21131d)}
      #main-content .threadroom .ss-shop .ss-switch button[aria-pressed=true]{background:var(--wt-tint,var(--pl-theme-soft,#f6dba8))!important;color:var(--wt-ink,var(--pl-theme-ink,#56382d))!important;border-color:var(--wt-stitch,var(--pl-theme-line,#decfac))!important}
      #main-content .threadroom .ss-shop .ss-switch button[aria-pressed=true]{text-decoration:underline;text-underline-offset:3px}
      .ss-switch,.ss-products{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.ss-switch{grid-template-columns:repeat(3,minmax(0,1fr))}.ss-switch>button{overflow-wrap:anywhere;line-height:1.12}
      .ss-stage{position:relative;border:1px solid var(--pl-theme-line,#d9c5a0);border-radius:17px;overflow:hidden;background:var(--pl-theme-surface,#fff9ed);scroll-margin-top:10px}
      .ss-preview-tag,.ss-stage .ss-expand{position:absolute;top:5px;z-index:4;background:var(--pl-theme-surface,#fff9ed);border-radius:11px;font-size:.78rem;padding:5px 8px;min-width:44px}
      .ss-preview-tag{left:6px}.ss-stage .ss-expand{right:6px;min-height:44px}
      .ss-plush{height:248px;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 48%,var(--pl-theme-soft,#eed9ed) 0,var(--pl-theme-surface,#fff7e5) 73%)}
      .ss-plush .pw-friend,.ss-plush .lp-character{display:block;width:193px;height:193px;position:relative}
      .ss-stage-note,.ss-spots,.ss-chips,.ss-utilities{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
      .threadroom .ss-position-marker{position:absolute;z-index:3;width:44px;height:44px;min-height:44px;border:2px dashed #89654b;border-radius:50%;background:#fff4d4;color:#523d2a;padding:0;font-size:1.3rem}
      .ss-stage-note{padding:1px 3px 5px;justify-content:space-between}.ss-stage-note small{font-size:.76rem;flex-basis:100%}.ss-stage-note .ss-floor-position{flex-basis:auto}.ss-stage-name{flex-basis:100%;font-family:Quicksand,Nunito,system-ui,sans-serif;font-size:clamp(1.2rem,4vw,1.55rem)!important;line-height:1.16}.ss-stage-price{font-size:.875rem;font-weight:800}
      .ss-spots{padding:0 7px 7px}.ss-spots button,.ss-chips button,.ss-utilities button{font-size:.78rem;padding:5px 8px;min-width:44px}
      .ss-chips,.ss-utilities{gap:5px}.ss-chip-label{text-transform:capitalize}
      .ss-products .ss-product{width:100%;display:grid;gap:4px;text-align:left;line-height:1.2;overflow-wrap:anywhere;padding:5px 5px 8px}
      .ss-product-art{display:grid;place-items:center;height:104px;overflow:hidden;border-radius:10px;background:var(--pl-theme-soft,#f4e3bc);color:#553e37;font-size:36px}
      .ss-products section:nth-child(4n+2) .ss-product-art{background:#e4e2f3}
      .ss-products section:nth-child(4n+3) .ss-product-art{background:#e4ecd2}
      .ss-products section:nth-child(4n+4) .ss-product-art{background:#f3ded9}
      .ss-product-art svg{width:100px;height:91px;display:block}
      .ss-product-label,.ss-product-price{padding-inline:3px}.ss-product-price{font-size:.76rem}
      #main-content .threadroom .ss-shop .ss-product[aria-pressed=true]{outline:2px solid #56704e;outline-offset:-3px;background:#fff6dc!important;color:#473827!important}
      #main-content .threadroom .ss-shop .ss-product[aria-pressed=true] small{color:#473827!important}
      .ss-shop .ss-purchase-layout{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px;padding:2px 1px 3px}
      .ss-purchase-layout>section{min-width:0;display:grid}.ss-purchase-layout>button{align-self:end}
      .ss-shop .ss-purchase-layout p{margin:0;font-weight:700;color:inherit;font-size:.8rem}
      .ss-shop .ss-purchase-layout .ss-confirm{justify-content:flex-start;flex-wrap:wrap}
      .ss-purchase-layout .ss-confirm{display:flex;gap:5px;align-items:center}.ss-purchase-layout button{margin:0;font-size:.85rem}
      .ss-purchase-layout small,.ss-shop .ss-help{font-size:.76rem}.ss-shop .ss-help{margin:0}.ss-stage strong{font-size:.91rem}
      .ss-expand-dialog{width:min(92vw,520px);max-height:90vh;overflow:auto;border:1px solid var(--pl-theme-line,#d9c5a0);border-radius:20px;background:var(--pl-theme-surface,#fff9ed);color:inherit;padding:12px}
      .ss-expand-dialog::backdrop{background:#39283780}.ss-expand-dialog .ss-plush,.ss-expand-dialog .tr-shop-scene{height:255px}.ss-expand-dialog .ss-plush .pw-friend,.ss-expand-dialog .ss-plush .lp-character{height:201px;width:201px}
      @media(max-width:390px){.ss-shop .ss-top h1{font-size:1.42rem}.ss-wallet{font-size:.8rem}.ss-shop .ss-browse{font-size:.8rem;padding-inline:7px}.ss-product-label{font-size:.82rem}}
    `}</style>
    <header className="ss-top"><div><button type="button" className="ss-back" onClick={onBack||(()=>setTab("Rewards"))}>‹ {backLabel}</button><h1>Stitch Shop</h1></div>
      <div className="ss-wallet" role="status">{ready?balance+" Stitches":"Balance unavailable"}</div>
    </header>
    <div className="ss-switch" role="group" aria-label="Shop catalog">
      <button type="button" aria-pressed={!collection&&mode==="wear"} disabled={verifying} onClick={()=>changeMode("wear")}>For Plush</button>
      <button type="button" aria-pressed={!collection&&mode==="room"} disabled={verifying} onClick={()=>changeMode("room")}>For the room</button>
      <button type="button" aria-pressed={seasonalOnly} disabled={verifying} onClick={()=>{setCollection("");setSeasonalOnly(!seasonalOnly);setGroup("");setChosen(null);setPosition("");setLimit(4);setReview(null);setNotice("");}}>Seasonal</button>
    </div>
    <div className="ss-chips" role="group" aria-label="Shop collections and owned items">
      <button type="button" aria-pressed={!!collection} disabled={verifying} onClick={()=>pickCollection(collection?"":PLUS_SHOP_COLLECTIONS[0][0])}>Plus collections</button>
      <button type="button" aria-pressed={showOwnedOnly} disabled={verifying} onClick={()=>{setShowOwnedOnly(v=>!v);setReview(null);setLimit(4)}}>My items</button>
      {collection&&PLUS_SHOP_COLLECTIONS.map(([key,label])=><button key={key} type="button" disabled={verifying} aria-pressed={collection===key} onClick={()=>pickCollection(key)}>{label}</button>)}
    </div>
    <div className="ss-stage" ref={stage} data-no-page-swipe="" role="group" aria-label={name?"Preview: "+name:"Shop preview"} tabIndex={0}
      onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();browseBy(e.key==="ArrowLeft"?-1:1)}}}>
      <div className="ss-stage-art" onPointerDown={startSwipe} onPointerUp={endSwipe} onPointerCancel={()=>{gesture.current=null}} onPointerLeave={()=>{gesture.current=null}}
        onClickCapture={e=>{if(swipeClick.current){e.preventDefault();e.stopPropagation()}}}>
        <span className="ss-preview-tag">Preview only</span><button ref={enlarge} type="button" className="ss-expand" onClick={()=>setExpanded(true)}>Expand preview</button>
        {previewArtwork()}
      </div>
    {items.length>0&&<div className="ss-move" role="group" aria-label="Browse item previews">
      <button type="button" aria-label="Previous item" aria-disabled={itemIndex<=0||verifying||reviewOpen} onClick={()=>browseBy(-1)}>‹</button>
      <p><strong>{itemIndex+1} of {items.length}</strong>{items.length>1?" · Swipe to browse":""}</p>
      <button type="button" aria-label="Next item" aria-disabled={itemIndex>=items.length-1||verifying||reviewOpen} onClick={()=>browseBy(1)}>›</button>
    </div>}
      <div className="ss-stage-note" aria-live="polite"><strong className="ss-stage-name">{name??(viewMode==="wear"?"On your Plush":"In your room")}</strong>
        {item&&<span className="ss-stage-price">{owned?"Owned":cost+" Stitches"}{plusItem?" · Plus":""}{seasonalLabel(id,SHOP_DETAILS[id])?" · "+seasonalLabel(id,SHOP_DETAILS[id]):""}</span>}
        {retained?<small>{"Keeps your "+roomWearable(retained)?.[1]}</small>:replaced?<small>{"Would replace your "+replaced}</small>:
          spot?<small className={displaces?undefined:"ss-floor-position"}>{spot}{displaces?" · Preview puts the other item away":""}</small>:null}
      </div>
    {!items.length&&<p>{showOwnedOnly?"Nothing you own in this group yet.":seasonalOnly?"No seasonal items to show here. Try the other shop category or turn off Seasonal.":"Nothing to browse in this group. Try All or turn off the balance filter."}</p>}
    <div className="ss-purchase-layout">
    {item?<section aria-label={"Selected item: "+name}>
      {!owned&&ready&&balance<cost&&<p>{cost-balance} more Stitches needed</p>}
      {owned&&<p>Yours · No cost to use</p>}
      {owned?<button type="button" onClick={()=>showOwned(id)}>{viewMode==="wear"?"Try on in My Plush":"Preview placement in My Plush"}</button>:verifying?
        <span role="status">Checking Plus…</span>:plusItem&&!plusAllowed?
        <button ref={plusLaunch} type="button" className="ss-primary" onClick={()=>{setReview(null);setPlansOpen(true)}}>{plusPlansAvailable(plusUser)?"See Plus plans":"About Plus"}</button>:ready&&balance>=cost?
        reviewOpen?<div className="ss-confirm"><button type="button" onClick={()=>{setReview(null);requestAnimationFrame(()=>buyButton.current?.focus())}}>Cancel</button>
          <button type="button" className="ss-primary" ref={confirmButton} onClick={purchase}>Spend {cost} stitches</button></div>:
        <button type="button" className="ss-primary" ref={buyButton} onClick={()=>setReview({id,balance})}>Buy for {cost} Stitches</button>:
        <button type="button" disabled={!ready} aria-pressed={saved.goal===id} onClick={toggleGoal}>{!ready?"Unavailable":saved.goal===id?"Remove goal":"Save as goal"}</button>}
    </section>:<div/>}
      <button type="button" className="ss-browse" aria-expanded={browseAll} aria-controls={browseAll?descriptionId+"-grid":undefined} onClick={toggleBrowse}>{browseAll?"Hide item grid":"Browse all"}</button>
    </div>
    {notice&&<p role="status" className="ss-help">{notice}</p>}
    </div>
    {collection&&<p className="ss-help">Preview it on Plush or in your room. No Stitches spent.</p>}
    {seasonalOnly&&<p className="ss-help">Available to buy in season. Use what you own all year.</p>}
    {rainyDayInSeason(date)&&<button type="button" className="ss-season-preview" onClick={()=>{
      const now=shopDate();setDate(now);if(rainyDayInSeason(now))setTab(RAINY_DAY_PREVIEW.tab);
    }}>Preview the Rainy Day collection</button>}
    {browseAll&&<section className="ss-browser" id={descriptionId+"-grid"} aria-label="Browse all items">
      <h2 ref={browseHeading} tabIndex={-1}>Browse items</h2>
    {!collection&&<div className="ss-chips" role="group" aria-label="Item filters">
      {(mode==="wear"?WARDROBE_GROUPS:roomFilters).map(([key,label])=><button key={key} type="button" aria-pressed={group===key} onClick={()=>{setGroup(key);setChosen(null);setLimit(4);setPosition("");setReview(null)}}>{label}</button>)}
    </div>}
    <div className="ss-products">
      {items.slice(0,limit).map(([key,label,icon,price])=><section key={key} aria-label={label}>
        <button type="button" className="ss-product" aria-label={"Preview "+label} aria-describedby={descriptionId+"-"+key} disabled={verifying} aria-pressed={id===key} onClick={()=>selectItem(key)}>
          <span className="ss-product-art"><ProductArt id={key} icon={icon}/></span><strong className="ss-product-label">{label}</strong>
          <small className="ss-product-price" id={descriptionId+"-"+key}>{have(key)?key===saved.wear||key===saved.wearExtra?"Owned · Wearing":"Owned":price+" Stitches"}{!have(key)&&price>=275&&SHOP_DETAILS[key]&&!SHOP_DETAILS[key].plusCollection&&!SHOP_DETAILS[key].season?" · Save-up item":""}{SHOP_DETAILS[key]?.plusCollection&&!have(key)?" · Plus member item":""}{seasonalLabel(key,SHOP_DETAILS[key])&&<span className="ss-chip-label"> · {seasonalTones[seasonalLabel(key,SHOP_DETAILS[key])]||seasonalLabel(key,SHOP_DETAILS[key])}</span>}</small>
        </button>
      </section>)}
    </div>
      {items.length>limit&&<button type="button" onClick={()=>setLimit(v=>v+8)}>Show more items</button>}
    </section>}
    <details className="rh-breakdown ss-more"><summary>More shop options</summary>
    <div className="ss-utilities">
      <label className="tr-choice"><input type="checkbox" checked={affordable} onChange={e=>{setAffordable(e.target.checked);setLimit(4);setReview(null)}}/>Within my balance</label>
    </div>
    {goal&&<details className="rh-breakdown"><summary>Saving for {goal[1]}</summary><Goal room={room} goal={goal}/>
      {seasonOpen(goal[0])&&<button type="button" onClick={showGoal}>Show goal</button>}
      <button type="button" disabled={!ready} onClick={()=>{if(commitReward(old=>({...old,goal:null,goalInfo:null})))setNotice("Goal removed. Your balance is unchanged.")}}>Clear goal</button>
    </details>}
    </details>
    <p className="ss-help">First activity: +20. Finished steps: +10 each, up to five a day. Seasonal items return in season and stay yours once bought.</p>
    <button type="button" onClick={()=>setTab("Workshop")}>Craft an item</button>
    {plansOpen&&<PlusPlansSheet user={plusUser} supabaseClient={roomSceneClient} onClose={()=>{setPlansOpen(false);requestAnimationFrame(()=>{if(plusLaunch.current)plusLaunch.current.focus();else buyButton.current?.focus()})}}/>}
    {expanded&&<dialog ref={dialog} className="ss-expand-dialog" aria-label="Expanded shop preview" onClose={()=>{setExpanded(false);enlarge.current?.focus()}}>
      <button type="button" autoFocus onClick={()=>dialog.current?.close()}>Close preview</button>
      {previewArtwork()}{placementControls()}<p>{name||"Preview"} · Nothing saved or spent.</p>
    </dialog>}
  </div>;
}
