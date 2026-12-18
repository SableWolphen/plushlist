import { companionAccountKey, currentCompanionAccountId } from "./companion-account-storage.mjs";

// The legacy single-device key lacks a verified owner. Never read, copy,
// reveal, or overwrite it. Its bytes stay intact for a future safe review.
const KEY = "growth-experiment:v2";
const ownedKey=(storage,owner)=>{
  const key=companionAccountKey(KEY,owner);
  return key&&currentCompanionAccountId(storage)===owner?key:null;
};
export function readGrowthExperiment(storage,owner){
  const key=ownedKey(storage,owner);
  if(!key)return null;
  try{
    const record=JSON.parse(storage.getItem(key)||"null");
    const value=record?.experiment;
    if(record?.owner!==owner||!value||!["running","completed"].includes(value.status)||
      typeof value.title!=="string"||typeof value.action!=="string"||
      !Number.isFinite(value.startedAt))return null;
    return value;
  }catch{return null;}
}
export function writeGrowthExperiment(storage,owner,experiment){
  const key=ownedKey(storage,owner);
  if(!key)return false;
  try{
    if(experiment===null)storage.removeItem(key);
    else storage.setItem(key,JSON.stringify({owner,experiment}));
    return true;
  }catch{return false;}
}
