import { RoomWindowWeather } from "./plus-room-scene-art.jsx";
import { ShopPaper, ShopFloor, ShopWindow } from "./stitch-shop-art.jsx";
// Draw the bedroom around the original character. The view through the window
// uses the same set of scenes as the corresponding themes.
const walls={
  Linen:["#fde7d3","#d9b195","#fffcdf","#d99588","#da847d"],
  Puppy:["#ffead3","#d7b18c","#fff4dc","#c89b75","#905037"],
  Teddy:["#e6cab0","#b88769","#fff0ce","#ab6850","#a55845"],
  Gothic:["#47405b","#332b47","#675377","#c391c8","#372935"],
  Mint:["#d5efdf","#dfb99b","#fffeee","#79b7a1","#548d86"],
  Twilight:["#534e7a","#413858","#686298","#a996db","#db9ace"]
};
export const wallNames=Object.keys(walls);
function ShelfArt({motif}){
  if(motif==="fern")return <g stroke="#3d7763" strokeWidth="2.5" strokeLinejoin="round">
    <path d="M45 93V63M45 86Q17 86 18 62Q43 62 45 86M45 73Q43 49 67 48Q70 72 45 73" fill="#86c694"/>
    <path d="M45 90Q46 72 72 70Q69 90 45 90" fill="#a9d672"/>
    <path d="M28 84H62L58 106H32Z" fill="#ee937a" stroke="#a35450"/>
    <path d="M31 91H60" stroke="#ffe9b1"/>
  </g>;
  if(motif==="shell")return <g stroke="#b96e74" strokeWidth="2" strokeLinejoin="round">
    <path d="M37 106L15 80Q9 67 24 66Q25 56 35 59Q45 48 55 59Q65 56 66 66Q81 67 75 80L53 106Z" fill="#ffbeae"/>
    <path d="M24 66L42 100L35 59M66 66L48 100L55 59" fill="none"/>
    <circle cx="45" cy="94" r="10" fill="#fff7dd"/><circle cx="42" cy="91" r="3" stroke="none" fill="white"/>
  </g>;
  if(motif==="books")return <g stroke="#795051" strokeWidth="2">
    {["#71b4b1","#ffd676","#e5927b"].map((fill,i)=><g key={i} transform={"translate("+(17+i*15)+" 106) rotate("+(i===2?16:0)+")"}>
      <rect width="15" height={44+i*5} y={-44-i*5} rx="3" fill={fill}/>
      <path d="M3 -31H12M3 -26H12M3 -7H12" stroke="#fff1c9"/>
    </g>)}
  </g>;
  if(motif==="star")return <g>
    <circle cx="44" cy="78" r="37" fill="url(#pl-lamp)"/>
    <path d="M44 48L53 67L75 70L59 85L63 105L44 95L25 105L29 85L13 70L35 67Z" stroke="#c8864c" fill="#ffda7d" strokeWidth="3" strokeLinejoin="round"/>
    <path d="M37 76L42 74L44 69" fill="none" strokeWidth="4" stroke="#fffbe2" strokeLinecap="round"/>
  </g>;
  return null;
}

