// Speak only the bundled script. Never send journal text, a name or a task
// to a speech service. Skip voices provided by a remote server.
export function ReadAloud({text}){
  const [message,setMessage]=React.useState("");
  const [playing,setPlaying]=React.useState(false);
  const utterance=React.useRef(null);
  function stop(){
    const current=utterance.current;
    utterance.current=null;
    if(current)window.speechSynthesis?.cancel();
  }
  React.useEffect(()=>{setPlaying(false);setMessage("");return stop;},[text]);
  function toggle(){
    if(playing){stop();setPlaying(false);return;}
    try {
      const api=window.speechSynthesis;
      const voice=api.getVoices().find(v=>v.localService&&/^en[-_]?/i.test(v.lang));
      if(!voice)throw Error();
      const reading=new window.SpeechSynthesisUtterance(text);
      reading.voice=voice;reading.lang=voice.lang;reading.rate=0.86;
      const done=()=>{if(utterance.current===reading){utterance.current=null;setPlaying(false);}};
      reading.onend=done;
      reading.onerror=()=>{if(utterance.current===reading){done();setMessage("Reading paused. The text is here for you.");}};
      utterance.current=reading;
      api.speak(reading);setMessage("");setPlaying(true);
    }catch{utterance.current=null;setMessage("No offline English voice available. You can read at your own pace.");}
  }
  return <><button type="button" aria-pressed={playing} onClick={toggle}>{playing?"Stop reading":"Read aloud"}</button>{message&&<small role="status">{message}</small>}</>;
}
