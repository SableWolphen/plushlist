import { RoomContext } from "./room-context.jsx";
import { CozyComfortContext } from "./cozy-space.jsx";
import { DressedPlush } from "./textiles.jsx";
import LivingPlush from "./living-plush.jsx";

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
  const {saved={},today,canChime}=React.useContext(RoomContext)||{};
  const [win,setWin]=React.useState(0);
  React.useEffect(()=>{
    if(!window.addEventListener)return;
    let timer;
    function cheer(event){
      if(!event.detail?.completed){clearTimeout(timer);setWin(0);return;}
      if(saved?.sound&&canChime())chime();
      setWin(Date.now());
      clearTimeout(timer);
      timer=setTimeout(()=>setWin(0),1500);
    }
    window.addEventListener("plushlife:task-completion-feedback",cheer);
    return ()=>{clearTimeout(timer);window.removeEventListener("plushlife:task-completion-feedback",cheer)};
  },[saved?.sound,canChime]);
  const tucked=!!today&&saved.tuckedDate===today;
  return <DressedPlush saved={saved} bedtime={tucked}>
    <LivingPlush key={win} reaction={win?"win":""} happy={complete} outfit={outfit} rest={rest} tucked={tucked}/>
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
  const past=stats.dates.filter(d=>d<today).at(-1);
  const prior=saved.days[past];
  const repeat=past&&Date.parse(today)-Date.parse(past)===86400000;
  const hour=new Date().getHours();
  const line=rest?"We can just rest together.":saved.birthday===today.slice(5)?"Happy birthday! A hug is waiting in your room.":
    !saved.days[today]&&past&&!repeat?"Welcome back. Pick any tiny step.":
    saved.tuckedDate===today?"All tucked in for today.":hour>=20?"Ready to tuck me in?":typeof saved.favorite==="string"&&saved.favorite&&hour>=12&&hour<18?saved.favorite+" together?":repeat&&prior?.steps&&!saved.days[today]?"Yesterday we took "+prior.steps+(prior.steps===1?" step.":" steps.")+" One more?":
    ({Playful:"Race you to our first little win!",Nurturing:"Let's take one little step together.",Encouraging:"Look how far we've come.",Sleepy:"One little stretch?",Silly:"I saved you a seat on my pillow.",Structured:"Pick a step, then take a break."})[saved.voice]||"One thing at a time, together.";
  return <>{name} · {cheer||line}</>;
}
