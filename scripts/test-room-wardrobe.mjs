import assert from "node:assert/strict";
import fs from "node:fs";
import {ROOM_WEARABLES,WARDROBE_GROUPS,ownsRoomWearable,roomWearable} from "../src/room-wardrobe.mjs";
import {roomPurchase} from "../src/plushworld.mjs";
const oldItems=[["pjs","Berry pajamas","🍓",90],["mint","Mint pajamas","🌱",90],["stars","Star pin","⭐",60],["pacifier","Pacifier","🍼",60]];
assert.deepEqual(ROOM_WEARABLES.slice(0,4).map(o=>o.slice(0,4)),oldItems);
const items=ROOM_WEARABLES.slice(4,48);
assert.equal(items.length,44);
assert.equal(new Set(ROOM_WEARABLES.map(x=>x[0])).size,ROOM_WEARABLES.length);
assert.equal(new Set(ROOM_WEARABLES.map(x=>x[1])).size,ROOM_WEARABLES.length);
const prices=[
 [100,80,40,100,60,30,40,180,30,60,160],
 [30,40,80,60,30,30,60,40,60,80,40],
 [80,100,160,180,30,80,160,200,120,40,100],
 [240,160,180,320,480,240,200,400,240,400,320],
];
for(const [i,[kind]] of WARDROBE_GROUPS.slice(1).entries())assert.deepEqual(items.filter(x=>x[4]===kind).map(x=>x[3]),prices[i]);
const legacySprite=fs.readFileSync(new URL("../assets/plush-outfits.svg",import.meta.url),"utf8");
assert.match(legacySprite, /id="bow-front"/);
assert.doesNotMatch(legacySprite, /id="wardrobe-/);
const sprite=fs.readFileSync(new URL("../assets/plush-wardrobe-v1.svg",import.meta.url),"utf8");
assert.match(fs.readFileSync(new URL("../service-worker.js",import.meta.url),"utf8"), /"\.\/assets\/plush-wardrobe-v1\.svg"/);
assert.doesNotMatch(sprite, /id="bow-front"/);
assert.ok(!/<script|foreignObject|javascript:/i.test(sprite));
const symbols=new Map([...sprite.matchAll(/<symbol id="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/g)].map(m=>[m[1],m[2]]));
for(const [id,name,,cost,kind,back] of items){
  assert.match(id,/^wardrobe-[a-z]+$/);assert.equal(roomWearable(id)[1],name);
  assert.ok(Number.isSafeInteger(cost));assert.ok(WARDROBE_GROUPS.some(x=>x[0]===kind));
  assert.ok(symbols.get(id+"-front")?.trim(),id+" needs actual vector art");if(back)assert.ok(symbols.get(id+"-back")?.trim());
}
assert.equal(new Set(items.map(([id])=>symbols.get(id+"-front"))).size,44);
const old={days:{a:{hello:1}},owned:["pjs","stars","cloth-0-0"],wear:"pjs",accessory:"cloth-0-0",layout:{A:{"Left shelf":"bear"}},spent:90,future:{preserve:true}};
const clip=roomWearable("wardrobe-clip");
assert.equal(clip[3],30);
assert.equal(ownsRoomWearable(old,0,clip[0]),false);
assert.equal(ownsRoomWearable(old,10,"mint"),true);assert.equal(ownsRoomWearable(old,9,"mint"),false);
assert.equal(ownsRoomWearable(old,11,"room-pack"),false);
assert.strictEqual(roomPurchase(old,119,clip[0],clip[3]),old);
const bought=roomPurchase(old,120,clip[0],clip[3]);
assert.deepEqual(bought,{...old,owned:[...old.owned,clip[0]],spent:120,goal:undefined});
assert.equal(ownsRoomWearable(bought,0,clip[0]),true);
assert.strictEqual(roomPurchase(bought,10000,clip[0],clip[3]),bought);
console.log("44 distinct vector symbols and fixed prices; prior wardrobe, mint eligibility, balance, ownership and same-key spend safety preserved.");
