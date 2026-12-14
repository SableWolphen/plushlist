import { roomPacks, packFor, chooseRoomPack } from "../room-packs.mjs";
import { hasGoldFeature } from "../plush-gold.js";

export function RoomPacks({ saved, slot, update, failed, accountStart }) {
  const selected = packFor(saved,slot);
  const canApply = hasGoldFeature("advanced_personalization", { accountCreatedAt:accountStart });
  if (!canApply && !selected) return null;
  const apply = id => update(old => chooseRoomPack(old,slot,id,canApply));
  return <details className="tr-card tr-packs">
    <summary>Room packs{selected ? " · "+selected.name : ""}</summary>
    <p>Choose a look for layout {slot}. Your own wallpaper, window and furniture stay in place.</p>
    {canApply && <div className="tr-grid">{roomPacks.map(pack =>
      <button key={pack.id} type="button" aria-pressed={pack===selected} disabled={failed}
        onClick={()=>apply(pack===selected ? null : pack.id)}>
        <img width="120" height="60" alt="" src={"./assets/worlds/"+pack.scene+".svg"}/>
        <strong>{pack.name}</strong>
      </button>)}</div>}
    <p role="status">{selected ? selected.note : "Your own layout is showing."}</p>
    {selected && <button type="button" disabled={failed} onClick={()=>apply(null)}>Remove room pack</button>}
  </details>;
}
