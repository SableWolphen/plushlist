import { ThemeWorldContext } from "./theme-world.jsx";
import { REAR_OUTFITS, FRONT_OUTFITS, frontOutfitTransform } from "../mascot-wardrobe.js";
import { RoomContext } from "./room-context.jsx";

// The outline, anchors and palette come from the original soft.svg. Keep the
// stitched details inside those shapes so all the earned layers still fit.
function Paw({side, x}) {
  return <g className={side}>
    <ellipse cx={x} cy="88" rx="14" ry="8.5" stroke="#AE49C7" strokeWidth="4" fill="#FFF4FC"/>
    <path transform={`translate(${x} 88)`} d="M-10 0q10 7 20 0c-2 7-18 8-20 0" fill="#AE49C7" opacity=".14"/>
    <path transform={`translate(${x} 88)`} d="M-6 -2l1 -1m4 0 1 -1" fill="none" stroke="#F5ABDB" strokeWidth="2" strokeLinecap="round"/>
  </g>;
}

// These are momentary expressions, not additional rewards or controls.
// Different silhouettes also distinguish them when motion is turned off.
function Moment({mood}) {
  if (mood==="sleep") return <path transform="translate(83 -2)" d="M12-5A9 9 0 1 0 19 8Q7 9 12-5Z" fill="#ffdf87" stroke="#865681" strokeWidth="1.4" strokeLinejoin="round"/>;
  if (mood==="hug") return <g className="lp-moment" fill="#ff91b6" stroke="#a84479" strokeWidth="1.2">
    <path d="M6 1C-1-7-10 3 6 11C22 3 13-7 6 1Z"/>
    <path d="M95 5C90-2 82 7 95 13C108 7 100-2 95 5Z"/>
  </g>;
  if (mood==="win") return <g className="lp-moment" fill="#ffdf78" stroke="#ae5f30" strokeWidth="1.4" strokeLinejoin="round">
    <path d="M6-7Q7 2 15 3Q7 4 6 13Q5 4-3 3Q5 2 6-7ZM95-3Q96 4 102 5Q96 6 95 13Q94 6 88 5Q94 4 95-3Z"/>
  </g>;
  if (mood==="dance") return <g className="lp-moment" fill="#AE49C7" stroke="#fff4fc" strokeWidth="1.2">
    <path d="M4 5V-6l10 3v5L8 0v9a5 4-15 1 1-4-4ZM91 8V-2l10-3v5l-6 2v10a5 4-15 1 1-4-4Z"/>
  </g>;
  return null;
}

