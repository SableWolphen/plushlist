import { RoomWindowWeather } from "./plus-room-scene-art.jsx";
import { RAINY_DAY_PREVIEW } from "../rainy-day-preview.mjs";
import { SHOP_DETAILS } from "../stitch-shop-catalog.mjs";

const legacy={
  pillow:["cushion","#efb6a0","#a96b59"],camp:["lantern","#e6ab58","#815137"],
  fox:["fox","#d98852","#86513b"],tree:["tree","#9ca56e","#655138"],
  panda:["panda","#e8e1d7","#514758"],special:["star-lamp","#f2ca73","#a46c43"],
  season0:["globe","#9fc2d3","#61778b"],season1:["heart","#df9ca8","#9f566e"],
  season2:["plant","#9eb884","#668455"],season3:["umbrella","#9ebdca","#617784"],
  season4:["berry-lamp","#d98798","#995569"],season5:["shell","#e9b7a4","#a4726b"],
  season6:["tent","#afba85","#687751"],season7:["satchel","#ce9a75","#81654f"],
  season8:["shelf","#ce9f71","#875e46"],season9:["ghost","#d7c9e1","#8f759a"],
  season10:["pumpkin","#dc9a57","#a86741"],season11:["tree","#8ea98e","#57745f"],
 plant:["plant","#85ac75","#557654"], bear:["bear","#c7986d","#8b6346"],
 lamp:["lamp","#f4cc78","#ab733e"], chair:["chair","#e1a4a6","#a8666e"],
 bed:["bed","#a8b9d5","#657d9e"], pup:["pup","#e9bd91","#886648"],
 cat:["cat","#e4b69a","#966b54"], rabbit:["rabbit","#dbc4d4","#90778a"],
};
export const hasShopItemArt=id=>Object.hasOwnProperty.call(legacy,id)||Object.hasOwnProperty.call(SHOP_DETAILS,id);
const shapes={
   arch:"M108 132V75a72 61 0 0 1 144 0v57Z",
   round:"M180 12a66 66 0 1 0 0 132 66 66 0 1 0 0-132Z",
   square:"M108 20h144v113H108Z",
   petal:"M180 18c23-23 53-6 52 21 29-1 41 33 20 51 14 26-10 53-36 47-18 19-54 19-72 0-26 6-50-21-36-47-21-18-9-52 20-51-1-27 29-44 52-21Z",
   fan:"M102 132V73a78 58 0 1 1 156 0v59Z",
};
const frameMuntins={
   arch:"M180 16v119M109 70h142", round:"M180 13v130M114 78h132",
   square:"M180 20v114M108 70h144",petal:"M180 17v132M111 75h138",
   fan:"M180 16v119M103 78h154m-78 0-50-42m51 42 49-42",
};
const paperDesign={
   linen:"M4 0v24M6 0v24",
   sprig:"M16 17Q12 9 8 10q1 6 8 7q1-9 5-10q1 6-5 10v3",
   check:"M5 0v24m3-24v24M0 5h24M0 8h24",
   scallop:"M0 8Q6 18 12 8Q18 18 24 8M0 20Q6 30 12 20Q18 30 24 20",
   petal:"M14 10c0-7-9-8-9-1 0 5 9 8 9 8s9-3 9-8c0-7-9-6-9 1Z",
   leaf:"M4 19q1-13 16-13q0 12-14 14m-3 2 11-10",
   "rainy-day":"M5 5c0 2-2.8 3.7-2.8 6.1a2.8 2.8 0 0 0 5.6 0C7.8 8.7 5 7 5 5ZM16.5 15c0 1.5-2.2 3.4-2.2 5.1a2.2 2.2 0 0 0 4.4 0c0-1.7-2.2-3.6-2.2-5.1Z",
};
export function ShopPaper({id,swatch=false}) {
  const job=id===RAINY_DAY_PREVIEW.paper?RAINY_DAY_PREVIEW.wallpaper:SHOP_DETAILS[id];
  const pattern="paper"+React.useId().replace(/:/g,"");
  const fill=job?.fill||"#f4dfc1", trim=job?.trim||"#a37e55";
  const style=job?.design||"linen";
  return <>
    <defs><pattern id={pattern} width="24" height="24" patternUnits="userSpaceOnUse">
      <path d={paperDesign[style]||paperDesign.linen} fill={style==="rainy-day"?trim:"none"} stroke={trim} strokeLinecap="round" strokeWidth={style==="check"?2:style==="rainy-day"?.4:1.5} opacity={swatch ? .64 : style==="rainy-day"?.36:.25}/>
    </pattern></defs>
    <rect width="360" height="177" fill={fill}/>
    <rect width="360" height="177" fill={"url(#"+pattern+")"}/>
  </>;
}
export function ShopFloor({id}) {
  const job=SHOP_DETAILS[id];
  const style=job?.design||"plank", fill=job?.fill||"#dbac83", trim=job?.trim||"#9b6d4d";
  return <g>
    <path d="M0 166h360v76H0Z" fill={fill}/>
    {style==="parquet"?<g fill="none" stroke={trim} opacity=".52" strokeWidth="1.3">
      {Array.from({length:12},(_,i)=><path key={i} d={`M${i*31-16} 166l18 13-18 13 18 13-18 13 18 13-18 13`}/>)}
      <path d="M0 192h360m-360 26h360" opacity=".55"/>
    </g>:style==="tile"?<g stroke={trim} fill={trim} strokeWidth="1.2">
      <path d="M0 182h360M0 204h360M0 229h360M77 166l-35 76m94-76-12 76m56-76v76m44-76 12 76m47-76 35 76" fill="none" opacity=".48"/>
      <path d="M70 182h57l-3 22H59Zm110 0h48l4 22h-52Zm109 0h71v22h-61Zm-110 22-1 25h-59l5-25Zm54 0h66l11 25h-70Z" opacity=".12"/>
    </g>:<path d="M0 185h360M0 204h360M0 226h360M83 166l-33 76m84-76-14 76m60-76v76m46-76 14 76m37-76 33 76" fill="none" stroke={trim} opacity=".34" strokeWidth="1.3"/>}
    <path d="M0 164h360v5H0z" fill={trim} opacity=".55"/>
  </g>;
}
export function ShopWindow({id,night=false,scene,weather,swatch=false}) {
  const job=SHOP_DETAILS[id];
  const design=job?.design||"arch", stroke=job?.fill||"#a67450", rail=job?.trim||"#e8c499";
  const cut="window"+React.useId().replace(/:/g,"");
  const sky=cut+"sky";
  return <g>
    <defs><clipPath id={cut}><path d={shapes[design]||shapes.arch}/></clipPath>
      <linearGradient id={sky} x2="0" y2="1"><stop stopColor={night?"#404c76":"#c3d7ba"}/><stop offset="1" stopColor={night?"#736186":"#fff0c4"}/></linearGradient>
    </defs>
    <g clipPath={"url(#"+cut+")"}>
      <path d="M95 6h170v152H95z" fill={"url(#"+sky+")"}/>
      {scene&&!swatch&&/^[a-z-]+$/.test(scene)&&<image href={"./assets/worlds/"+scene+".svg"} x="100" y="8" width="160" height="139" preserveAspectRatio="xMidYMid slice" opacity=".73"/>}
      <circle cx="207" cy="54" r="14" fill="#fff0aa"/>
      {night&&<circle cx="212" cy="51" r="12" fill="#586082"/>}
      <path d="M100 116q60-56 111 2 30-24 51-9v45H100Z" fill={night?"#5e687e":"#9bb58e"} opacity=".87"/>
      {weather&&<RoomWindowWeather scene={weather}/>}
      <path d={frameMuntins[design]||frameMuntins.arch} stroke={rail} strokeWidth="5"/>
      {id==="window-frost"&&<path d="M105 126q29-18 19-45q22 19 16 58m116-3q-33-26-30-56q-14 14-12 58" fill="#f1fbff" opacity=".72"/>}
    </g>
    <path d={shapes[design]||shapes.arch} stroke={stroke} fill="none" strokeWidth="6" strokeLinejoin="round"/>
    {(design==="arch"||design==="square"||design==="fan")&&<rect x="103" y="128" width="155" height="9" rx="4" fill={stroke}/>}
  </g>;
}
// Empty by design: the walls, baseboard, floor and window are the shell.
// The room parent is responsible for all player-owned placements.
export function ShopRoomSurfaces({wall,floor,window:windowId,scene,night,weather,placedShelves=[],children}) {
  return <svg aria-hidden="true" viewBox="0 0 360 242" preserveAspectRatio="none" className="tr-bedroom stitch-shop-shell">
    <ShopPaper id={wall}/><ShopFloor id={floor}/><ShopWindow id={windowId} night={night} scene={scene} weather={weather}/>{placedShelves.map((visible,i)=>visible&&<g key={i} transform={i?"translate(266 0)":"translate(12 0)"}><rect x="0" y="109" width="78" height="7" rx="3.5" fill="#b17e57"/><path d="M10 116v9l11-9m46 0v9l-11-9" fill="#a07551"/></g>)}{children}
  </svg>;
}

