import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import renderer from "react-test-renderer";
import {buildSync} from "esbuild";
import {dayGoal,quilts,sew,recordFocus,careStep,rateCare,missionList,worldSummary,roomLoad,roomPurchase,trails} from "../src/plushworld.mjs";
import {courses,moments,suggestedMoment} from "../src/wellness-activities.mjs";
import {companionLetter,seasonFor} from "../src/world-friend.mjs";
import {companionAccountKey} from "../src/companion-account-storage.mjs";
import {score} from "../src/room-model.mjs";
import {roomPacks, chooseRoomPack, decorateRoom} from "../src/room-packs.mjs";
import {createRequire} from "node:module";

const today="2026-12-13";
const rows=["a","b","c"].map(key=>({key,label:key})).concat({key:"bonus",label:"b",isBonus:true},{key:"old",label:"o",sourceTask:{archived_at:today}});
const done={a:true,b:true,bonus:true,old:true};
for(const [mode,total] of [["tiny",1],["soft",2],["recovery",2],["rest",0],["full",3]]){
  assert.deepEqual(dayGoal(rows,done,mode),{available:3,total,completed:Math.min(total,2),reached:total===1||total===2});
}
assert.equal(dayGoal(rows,{old:true,bonus:true},"tiny").reached,false);
assert.equal(dayGoal(rows.slice(0,1),done,"soft").total,1);
const original={days:{[today]:{hello:1}},owned:["fern"],layout:{A:{"Left shelf":"fern"}},extra:"preserved"};
const old=JSON.stringify(original);
const baseRoom={...original,spent:30,sky:"Rain",design:{B:{floor:"Pine",wall:"Puppy"}}};
assert.equal(new Set(roomPacks.map(p=>p.id)).size,4);
for(const pack of roomPacks){
  assert.ok(fs.existsSync("assets/worlds/"+pack.scene+".svg"));
  assert.deepEqual(chooseRoomPack(baseRoom,"A",pack.id,false),{});
  const look={...baseRoom,...chooseRoomPack(baseRoom,"B",pack.id,true)};
  assert.deepEqual(decorateRoom(look,"B","ocean"),{floor:"Pine",wall:"Puppy",rug:pack.rug,motif:pack.icon,scene:"ocean"});
  assert.deepEqual(decorateRoom(look,"A","ocean"),decorateRoom(baseRoom,"A","ocean"));
  const reset={...look,...chooseRoomPack(look,"B",null,false)};
  assert.deepEqual(decorateRoom(reset,"B","ocean"),decorateRoom(baseRoom,"B","ocean"));
  for(const k of Object.keys(baseRoom))assert.deepEqual(reset[k],baseRoom[k]);
}
assert.deepEqual(chooseRoomPack(original,"D","library",true),{});
assert.deepEqual(chooseRoomPack(original,"A","unknown",true),{});
let saved={...original,...recordFocus(original,today,60,"start")};
assert.deepEqual(recordFocus(saved,today,60,"start"),{});
assert.deepEqual(recordFocus(saved,today,NaN,"a"),{});
assert.equal(saved.days[today].hello,1);
assert.equal(saved.days[today].focus,60);
assert.equal(JSON.stringify(original),old);
saved={...saved,...recordFocus(saved,today,240,"next")};
assert.equal(missionList(saved,[today]).find(q=>q.id==="firefly").value,300);
assert.equal(score(saved.days,today).earned,25,"multiple timers never farm extra daily stitches");
assert.equal(worldSummary(saved,["2026-01-01","2026-11-01",today]).returns,2);
const dates=["2025-01-01","2025-02-01","2025-03-01","2025-04-01","2025-05-01",today];
assert.equal(quilts(dates.slice(1),saved).ready,false);
assert.equal(quilts(dates,saved).ready,true);
assert.deepEqual(sew(saved,1,0,1),{});
saved={...saved,...sew(saved,0,2,1)};
assert.equal(quilts(dates,saved).sewn,1);
assert.equal(saved.patches[0],2);
assert.deepEqual(sew(saved,0,0,1),{});
const bought=roomPurchase(saved,40,"cloth-1-0",40);
assert.deepEqual(bought.owned,["fern","cloth-1-0"]);
assert.equal(roomPurchase(bought,100,"cloth-1-0",40),bought);
assert.equal(roomPurchase(bought,40,"pillow",1),bought);
assert.equal(roomPurchase(bought,40,"pillow",-1),bought);
assert.equal(bought.extra,original.extra);
assert.deepEqual(bought.layout,original.layout);
assert.deepEqual(roomLoad({getItem:()=>old},"account").value,original);
for(const value of ["{","null","[]","{}",JSON.stringify({...original,spent:-1})]){
  assert.ok(roomLoad({getItem:()=>value},"account").blocked);
}
assert.ok(roomLoad({getItem:()=>{throw Error("denied")}},"account").blocked);
assert.deepEqual(roomLoad({getItem:()=>null},"account").value.days,{});
assert.equal(new Set(trails.map(p=>p.id)).size,8);
for(const place of trails)assert.ok(fs.existsSync("assets/worlds/"+place.scene+".svg"));
assert.equal(moments.length,8);
assert.equal(courses.length,9);
assert.equal(new Set([...moments,...courses].map(m=>m[0])).size,17);
for(const [id,,steps] of courses){
  assert.equal(steps.length,5);
  for(const [i,step] of steps.entries()){
    assert.ok(step.length>10);
    saved={...saved,...careStep(saved,today,id,i,steps.length)};
    assert.deepEqual(careStep(saved,today,id,i,steps.length),{});
  }
  assert.equal(saved.courses[id].count,5);
  assert.deepEqual(careStep(saved,today,id,5,5),{});
}
assert.equal(saved.days[today].calm,1);
assert.equal(saved.days[today].focus,300);
assert.deepEqual(rateCare(saved,today,"settle","skip"),{});
saved={...saved,...rateCare(saved,today,"settle","yes")};
assert.deepEqual(rateCare(saved,today,"settle","no"),{});
assert.equal(suggestedMoment(saved)[0],"settle");
saved={...saved,...rateCare(saved,"2026-12-14","settle","no")};
assert.equal(suggestedMoment(saved),null);
assert.equal(worldSummary(saved,dates).answers,2);
assert.ok(companionLetter(1,{snack:"Berries"})[1].includes("berries"));
assert.ok(!companionLetter(1,{snack:"unknown text"})[1].includes("unknown text"));
assert.equal(new Set(["01","04","07","10"].map(m=>seasonFor("2026-"+m+"-12").name)).size,4);

