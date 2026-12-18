import { RoomContext } from "./companion-contexts.js";
import { BADGE_STITCHES } from "../room-model.mjs";
import {availableInShop, seasonalLabel, shopDate} from "../stitch-shop-rules.mjs";
import {SHOP_DETAILS} from "../stitch-shop-catalog.mjs";
import { CharmShelf } from "./keepsakes.jsx";

const earnLabels={
  day:"First activity",steps:"Completed steps",hello:"Check-in",calm:"Calm moment",
  journal:"Reflection",adventure:"Room adventure",returning:"Welcome back",week:"Fourth day this week"
};

function StitchHistory({room}) {
  const [limit,setLimit]=React.useState(7);
  const raw=room.saved.purchaseLog;
  const purchases=Array.isArray(raw)?raw.filter(p=>typeof p?.date==="string" && typeof p.id==="string" && Number.isSafeInteger(p.cost)&&p.cost>0):[];
  const earlier=(room.saved.spent||0)-purchases.reduce((sum,p)=>sum+p.cost,0);
  const entries=[...(room.stats.activityReceipts||[]),...purchases].sort((a,b)=>b.date.localeCompare(a.date));
  return <details className="rh-breakdown garden-history">
    <summary>Stitch history</summary>
    <p>Activity and purchases on this device. Badge bonuses are counted separately.</p>
    {entries.length===0&&<p>No dated activity yet.</p>}
    <dl>{entries.slice(0,limit).map((entry,i)=><div key={entry.date+"-"+i}>
      <dt><time dateTime={entry.date}>{entry.date}</time><br/>{entry.id?"Shop · "+entry.id.replace(/[-_]/g," "):"Activity"}</dt>
      <dd>{entry.id?"−"+entry.cost:"+"+entry.amount}</dd>
    </div>)}</dl>
    {entries.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+14)}>Show earlier days</button>}
    {earlier>0&&<p>Earlier purchases without dates · −{earlier}</p>}
    {room.badges>0&&<p>Badge bonuses · +{room.badges*BADGE_STITCHES}</p>}
    <strong>Balance · {room.balance}</strong>
  </details>;
}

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

export function Goal({goal,room}) {
  const [id,name,icon,cost]=goal;
  const inSeason=availableInShop(id,SHOP_DETAILS[id],shopDate());
  return <div className="rh-goal">
    <strong>{icon} {name}</strong>
    <progress aria-label={"Saving for "+name} max={cost} value={Math.min(room.balance,cost)}/>
    <small>{!inSeason?"Returns in "+seasonalLabel(id,SHOP_DETAILS[id]):room.balance>=cost?"Ready in the shop · "+cost+" stitches":(cost-room.balance)+" more stitches to go"}</small>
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
          <div className="rh-top"><span className="tb-wallet-mark" aria-hidden="true">🧵</span>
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
        {ready&&<StitchHistory key={room.userId} room={room}/>}
        {ready&&!didCheck&&<RewardLink title={first?"Check in · +25 stitches":"Check in · +5 stitches"} action={room.onCheck}/>}
        {ready&&didCheck&&!allSteps&&<RewardLink title="See today’s steps" hint="Each finished step adds 10, up to five a day." action={()=>room.go("today")}/>}
        {collection.guardianGifts&&<RewardLink title="Guardian gifts" hint="Shared with your Guardian, separate from Stitches." action={room.visitGifts}/>}
      </section>
    </div>
  </div>;
}
