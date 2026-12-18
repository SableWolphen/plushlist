export const DEPTH_AUDIO_EVENT = "plushlife:audio-starting";
export const MIX_LAYERS = Object.freeze({ rain: "Soft rain", breeze: "Breeze", hum: "Warm hum" });
export const PACKS = [
  {id:"morning",name:"Gentle morning",steps:[{full:"Drink a glass of water",tiny:"Take one sip"},{full:"Get dressed",tiny:"Pick one thing to wear"},{full:"Pick one priority",tiny:"Name one thing"}]},
  {id:"evening",name:"Evening reset",steps:[{full:"Clear one surface",tiny:"Put away one item"},{full:"Set out tomorrow’s clothes",tiny:"Pick a shirt"},{full:"Write a sentence about today",tiny:"Write one word"}]},
  {id:"focus",name:"Ready to focus",steps:[{full:"Clear the space you’ll use",tiny:"Move one thing"},{full:"Write your next step",tiny:"Name the first action"},{full:"Work for five minutes",tiny:"Start for one minute"}]},
];
export function readDepth(store, owner, kind) {
  if(!owner)return null;
  try { return JSON.parse(store.getItem("plush.plus-depth.v1:"+owner+":"+kind)||"null"); } catch { return null; }
}
export function writeDepth(store, owner, kind, value) {
  if(!owner)return false;
  try { store.setItem("plush.plus-depth.v1:"+owner+":"+kind, JSON.stringify(value));return true; } catch { return false; }
}
export function levelsFor(value) {
  return Object.fromEntries(Object.keys(MIX_LAYERS).map(key=>{
    const n=Number(value?.[key]);
    return [key, Number.isFinite(n)?Math.min(100,Math.max(0,Math.round(n))):0];
  }));
}
export function cleanPack(name,steps) {
  const title=String(name||"").trim().slice(0,60);
  const clean=(Array.isArray(steps)?steps:[]).slice(0,8).map(item=>({
    full:String(item?.full||"").trim().slice(0,100),tiny:String(item?.tiny||"").trim().slice(0,100)
  })).filter(item=>item.full);
  return title&&clean.length?{name:title,steps:clean}:null;
}
// No audio/network permissions or samples required; starts only under direct user action.
export function startMix(Ctx,seed,onError) {
  const ctx=new Ctx();
  const nodes=[];
  const master=ctx.createGain();
  master.gain.value=.16;
  master.connect(ctx.destination);
  let closed=false;
  function close(){
    if(closed)return;
    closed=true;
    for(const {osc,filter,gain} of nodes){try{osc.stop();}catch{}osc.disconnect();filter?.disconnect();gain.disconnect();}
    master.disconnect();
    void ctx.close().catch(()=>{});
  }
  function update(input){const levels=levelsFor(input);for(const {key,gain} of nodes)gain.gain.setTargetAtTime(levels[key]/100,ctx.currentTime,.04);}
  try{
    const buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
    const noise=buffer.getChannelData(0);
    for(let i=0;i<noise.length;i++) noise[i]=(Math.random()*2-1)*Math.min(i/800,(noise.length-i)/800,1);
    for(const key of Object.keys(MIX_LAYERS)){
      const gain=ctx.createGain();
      gain.gain.value=0;
      gain.connect(master);
      let filter,osc;
      if(key==="hum"){
        osc=ctx.createOscillator();osc.type="sine";osc.frequency.value=108;osc.connect(gain);
      }else{
        osc=ctx.createBufferSource();osc.buffer=buffer;osc.loop=true;
        filter=ctx.createBiquadFilter();filter.type=key==="rain"?"bandpass":"lowpass";
        filter.frequency.value=key==="rain"?2100:530;filter.Q.value=.6;
        osc.connect(filter);filter.connect(gain);
      }
      nodes.push({key,osc,filter,gain});osc.start();
    }
    update(seed);
    void ctx.resume().catch(()=>{if(!closed){close();onError?.();}});
  }catch(e){close();throw e;}
  return {close,update};
}
