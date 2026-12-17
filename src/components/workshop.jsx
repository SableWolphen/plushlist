import { StitchSpend } from "./stitch-spend.jsx";
import { fabrics, prints, cuts, textile, Textile } from "./textiles.jsx";
import LivingPlush from "./living-plush.jsx";

export function Tailor({room}){
  const {saved,buy,balance,commitReward,failed}=room;
  const [cut,setCut]=React.useState(0);
  const [tone,setTone]=React.useState(0);
  const [print,setPrint]=React.useState(0);
  const id="cloth-"+cut+"-"+(tone+print*12);
  const item=textile(id);
  const slot=cut<2?"accessory":"decor"+cut;
  const owned=saved.owned.includes(id);
  const worn=saved[slot]===id;
  const collection=saved.owned.map(textile).filter(Boolean);
  return <section className="pw-section">
    <div className="pw-row"><strong>My supplies</strong><strong>{failed || balance<0?"Balance unavailable":balance+" stitches"}</strong></div>
    <div className="pw-display">
      {cut<2?<span className="pw-friend"><LivingPlush/><Textile id={id}/></span>:<Textile id={id}/>}
      <strong>{item.title}</strong>
    </div>
    <label>Make a piece<select value={cut} onChange={e=>setCut(Number(e.target.value))}>{cuts.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select></label>
    <div className="pw-row">
      <label>Fabric<select value={tone} onChange={e=>setTone(Number(e.target.value))}>{fabrics.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select></label>
      <label>Print<select value={print} onChange={e=>setPrint(Number(e.target.value))}>{prints.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></label>
    </div>
    {owned?<button type="button" disabled={failed} aria-pressed={worn} onClick={()=>commitReward(old=>({...old,[slot]:worn?null:id}))}>{worn?"Put away":cut<2?"Wear this":"Place in my room"}</button>:
      failed || balance<0?<p>Crafting is paused until we can save your balance.</p>:
      balance<item.cost?<p>{item.cost} stitches · {item.cost-balance} more to craft</p>:
      <StitchSpend key={id} craft name={item.title} cost={item.cost} balance={balance} onSpend={()=>buy(id,item.cost)}/>}
    <p role="status">{owned?(worn?"In use · ":"Yours to keep · "):""}{collection.length} crafted {collection.length===1?"item":"items"}.</p>
    {collection.length>0&&<details><summary>My crafted pieces</summary><div className="pw-grid">{collection.map(piece=><button type="button" key={piece.id} onClick={()=>{setCut(piece.cut);setTone(piece.n%12);setPrint(Math.floor(piece.n/12));}}><Textile id={piece.id}/>{piece.title}</button>)}</div></details>}
    <button type="button" onClick={()=>room.setTab("Room")}>Go to My Plush</button>
  </section>;
}
