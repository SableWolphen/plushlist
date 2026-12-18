import {MORE_WEARABLE_ITEMS} from "./stitch-shop-catalog.mjs";
// Room-only wearables use the existing earned-Stitches ledger and one room-outfit choice.
export const ROOM_WEARABLES = [
  ["pjs","Berry pajamas","🍓",90,"cozy"],
  ["mint","Mint pajamas","🌱",90,"cozy"],
  ["stars","Star pin","⭐",60,"clips"],
  ["pacifier","Pacifier","🍼",60,""],
  ["wardrobe-beret","Jamberry Beret",null,100,"hats",false],
  ["wardrobe-bucket","Honey Bucket Hat",null,80,"hats",false],
  ["wardrobe-beanie","Bluebell Beanie",null,40,"hats",false],
  ["wardrobe-straw","Sunday Straw Hat",null,100,"hats",false],
  ["wardrobe-sailor","Cloud Sailor Cap",null,60,"hats",false],
  ["wardrobe-newsboy","Cinnamon Newsboy",null,30,"hats",false],
  ["wardrobe-acorn","Acorn Knit Cap",null,40,"hats",false],
  ["wardrobe-bonnet","Poppy Sunbonnet",null,180,"hats",false],
  ["wardrobe-visor","Dandelion Visor",null,30,"hats",false],
  ["wardrobe-leafhat","Leaf Topper",null,60,"hats",false],
  ["wardrobe-sleepcap","Midnight Sleepcap",null,160,"hats",false],
  ["wardrobe-clip","Buttercup Clip",null,30,"clips",false],
  ["wardrobe-cherry","Cherry Pair",null,40,"clips",false],
  ["wardrobe-rainbow","Rainbow Barrette",null,80,"clips",false],
  ["wardrobe-shell","Pink Shell Clip",null,60,"clips",false],
  ["wardrobe-key","Tiny Key Pin",null,30,"clips",false],
  ["wardrobe-sprout","Two-Leaf Clip",null,30,"clips",false],
  ["wardrobe-bells","Snowbell Clip",null,60,"clips",false],
  ["wardrobe-moonpin","Crescent Pin",null,40,"clips",false],
  ["wardrobe-duo","Double Star Snap",null,60,"clips",false],
  ["wardrobe-berrybow","Berry Side Bow",null,80,"clips",false],
  ["wardrobe-snap","Confetti Barrette",null,40,"clips",false],
  ["wardrobe-scarf","Moonbeam Scarf",null,80,"cozy",false],
  ["wardrobe-mallow","Marshmallow Sweater",null,100,"cozy",false],
  ["wardrobe-cardigan","Cloudberry Cardigan",null,160,"cozy",false],
  ["wardrobe-honeycape","Honeycomb Capelet",null,180,"cozy",false],
  ["wardrobe-picnic","Moss Picnic Kerchief",null,30,"cozy",false],
  ["wardrobe-muffler","Rose Cocoa Muffler",null,80,"cozy",false],
  ["wardrobe-overalls","Bluebell Overalls",null,160,"cozy",false],
  ["wardrobe-poncho","Petal Rain Poncho",null,200,"cozy",false],
  ["wardrobe-duffel","Clover Duffle",null,120,"cozy",false],
  ["wardrobe-vest","Soft Oat Vest",null,40,"cozy",false],
  ["wardrobe-shawl","Mint Attic Shawl",null,100,"cozy",false],
  ["wardrobe-hood","Puddle Hood Set",null,240,"costumes",true],
  ["wardrobe-bee","Bumble Buddy",null,160,"costumes",false],
  ["wardrobe-baker","Little Baker",null,180,"costumes",false],
  ["wardrobe-mushroom","Toadstool Scout",null,320,"costumes",false],
  ["wardrobe-astro","Pocket Astronaut",null,480,"costumes",false],
  ["wardrobe-firefly","Firefly Explorer",null,240,"costumes",false],
  ["wardrobe-berry","Strawberry Picnic",null,200,"costumes",false],
  ["wardrobe-wizard","Twilight Wizard",null,400,"costumes",false],
  ["wardrobe-bunny","Bunny Market Set",null,240,"costumes",false],
  ["wardrobe-penguin","Snowy Penguin",null,400,"costumes",false],
  ["wardrobe-otter","Seashell Beachcomber",null,320,"costumes",false],
];
ROOM_WEARABLES.push(...MORE_WEARABLE_ITEMS);
export const WARDROBE_GROUPS = [["","All"],["hats","Hats"],["clips","Clips"],["cozy","Cozy"],["costumes","Costumes"]];
const roomOutfitIds = new Map(ROOM_WEARABLES.map(look=>[look[0],look]));
export function roomWearable(id) { return roomOutfitIds.get(id); }
export const MINT_ROOM_LEVEL=10;

export function ownsRoomWearable(saved,level,id) {
  return !!roomWearable(id) && (saved.owned.includes(id) || (id==="mint"&&level>=MINT_ROOM_LEVEL));
}