globalThis.React=React;
globalThis.window=new EventTarget();
globalThis.document={documentElement:{dataset:{}}};
window.PlushLifeThemeCopy=createRequire(import.meta.url)("../assets/plush-theme-copy.js");
const js=buildSync({stdin:{contents:'export * from "./src/components/read-aloud.jsx";export * from "./src/components/textiles.jsx";export * from "./src/components/room-context.jsx";',resolveDir:process.cwd()},write:false,bundle:true,format:"esm",platform:"browser",target:"es2022"}).outputFiles[0].text;
const {textile,RoomProvider,RoomContext,ReadAloud}=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
const designs=new Set();
for(let i=0;i<360;i++){
  const piece=textile("cloth-"+(i%5)+"-"+Math.floor(i/5));
  assert.ok(piece.cost>0);
  designs.add(piece.title);
}
assert.equal(designs.size,360);
assert.equal(textile("cloth-4-72"),null);
assert.equal(textile("fern"),null);
const store=new Map();
let quota=false,room,tree;
globalThis.localStorage={getItem:key=>store.get(key)??null,setItem(key,raw){if(quota)throw Error("full");store.set(key,raw)}};
function Inspect(){room=React.useContext(RoomContext);return null}
const id="aaaaaaaa-bbbb-cccc";
const key=companionAccountKey("room:v1",id);
const mount=userId=>React.createElement(RoomProvider,{userId,key:userId,today,history:[],checks:[],reflections:[],care:[],done:new Set(),checked:true},React.createElement(Inspect));
const act=renderer.act;
store.set(key,"unreadable");
await act(async()=>{tree=renderer.create(mount(id))});
await act(async()=>room.rest());
assert.equal(room.failed,true);
assert.equal(store.get(key),"unreadable");
await act(async()=>tree.unmount());
store.set(key,old);
await act(async()=>{tree=renderer.create(mount(id))});
await act(async()=>room.finishFocus(61,"test"));
assert.equal(JSON.parse(store.get(key)).days[today].focus,61);
const external=JSON.stringify({...original,extra:"from another tab"});
store.set(key,external);
await act(async()=>room.update({snack:"Berries"}));
assert.ok(room.failed && room.conflict);
assert.equal(store.get(key),external);
await act(async()=>tree.update(mount("bbbbbbbb-bbbb-bbbb")));
assert.equal(room.saved.snack,undefined);
assert.deepEqual(room.saved.owned,[]);
quota=true;
await act(async()=>room.rest());
assert.equal(room.failed,true);
assert.equal(store.get(key),external);
await act(async()=>tree.unmount());
// Only a chosen on-device English voice may receive the built-in script.
const local={lang:"en-US",localService:true},remote={lang:"en-US",localService:false};
const spoken=[];
let cancelled=0;
window.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
window.speechSynthesis={getVoices:()=>[remote],speak:u=>spoken.push(u),cancel:()=>cancelled++};
const reading=text=>React.createElement(ReadAloud,{text});
await act(async()=>{tree=renderer.create(reading("Practice one"))});
const read=()=>act(async()=>tree.root.findByType("button").props.onClick());
await read();
assert.equal(spoken.length,0);
assert.match(tree.root.findByType("small").children.join(""),/No offline/);
window.speechSynthesis.getVoices=()=>[remote,local];
await read();
assert.equal(spoken[0].voice,local);
assert.equal(spoken[0].text,"Practice one");
await act(async()=>tree.update(reading("Practice two")));
assert.equal(cancelled,1);
await read();
await act(async()=>spoken[0].onend());
assert.equal(tree.root.findByType("button").props["aria-pressed"],true,"old playback cannot interrupt the new one");
await act(async()=>tree.unmount());
assert.equal(cancelled,2);
console.log("PlushWorld activity, collections, care courses, ratings, account isolation and save failures passed.");
