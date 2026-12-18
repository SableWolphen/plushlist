import LivingPlush from "./living-plush.jsx";
import { RoomContext } from "./companion-contexts.js";
import { roomWearable } from "../room-wardrobe.mjs";

// Rendering is room-scoped; no new room outfit changes the separately earned
// app-wide choice. An approved shop preview is never used as a saved outfit.
export function WardrobePlush({preview,...props}) {
  const saved=React.useContext(RoomContext)?.saved;
  const id=preview??saved?.wear;
  const look=roomWearable(id);
  const layer=look&&id.startsWith("wardrobe-")&&(preview!=null||saved?.owned.includes(id))?{id,back:look[5]}:null;
  return <LivingPlush {...props} preview={preview} roomLayer={layer}/>;
}
