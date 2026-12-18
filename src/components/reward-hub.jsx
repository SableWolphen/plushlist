import { RoomContext } from "./companion-contexts.js";
import LivingPlush from "./living-plush.jsx";
import { WardrobePlush } from "./wardrobe-plush.jsx";
import { WARDROBE_GROUPS, roomWearable } from "../room-wardrobe.mjs";
import { BADGE_STITCHES } from "../room-model.mjs";
import { StitchSpend } from "./stitch-spend.jsx";
import { CharmShelf } from "./keepsakes.jsx";

const earnLabels={
  day:"First activity",steps:"Completed steps",hello:"Check-in",calm:"Calm moment",
  journal:"Reflection",adventure:"Room adventure",returning:"Welcome back",week:"Fourth day this week"
};

function Breakdown({room}) {
  const {receipt,stats,badges,saved}=room;
  return <details className="rh-breakdown">
    <summary>How I earned Stitches{receipt.total>0&&<small>{"+"+receipt.total+" from today’s activities"}</small>}</summary>
    {receipt.total>0 && <dl>{Object.entries(receipt.credits).filter(([,value])=>value>0).map(([key,value])=>
      <div key={key}><dt>{earnLabels[key]}</dt><dd>+{value}</dd></div>)}</dl>}
    <dl>
      <div><dt>All activities</dt><dd>{stats.earned-badges*BADGE_STITCHES}</dd></div>
      <div><dt>All badge bonuses</dt><dd>+{badges*BADGE_STITCHES}</dd></div>
      <div><dt>Spent</dt><dd>{saved.spent?"−"+saved.spent:"0"}</dd></div>
      <div><dt>Available</dt><dd>{room.balance}</dd></div>
    </dl>
    <p>Badges add {BADGE_STITCHES} each, counted separately from daily activities.</p>
    <details open={!receipt.total}><summary>What earns stitches?</summary>
      <dl>
        <div><dt>First activity of the day, including rest or focus</dt><dd>+20</dd></div>
        <div><dt>Each step, up to five a day</dt><dd>+10</dd></div>
        <div><dt>Daily reflection</dt><dd>+10</dd></div>
        <div><dt>Check-in, calm moment or room adventure, once each per day</dt><dd>+5 each</dd></div>
        <div><dt>Fourth active day in a week</dt><dd>+50</dd></div>
        <div><dt>Returning after two days away or more</dt><dd>+10</dd></div>
      </dl>
    </details>
  </details>;
}

export function RewardLink({title,hint,action,art}) {
  return <button type="button" className="rh-link" onClick={action}>
    {art && <span aria-hidden="true" className="rh-art">{art}</span>}
    <span><strong>{title}</strong>{hint&&<small>{hint}</small>}</span>
    <span aria-hidden="true">›</span>
  </button>;
}

function Goal({goal,room}) {
  const [,name,icon,cost]=goal;
  return <div className="rh-goal">
    <strong>{icon} {name}</strong>
    <progress aria-label={"Saving for "+name} max={cost} value={Math.min(room.balance,cost)}/>
    <small>{room.balance>=cost?"Ready in the shop · "+cost+" stitches":(cost-room.balance)+" more stitches to go"}</small>
  </div>;
}

export function RewardHub({collection,goal}) {
  const room=React.useContext(RoomContext);
  const {receipt,failed,balance,setTab}=room;
  const ready=!failed && Number.isSafeInteger(balance) && balance>=0;
  const first=!receipt.total;
  const didCheck=!!receipt.credits.hello;
  const allSteps=receipt.credits.steps>=50;
  return <div className="rh-home">
    <header className="tb-heading"><small>EARN · CLAIM · SPEND</small><h1>Rewards</h1>
      <p>Stitches are points, not money. Spend them only if you want to.</p>
    </header>
    <div className="tb-stage">
      <div className="tb-stage-main">
        <section className="rh-wallet" aria-label="Stitches">
          <div className="rh-top"><span className="tb-wallet-mark" aria-hidden="true">✦</span>
            <div><small>YOUR BALANCE</small><strong role="status">{ready?balance+" Stitches":"Balance unavailable"}</strong></div>
          </div>
          {ready && goal && <Goal room={room} goal={goal}/>}
        </section>
        <CharmShelf/>
      </div>
      <section className="tb-doors" aria-label="Earn or spend Stitches">
        <small className="tb-eyebrow">IN THIS SPACE</small>
        <RewardLink title="Shop with Stitches" art="✧" action={()=>setTab("Shop")}/>
        <RewardLink title="Outfit progress" hint="See your next earned look" art="✿" action={()=>collection.show("mascot")}/>
        <div className="rh-today">
          {ready?<Breakdown room={room}/>:<p>Your earnings will show here when your balance becomes available.</p>}
        </div>
        {ready&&!didCheck&&<RewardLink title={first?"Check in · +25 stitches":"Check in · +5 stitches"} action={room.onCheck}/>}
        {ready&&didCheck&&!allSteps&&<RewardLink title="See today’s steps" hint="Each finished step adds 10, up to five a day." action={()=>room.go("today")}/>}
        {collection.guardianGifts&&<RewardLink title="Guardian gifts" hint="Shared with your Guardian, separate from Stitches." action={room.visitGifts}/>}
      </section>
    </div>
  </div>;
}

