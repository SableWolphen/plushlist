import assert from "node:assert/strict";
import { FIRST_MINUTE_TASK, armFirstWin, firstMinuteCandidate, firstWinHandledInline, takeFirstWin } from "../src/first-minute.mjs";

import {onboardingSensoryPatch} from "../src/onboarding-sensory.mjs";

assert.deepEqual(onboardingSensoryPatch(), {});
assert.deepEqual(onboardingSensoryPatch({reduced_motion:true,high_contrast:false,quiet_start:"22:45",quiet_end:"06:15",notifications_enabled:true,user_id:"wrong"}), {reduced_motion:true,high_contrast:false,quiet_start:"22:45",quiet_end:"06:15"});
assert.deepEqual(onboardingSensoryPatch({reduced_motion:"true",high_contrast:null,quiet_start:"24:45",quiet_end:"6:15"}), {});

const date="2026-12-17";
const now=Date.parse(date+"T18:00:00Z");
const user={id:"00000000-0000-4000-8000-000000000001",created_at:new Date(now-1000).toISOString()};
const other="00000000-0000-4000-8000-000000000002";
const blank={display_name:"",account_type:"little"};
const own={user_id:user.id,task_key:FIRST_MINUTE_TASK};
assert.equal(firstMinuteCandidate(user,blank,[],false,now),true);
assert.equal(firstMinuteCandidate(user,{...blank,display_name:"Existing"},[],false,now),false);
assert.equal(firstMinuteCandidate(user,{...blank,account_type:"caretaker"},[],false,now),false);
assert.equal(firstMinuteCandidate({...user,created_at:"2026-11-01"},blank,[],false,now),false);
assert.equal(firstMinuteCandidate(user,blank,[own],false,now),true);
assert.equal(firstMinuteCandidate(user,blank,[{...own,archived_at:date}],false,now),false);
assert.equal(firstMinuteCandidate(user,blank,[own,{...own,task_key:"another-task"}],false,now),false);
assert.equal(firstMinuteCandidate(user,blank,[own],true,now),false);
const store=new Map(), storage={getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)};
armFirstWin(storage,user.id,date);
assert.equal(takeFirstWin(storage,other,date,true),false);
assert.equal(takeFirstWin(storage,user.id,"2026-12-18",true),false);
assert.equal(takeFirstWin(storage,user.id,date,true),true);
assert.equal(firstWinHandledInline(storage,user.id,date),true);
assert.equal(firstWinHandledInline(storage,other,date),false);
assert.equal(firstWinHandledInline(storage,user.id,"2026-12-18"),false);
armFirstWin(storage,user.id,date);
assert.equal(takeFirstWin(storage,user.id,date,true),false,"another mount or setup retry cannot replay");
armFirstWin(storage,other,date);
assert.equal(takeFirstWin(storage,other,date),true);
assert.equal(firstWinHandledInline(storage,other,date),false,"Plan does not change its existing celebration");
assert.equal(takeFirstWin({getItem:()=>date,setItem:()=>{throw Error("unwritable");}},user.id,date,true),false);
console.log("First minute: owner, age, one-starter recovery, expiry, local write safety and no replay.");
