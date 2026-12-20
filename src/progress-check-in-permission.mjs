import { companionAccountKey } from "./companion-account-storage.mjs";

export const checkInAnalysisKey = owner => companionAccountKey("progress:check-in-analysis:v1", owner);

export function readCheckInAnalysis(owner, storage) {
  const key=checkInAnalysisKey(owner);
  if(!key)return false;
  try{return storage?.getItem(key)==="enabled";}catch(_){return false;}
}

export function writeCheckInAnalysis(owner,enabled,storage){
  const key=checkInAnalysisKey(owner);
  if(!key||!storage)return false;
  try{
    if(enabled===true)storage.setItem(key,"enabled");
    else storage.removeItem(key);
    return true;
  }catch(_){return false;}
}