function OutfitTryOn({item,owned,onClose,children}) {
  const dialog=React.useRef(null), title=React.useId(), close=React.useRef(null);
  React.useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    close.current?.focus({preventScroll:true});
    return ()=>{if(node.open)node.close();};
  },[]);
  return <dialog className="rh-wardrobe-try" aria-labelledby={title} aria-modal="true" ref={dialog} onClose={onClose}>
    <header className="rh-try-header">
      <div><small>WEARABLES · FREE PREVIEW</small><h2 id={title}>{item[1]}</h2></div>
      <button ref={close} type="button" onClick={()=>dialog.current?.close()}>Close try-on</button>
    </header>
    <div className="rh-try-plush"><WardrobePlush preview={item[0]} happy/></div>
    <p>{owned?"Yours · No cost to use":"Preview only. No Stitches spent."}</p>
    {children}
  </dialog>;
}

export function RewardShop({pieces,wearables,ownedLooks,goal,showOwned,onBuy}) {
  const room=React.useContext(RoomContext);
  const {saved,balance,failed,commitReward}=room;
  const [notice,setNotice]=React.useState("");
  const [lastBuy,setLastBuy]=React.useState(null);
  const [affordable,setAffordable]=React.useState(false);
  const [wearFilter,setWearFilter]=React.useState("");
  const [trying,setTrying]=React.useState(null);
  const [tryFailed,setTryFailed]=React.useState(false);
  const trigger=React.useRef(null);
  const closeTry=()=>{setTrying(null);trigger.current?.focus({preventScroll:true});};
  const ready=!failed && Number.isSafeInteger(balance) && balance>=0;
  const have=id=>saved.owned.includes(id)||ownedLooks.some(([key])=>id===key);
  const catalog=[...pieces,...wearables];
  const isLook=id=>!!roomWearable(id);
  const category=id=>isLook(id)?"wear":id.startsWith("season")?"season":"room";
  const [filter,setFilter]=React.useState(()=>goal?category(goal[0]):"room");
  const reveal=React.useRef(null);
  const [request,revealGoal]=React.useState(0);
  React.useEffect(()=>{
    if(!request)return;
    reveal.current?.focus({preventScroll:true});
    reveal.current?.scrollIntoView({block:"center"});
  },[request]);
  const items=catalog.filter(([id,,,cost])=>filter==="owned"?have(id):
    (category(id)===filter && (filter!=="wear"||!wearFilter||roomWearable(id)?.[4]===wearFilter) && (!affordable || cost<=balance || have(id))));
  function toggleGoal(id,cost,name){
    const remove=saved.goal===id;
    if(commitReward(old=>({...old,goal:remove?null:id,goalInfo:remove?null:{cost,name}})))
      setNotice(remove?"Goal removed. Your balance is unchanged.":"Saving for "+name+". No stitches spent.");
  }
  function spend(id,cost,name){
    if(!room.buy(id,cost)){
      if(trying)setTryFailed(true);
      return false;
    }
    setTryFailed(false);
    setLastBuy(id);
    setNotice(name+" is yours. "+(balance-cost)+" stitches left.");
    onBuy();
    return true;
  }
  function purchaseControls([id,name,,cost]){
    if(have(id))return <button type="button" onClick={()=>{if(trying)closeTry();showOwned(id);}}>Use in My Plush</button>;
    return ready&&balance>=cost?<StitchSpend key={id} name={name} cost={cost} balance={balance} onSpend={()=>spend(id,cost,name)}/>:
      <button type="button" disabled={!ready} aria-pressed={saved.goal===id} onClick={()=>toggleGoal(id,cost,name)}>{!ready?"Unavailable":saved.goal===id?"Remove goal":goal?"Switch goal":"Save as goal"}</button>;
  }
  return <div className="rh-home">
    <header className="tb-heading"><small>REWARDS · SHOP</small><h1>Stitch shop</h1><p>Each price is shown before you spend. You can also save for later.</p></header>
    <section className="rh-group" aria-label="Stitch shop options">
      <strong>{ready?balance+" Stitches available":"Balance unavailable"}</strong>
      {ready && goal && <>
        <Goal room={room} goal={goal}/>
        <div className="tr-grid">
          <button type="button" onClick={()=>{setFilter(category(goal[0]));setWearFilter("");setAffordable(false);revealGoal(v=>v+1);}}>Show goal</button>
          <button type="button" onClick={()=>toggleGoal(goal[0],goal[3],goal[1])}>Clear goal</button>
        </div>
      </>}
      <div className="rh-filters" role="group" aria-label="Shop categories">
        {[["room","Decor & friends"],["wear","Wearables"],["season","Seasonal"],["owned","My items"]].map(([id,label])=>
          <button type="button" key={id} aria-pressed={id===filter} onClick={()=>{setFilter(id);if(id==="wear")setWearFilter("");}}>{label}</button>)}
      </div>
      {filter==="wear"&&<div className="rh-filters rh-wardrobe-filters" role="group" aria-label="Wearable styles">
        {WARDROBE_GROUPS.map(([id,label])=><button key={id} type="button" aria-pressed={wearFilter===id} onClick={()=>setWearFilter(id)}>{label}</button>)}
      </div>}
      {filter!=="owned" && ready && <label className="tr-choice"><input type="checkbox" checked={affordable} onChange={e=>setAffordable(e.target.checked)}/>Only show what I can use now</label>}
    </section>
    <div role="status">{notice}</div>
    {!items.length && <p>{filter==="owned"?"Items you get in this shop will appear here. Find crafted items in the workshop.":"Nothing in this group yet. Uncheck the filter to choose a goal."}</p>}
    <div className="rh-list tb-shop">
      {items.map(([id,name,icon,cost])=>
        <section key={id} className="tr-card rh-item" aria-label={name}
          ref={id===goal?.[0]?reveal:null} tabIndex={id===goal?.[0]?-1:undefined}>
          <div className="rh-product"><span aria-hidden="true">{isLook(id)?<WardrobePlush preview={id} happy/>:icon}</span>
            <div><strong>{name}</strong>
            <small>{have(id)?id===lastBuy?"Yours · "+balance+" stitches left":"Yours · No cost to use":
              isLook(id)?cost+" Stitches":!ready?cost+" stitches":balance<cost?cost+" stitches · "+(cost-balance)+" more needed":(balance-cost)+" left after this"}</small>
            {!have(id)&&isLook(id)&&ready&&balance<cost&&<small>{cost-balance} more to go</small>}
            {id==="mint" && !have(id) && <small>Also free at level 10</small>}</div>
          </div>
          {isLook(id)&&filter!=="owned"?<button type="button" aria-label={"Try on free: "+name} onClick={e=>{
            trigger.current=e.currentTarget;
            setNotice("");
            setTryFailed(false);
            setTrying(wearables.find(look=>look[0]===id));
          }}>Try on free</button>:purchaseControls([id,name,icon,cost])}
        </section>)}
    </div>
    {trying&&<OutfitTryOn item={trying} owned={have(trying[0])} onClose={closeTry}>
      {!have(trying[0])&&<strong>{trying[3]} Stitches{ready&&balance<trying[3]?" · "+(trying[3]-balance)+" more needed":""}</strong>}
      <p role="status">{notice}</p>
      {tryFailed&&!ready&&<p role="alert">This attempt did not spend any Stitches. Reopen My Plush to check your balance.</p>}
      {purchaseControls(trying)}
    </OutfitTryOn>}
    <button type="button" onClick={()=>room.setTab("Workshop")}>Craft an item</button>
  </div>;
}
