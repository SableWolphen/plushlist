import { claimQuilt } from "../plushworld.mjs";
import { Quilt, quiltNames, patchNames, Swatch } from "./textiles.jsx";
import { ReadAloud } from "./read-aloud.jsx";

const tales=[
  ["The smallest patch","The little plush drew the last thread through a new patch. A tiny MARK caught the light.","“A little crooked,” said the moon through the window. “Just like me.” The plush lifted the corner. There was room for two."],
  ["A picnic after dark","A field mouse brought two blueberries to the picnic. The plush spread a quilt over the clover, with a MARK in one corner.","Every cricket took a turn singing. When the last one finished, all that was left was a small blue stain, right where the mouse had fallen asleep."],
  ["Post from the shore","The waves delivered a folded letter. Inside was a single grain of sand and a drawing of a MARK.","The plush shook the quilt out on the shore. A hundred grains of sand wrote back in little rings around its feet."],
  ["The traveling tent","The branches of a little tree made perfect tent poles. The plush tied up the quilt by its MARK.","A breeze carried the smell of cinnamon through the tent. By breakfast, the little tree had grown one perfect apple."],
  ["One more light","The campfire had grown sleepy. The plush reached for the quilt, tracing the shape of a MARK in the dark.","One firefly sat down. Then another. They spelled out a soft goodnight in pinpricks of gold."],
  ["A pocket of spring","All winter a seed slept under a quilt. Its little roof was a MARK sewn in bright thread.","When it woke, the plush opened the window. The seed lifted two green leaves to wave at the morning."]
];
function Blanket({index,room,claimable}) {
  const {saved,failed,commitReward}=room;
  const [notice,setNotice]=React.useState("");
  const patch=saved.patches?.[index];
  const worn=saved.blanket===index;
  const name=quiltNames[index%6]+" blanket";
  const text=tales[index%6].map(line=>line.replace("MARK",patchNames[patch]?.toLowerCase()||"little star"));
  return <details className="tr-card rh-blanket">
    <summary>{name} · {patch!=null?worn?"Ready for bedtime":"Yours to keep":"Ready to save"}</summary>
    <div className="rh-blanket-content">
      <Quilt index={index} patternId={patch} size={patch==null?5:6}/>
      {patch==null && <><p>This blanket was already earned. Pick a final color to keep it and save its story. No stitches needed.</p>
        <div className="rh-patch-choices">{patchNames.map((title,i)=><button type="button" key={title} disabled={failed} onClick={()=>{
          if(commitReward(old=>claimQuilt(old,index,i,claimable)))setNotice(name+" saved. No stitches spent.");
        }}><Swatch n={[59,3,29][i]}/> {title}</button>)}</div></>}
      {patch!=null&&<article>
        <h3>{text[0]}</h3><p>{text[1]}</p><p>{text[2]}</p>
        <ReadAloud text={text.join(" ")}/>
        <button type="button" aria-pressed={worn} disabled={failed} onClick={()=>{
          if(commitReward(old=>({...old,blanket:worn?null:index})))setNotice(worn?"Blanket put away. You still own it.":"Your plush will use this blanket when tucked in.");
        }}>{worn?"Put blanket away":"Use at bedtime"}</button>
      </article>}
      <p role="status">{notice}</p>
    </div>
  </details>;
}

export default function QuiltKeepsakes({room,archive}) {
  const {eligible,patches,partial}=archive;
  const [limit,setLimit]=React.useState(12);
  const newest=Math.max(eligible-1,patches[0]??-1);
  const indices=[];
  for(let index=newest;index>=0 && indices.length<limit;index--){
    if(index<eligible || patches.includes(index))indices.push(index);
    else {
      const previous=patches.find(patch=>patch<index);
      index=Math.max(eligible-1,previous??-1)+1;
    }
  }
  const total=eligible+patches.filter(index=>index>=eligible).length;
  return <section className="rh-group rh-keepsakes" aria-labelledby="rh-old-blankets">
    <h2 id="rh-old-blankets">Saved blankets &amp; patches</h2>
    <p>These are keepsakes from your old quilt. They’re yours to revisit, not a goal you have to finish.</p>
    {indices.map(index=><Blanket key={index} index={index} room={room} claimable={eligible}/>)}
    {total>indices.length && <button type="button" onClick={()=>setLimit(n=>n+12)}>Show more blankets</button>}
    {partial>0&&<div className="rh-patch-memento">
      <strong>{partial} saved {partial===1?"patch":"patches"} from earlier days</strong>
      <span className="rh-memento-row" role="img" aria-label={partial+" keepsake "+(partial===1?"patch":"patches")}>{Array.from({length:partial},(_,i)=><Swatch key={i} n={(eligible*7+[17,3,25,50,40][i])%72}/>)}</span>
      <small>Kept just as they are. No extra days needed.</small>
    </div>}
  </section>;
}
