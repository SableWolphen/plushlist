// All activities stay local and available immediately, regardless of level.
import { ReadAloud } from "./read-aloud.jsx";
import { CareGuide } from "./wellness-guide.jsx";
import { RoomContext } from "./companion-contexts.js";
import LivingPlush from "./living-plush.jsx";
const needs=[
  ["I need comfort","Pull the quilt up around your plush. You can take a minute here.","Blanket"],
  ["I’m overwhelmed","Set one thing down. Follow the movement at your own pace or just watch.","Breathe"],
  ["I feel little","Find something familiar and soft. Pick a color for the petals.","Color"],
  ["I can’t sleep","Let the last thing on your list wait. Pick a short bedtime story.","Story"],
  ["I can’t focus","Choose one pair of matching shapes. Nothing else needs your attention just now.","Pairs"],
  ["I need to eat","What sounds easy? Pick a snack or a meal you already have.","Pause"],
  ["I need water","Grab a drink if you want one. Your list can wait.","Pause"],
  ["I need to get clean","Choose one small start, like washing your hands or setting out a clean towel.","Pause"],
  ["I need someone","Ask a trusted person for a little company. You choose what to share.","Guardian"],
  ["I’m having a hard day","Choose a kind sentence to keep nearby.","Kind words"],
  ["I want to relax","Blend a little rain, wind or a soft tone.","Sounds"],
  ["I feel stiff","Get comfortable first. Try an easy stretch or rest instead.","Stretch"]
];
const words=["I’m allowed to start small.","A break can be part of my plan.","I can ask for company.","It’s okay to change my mind.","This is one moment in a much bigger story.","I can leave something for tomorrow."];
const tales=[
  ["The button moon","found a button at the very bottom of the sewing basket. Round as a saucer, it shone blue in the dark.","“You must belong to the sky,” whispered the plush. Together they climbed a ladder made of folded towels.","There was a little gap in the clouds. The button slipped right in. Moonlight spilled over the quilt and lit the way back to bed."],
  ["The late train","heard a tiny whistle under the pillow. A train of walnut shells waited on a ribbon track.","The conductor punched two holes in a leaf. “One ticket to the quietest place I know.” Out the window, sleepy houses turned into fields of stars.","When the train stopped, the platform felt soft and familiar. It was the other side of the pillow, still cool and waiting."],
  ["A pocket of rain","found a rain cloud curled up in a coat pocket. It had been trying to make a rainbow all day.","They sat by the window, sharing a blanket and listening to the taps on the glass. The taps grew farther and farther apart.","Just before the last drop fell, a streetlamp shone through it. Seven tiny colors appeared on the wall. The little cloud was already asleep."]
];
export function Story({name}){
  const [index,setIndex]=React.useState(0);
  const [page,setPage]=React.useState(1);
  return <div className="tr-card">
    <label>Choose a story <select value={index} onChange={e=>{setPage(1);setIndex(Number(e.target.value))}}>{tales.map(([title],i)=><option key={title} value={i}>{title}</option>)}</select></label>
    <ReadAloud text={"Your plush "+tales[index].slice(1).join(" ")}/>
    <p aria-live="polite">{page===1?name+" ":""}{tales[index][page]}</p>
    <div className="tr-row"><button type="button" disabled={page===1} onClick={()=>setPage(page-1)}>Back</button><span>{page} / 3</span><button type="button" onClick={()=>setPage(page%3+1)}>{page===3?"Read again":"Next"}</button></div>
  </div>;
}

