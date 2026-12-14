import assert from "node:assert/strict";
import worker from "../src/worker.js";
import {readFileSync} from "node:fs";
const limit = async () => ({success:true});
let reserved={day:"2026-12-14"};
const ledger={idFromName:n=>n,get:()=>({fetch:async()=>Response.json(reserved,{status:reserved?200:429})})};
const env = {PLAN_BUDGET:ledger, PLAN_DAILY_REQUESTS:"20", OPENAI_API_KEY:"test", PLAN_LIMIT:{limit}, PLAN_TOTAL:{limit}};
const input = {goal:"Move more", minutes:10, journal:"private"};
function call(body=input, config=env, authorization="Bearer session", path="") {
  return worker.fetch(new Request("https://example.org/api/week-plan"+path,{
    method:"POST",headers:{authorization}, body:JSON.stringify(body)
  }),config);
}
assert.deepEqual(await (await call(input,{}, "", "?status")).json(),{enabled:false});
assert.equal((await call(input,{})).status,503);
assert.equal((await call(input,env,"")).status,401);
assert.equal((await call({...input,goal:"private"})).status,400);
let auth = false, sent, status = "completed";
globalThis.fetch = async (url,options) => {
  if (url.endsWith("/auth/v1/user")) return Response.json({role:"authenticated",id:"account"},{status:auth?200:401});
  assert.equal(url,"https://api.openai.com/v1/responses");
  sent = JSON.parse(options.body);
  return Response.json({status,output:[{type:"reasoning"},{type:"message",content:[{type:"output_text",text:"Walk today"}]}]});
};
assert.equal((await call()).status,401);
auth = true;
assert.equal((await call(input,{...env,PLAN_LIMIT:{limit:async()=>({success:false})}})).status,429);
assert.equal(sent,undefined);
assert.deepEqual(await (await call()).json(),{plan:"Walk today"});
assert.equal(sent.input,"Move more, 10 minutes per day.");
assert.equal(sent.store,false);
assert.equal(sent.model,"gpt-6.3-astra");
assert.ok(readFileSync(".codex/config.toml","utf8").includes(sent.model));
assert.doesNotMatch(JSON.stringify(sent),/private|account|session/);
status="incomplete";
assert.equal((await call()).status,502);
reserved=null;
assert.equal((await call()).status,409);
reserved={plan:"Cached suggestion"};
assert.deepEqual(await (await call()).json(),reserved);
console.log("Weekly planning privacy, authentication, model, limits and incomplete responses passed.");