function Art({design,fill:c,trim:t,id}) {
  const pale="#fff5db";
  const p=(d,fill=c,more={})=><path d={d} fill={fill} {...more}/>;
  switch(design){
    case "lantern":return <>{p("M39 29v-8a11 11 0 0 1 22 0v8","none",{strokeWidth:4})}{p("M31 29h38l5 10H26Z",t)}<rect x="31" y="38" width="38" height="43" rx="8" fill={c}/><rect x="39" y="45" width="22" height="27" rx="5" fill={pale}/>{p("M27 80h46l4 8H23Z",t)}{p("M50 48q-8 12 0 16 8-4 0-16Z","#ed9f4e",{stroke:"none"})}</>;
    case "tree":return <>{p("M45 88V62h10v26",t)}{p("M50 15 27 44h10L20 67q30 13 60 0L64 44h10Z")}{p("M33 60q15 4 34 0M43 42h14","none",{stroke:pale,opacity:.74})}</>;
    case "heart":return <>{p("M49 82 21 57C-1 32 31 15 50 37 69 15 101 32 79 57Z")}{p("M49 72 27 51C11 35 31 24 47 43m5 0c15-19 36-8 21 8","none",{stroke:pale,strokeDasharray:"2 3"})}</>;
    case "umbrella":return <>{p("M50 20v58q0 16 13 8","none",{strokeWidth:4})}{p("M10 57a40 33 0 0 1 80 0q-12-11-25 0-15-12-30 0-13-11-25 0Z")}{p("M35 54q1-20 15-30 14 10 15 30","none",{stroke:pale})}</>;
    case "shell":return <>{p("M38 80Q0 62 17 45q0-15 17-17 9-14 16-10 8-4 17 10 17 2 17 17 17 17-21 35Z")}{p("M47 74 27 44m22 29-9-38m11 38 8-38m-6 39 20-30","none",{stroke:pale,strokeWidth:3})}</>;
    case "tent":return <>{p("M10 82 45 26h18l27 56Z")}{p("M37 82 62 28l28 54",pale)}{p("M53 81l9-28 14 28",t)}{p("M20 76l24-39","none",{stroke:pale,strokeDasharray:"3 3"})}</>;
    case "satchel":return <>{p("M38 33q0-17 12-17t12 17","none",{strokeWidth:5})}<rect x="24" y="31" width="52" height="52" rx="12" fill={c}/><rect x="31" y="58" width="38" height="16" rx="5" fill={pale}/>{p("M28 44h44m-32 0v17m20-17v17","none",{stroke:t})}</>;
    case "ghost":return <>{p("M24 69V48q0-26 26-26t26 26v28l-12-5-14 8-14-8-12 5Z")}<circle cx="42" cy="47" r="3" fill={t}/><circle cx="58" cy="47" r="3" fill={t}/>{p("M45 57q5 5 10 0","none",{stroke:t})}</>;
    case "fox":case "panda":return <>{design==="fox"?p("M17 48l8-24 19 13h12l19-13 8 24",c):<><circle cx="27" cy="36" r="11" fill={t}/><circle cx="73" cy="36" r="11" fill={t}/></>}<ellipse cx="50" cy="73" rx="26" ry="17" fill={c}/><ellipse cx="50" cy="52" rx="31" ry="21" fill={c}/>{design==="panda"&&<><ellipse cx="38" cy="51" rx="7" ry="9" fill={t}/><ellipse cx="62" cy="51" rx="7" ry="9" fill={t}/></>}<ellipse cx="50" cy="62" rx="15" ry="7" fill={pale} stroke="none"/><circle cx="38" cy="51" r="2" fill={design==="panda"?pale:t}/><circle cx="62" cy="51" r="2" fill={design==="panda"?pale:t}/>{p("M47 60h6l-3 4Z",t)}</>;
    case "season-petal-lamp":return <>{p("M30 87q20-9 40 0v4H30z",t)}{p("M47 86V48h6v38z",t)}{p("M21 51q1-18 12-22 6-16 17-10 13-5 18 11 12 5 12 20-7 10-15 6-9 9-16 3-9 7-17-1-8 3-11-7z")}{p("M38 49q12 8 24 0","none",{stroke:pale})}</>;
    case "season-snowglobe-lamp":return <><circle cx="50" cy="47" r="29" fill={c}/>{p("M23 73h54l-4 15H27z",t)}{p("M33 63l18-15 16 15v8H33z",pale)}{p("M48 56h7v7h-7z","#eac582")}{p("M33 38l4 1m21-6 2 1m7 11 3 2","none",{stroke:pale})}</>;
    case "honey-rug":return <>{p("M14 60 32 38h39l15 22-15 20H32z")}{p("m29 57 7-4 7 4v8l-7 4-7-4zm15-8 7-4 7 4v8l-7 4-7-4zm15 8 7-4 7 4v8l-7 4-7-4z","none",{stroke:pale,strokeWidth:2})}</>;
    case "leaf-rug":return <>{p("M13 67Q38 25 86 48Q74 86 13 67z")}{p("M24 66q26 1 54-15m-35 11-4-7m16 4 4-9m2 8 7 7","none",{stroke:pale,strokeWidth:2})}</>;
    case "cloud-rug":return <>{p("M13 67q0-13 13-12 2-10 18-8 7-12 20-3 14-4 16 11 12 1 9 12-6 12-38 12t-38-12z")}{p("M22 66q20 13 61-2","none",{stroke:pale,strokeDasharray:"2 3"})}</>;
    case "gingham-rug":return <>{p("M24 42h51l13 33H12z")}{p("M22 50h57m-61 9h65m-69 9h72M34 44l-7 29m18-29-3 29m13-29 3 29m8-29 8 29","none",{stroke:pale,opacity:.82,strokeWidth:2.5})}</>;
    case "honey-lamp":case "sprout-lamp":case "crescent-lamp":case "berry-lamp":
      return <><ellipse cx="50" cy="88" rx="20" ry="5" fill={t}/>{p("M50 50v36","none",{strokeWidth:5})}{
        design==="honey-lamp"?<>{p("M32 21h36l10 31q-27 12-56 0z")}{p("M40 28v23m10-23v25m10-25v23","none",{stroke:pale})}</>:
        design==="sprout-lamp"?<>{p("M22 48q-5-26 28-28 31 2 28 28-26 16-56 0z")}{p("M48 21q-1-13 15-14-2 12-15 14z","#79ad73")}{p("M39 29q-9 5-11 15","none",{stroke:pale})}</>:
        design==="crescent-lamp"?<>{p("M60 15q-15 13-5 24 7 8 19 4-6 19-28 17-20-3-20-23 0-21 34-22z")}{p("M35 34q2-10 11-12","none",{stroke:pale})}</>:
        <>{p("M24 40q4-17 27-17 20 0 25 17l-6 18H30z")}{p("M34 25q5-12 16-12 12 0 18 12m-39 18h43m-34-8 4 17m8-17v19m13-19-4 17","none",{stroke:t,opacity:.7})}</>
      }</>;
    case "rug":return <><ellipse cx="50" cy="61" rx="37" ry="23" fill={c}/><ellipse cx="50" cy="61" rx="31" ry="17" fill="none" stroke={pale} strokeDasharray="3 3"/>{id==="decor-knitted-rug"?p("M34 61h32M50 49v24m-11-20 22 16M60 53 40 69","none",{stroke:pale}):<>{[43,57].map(x=><circle key={x} cx={x} cy="61" r="3" fill={t}/>)}</>}</>;
    case "cushion":return <>{p("M18 33q8-10 18-4 14 6 28 0 10-6 18 4-2 14 0 29 4 10-6 13-28-4-52 0-10-3-7-14 4-14 1-28Z")}{p("M23 36q28 7 54 0M23 68q27-5 53 0","none",{stroke:pale,strokeDasharray:"3 3"})}{id==="decor-shell-cushion"&&p("M49 43q11-5 16 7l-14 13-13-13q3-11 11-7Z",pale)}</>;
    case "star-lamp":return <><ellipse cx="50" cy="88" rx="21" ry="5" fill={t}/>{p("M48 49h4v38h-4z",t)}{p("M50 16l9 22 24 2-18 16 5 23-20-12-20 12 5-23-18-16 24-2Z")}{p("M50 30l5 14 14 1-10 9 3 12-12-7-12 7 3-12-10-9 14-1Z",pale,{stroke:"none"})}</>;
    case "lamp":return <><ellipse cx="50" cy="88" rx="23" ry="5" fill={t}/>{p("M47 49h6v38h-6z",t)}{p("M31 22q19-9 38 0l12 28q-31 14-62 0z")}{p("M40 22l-6 28m25-28 7 28","none",{stroke:pale})}</>;
    case "plant":return <>{p("M32 63h36l-6 23H38Z","#d79e81")}{p("M49 67q0-32-28-37 0 28 28 30Q33 36 49 16q17 20 4 44 21-31 31-24-2 24-31 29")}</>;
    case "vase":return <>{p("M39 53h22q-4 12 7 23-4 15-18 15T32 76q12-11 7-23")}{p("M50 58V28m0 17-12-9m12 13 12-19","none",{stroke:"#728d61"})}<circle cx="50" cy="22" r="9" fill={pale}/><circle cx="34" cy="31" r="7" fill={c}/><circle cx="65" cy="23" r="6" fill={c}/></>;
    case "basket":return <>{p("M22 64q2-24 27-25t30 25","none",{strokeWidth:5})}{p("M14 59h72L77 83q-27 9-54 0z")}{p("M23 71h54M29 63l6 20m11-20 3 23m9-23-2 23m14-23-4 20","none",{stroke:pale,opacity:.7})}</>;
    case "chair":return <>{p("M26 74l-4 12m51-12 4 12","none",{strokeWidth:5})}<rect x="27" y="24" width="46" height="49" rx="15" fill={c}/>{p("M24 77q-13-8-9-25 4-9 12-3l8 13h30l8-13q9-6 13 3 4 17-10 25z")}{p("M38 37q12-7 24 0","none",{stroke:pale})}</>;
    case "stool":return <>{p("M28 60l-5 25m49-25 5 25","none",{strokeWidth:5})}{p("M14 61q4-24 36-24t36 24q-36 11-72 0")}{p("M26 54q24-14 48 0","none",{stroke:pale,opacity:.7})}</>;
    case "table":return <>{p("M24 49l-5 33m59-33 4 33","none",{strokeWidth:6})}<rect x="11" y="37" width="78" height="15" rx="6" fill={c}/>{p("M35 44h30","none",{stroke:pale,opacity:.55})}</>;
    case "shelf":return <><rect x="20" y="18" width="60" height="68" rx="5" fill={c}/>{p("M26 39h48m-48 22h48m-48 19h48","none",{stroke:pale,strokeWidth:3})}{p("M33 23h5v15h-5zm8 0h5v15h-5zm14 23h6v14h-6zm8 2h6v13h-6z",t)}</>;
    case "bed":return <>{p("M14 76v8m70-8v8","none",{strokeWidth:5})}<rect x="14" y="47" width="72" height="31" rx="7" fill={c}/><rect x="17" y="28" width="18" height="27" rx="5" fill={pale}/>{p("M35 53q13-13 31-7l20 5v20H35Z")}{p("M51 50v20m15-21v21m14-19v19m-45-10h51","none",{stroke:pale,strokeDasharray:"2 2"})}</>;
    case "frame":{
      const moon=id==="decor-moon-print", tide=id==="decor-tidepool-print", floral=id==="decor-wildflower-print";
      return <><rect x="23" y="18" width="54" height="65" rx="5" fill={pale}/><rect x="30" y="25" width="40" height="51" rx="3" fill={c} stroke="none"/>
      {moon?p("M55 35a13 13 0 1 0 4 23q-13-2-4-23Z",pale):tide?p("M31 49q7-6 14 0t14 0 10 0m-38 9q7-6 14 0t14 0 10 0","none",{stroke:pale}):floral?<>{p("M50 67V43m0 16-8-7m8 9 9-8","none",{stroke:"#708760"})}<circle cx="50" cy="41" r="6" fill="#f4b6ba"/></>:p("M50 66q-5-21 11-28 4 14-11 20-8-9-15-4 3 9 15 8","none",{stroke:pale})}</>;
    }
    case "pumpkin":return <>{p("M46 33l6-11 6 4-6 11",t)}<ellipse cx="50" cy="60" rx="32" ry="24" fill={c}/><ellipse cx="50" cy="60" rx="15" ry="24" fill={c}/>{p("M40 61h20m-10-10v20","none",{stroke:pale})}</>;
    case "globe":return <><circle cx="50" cy="48" r="28" fill={c}/>{p("M24 75h52l-4 12H28z",t)}{p("M37 56l13-23 13 23Z",pale)}<circle cx="40" cy="34" r="2.2" fill="white"/><circle cx="63" cy="43" r="2" fill="white"/><circle cx="65" cy="61" r="2" fill="white"/></>;
    case "rabbit":case "pup":case "cat":case "bear":return <>
      {design==="rabbit"?<><ellipse cx="34" cy="27" rx="8" ry="18" fill={c}/><ellipse cx="65" cy="27" rx="8" ry="18" fill={c}/></>:design==="cat"?<>{p("M19 46l6-21 20 13m36 8-6-21-20 13")}</>:<><circle cx="25" cy="40" r="11" fill={c}/><circle cx="75" cy="40" r="11" fill={c}/></>}
      <ellipse cx="50" cy="77" rx="22" ry="14" fill={c}/><ellipse cx="50" cy="57" rx="29" ry="21" fill={c}/>
      <ellipse cx="50" cy="64" rx="13" ry="9" fill={pale} stroke="none"/><circle cx="39" cy="54" r="2" fill={t}/><circle cx="61" cy="54" r="2" fill={t}/>{p("M47 62h6l-3 4z",t)}
    </>;
    default:return null;
  }
}
const crop={bee:"64 10 32 28",moon:"62 10 31 31",cap:"22 -1 59 43",hood:"13 -4 78 61",night:"15 -4 73 47",flower:"59 9 36 32",drop:"61 10 30 31",bow:"59 9 36 32",button:"60 10 32 31",leaf:"60 10 32 31",snow:"61 10 30 31",kerchief:"20 60 63 40",scarf:"18 61 65 42",vest:"15 58 70 46",coat:"11 56 78 47"};
export function ShopItemArt({id}) {
  const job=SHOP_DETAILS[id], fallback=legacy[id];
  const swatch="swatch"+React.useId().replace(/:/g,"");
  if(!job&&!fallback)return null;
  if(id.startsWith("wardrobe-stitch-"))return <svg aria-hidden="true" className="stitch-item-art" viewBox={crop[job.design]||"0 0 100 100"}><use href={"./assets/plush-wardrobe-stitch-v1.svg#"+id+"-front"} width="100" height="100"/></svg>;
  if(job?.surface==="wall")return <svg aria-hidden="true" className="stitch-item-art" viewBox="0 0 96 79"><defs><clipPath id={swatch}><rect x="6" y="7" width="84" height="66" rx="11"/></clipPath></defs><g clipPath={"url(#"+swatch+")"}><ShopPaper id={id} swatch/></g><rect x="6" y="7" width="84" height="66" rx="11" fill="none" stroke={job.trim} strokeWidth="2"/></svg>;
  if(job?.surface==="floor")return <svg aria-hidden="true" className="stitch-item-art" viewBox="0 165 360 79" preserveAspectRatio="none"><ShopFloor id={id}/></svg>;
  if(job?.surface==="window")return <svg aria-hidden="true" className="stitch-item-art" viewBox="94 3 173 151"><ShopWindow id={id} swatch/></svg>;
  const [design,fill,trim]=job?[job.design,job.fill,job.trim]:fallback;
  return <svg aria-hidden="true" className="stitch-item-art" viewBox="0 0 100 100" fill="none" stroke={trim} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"><Art design={design} fill={fill} trim={trim} id={id}/></svg>;
}
