import { RoomContext } from "./companion-contexts.js";
import LivingPlush from "./living-plush.jsx";
import { textile } from "./textiles.jsx";
import { BADGE_STITCHES } from "../room-model.mjs";
import { StitchSpend } from "./stitch-spend.jsx";

const earnLabels={
  day:"First activity",steps:"Completed steps",hello:"Check-in",calm:"Calm moment",
  journal:"Reflection",adventure:"Room adventure",returning:"Welcome back",week:"Fourth day this week"
};

function Breakdown({room}) {
  const {receipt,stats,badges,saved}=room;
  return <details className="rh-breakdown">
    <summary>{receipt.total?"+"+receipt.total+" from today’s activities":"How to earn stitches"}</summary>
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
    <span><strong>{title}</strong><small>{hint}</small></span>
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
  const startHere=ready&&first&&balance<25;
  return <div className="rh-home">
    <section className="rh-wallet" aria-label="Stitches">
      <div className="rh-top">
        <div><h1>Rewards</h1><strong role="status">{ready?balance+" stitches":"Balance unavailable"}</strong></div>
        <LivingPlush happy={!!receipt.total}/>
      </div>
      <p>Stitches are points you earn in PlushLife, not real money. Use them for outfits and room decorations, or save them for later.</p>
      {ready && goal && <Goal room={room} goal={goal}/>}
      {startHere && <button type="button" className="tr-buy" onClick={room.onCheck}>Check in · +25 stitches</button>}
      <button type="button" className={startHere?"":"tr-buy"} onClick={()=>setTab("Shop")}>Browse stitch shop</button>
    </section>

    <section className="rh-group rh-today" aria-labelledby="rh-today-title">
      <h2 id="rh-today-title">Today’s stitches</h2>
      {ready?<><p>{first?"One small action is enough to start. Your first check-in today adds 25 stitches.":didCheck?allSteps?"Your check-in and five steps counted. Your stitches are safe even if you take tomorrow off.":"Your check-in counted. You can stop here or earn 10 more per finished step, up to five a day.":"You’ve earned stitches today. A check-in adds 5 more, once per day."}</p>
        <Breakdown room={room}/>
        {!didCheck && !startHere && <button type="button" onClick={room.onCheck}>{first?"Check in · +25 stitches":"Check in · +5 stitches"}</button>}
        {didCheck && <button type="button" onClick={()=>room.go("today")}>See today’s steps</button>}
      </>:<p>Your earnings will show here when your balance becomes available.</p>}
    </section>
    <section className="rh-group" aria-label="Other rewards">
      <RewardLink title="Keepsakes in My Plush" hint="Wear earned looks or revisit badges and memories. No stitches needed." action={()=>setTab("Keepsakes")}/>
      <RewardLink title="Craft an item" hint="Choose your own fabric and print. Review the stitch cost first." action={()=>setTab("Workshop")}/>
      {collection.guardianGifts && <RewardLink title="Guardian gifts" hint="Shared with your Guardian, separate from stitches." action={room.visitGifts}/>}
    </section>
  </div>;
}

export function RewardShop({pieces,wearables,ownedLooks,goal,showOwned,onBuy}) {
  const room=React.useContext(RoomContext);
  const {saved,balance,failed,commitReward}=room;
  const [notice,setNotice]=React.useState("");
  const [lastBuy,setLastBuy]=React.useState(null);
  const [affordable,setAffordable]=React.useState(false);
  const ready=!failed && Number.isSafeInteger(balance) && balance>=0;
  const have=id=>saved.owned.includes(id)||ownedLooks.some(([key])=>id===key);
  const catalog=[...pieces,...wearables];
  const isLook=id=>wearables.some(([key])=>id===key);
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
    (category(id)===filter && (!affordable || cost<=balance || have(id))));
  function toggleGoal(id,cost,name){
    const remove=saved.goal===id;
    if(commitReward(old=>({...old,goal:remove?null:id,goalInfo:remove?null:{cost,name}})))
      setNotice(remove?"Goal removed. Your balance is unchanged.":"Saving for "+name+". No stitches spent.");
  }
  return <div className="rh-home">
    <section className="rh-group" aria-label="Stitch shop">
      <div className="tr-row"><h1>Stitch shop</h1><strong>{ready?balance+" stitches":"Balance unavailable"}</strong></div>
      <p>Review a cost before you spend. Saving a goal is free.</p>
      {ready && goal && <>
        <Goal room={room} goal={goal}/>
        <div className="tr-grid">
          <button type="button" onClick={()=>{setFilter(category(goal[0]));setAffordable(false);revealGoal(v=>v+1);}}>Show goal</button>
          <button type="button" onClick={()=>toggleGoal(goal[0],goal[3],goal[1])}>Clear goal</button>
        </div>
      </>}
      <div className="rh-filters" role="group" aria-label="Shop categories">
        {[["room","Decor & friends"],["wear","Wearables"],["season","Seasonal"],["owned","My items"]].map(([id,label])=>
          <button type="button" key={id} aria-pressed={id===filter} onClick={()=>setFilter(id)}>{label}</button>)}
      </div>
      {filter!=="owned" && ready && <label className="tr-choice"><input type="checkbox" checked={affordable} onChange={e=>setAffordable(e.target.checked)}/>Only show what I can use now</label>}
    </section>
    <div role="status">{notice}</div>
    {!items.length && <p>{filter==="owned"?"Items you get in this shop will appear here. Find crafted items in the workshop.":"Nothing in this group yet. Uncheck the filter to choose a goal."}</p>}
    <div className="rh-list">
      {items.map(([id,name,icon,cost])=>
        <section key={id} className="tr-card rh-item" aria-label={name}
          ref={id===goal?.[0]?reveal:null} tabIndex={id===goal?.[0]?-1:undefined}>
          <div className="rh-product"><span aria-hidden="true">{isLook(id)?<LivingPlush preview={id} happy/>:icon}</span>
            <div><strong>{name}</strong>
            <small>{have(id)?id===lastBuy?"Yours · "+balance+" stitches left":"Yours · No cost to use":!ready?cost+" stitches":balance<cost?cost+" stitches · "+(cost-balance)+" more needed":(balance-cost)+" left after this"}</small>
            {id==="mint" && !have(id) && <small>Also free at level 10</small>}</div>
          </div>
          {have(id)?<button type="button" onClick={()=>showOwned(id)}>{isLook(id)?"Choose outfit":"Place in room"}</button>:
            ready && balance>=cost?<StitchSpend name={name} cost={cost} balance={balance} onSpend={()=>{
              if(!room.buy(id,cost))return false;
              setLastBuy(id);
              setNotice(name+" is yours. "+(balance-cost)+" stitches left.");
              onBuy();
              return true;
            }}/>:
            <button type="button" disabled={!ready} aria-pressed={saved.goal===id} onClick={()=>toggleGoal(id,cost,name)}>{!ready?"Unavailable":saved.goal===id?"Remove goal":goal?"Switch goal":"Save as goal"}</button>}
        </section>)}
    </div>
    <button type="button" onClick={()=>room.setTab("Workshop")}>Open stitch workshop</button>
  </div>;
}
