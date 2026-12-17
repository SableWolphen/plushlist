import { RoomContext } from "./companion-contexts.js";
import LivingPlush from "./living-plush.jsx";
import { Quilt, textile } from "./textiles.jsx";
import { quilts } from "../plushworld.mjs";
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

function Link({title,hint,action,art}) {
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

export function RewardHub({collection,goal,ownedCount}) {
  const room=React.useContext(RoomContext);
  const {stats,saved,receipt,failed,balance,setTab}=room;
  const q=quilts(stats.dates,saved);
  const crafted=saved.owned.filter(id=>textile(id)).length;
  const ready=!failed && Number.isSafeInteger(balance) && balance>=0;
  return <div className="rh-home">
    <section className="rh-wallet" aria-label="Stitches">
      <div className="rh-top">
        <div><h1>My rewards</h1>
          <strong role="status">{ready?balance+" stitches":"Balance unavailable"}</strong>
        </div>
        <LivingPlush happy={!!receipt.total}/>
      </div>
      <p>Check in or finish a step to earn stitches. Save them or decorate your room. No real money.</p>
      {ready && <Breakdown room={room}/>}
      {ready && goal && <Goal room={room} goal={goal}/>}
      {ready && !receipt.total && balance<25 && <button type="button" onClick={room.onCheck} className="tr-buy">Check in for 25+ stitches</button>}
      <div className="tr-grid">
        <button type="button" className={ready && balance>=25?"tr-buy":""} onClick={()=>setTab("Shop")}>Open shop</button>
        <button type="button" onClick={()=>setTab("Workshop")}>Craft items</button>
      </div>
      {(ownedCount>0 || crafted>0) && <small>{ownedCount} shop {ownedCount===1?"item":"items"} · {crafted} crafted</small>}
    </section>

    <section className="rh-group" aria-labelledby="rh-keep">
      <h2 id="rh-keep">Yours to keep</h2>
      <p>These unlock without spending stitches. Breaks don’t reset your progress.</p>
      {!failed && <Link title="Memory Quilt" action={()=>setTab("Quilt")}
        art={<Quilt index={q.sewn} size={q.ready?5:q.progress}/>}
        hint={q.ready?"Choose the last patch and read your story":q.progress+" of 6 patches · One per active day, even on rest days"}/>}
      <Link title="Outfits" hint={collection.outfits+" to wear"+(collection.next?" · "+collection.next:"")} action={()=>collection.show("mascot")}/>
      <Link title="Badges" hint={collection.badges+" earned · "+BADGE_STITCHES+" stitches each"} action={()=>collection.show("badges")}/>
      <Link title="Memories" hint={collection.wins?"Revisit your little wins":"Your first little win will appear here"} action={()=>collection.show("wins")}/>
      {!failed && <Link title="My album" hint={"Level "+stats.level+" · Every 3 active days, your friendship grows"} action={()=>setTab("Journey")}/>}
    </section>
    <section className="rh-group" aria-label="More with your plush">
      <Link title="My room" hint="Dress your plush and place decorations" action={()=>setTab("Room")}/>
      <Link title="Adventures" hint="Explore the map and meet new friends" action={()=>setTab("World")}/>
      {collection.guardianGifts && <Link title="Guardian gifts" hint="Shared goals and treats, separate from stitches" action={room.visitGifts}/>}
    </section>
    <button type="button" onClick={()=>room.go("today")}>Back to Today</button>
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
    <section className="rh-group" aria-label="How your plush grows">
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
