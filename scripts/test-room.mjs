import assert from 'node:assert/strict';
import {earn,roomItemStory,score} from '../src/room-model.mjs';
const day='2026-12-12';
const history=[{progress_date:day,completed_keys:['a','a']},{progress_date:'2026-12-13',completed_keys:['later']}];
const first=earn({},day,history,[],[],new Set(['a']),false);
// Taking Rest, leaving days blank, and returning can never lower spendable Stitches.
const wallet=(ledger,date)=>score(ledger,date,2).earned-15;
const noEntry=earn(first,'2026-12-15',[],[],[],new Set(),false);
assert.equal(wallet(noEntry,'2026-12-15'),wallet(first,day));
const restLogged=earn(noEntry,'2026-12-15',[],[{check_date:'2026-12-15',day_type:'rest'}],[],new Set(),false);
assert.ok(wallet(restLogged,'2026-12-15')>=wallet(noEntry,'2026-12-15'));
const restarted=earn(restLogged,'2026-12-16',[],[],[],new Set(['return-step']),false);
assert.ok(wallet(restarted,'2026-12-16')>=wallet(restLogged,'2026-12-15'));
assert.equal(restarted[day].steps,1);
assert.equal(score(first,day).earned,30);
assert.equal(score(first,day,2).earned,60,'each badge adds 15 stitches');
assert.equal(score(first,day,-3).earned,30,'no negative badge counts');
assert.deepEqual(earn(first,day,[],[],[],new Set(),false),first);
const next=earn(first,day,history,[{check_date:day}],[day],new Set('abcdef'),true);
assert.equal(score(next,day).earned,85);
assert.equal(score(first,day).earned,30);
const week=earn(next,day,[],[],['2026-12-06','2026-12-07','2026-12-09','2026-12-10'],new Set(),false);
assert.deepEqual(score(week,day),{earned:255,week:4,month:5,year:5,level:2,title:'New Friends',dates:Object.keys(week).sort()});
assert.equal(score(week,'2027-01-01').year,0);
console.log('Room daily caps, replay, week boundaries, friendship and year rollover passed.');

import {weeklyDates, validDate, stickerFor, stickerSet, summarize, friendship} from "../src/companion-journey.mjs";
import {COZY_DESTINATIONS, MAIN_DESTINATIONS, cozyNeighbor} from "../src/navigation.mjs";
assert.deepEqual(COZY_DESTINATIONS.map(d=>d.id),["today","tasks","care","progress","guardian"]);
assert.equal(MAIN_DESTINATIONS.at(-1).id,"guardian");
assert.equal(cozyNeighbor("week",1),"care");
assert.equal(cozyNeighbor("plush",1),"tasks");
assert.equal(cozyNeighbor("progress",1),"guardian");
assert.equal(cozyNeighbor("guardian",-1),"progress");
assert.equal(weeklyDates("2027-01-01")[0],"2026-12-28");
assert.equal(weeklyDates("2027-01-01")[6],"2027-01-03");
assert.equal(validDate("2024-02-29"),true);
assert.equal(validDate("2025-02-29"),false);
assert.equal(validDate("2026-12-32"),false);
const sessions=[{check_date:day,completed_at:"now"},{check_date:day,completed_at:"again"},{check_date:"2026-12-11",completed_at:null}];
const pause=earn({},day,[],[],[],new Set(),false,sessions);
assert.deepEqual(pause,{[day]:{calm:1}});
assert.equal(score(pause,day).earned,25);
const resumed=earn(pause,"2026-12-15",[],[],[],new Set(),true);
assert.equal(score(resumed,"2026-12-15").earned,60);
assert.deepEqual(summarize(resumed,"2026-12"),{count:2,steps:0,checks:1,notes:0,pauses:1});
assert.equal(score({...pause,[day]:{calm:1,adventure:1}},day).earned,30);
assert.equal(stickerSet.length,new Set(stickerSet).size);
assert.ok(stickerSet.includes(stickerFor("2026-12-31")));
const longHistory=Object.fromEntries(Array.from({length:300},(_,i)=>[new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),{calm:1}]));
assert.equal(score(longHistory,day).title,friendship.at(-1)[1]);
console.log("Navigation, calm activities, recap, seasonal stickers and comeback bonuses passed.");

// Receipts must reconcile with the ledger. Never invent a badge award date.
import {todayReceipt} from "../src/room-model.mjs";
const details=(days,date=day,badges=3)=>todayReceipt(days,date,score(days,date,badges));
// The signed-in RoomProvider computes a receipt even for an empty history
// before Settings can open. Stock Android 10 lacks Array.prototype.at.
const nativeArrayAt = Object.getOwnPropertyDescriptor(Array.prototype,"at");
try {
  delete Array.prototype.at;
  assert.deepEqual(details({}),{credits:{},total:0});
  assert.equal(details(resumed,"2026-12-15").credits.returning,10);
} finally {
  if (nativeArrayAt) Object.defineProperty(Array.prototype,"at",nativeArrayAt);
}
assert.equal(details(first).total,30);
assert.equal(details(first,day,99).total,30);
assert.equal(details(next).total,85);
assert.equal(details(next).credits.steps,50);
assert.equal(details(next,"2026-12-13").total,0);
assert.equal(details(resumed,"2026-12-15").credits.returning,10);
assert.equal(details(week).credits.week,50);
assert.equal(details({[day]:{rest:1}}).total,20);
assert.equal(details({[day]:{focus:500}}).total,20);
assert.equal(details({[day]:{adventure:1}}).total,25);
for(const days of [week,resumed,longHistory]){
  let running=0;
  for(const date of Object.keys(days).sort()){
    running+=details(days,date).total;
    assert.equal(running,score(days,date).earned);
  }
}
console.log("Stitch receipts match daily caps, one-time bonuses, rest, focus, return and week boundaries.");

assert.equal(roomItemStory({owned:[]},"pillow",5),"Available through room level 5.");
assert.equal(roomItemStory({owned:["mint"]},"mint",10),"Part of your collection.");
assert.equal(roomItemStory({owned:["bear"]},"bear"),"Part of your collection.");
assert.equal(roomItemStory({owned:[]},"unknown"),null);
