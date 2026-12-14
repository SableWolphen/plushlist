// Optional overlays. Keep the underlying layout, accessories and inventory
// untouched so a pack can always be removed, including after preview access.
export const roomPacks = [
  {id:"greenhouse", name:"Fern cottage", scene:"garden", wall:"Mint", floor:"Pine", rug:"Meadow", icon:"fern",
    note:"A tiny leaf is beginning to uncurl by the window."},
  {id:"beach", name:"Tide pool", scene:"ocean", wall:"Linen", floor:"Maple", rug:"Cloud", icon:"shell",
    note:"A wave has left a pair of matching shells on the shore."},
  {id:"library", name:"Cider library", scene:"autumn", wall:"Teddy", floor:"Walnut", rug:"Berry", icon:"books",
    note:"There’s a pressed maple leaf marking our place."},
  {id:"stars", name:"Star cabin", scene:"galaxy", wall:"Twilight", floor:"Walnut", rug:"Cloud", icon:"star",
    note:"Our little cabin has the best view of the Milky Way."}
];
export const packFor = (saved, slot) => roomPacks.find(pack => pack.id === saved.roomPacks?.[slot]);
export function chooseRoomPack(saved, slot, id, canApply) {
  if (!["A","B","C"].includes(slot) || (id !== null && (!canApply || !roomPacks.some(pack => pack.id === id)))) return {};
  return {roomPacks:{...saved.roomPacks,[slot]:id}};
}
export function decorateRoom(saved, slot, scene) {
  const pack = packFor(saved,slot);
  const custom = saved.design?.[slot] || {};
  return {
    scene: saved.sky || saved.scene ? scene : pack?.scene || scene,
    wall: custom.wall || pack?.wall, floor: custom.floor || pack?.floor, rug: custom.rug || pack?.rug,
    motif: pack?.icon
  };
}
