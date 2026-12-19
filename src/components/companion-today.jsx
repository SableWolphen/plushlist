import { RoomContext } from "./room-context.jsx";
import { CozyComfortContext } from "./cozy-space.jsx";
import { DressedPlush } from "./textiles.jsx";
import LivingPlush from "./living-plush.jsx";
import { FIRST_WIN_EVENT } from "../first-minute.mjs";

export function chime(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  try{
    const audio=new Audio();
    [523,659,784].forEach((pitch,i)=>{
      const note=audio.createOscillator(), volume=audio.createGain();
      const start=audio.currentTime+i*.085;
      note.frequency.value=pitch;
      volume.gain.setValueAtTime(.0001,start);
      volume.gain.exponentialRampToValueAtTime(.035,start+.015);
      volume.gain.exponentialRampToValueAtTime(.0001,start+.24);
      note.connect(volume).connect(audio.destination);
      note.start(start);note.stop(start+.25);
    });
    setTimeout(()=>audio.close().catch(()=>{}),850);
  }catch{}
}
export function TodayFriend({complete,outfit,rest}){
  const {saved={},today,userId,canChime}=React.useContext(RoomContext)||{};
  const [win,setWin]=React.useState(null);
  const [settledDate,setSettledDate]=React.useState("");
  const sound=React.useRef(null);
  sound.current=saved.sound&&canChime ? canChime : null;
  React.useEffect(()=>{
    if (!window.addEventListener) return;
    let timer;
    const react=(first)=>{
      clearTimeout(timer);
      setSettledDate(first ? today : "");
      setWin({first, at:Date.now(), today, userId});
      timer=setTimeout(()=>setWin(null),first?950:1500);
    };
    function cheer(event){
      if(!event.detail?.completed){clearTimeout(timer);setWin(null);return;}
      if(sound.current?.())chime();
      react(false);
    }
    function firstWin(event){
      if(userId && event.detail?.owner===userId && event.detail?.date===today) react(true);
    }
    window.addEventListener("plushlife:task-completion-feedback",cheer);
    window.addEventListener(FIRST_WIN_EVENT,firstWin);
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener("plushlife:task-completion-feedback",cheer);
      window.removeEventListener(FIRST_WIN_EVENT,firstWin);
    };
  },[userId,today]);
  const tucked=!!today&&saved.tuckedDate===today;
  const active=win?.today===today && win?.userId===userId ? win : null;
  const settled=!!today && settledDate===today && !active;
  // The one-time pose keeps the same SVG mounted as it lands so the normal
  // entrance gestures don't replay. Ordinary check-off feedback is unchanged.
  return <DressedPlush saved={saved} bedtime={tucked}>
    <LivingPlush key={active?.first ? 0 : active?.at || 0} reaction={active?.first?"first-win":active?"win":""} happy={complete&&!settled} still={settled} outfit={outfit} rest={rest} tucked={tucked}/>
  </DressedPlush>;
}
// What the plush says right after you tick a step, in its chosen voice,
// naming the step you actually did. Labels are trimmed so the line stays short.
export function cheerLine(voice, label=""){
  const task=String(label||"").replace(/\s+/g," ").trim().slice(0,40)||"That step";
  return ({
    Playful:`${task}: done! High five!`,
    Nurturing:`${task}. That counts, and I’m proud of you.`,
    Encouraging:`You did it: ${task}. Look at you go!`,
    Sleepy:`${task}… done. Cozy nap earned.`,
    Silly:`${task}! I did a little spin for you.`,
    Structured:`${task}: done. Next one when you’re ready.`,
  })[voice]||`${task}, done. That really counts!`;
}
export function GreetingLine({rest}){
  const profile=React.useContext(CozyComfortContext)?.profile;
  const room=React.useContext(RoomContext);
  const [cheer,setCheer]=React.useState("");
  const voice=room?.saved?.voice;
  React.useEffect(()=>{
    if(!window.addEventListener)return;
    let timer;
    function heard(event){
      if(!event.detail?.completed){clearTimeout(timer);setCheer("");return;}
      setCheer(cheerLine(voice,event.detail.label));
      clearTimeout(timer);
      timer=setTimeout(()=>setCheer(""),6000);
    }
    window.addEventListener("plushlife:task-completion-feedback",heard);
    return ()=>{clearTimeout(timer);window.removeEventListener("plushlife:task-completion-feedback",heard)};
  },[voice]);
  if(!room)return null;
  const {saved,stats,today}=room;
  const name=profile?.pet_name||"Your plush";
  const past=stats.dates.filter(d=>d<today).slice(-1)[0];
  const prior=saved.days[past];
  const repeat=past&&Date.parse(today)-Date.parse(past)===86400000;
  const hour=new Date().getHours();
  const line=rest?"We can just rest together.":saved.birthday===today.slice(5)?"Happy birthday! A hug is waiting in your room.":
    !saved.days[today]&&past&&!repeat?"Welcome back. Pick any tiny step.":
    saved.tuckedDate===today?"All tucked in for today.":hour>=20?"Ready to tuck me in?":typeof saved.favorite==="string"&&saved.favorite&&hour>=12&&hour<18?saved.favorite+" together?":repeat&&prior?.steps&&!saved.days[today]?"Yesterday we took "+prior.steps+(prior.steps===1?" step.":" steps.")+" One more?":
    ({Playful:"Race you to our first little win!",Nurturing:"Let's take one little step together.",Encouraging:"Look how far we've come.",Sleepy:"One little stretch?",Silly:"I saved you a seat on my pillow.",Structured:"Pick a step, then take a break."})[saved.voice]||"One thing at a time, together.";
  return <>{name} · {cheer||line}</>;
}
