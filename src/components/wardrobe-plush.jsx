import LivingPlush from "./living-plush.jsx";
import { RoomContext } from "./companion-contexts.js";
import { roomWearable } from "../room-wardrobe.mjs";
import {wardrobePair,wardrobePart} from "../stitch-shop-rules.mjs";

// Room-only layers never update the separately earned app-wide outfit.
export function WardrobePlush({preview,combine=false,...props}) {
  const room=React.useContext(RoomContext);
  const saved=room?.saved;
  const primary=saved?.wear, spare=saved?.wearExtra;
  const owns=id=>saved?.owned.includes(id);
  const kind=wardrobePart(primary,roomWearable);
  const extra=kind&&owns(spare)&&wardrobePart(spare,roomWearable)===(kind==="head"?"body":"head")?spare:null;
  const {wear,wearExtra}=preview==null?{wear:primary,wearExtra:extra}:combine
    ?wardrobePair(primary,extra,preview,roomWearable):{wear:preview,wearExtra:null};
  const layers=[wear,wearExtra].filter(Boolean).flatMap(id=>{
    const look=roomWearable(id);
    return look&&id.startsWith("wardrobe-")&&(id===preview||owns(id))?[{id,back:look[5]}]:[];
  });
  return <LivingPlush {...props} preview={preview==null?undefined:wear} roomLayers={layers} extraWear={wearExtra}/>;
}
