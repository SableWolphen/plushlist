import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {SHOP_DETAILS,MORE_ROOM_ITEMS,MORE_WEARABLE_ITEMS} from "../src/stitch-shop-catalog.mjs";
import {earn,score} from "../src/room-model.mjs";
const first="2026-12-18", two="2026-12-19";
const oneDayCredit=score(earn({},first,[],[],[],new Set(["habit-one"]),false),first).earned;
const twoStepsCredit=score(earn({},first,[],[],[],new Set(["habit-one","habit-two"]),false),first).earned;
const twoDayCredits=score(earn(earn({},first,[],[],[],new Set(["habit-one"]),false),two,[],[],[],new Set(["habit-one"]),false),two).earned;
assert.equal(oneDayCredit,30);
assert.equal(twoStepsCredit,40);
assert.equal(twoDayCredits,60);
for(const rows of [MORE_ROOM_ITEMS,MORE_WEARABLE_ITEMS]){
  assert.ok(rows.filter(([id,,,cost])=>!SHOP_DETAILS[id].season&&cost<=oneDayCredit).length>=2);
}
const all=[...MORE_ROOM_ITEMS,...MORE_WEARABLE_ITEMS];
const palette=new Set(["spring","summer","fall","winter"]);
assert.equal(all.length,new Set(all.map(([id])=>id)).size);
assert.equal(all.length,Object.keys(SHOP_DETAILS).length);
assert.ok(MORE_ROOM_ITEMS.length>=30 && MORE_WEARABLE_ITEMS.length>=20);
const sprite=readFileSync(new URL("../assets/plush-wardrobe-stitch-v1.svg",import.meta.url),"utf8");
for(const [id,name,,cost] of all){
 assert.ok(name.length>=3);
 assert.ok(Number.isInteger(cost) && cost>=25 && cost<=150 && cost%5===0);
 assert.ok(!SHOP_DETAILS[id].season || palette.has(SHOP_DETAILS[id].season));
 if(id.startsWith("wardrobe-stitch-"))assert.equal(sprite.split('id="'+id+'-front"').length,2,id);
}
for(const shell of ["wall","floor","window"]){
  const options=MORE_ROOM_ITEMS.filter(([id])=>SHOP_DETAILS[id].surface===shell);
  assert.ok(options.length>=5 && options.some(([,,,cost])=>cost<=40));
}
for(const rows of [MORE_ROOM_ITEMS,MORE_WEARABLE_ITEMS]){
  assert.ok(rows.some(([,,,cost])=>cost<=30));
  for(const season of palette){
    const seasonal=rows.filter(([id])=>SHOP_DETAILS[id].season===season);
    assert.ok(seasonal.length>=2,season);
    assert.ok(seasonal.some(([,,,cost])=>cost<=40),season);
  }
}
console.log(all.length+" catalog items validate authored artwork, pricing and season metadata.");
