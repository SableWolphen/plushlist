import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {RAINY_DAY_PREVIEW,rainyDayInSeason} from "../src/rainy-day-preview.mjs";
import {MORE_ROOM_ITEMS,SHOP_DETAILS} from "../src/stitch-shop-catalog.mjs";
import {roomWearable,ownsRoomWearable} from "../src/room-wardrobe.mjs";
import {roomPurchase} from "../src/plushworld.mjs";

assert.equal(rainyDayInSeason("2027-02-28"),false);
assert.equal(rainyDayInSeason("2027-03-01"),true);
assert.equal(rainyDayInSeason("2027-05-31"),true);
assert.equal(rainyDayInSeason("2027-06-01"),false);
assert.equal(rainyDayInSeason("2027-12-01"),false);
assert.equal(rainyDayInSeason(""),false);
assert.equal(roomWearable("wardrobe-stitch-raincoat")[3],120);
assert.equal(MORE_ROOM_ITEMS.find(([id])=>id==="wall-petal-rain")[3],65);
const original=Object.freeze({owned:Object.freeze(["wall-petal-rain"]),spent:65,layout:{A:{}}});
for(const id of [RAINY_DAY_PREVIEW.coat,RAINY_DAY_PREVIEW.paper]){
  assert.equal(SHOP_DETAILS[id],undefined,"preview art must never join regular catalog data");
  assert.equal(roomWearable(id),undefined);
  assert.equal(ownsRoomWearable({owned:[id]},99,id),false,"even counterfeit local ownership cannot register preview-only wardrobe art");
  assert.equal(roomPurchase(original,10000,id,1),original,"even a funded caller cannot accidentally buy preview art");
}
const sprite=readFileSync(new URL("../assets/plush-wardrobe-stitch-v1.svg",import.meta.url),"utf8");
assert.match(sprite,new RegExp('id="'+RAINY_DAY_PREVIEW.coat+'-front"'));
assert.match(sprite,new RegExp('id="'+RAINY_DAY_PREVIEW.coat+'-back"'));
console.log("Rainy Day art previews stay outside ownership and purchase; normal prices and Spring boundaries hold.");