export function Bedroom({scene,night,wall,floor,rug,lit,month,motif,emptyShelves,weather,shell={}}){
  const [paper,wood,white,curtain,trim]=walls[wall]||walls[night?"Twilight":"Linen"];
  const ground=({Maple:"#e5bb90",Walnut:"#906051",Pine:"#e5c7a9"})[floor]||wood;
  const mat=({Cloud:"#cee6fa",Berry:"#ffb7cb",Meadow:"#bce1b7"})[rug]||white;
  return <svg aria-hidden="true" viewBox="0 0 360 242" preserveAspectRatio="none" className="tr-bedroom">
    <defs>
      <pattern id="pl-paper" width="36" height="42" patternUnits="userSpaceOnUse">
        <path d="M1 0v42" stroke={white} opacity=".23" strokeWidth="3"/>
        {wall==="Puppy"?<g fill={trim} opacity=".25"><ellipse cx="18" cy="23" rx="5" ry="3"/>{[13,18,23].map((x,i)=><circle key={x} cx={x} cy={i===1?15:17} r="2"/>)}</g>:
        <path d="M18 13Q18 21 25 21Q18 21 18 29Q18 21 11 21Q18 21 18 13" fill={trim} opacity=".24"/>}
      </pattern>
      <clipPath id="pl-window"><rect x="111" y="17" width="138" height="115" rx="42"/></clipPath>
      <radialGradient id="pl-lamp"><stop stopColor="#fff4ab" stopOpacity=".86"/><stop offset="1" stopColor="#ffe1a2" stopOpacity="0"/></radialGradient>
    </defs>
    {shell.wall?<ShopPaper id={shell.wall}/>:<><path fill={paper} d="M0 0H360V178H0Z"/><path fill="url(#pl-paper)" d="M0 0H360V178H0Z"/></>}
    {shell.floor?<g transform="translate(0 15.5) scale(1 .936)"><ShopFloor id={shell.floor}/></g>:<><path fill={ground} d="M0 177H360V242H0Z"/>
    <path d="M0 187H360M0 211H360M85 178 28 242M126 178l-30 64M234 178l30 64M275 178l57 64" stroke="#6b4535" opacity=".18" strokeWidth="2"/>
    <path d="M0 172H360" stroke={white} strokeWidth="11"/></>}
    {shell.window?<ShopWindow id={shell.window} night={night} scene={scene} weather={weather}/>:<><rect x="105" y="11" width="150" height="127" rx="48" fill={white} stroke={wood} strokeWidth="4"/>
    <g clipPath="url(#pl-window)">
      <rect x="109" y="15" width="142" height="122" fill={night?"#4f508d":"#a6ddf4"}/>
      <image href={"./assets/worlds/"+scene+".svg"} x="110" y="16" width="140" height="118" preserveAspectRatio="xMidYMid slice"/>
      {night&&<rect x="109" y="15" width="142" height="122" fill="#373664" opacity=".55"/>}
      <circle cx="209" cy="42" r="14" fill="#fff1a1"/>
      {night&&<circle cx="215" cy="38" r="12" fill="#58568d"/>}
      {Array.from({length:12},(_,i)=><circle key={i} cx={120+i*11} cy={22+i*17%57} r={month===11||month===0?2:1.4} fill="#fff"/>)}
      {weather&&<RoomWindowWeather scene={weather}/>}
      <path d="M180 12v127M110 68h140" stroke={white} strokeWidth="5"/>
    </g></>}
    {[0,1].map(n=><g key={n} transform={n?"translate(360 0) scale(-1 1)":""}>
      {!shell.window&&<>
      <path d="M92 11h56Q143 57 108 79Q118 101 115 131Q98 139 86 130L93 73Z" fill={curtain} stroke={trim} strokeWidth="2"/>
      <path d="M105 74Q129 34 128 13M100 76 99 130" stroke={white} strokeWidth="4" strokeLinecap="round" opacity=".45" fill="none"/>
      <path d="M90 73l22 6" stroke="#ffd28b" strokeWidth="7" strokeLinecap="round"/>
      </>}
      {motif&&emptyShelves?.[n]&&<ShelfArt motif={motif}/>}
      <rect x="10" y="108" width="70" height="8" rx="3" fill={wood} stroke={trim} strokeWidth="1"/>
      <path d="M17 116v14l14-14M73 116v14l-14-14" fill={trim}/>
      <path d="M0 14Q49 51 90 12" stroke={trim} fill="none" strokeWidth="2"/>
      {[13,33,54,74].map((x,i)=><g key={x}><circle cx={x} cy={i===1||i===2?34:26} r="6" fill={lit?"#fff4b4":white}/>{lit&&<circle cx={x} cy={i===1||i===2?34:26} r="21" fill="url(#pl-lamp)"/>}</g>)}
    </g>)}
    <ellipse cx="180" cy="204" rx="124" ry="29" fill={mat} stroke={curtain} strokeWidth="6"/>
    <ellipse cx="180" cy="204" rx="116" ry="23" fill="none" stroke={trim} strokeWidth="2" strokeDasharray="4 3"/>
  </svg>;
}