function Pairs(){
  const deal=()=>{
    const items=Array.from("🌷⭐🍓☁🌷⭐🍓☁");
    for(let i=items.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[items[i],items[j]]=[items[j],items[i]]}
    return items;
  };
  const [cards,setCards]=React.useState(deal);
  const [found,setFound]=React.useState([]);
  const [shown,setShown]=React.useState([]);
  React.useEffect(()=>{
    if(shown.length!==2)return;
    const [a,b]=shown;
    const same=cards[a]===cards[b];
    const timer=setTimeout(()=>{if(same)setFound(done=>[...done,a,b]);setShown([])},same?350:1150);
    return ()=>clearTimeout(timer);
  },[shown,cards]);
  return <div className="tr-card" data-no-page-swipe="">
    <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6}}>
      {cards.map((card,i)=>{
        const visible=found.includes(i)||shown.includes(i);
        return <button key={i} type="button" style={{fontSize:23}} aria-label={"Card "+(i+1)+(visible?" "+card:" face down")} disabled={visible||shown.length===2} onClick={()=>setShown(prev=>[...prev,i])}>{visible?card:"?"}</button>;
      })}
    </div>
    <span role="status">{found.length===8?"All four pairs found!":found.length/2+" of 4 pairs"}</span>
    <button type="button" onClick={()=>{setCards(deal());setFound([]);setShown([])}}>Shuffle</button>
  </div>;
}
const colors=[["Rose","#ee9aab"],["Sky","#89c8ed"],["Leaf","#91cfaa"],["Sun","#ffcd58"],["Lilac","#c9aaec"],["Erase","#fff"]];
function Color({saved,update}){
  const [paint,setPaint]=React.useState(colors[0][1]);
  const [pattern,setPattern]=React.useState(saved.flower||{});
  const [done,setDone]=React.useState(false);
  const color=i=>{setPattern(old=>({...old,[i]:paint}));setDone(false)};
  return <div className="tr-card">
    <div className="tr-row">{colors.map(([name,c])=><button type="button" key={c} aria-pressed={paint===c} onClick={()=>setPaint(c)}><span style={{display:"inline-block",borderRadius:20,width:12,height:12,background:c,border:"1px solid currentColor"}}/> {name}</button>)}</div>
    <svg viewBox="0 0 220 220" style={{width:"100%",maxWidth:285,justifySelf:"center"}} stroke="#775375" strokeWidth="2">
      {Array.from({length:8},(_,i)=><ellipse key={i} tabIndex="0" role="button" aria-label={"Petal "+(i+1)} transform={"rotate("+i*45+" 110 110)"} cx="110" cy="49" rx="22" ry="40" fill={pattern[i]||"#fff"} onClick={()=>color(i)} onKeyDown={e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();color(i)}}}/>)}
      <circle cx="110" cy="110" r="31" fill="#ffe29b"/><path d="M97 105v4m26-4v4m-22 8q9 8 18 0" fill="none" strokeLinecap="round" strokeWidth="4"/>
    </svg>
    <button type="button" onClick={()=>{update({flower:pattern});setDone(true)}}>{done?"Saved in your scrapbook":"Keep my flower"}</button>
  </div>;
}
// Synthesized ambience. Nodes are scoped to this view, even if navigation or
// account changes while sound is playing. Audio only starts on a user gesture.
export function Mixer(){
  const audio=React.useRef(null);
  const [vol,setVol]=React.useState([20,12,0]);
  const [status,setStatus]=React.useState("");
  const stop=()=>{
    const current=audio.current;
    audio.current=null;
    if(current){clearTimeout(current.timer);current.ctx.close().catch(()=>{})}
  };
  React.useEffect(()=>()=>stop(),[]);
  const [minutes,setMinutes]=React.useState(10);
  function play(){
    if(audio.current){stop();setStatus("");return}
    try{
      const ctx=new (window.AudioContext||window.webkitAudioContext)();
      const nodes=[];
      audio.current={ctx,nodes};
      vol.forEach((v,i)=>{
        const gain=ctx.createGain();
        gain.gain.value=v/100*(i===2?.04:.22);
        nodes.push(gain);
        gain.connect(ctx.destination);
        if(i===2){
          const tone=ctx.createOscillator();tone.frequency.value=220;tone.connect(gain);tone.start();
        }else{
          const length=ctx.sampleRate*3;
          const buffer=ctx.createBuffer(1,length,ctx.sampleRate), samples=buffer.getChannelData(0);
          for(let j=0;j<length;j++)samples[j]=Math.random()*2-1;
          const loop=ctx.createBufferSource();loop.buffer=buffer;loop.loop=true;
          const filter=ctx.createBiquadFilter();filter.type=i===0?"bandpass":"lowpass";
          filter.frequency.value=i===0?1900:440;
          loop.connect(filter).connect(gain);loop.start();
        }
      });
      audio.current.timer=setTimeout(()=>{stop();setStatus("Timer finished.")},minutes*60000);
      setStatus("Playing");
    }catch{stop();setStatus("Sound is unavailable on this device.")}
  }
  return <div className="tr-card">
    {["Rain","Wind","Soft hum"].map((name,i)=><label key={name}>{name} · {vol[i]}%
      <input style={{display:"block",width:"100%",minHeight:44}} type="range" min="0" max="100" value={vol[i]} onChange={e=>{
        const value=Number(e.target.value);setVol(vol.map((old,k)=>k===i?value:old));
        const current=audio.current;if(current)current.nodes[i].gain.setTargetAtTime(value/100*(i===2?.04:.22),current.ctx.currentTime,.05);
      }}/></label>)}
    <label>Stop after <select value={minutes} disabled={!!audio.current} onChange={e=>setMinutes(Number(e.target.value))}>{[5,10,20,30].map(n=><option key={n} value={n}>{n} min</option>)}</select></label>
    <button type="button" onClick={play}>{audio.current?"Stop sounds":"Play sounds"}</button><small role="status">{status}</small>
  </div>;
}
function Breathing({quiet}){
  const [seconds,setSeconds]=React.useState(0);
  const [running,setRunning]=React.useState(false);
  React.useEffect(()=>{
    if(!running)return;
    const timer=setInterval(()=>setSeconds(t=>t+1),1000);
    return ()=>clearInterval(timer);
  },[running]);
  React.useEffect(()=>{if(seconds>=48)setRunning(false)},[seconds]);
  return <div className="tr-card" style={{textAlign:"center"}}>
    <div className={running&&!quiet?"tr-breath":""} style={{width:110,margin:"20px auto"}}><LivingPlush happy/></div>
    <span>{seconds>=48?"Take your time.":running?(seconds%8<4?"Breathe in":"Breathe out"):"Breathe at a comfortable pace."}</span>
    <button type="button" onClick={()=>{if(!running)setSeconds(0);setRunning(!running)}}>{running?"Stop":"Start six breaths"}</button>
  </div>;
}
export default function Calm({name,saved,update,quiet,go,calm}){
  const room=React.useContext(RoomContext);
  const [selected,setSelected]=React.useState(null);
  const [word,setWord]=React.useState(0);
  const [blanket,setBlanket]=React.useState(false);
  const [stretch,setStretch]=React.useState(0);
  const action=needs[selected]?.[2];
  if(selected===null)return <>{room&&<CareGuide room={room} compact/>}<div className="tr-grid">{needs.map(([need],i)=><button key={need} type="button" onClick={()=>setSelected(i)}>{need}</button>)}</div></>;
  return <section className="tr-card" aria-label={needs[selected][0]}>
    <button type="button" onClick={()=>setSelected(null)}>‹ Choose another feeling</button>
    <strong>{needs[selected][0]}</strong><span>{needs[selected][1]}</span>
    {action==="Blanket"&&<button type="button" aria-pressed={blanket} onClick={()=>setBlanket(v=>!v)}><div style={{width:136,margin:"auto"}}><LivingPlush tucked={blanket} reaction={blanket?"":"hug"}/></div>{blanket?"Fold blanket":"Tuck us in"}</button>}
    {action==="Breathe"&&<Breathing quiet={quiet}/>}
    {action==="Story"&&<Story name={name}/>}
    {action==="Color"&&<Color saved={saved} update={update}/>}
    {action==="Sounds"&&<Mixer/>}
    {action==="Pairs"&&<Pairs/>}
    {action==="Kind words"&&<><strong>{words[word]}</strong><button type="button" onClick={()=>setWord((word+1)%words.length)}>Another thought</button><button type="button" onClick={()=>update({affirmation:words[word]})}>{saved.affirmation===words[word]?"Kept in your room":"Keep this one"}</button></>}
    {action==="Stretch"&&<><strong>{["Relax your hands.","Let your shoulders settle.","Reach as far as feels easy.","Rest your arms."][stretch]}</strong><button type="button" onClick={()=>setStretch((stretch+1)%4)}>Next stretch</button></>}
    {action==="Guardian"&&<button type="button" onClick={()=>go("guardian")}>Open Guardian</button>}
    <button type="button" className="tr-buy" onClick={()=>{calm();setSelected(null)}}>I took a moment</button>
  </section>;
}
