// Small, reusable fabric tiles for original room furnishings, accessories and the keepsake quilt.
export const fabrics=[
  ["Peach","#ffcfab","#aa5744"],["Mint","#afe7ce","#277960"],["Bluebell","#bbcffa","#49558c"],
  ["Buttercup","#ffea9d","#9b672e"],["Lilac","#dec5ff","#73449e"],["Berry","#f7aec4","#a03767"],
  ["Lagoon","#8bdae1","#276571"],["Oat","#f4e5ca","#89654b"],["Sage","#cddd9f","#526d3a"],
  ["Plum","#925b97","#fff0fd"],["Cocoa","#754551","#ffdbc5"],["Night","#414878","#ffe699"]
];
export const prints=["Stars","Hearts","Blooms","Diamonds","Moons","Dots"];
const motifs=["★","♥","✿","◆","☾","●"];
export const cuts=[["Kerchief",30],["Bow",40],["Pillow",35],["Rug",55],["Bunting",45]];
export function pattern(i){
  const [name,base,ink]=fabrics[i%12];
  const print=Math.floor(i/12)%6;
  return {name:name+" "+prints[print].toLowerCase(),base,ink,mark:motifs[print]};
}
export function textile(id){
  if(!/^cloth-[0-4]-([0-9]|[1-6][0-9]|7[01])$/.test(id))return null;
  const [,cut,n]=id.split("-").map(Number);
  return {...pattern(n),id,cut,n,cost:cuts[cut][1],title:cuts[cut][0]+" · "+pattern(n).name};
}

export function Swatch({n,empty=false}){
  const {base,ink,mark}=pattern(n);
  return <i aria-hidden="true" className="pw-swatch" style={empty?{}:{backgroundColor:base,color:ink}}>{empty?"":mark}</i>;
}
export function Textile({id}){
  const item=textile(id);
  if(!item)return null;
  const {cut,base,ink,mark}=item;
  const form=[
    "M5 16 Q50 32 95 16 L55 58 Q50 63 45 58Z",
    "M45 21 Q0 -7 5 15 L5 48 Q6 63 45 43 H55 Q94 63 95 48 L95 15 Q100 -7 55 21Z",
    "M9 4Q50 12 91 4 Q99 4 95 15 Q91 32 95 49 Q99 60 90 59 Q50 52 10 59 Q1 60 5 49 Q9 32 5 15 Q1 4 9 4Z",
    "M6 32A44 25 0 1 0 94 32A44 25 0 1 0 6 32",
    "M1 10L33 18L17 49Z M34 18Q50 22 66 18L50 55Z M67 18L99 10L83 49Z"
  ][cut];
  return <svg viewBox="0 0 100 64" aria-hidden="true" className={"pw-fabric pw-cut"+cut}>
    <path d={form} fill={base} stroke="#673f60" strokeWidth="2.2" strokeLinejoin="round"/>
    <path d={form} fill="none" stroke={ink} strokeWidth="1.1" strokeDasharray="3 2" transform="translate(5 3) scale(.9)"/>
    {cut===1&&<rect x="41" y="17" width="18" height="30" rx="8" fill={ink}/>}
    {(cut===0?[38,50,62]:cut===1?[21,79]:cut===4?[17,50,83]:[26,50,74]).map((x,i)=>
      <text key={x} textAnchor="middle" x={x} y={cut===4&&i!==1?29:cut===0?39:38} fontSize={cut===4?12:cut===0?11:17} fill={ink}>{mark}</text>)}
  </svg>;
}
export const quiltNames=["Moonlight","Wildflower","Seashell","Cloudberry","Campfire","Snowdrop"];
export const patchNames=["Moon","Star","Bloom"];
export function Quilt({index,patternId,size=6}){
  return <span className="pw-quilt" role="img" aria-label={quiltNames[index%6]+" quilt · "+size+" of 6 patches"}>
    {[0,1,2,3,4,5].map(i=><Swatch key={i} empty={i>=size} n={i===5?[59,3,29][patternId]??59:(index*7+[17,3,25,50,40][i])%72}/>)}
  </span>;
}

export function DressedPlush({saved,children,bedtime=false,hideAccessory=false}){
  const index=saved.blanket;
  return <span className="pw-friend">
    {children}
    {!hideAccessory&&saved.accessory&&saved.owned.includes(saved.accessory)&&<Textile id={saved.accessory}/>}
    {bedtime&&Number.isInteger(index)&&saved.patches?.[index]!=null&&<Quilt index={index} patternId={saved.patches[index]}/>}
    {saved.buddy&&saved.claimedQuests?.includes(saved.buddy)&&<span className="pw-pal" aria-hidden="true">{({nest:"🐦",firefly:"🐝",shell:"🦦",post:"🐙",tent:"🦔",cloud:"🐑"})[saved.buddy]}</span>}
  </span>;
}
