import {companionAccountKey} from "./companion-account-storage.mjs";
import {planFromEntitlementRows} from "./subscription-policy.mjs";

export const ROOM_SCENES=Object.freeze([
  Object.freeze({id:"golden",name:"Golden afternoon",detail:"Honey-colored sunlight and soft clouds"}),
  Object.freeze({id:"rainy",name:"Rainy window",detail:"Quiet raindrops against a blue-gray sky"}),
  Object.freeze({id:"dusk",name:"Starry dusk",detail:"A little crescent and a violet evening sky"}),
]);
const products=Object.freeze(["plushlife_plus","plushlife_plus:plus-monthly","plushlife_plus:plus-yearly"]);
export const roomSceneFor=id=>ROOM_SCENES.find(scene=>scene.id===id);
export const roomSceneKey=owner=>companionAccountKey("plus-room-scene:v1",owner);

export function verifiedRoomSceneExpiry(rows,owner,now=Date.now()){
  if(!roomSceneKey(owner)||!Array.isArray(rows))return 0;
  return rows.reduce((latest,row)=>{
    const expires=Date.parse(row?.expires_at),verified=Date.parse(row?.last_verified_at);
    return row?.user_id===owner && products.includes(row.product_id) && Number.isFinite(verified)&&verified<=now&&expires>now&&planFromEntitlementRows([row],now)==="plushplus"
      ? Math.max(latest,expires) : latest;
  },0);
}

export async function loadRoomSceneAccess(client,owner){
  if(!roomSceneKey(owner)||typeof client?.from!=="function")return {status:"unavailable",until:0};
  try{
    // A current cutoff excludes expired rows at the server and prevents a
    // confirm read from reusing an earlier HTTP response for the same URL.
    const cutoff=new Date().toISOString();
    const {data,error}=await client.from("entitlements").select("user_id,provider,product_id,status,expires_at,last_verified_at")
      .eq("user_id",owner).in("product_id",products).gt("expires_at",cutoff).limit(12);
    if(error||!Array.isArray(data))return {status:"unavailable",until:0};
    const until=verifiedRoomSceneExpiry(data,owner);
    return {status:until?"verified":"preview",until};
  }catch(_error){return {status:"unavailable",until:0};}
}

export function readRoomScene(storage,owner){
  const key=roomSceneKey(owner);
  if(!key)return "";
  try{const value=storage.getItem(key);return roomSceneFor(value)?value:"";}catch(_error){return "";}
}

// Collections use the same owner-scoped verified entitlement as room scenes.
export function canUnlockPlusShopItem(access,{online=true,now=Date.now()}={}){
  return online && access?.status==="verified" && Number.isFinite(access.until) && access.until>now;
}
