import { StitchSpend } from "./stitch-spend.jsx";
import { fabrics, prints, cuts, textile, Textile, Quilt, quiltNames, patchNames, Swatch } from "./textiles.jsx";
import { sew, quilts } from "../plushworld.mjs";
import LivingPlush from "./living-plush.jsx";
import { ReadAloud } from "./read-aloud.jsx";

const tales=[
  ["The smallest patch","The little plush drew the last thread through a new patch. A tiny MARK caught the light.","“A little crooked,” said the moon through the window. “Just like me.” The plush lifted the corner. There was room for two."],
  ["A picnic after dark","A field mouse brought two blueberries to the picnic. The plush spread a quilt over the clover, with a MARK in one corner.","Every cricket took a turn singing. When the last one finished, all that was left was a small blue stain, right where the mouse had fallen asleep."],
  ["Post from the shore","The waves delivered a folded letter. Inside was a single grain of sand and a drawing of a MARK.","The plush shook the quilt out on the shore. A hundred grains of sand wrote back in little rings around its feet."],
  ["The traveling tent","The branches of a little tree made perfect tent poles. The plush tied up the quilt by its MARK.","A breeze carried the smell of cinnamon through the tent. By breakfast, the little tree had grown one perfect apple."],
  ["One more light","The campfire had grown sleepy. The plush reached for the quilt, tracing the shape of a MARK in the dark.","One firefly sat down. Then another. They spelled out a soft goodnight in pinpricks of gold."],
  ["A pocket of spring","All winter a seed slept under a quilt. Its little roof was a MARK sewn in bright thread.","When it woke, the plush opened the window. The seed lifted two green leaves to wave at the morning."]
];
export function QuiltBook({room}){
  const {saved,stats,commitReward,failed}=room;
  const {count,left,progress,ready}=quilts(stats.dates,saved);
  const first=()=>{let i=0;while(i<count&&saved.patches?.[i]!=null)i++;return i;};
  const [choice,setChoice]=React.useState(null);
  const index=choice===null?first():Math.min(count,choice);
  const patch=saved.patches?.[index];
  const name=quiltNames[index%6]+" quilt";
  const text=tales[index%6].map(line=>line.replace("MARK",patchNames[patch]?.toLowerCase()));
  return <section className="pw-section" aria-label="Memory Quilt">
    <p>One patch per active day, even for a check-in, quiet pause or rest. Six patches make a blanket with its own story. No stitches needed.</p>
    <div className="pw-row"><strong>My quilt book</strong><small>{stats.dates.length} caring days</small></div>
    <div className="pw-quilt-preview">
      <Quilt index={index} patternId={patch} size={index>=count?progress:patch==null?5:6}/>
      <div><strong>{name}</strong><p>{index>=count?left+" more "+(left===1?"day":"days")+" to finish.":patch==null?"Choose the last patch.":patchNames[patch]+" patch · Yours to keep"}</p></div>
    </div>
    {index===count && count>0 && <button type="button" onClick={()=>setChoice(count-1)}>Revisit my last quilt</button>}
    {index<count && patch==null && <p>Pick your permanent design. You can fold the blanket away whenever you like.</p>}
    {index<count&&patch==null&&<div className="pw-three">{patchNames.map((title,i)=><button type="button" key={title} disabled={failed} onClick={()=>{
      if(commitReward(old=>({...old,...sew(old,index,i,count)})))setChoice(index);
    }}><Swatch n={[59,3,29][i]}/>{title}</button>)}</div>}
    {patch!=null&&<article className="pw-letter">
      <h3>{text[0]}</h3><p>{text[1]}</p><p>{text[2]}</p>
      <ReadAloud text={text.join(" ")}/>
      <button type="button" aria-pressed={saved.blanket===index} disabled={failed} onClick={()=>commitReward(old=>({...old,blanket:old.blanket===index?null:index}))}>{saved.blanket===index?"Fold this blanket":"Use at bedtime"}</button>
    </article>}
    {count>0&&<div className="pw-row">
      <button type="button" disabled={index===0} onClick={()=>setChoice(index-1)}>Previous</button>
      <small>Quilt {index+1}</small>
      <button type="button" disabled={index===count} onClick={()=>setChoice(index+1)}>Next</button>
    </div>}
    {ready&&patch!=null&&<button type="button" onClick={()=>setChoice(null)}>Finish another quilt</button>}
  </section>;
}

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
    <button type="button" onClick={()=>room.setTab("Room")}>Visit my room</button>
  </section>;
}
