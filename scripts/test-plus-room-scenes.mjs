import assert from "node:assert/strict";
import {ROOM_SCENES,roomSceneFor,roomSceneKey,verifiedRoomSceneExpiry,loadRoomSceneAccess,readRoomScene,canUnlockPlusShopItem} from "../src/plus-room-scenes.mjs";
const A="00000000-0000-4000-8000-000000000001",B="00000000-0000-4000-8000-000000000002";
const now=Date.now(),expiry=now+60000;
const row={user_id:A,provider:"google_play",product_id:"plushlife_plus:plus-yearly",status:"active",last_verified_at:new Date(now-1000).toISOString(),expires_at:new Date(expiry).toISOString()};
assert.deepEqual(ROOM_SCENES.map(item=>item.id),["golden","rainy","dusk"]);
assert.equal(verifiedRoomSceneExpiry([row],A,now),expiry);
for(const invalid of [
  {...row,user_id:B},{...row,provider:"unknown"},{...row,last_verified_at:null},{...row,last_verified_at:new Date(now+3000).toISOString()},{...row,expires_at:new Date(now).toISOString()},{...row,status:"expired"},{...row,status:"on_hold"},{...row,expires_at:null},
])assert.equal(verifiedRoomSceneExpiry([invalid],A,now),0);
assert.equal(verifiedRoomSceneExpiry([],A,now),0);
assert.equal(verifiedRoomSceneExpiry([row],B,now),0);
assert.equal(verifiedRoomSceneExpiry([row],null,now),0);
assert.equal(readRoomScene({getItem:key=>key===roomSceneKey(A)?"golden":null},B),"");
assert.equal(readRoomScene({getItem:key=>key===roomSceneKey(A)?"golden":null},A),"golden");
assert.equal(readRoomScene({getItem:()=>"<script>"},A),"");
assert.equal(roomSceneFor("__proto__"),undefined);
const expected=[["select","user_id,provider,product_id,status,expires_at,last_verified_at"],["eq","user_id",A],["in","product_id",["plushlife_plus","plushlife_plus:plus-monthly","plushlife_plus:plus-yearly"]],["limit",12]];
function client(response){
  const calls=[];
  const query={
    select(...args){calls.push(["select",...args]);return this;},
    eq(...args){calls.push(["eq",...args]);return this;},
    in(...args){calls.push(["in",...args]);return this;},
    gt(column,value){assert.equal(column,"expires_at");assert.ok(Math.abs(Date.parse(value)-Date.now())<=5000);return this;},
    async limit(...args){calls.push(["limit",...args]);assert.deepEqual(calls,expected);return response;},
  };
  return {from(table){assert.equal(table,"entitlements");return query;}};
}
assert.deepEqual(await loadRoomSceneAccess(client({data:[row]}),A),{status:"verified",until:expiry});
assert.deepEqual(await loadRoomSceneAccess(client({data:[{...row,user_id:B}]}),A),{status:"preview",until:0});
assert.deepEqual(await loadRoomSceneAccess(client({error:{message:"offline"}}),A),{status:"unavailable",until:0});
console.log("Room-scene grant is current, verified, owner-scoped and read-only. Preference keys do not cross accounts.");

const grant={status:"verified",until:expiry};
assert.equal(canUnlockPlusShopItem(grant,{now}),true);
assert.equal(canUnlockPlusShopItem(grant,{now:expiry}),false);
assert.equal(canUnlockPlusShopItem(grant,{now,online:false}),false);
assert.equal(canUnlockPlusShopItem({...grant,status:"unavailable"},{now}),false);
