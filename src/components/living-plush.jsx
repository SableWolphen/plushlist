import { ThemeWorldContext } from "./theme-world.jsx";
import { REAR_OUTFITS, FRONT_OUTFITS, frontOutfitTransform } from "../mascot-wardrobe.js";
import { RoomContext } from "./room-context.jsx";

// Original soft.svg paths, split into joints so accessories, ears and eyes
// can move independently without changing the art in the outfit collection.
export default function LivingPlush({happy=false, reaction="", preview, outfit, tucked=false, playing=false}){
  const theme=React.useContext(ThemeWorldContext);
  const room=React.useContext(RoomContext);
  const {saved={},quiet=false}=room||{};
  const [hour,setHour]=React.useState(()=>new Date().getHours());
  React.useEffect(()=>{
    const timer=setInterval(()=>setHour(new Date().getHours()),60000);
    return ()=>clearInterval(timer);
  },[]);
  const night=hour>=21||hour<6;
  const sleepy=(night||tucked)&&!reaction&&!playing;
  const look=preview ?? saved.wear ?? (night?"pjs":"");
  const id=(outfit||theme?.outfit)?.id;
  const mood=reaction||(playing?"dance":sleepy?"sleep":happy?"happy":hour<10?"stretch":"hello");
  const layer=(which)=><use href={"./assets/plush-outfits.svg#"+id+"-"+which} width="100" height="100"/>;
  return <svg viewBox="-7 -11 114 116" aria-hidden="true" className="lp-character" data-mood={mood} data-still={quiet?"yes":"no"}>
    <ellipse cx="50" cy="96" rx="40" ry="5" fill="#673459" opacity=".11"/>
    <g className="lp-body">
      <path className="lp-tail" d="M82 66Q105 40 96 29Q93 23 85 29" fill="none" stroke="#FFB724" strokeWidth="8" strokeLinecap="round"/>
      {REAR_OUTFITS.has(id)&&layer("back")}
      <circle cx="50" cy="56" r="39" fill="#FFF4FC" stroke="#AE49C7" strokeWidth="4"/>
      <path d="M36 21L41 3L48 22Z M53 22L61 6L66 25Z" fill="#24BFA5" stroke="#159C89" strokeWidth="1.8"/>
      <g fill="#FFF4FC" stroke="#AE49C7" strokeWidth="4">
        <circle className="lp-ear" cx="23" cy="25" r="13"/><circle cx="77" cy="25" r="13"/>
      </g>
      <circle cx="50" cy="56" r="31" fill="white" stroke="#AE49C7" strokeWidth="3.5"/>
      {sleepy||happy||reaction?<path d={sleepy?"M35 52q5 6 10 0m10 0q5 6 10 0":"M35 54q5-9 10 0m10 0q5-9 10 0"} fill="none" stroke="#493B58" strokeWidth="3" strokeLinecap="round"/>:
      <g className="lp-eyes"><circle cx="40" cy="52" r="4.7" fill="#493B58"/><circle cx="60" cy="52" r="4.7" fill="#493B58"/><circle cx="38.7" cy="50.5" r="1.5" fill="white"/><circle cx="58.7" cy="50.5" r="1.5" fill="white"/></g>}
      <circle cx="32" cy="65" r="4.8" fill="#F5ABDB"/><circle cx="68" cy="65" r="4.8" fill="#F5ABDB"/>
      <path d="M43 68Q50 76 57 68" stroke="#493B58" strokeWidth="3" fill="none" strokeLinecap="round"/>
      {FRONT_OUTFITS.has(id)&&<g transform={frontOutfitTransform(id)}>{layer("front")}</g>}
      {look==="pacifier"&&<g stroke="#8e5279" strokeWidth="1.8"><path fill="#ffbad0" d="M36 68q0-6 14-2q14-4 14 2q0 10-14 10T36 68"/><circle cx="50" cy="74" r="5" fill="#fff6e5"/></g>}
      {look==="stars"&&<path fill="#ffcf63" stroke="#95611d" d="M22 12l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>}
      {(look==="pjs"||look==="mint"||tucked)&&<g stroke="#965676" strokeWidth="1.8">
        <path d="M14 75Q50 84 86 75L79 92Q50 103 21 92Z" fill={look==="mint"?"#9de2cb":"#ffbdd1"}/>
        <path d="M41 79l9 7 9-7m-9 7v9" fill="none"/>
        <path d="M42 87q-4-5-6-1q0 3 6 6q6-3 6-6q-1-4-6 1M63 87q-4-5-6-1q0 3 6 6q6-3 6-6q-1-4-6 1" fill="white" stroke="none"/>
      </g>}
      <g stroke="#AE49C7" strokeWidth="4" fill="#FFF4FC">
        <ellipse className="lp-paw" cx="29" cy="88" rx="14" ry="8.5"/><ellipse className="lp-paw2" cx="71" cy="88" rx="14" ry="8.5"/>
      </g>
      {tucked&&<g><path d="M8 80q42-8 84 0v17H8Z" fill="#8eaeda" stroke="#665191" strokeWidth="2"/><path d="M9 84q40-8 82 0" stroke="#fff" strokeDasharray="3 3" fill="none"/></g>}
    </g>
    {sleepy&&<text x="86" y="9" fontSize="15" fill="#806194" fontWeight="900">z</text>}
    {reaction&&<g fill="#ec739e" className="lp-hearts"><path d="M8 9C-3-5-8 12 8 18C24 12 19-5 8 9"/><path d="M93 4C82-10 77 7 93 13C109 7 104-10 93 4"/></g>}
  </svg>;
}