export default function LivingPlush({happy=false, reaction="", preview, outfit, roomLayer, roomLayers, extraWear, tucked=false, playing=false, rest=false, still=false}){
  const theme=React.useContext(ThemeWorldContext);
  const room=React.useContext(RoomContext);
  const {saved={},quiet=false}=room||{};
  const [hour,setHour]=React.useState(()=>new Date().getHours());
  React.useEffect(()=>{
    if(preview!=null)return;
    const timer=setInterval(()=>setHour(new Date().getHours()),60000);
    return ()=>clearInterval(timer);
  },[preview]);
  const night=hour>=21||hour<6;
  const look=preview ?? saved.wear ?? (night?"pjs":"");
  const additions=roomLayers?.length?roomLayers:roomLayer?[roomLayer]:[];
  const id=(outfit||theme?.outfit)?.id;
  const extraIsStars=extraWear==="stars";
  const sleepy=tucked||(night&&preview==null);
  const mood=reaction||(playing?"dance":sleepy?"sleep":rest?"rest":happy?"happy":hour<10?"stretch":"hello");
  const calm=mood==="sleep"||mood==="rest";
  const layer=(which,item=id,room=false)=><use href={`./assets/${room?(item.startsWith("wardrobe-stitch-")?"plush-wardrobe-stitch-v1":"plush-wardrobe-v1"):"plush-outfits"}.svg#${item}-${which}`} width="100" height="100"/>;
  return <svg viewBox="-7 -11 114 116" aria-hidden="true" className="lp-character" data-mood={mood} data-still={quiet||still||preview!=null?"yes":"no"}>
    <ellipse className="lp-shadow" cx="50" cy="96" rx="40" ry="5" fill="#673459" opacity=".15"/>
    <g className="lp-body">
      <g className="lp-tail" fill="none" strokeLinecap="round">
        <path d="M82 66Q105 40 96 29Q93 23 85 29" stroke="#FFB724" strokeWidth="8"/>
        <path d="M87 28q9-6 11 5" stroke="#fff" strokeWidth="2" opacity=".62"/>
      </g>
      {!additions.length&&REAR_OUTFITS.has(id)&&layer("back")}
      {additions.filter(a=>a.back).map(a=><g key={a.id}>{layer("back",a.id,true)}</g>)}
      <circle cx="50" cy="56" r="39" fill="#FFF4FC" stroke="#AE49C7" strokeWidth="4"/>
      <path d="M36 21L41 3L48 22Z M53 22L61 6L66 25Z" fill="#24BFA5" stroke="#159C89" strokeWidth="1.8"/>
      {[23,77].map(x=><g className="lp-ear" key={x}>
        <circle cx={x} cy="25" r="13" fill="#FFF4FC" stroke="#AE49C7" strokeWidth="4"/>
        <circle cx={x} cy="26" r="7" fill="#F5ABDB" opacity=".6"/>
      </g>)}
      <circle cx="50" cy="56" r="31" fill="white" stroke="#AE49C7" strokeWidth="3.5"/>
      <path d="M20 37a35.5 35.5 0 0 0 0 38M80 37a35.5 35.5 0 0 1 0 38" fill="none" stroke="#AE49C7" strokeWidth="1.4" strokeDasharray="2 4" strokeLinecap="round" opacity=".46"/>
      <path d="M21 56q8 23 29 23t29-23a29 29 0 0 1-58 0" fill="#F5ABDB" opacity=".22"/>
      {calm||happy||reaction?<path d={calm?"M35 52q5 6 10 0m10 0q5 6 10 0":"M35 54q5-9 10 0m10 0q5-9 10 0"} fill="none" stroke="#493B58" strokeWidth="3" strokeLinecap="round"/>:
      <g className="lp-eyes"><circle cx="40" cy="52" r="4.7" fill="#493B58"/><circle cx="60" cy="52" r="4.7" fill="#493B58"/><circle cx="38.7" cy="50.5" r="1.5" fill="white"/><circle cx="58.7" cy="50.5" r="1.5" fill="white"/></g>}
      <circle cx="32" cy="65" r="4.8" fill="#F5ABDB"/><circle cx="68" cy="65" r="4.8" fill="#F5ABDB"/>
      <path d="M30 64l1-1m35 1 1-1" stroke="white" opacity=".8" strokeWidth="1.6" strokeLinecap="round"/>
      <path d="M43 68Q50 76 57 68" stroke="#493B58" strokeWidth="3" fill="none" strokeLinecap="round"/>
      {!additions.length&&FRONT_OUTFITS.has(id)&&<g transform={frontOutfitTransform(id)}>{layer("front")}</g>}
      {additions.map(a=><g key={a.id}>{layer("front",a.id,true)}</g>)}
      {look==="pacifier"&&<g stroke="#8e5279" strokeWidth="1.8"><path fill="#ffbad0" d="M36 68q0-6 14-2q14-4 14 2q0 10-14 10T36 68"/><circle cx="50" cy="74" r="5" fill="#fff6e5"/></g>}
      {(look==="stars"||extraIsStars)&&<path fill="#ffcf63" stroke="#95611d" d="M22 12l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>}
      {(look==="pjs"||look==="mint"||tucked)&&<g stroke="#965676" strokeWidth="1.8">
        <path d="M14 75Q50 84 86 75L79 92Q50 103 21 92Z" fill={look==="mint"?"#9de2cb":"#ffbdd1"}/>
        <path d="M41 79l9 7 9-7m-9 7v9" fill="none"/>
        <path d="M42 87q-4-5-6-1q0 3 6 6q6-3 6-6q-1-4-6 1M63 87q-4-5-6-1q0 3 6 6q6-3 6-6q-1-4-6 1" fill="white" stroke="none"/>
      </g>}
      {tucked&&<g className="lp-blanket">
        <path d="M9 84Q9 80 14 80Q50 75 86 80Q91 80 91 84L92 92Q92 98 85 98Q50 101 15 98Q8 98 8 92Z" fill="#8eaeda" stroke="#665191" strokeWidth="2"/>
        <path d="M12 85q38-6 76 0m-76 8q38 4 76 0" stroke="#fff" strokeWidth="1.3" strokeDasharray="3 3" fill="none"/>
        <path d="M50 86Q56 80 56 86Q56 89 50 92Q44 89 44 86Q44 80 50 86Z" fill="#fff4fc"/>
      </g>}
      <g className="lp-paws" transform={tucked?"translate(0 15) scale(1 .71)":undefined}>
        <Paw side="lp-paw" x={29}/><Paw side="lp-paw2" x={71}/>
      </g>
    </g>
    {(reaction||mood==="sleep")&&<Moment mood={mood}/>}
  </svg>;
}
