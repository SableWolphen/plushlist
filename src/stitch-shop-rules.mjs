// The shop uses the device's calendar date, like daily Stitches. Meteorological
// seasons (Northern Hemisphere); original monthly collectibles keep their month.
const seasonalLooks={"wardrobe-penguin":"winter","wardrobe-otter":"summer"};
export function shopDate(now=new Date()){
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
}
export function shopSeason(date){
  const month=Number(/^\d{4}-(\d\d)-\d\d$/.exec(date)?.[1]);
  return month>=1 && month<=12 ? ["winter","spring","summer","fall"][Math.floor((month%12)/3)] : null;
}
export function seasonalLabel(id,detail){
  const month=/^season([0-9]|1[01])$/.exec(id);
  return month?["January","February","March","April","May","June","July","August","September","October","November","December"][Number(month[1])]:detail?.season||seasonalLooks[id]||null;
}
export function availableInShop(id,detail,date){
  const month=/^season([0-9]|1[01])$/.exec(id);
  if(month)return shopSeason(date)!==null&&Number(date.slice(5,7))===Number(month[1])+1;
  const season=detail?.season||seasonalLooks[id];
  return !season||season===shopSeason(date);
}
export const roomPositions=["Left shelf","Right shelf","Left floor","Right floor","Left wall","Right wall"];
export function itemPlacement(id,detail){return detail||(["lamp","chair","bed"].includes(id)?{placement:"ground"}:null);}
export function itemPositions(detail){
  return detail?.placement==="ground"?roomPositions.slice(2,4):detail?.placement==="wall"?roomPositions.slice(4):detail?.placement==="shelf"?roomPositions.slice(0,2):roomPositions.slice(0,4);
}
export function placeRoomItem(layout,id,position){
  const next={...layout};
  for(const key of Object.keys(next))if(next[key]===id)delete next[key];
  if(position)next[position]=id;
  return next;
}
export function previewRoomItem(saved,slot,id,detail,position){
  if(detail?.surface)return {...saved,design:{...saved.design,[slot]:{...saved.design?.[slot],[detail.surface]:id}}};
  if(!itemPositions(detail).includes(position))return saved;
  return {...saved,layout:{...saved.layout,[slot]:placeRoomItem(saved.layout[slot],id,position)}};
}
// Only mix one recognized head piece with one recognized body piece. Full
// costumes and legacy single-slot looks keep their prior replacement behavior.
export function wardrobePart(id,lookup){
  if(id==="stars")return "head";
  const kind=lookup(id)?.[4];
  return id?.startsWith("wardrobe-") ? (kind==="hats"||kind==="clips"?"head":kind==="cozy"?"body":null) : null;
}
export function wardrobePair(primary,extra,selected,lookup){
  const previous=[primary,extra].filter(Boolean);
  if(selected===""||selected==null)return {wear:selected,wearExtra:null};
  if(previous.includes(selected))return {wear:primary,wearExtra:extra??null};
  const kind=wardrobePart(selected,lookup);
  const partner=kind&&previous.find(id=>wardrobePart(id,lookup)===(kind==="head"?"body":"head"));
  return {wear:selected,wearExtra:partner||null};
}
