import {availableInShop} from "../src/stitch-shop-rules.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {SHOP_DETAILS,MORE_ROOM_ITEMS,MORE_WEARABLE_ITEMS,currentShopGoalInfo} from "../src/stitch-shop-catalog.mjs";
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
 assert.ok(Number.isInteger(cost) && cost>=25 && cost<=650 && cost%5===0);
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
const saveUps=all.filter(([id,,,cost])=>cost>=275);
assert.ok(saveUps.length>=5 && saveUps.length<=8,"only selected pieces are long-term goals");
assert.ok(saveUps.every(([id])=>!SHOP_DETAILS[id].season&&!SHOP_DETAILS[id].plusCollection),"saving goals remain available any time");
const steadyWeek=score(Object.fromEntries(Array.from({length:7},(_,i)=>["2026-12-"+(14+i),{steps:3}])), "2026-12-20").earned;
assert.equal(steadyWeek,400);
for(const id of ["decor-quilted-bed","wardrobe-stitch-stargazer"]){
  const item=all.find(([key])=>key===id);
  assert.ok(item[3]>steadyWeek && item[3]<=steadyWeek*2, id);
  const old={name:"old price",cost:140};
  assert.deepEqual(currentShopGoalInfo(id,old),{name:item[1],cost:item[3]});
  assert.deepEqual(old,{name:"old price",cost:140},"informational projection does not write an account setting");
}
assert.equal(all.find(([id])=>id==="decor-cushion")[3],25);
assert.equal(all.find(([id])=>id==="wardrobe-stitch-daisy-snap")[3],25);
console.log(all.length+" catalog items validate authored artwork, pricing and season metadata.");
// All four expanded collections keep existing stock and add a first-day
// option to Clover Club, Moon Milk and Honey Nook without changing purchase policy.
for(const [id,cost,group] of [
 ["wardrobe-stitch-plus-clover-cap",35,"clover-club"],["wardrobe-stitch-plus-daisy-clip",25,"clover-club"],
 ["decor-plus-fern-cushion",30,"clover-club"],["wardrobe-stitch-plus-moon-pin",25,"moon-milk"],
 ["decor-plus-starry-lamp",45,"moon-milk"],["wardrobe-stitch-plus-picnic-bandana",35,"strawberry-picnic"],
 ["decor-plus-berry-basket",40,"strawberry-picnic"],["wardrobe-stitch-plus-honeybee-clip",25,"honey-nook"],
 ["wardrobe-stitch-plus-waffle-snood",40,"honey-nook"],["decor-plus-honey-reading-lamp",45,"honey-nook"],
]){
 const metadata=SHOP_DETAILS[id];
 assert.equal(metadata.plusCollection,group,id);
 assert.equal(metadata.plusCost,cost,id);
 assert.equal(metadata.season,undefined,"These collections are evergreen, unlike seasonal stock");
 assert.equal(all.find(row=>row[0]===id)[3],cost);
 assert.ok(cost<=twoDayCredits,id+" can be earned with two first steps");
}

const newSeasonalIds=["wall-bloom-stitch", "window-blossom-frame", "floor-shore-tile", "window-seashell-arch", "wall-maple-stitch", "window-cider-frame", "floor-frost-parquet", "window-snowbell-round", "decor-seasonal-petal-lamp", "decor-seasonal-fern-pot", "decor-seasonal-beach-basket", "decor-seasonal-coral-pad", "decor-seasonal-cider-bookshelf", "decor-seasonal-cider-stool", "decor-seasonal-snowglobe-lamp", "decor-seasonal-mitten-rug", "wardrobe-stitch-seasonal-sunshower", "wardrobe-stitch-seasonal-sunshower-clip", "wardrobe-stitch-seasonal-shoreline", "wardrobe-stitch-seasonal-shoreline-clip", "wardrobe-stitch-seasonal-acorn-knit", "wardrobe-stitch-seasonal-acorn-knit-clip", "wardrobe-stitch-seasonal-snow-cape", "wardrobe-stitch-seasonal-snow-cape-clip"];

const starts={spring:"2026-03-01",summer:"2026-06-01",fall:"2026-09-01",winter:"2026-12-01"};
for(const [season,start] of Object.entries(starts)){
  const rows=all.filter(([id])=>newSeasonalIds.includes(id)&&SHOP_DETAILS[id].season===season);
  assert.equal(rows.length,6);
  assert.equal(rows.filter(([id])=>id.startsWith("wardrobe-stitch-")).length,2);
  assert.equal(rows.filter(([id])=>SHOP_DETAILS[id].surface==="window").length,1);
  assert.ok(rows.some(([id,,,cost])=>!id.startsWith("wardrobe-")&&cost<=40));
  for(const [id] of rows){
    assert.equal(availableInShop(id,SHOP_DETAILS[id],start),true);
    for(const [other,date] of Object.entries(starts))if(other!==season)assert.equal(availableInShop(id,SHOP_DETAILS[id],date),false,id);
  }
}
