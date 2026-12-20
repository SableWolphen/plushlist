import {HABIT_TRANSFER_MAX_FILE,previewHabitTransfer,commitHabitTransfer} from "../habit-transfer.mjs";

const small={fontSize:13,lineHeight:1.5,margin:"6px 0"};
const online=()=>navigator.onLine!==false;
const messages={
  offline:"Connect to verify your account. Nothing was imported.",
  account:"Choose a copy exported from the account you’re signed into. Nothing was imported.",
  invalid:"That isn’t a compatible Habit Studio copy. Nothing was imported.",
  missing:"This JSON doesn’t include habit goals, amounts, or a routine.",
  large:"That copy is too large to import safely. Nothing was imported.",
  local:"Couldn’t save on this device. Your existing data was left alone.",
  changed:"Your local habits changed after the preview. Choose the file again to review it.",
  stopped:"Import canceled. Nothing was changed.",
};
const summary=s=>[
  s.goals?s.goals+" habit "+(s.goals===1?"goal":"goals"):"",
  s.logs?s.logs+" amount "+(s.logs===1?"entry":"entries"):"",
  s.routine?"one routine":"",
].filter(Boolean).join(", ");

export default function HabitTransferPanel({client,userId,buttonStyle}){
  const [message,setMessage]=React.useState("");
  const [busy,setBusy]=React.useState(false);
  const [stats,setStats]=React.useState(null);
  const preview=React.useRef(null);
  const picker=React.useRef(null);
  const scope=React.useRef(null);
  const account=React.useRef(false);
  React.useEffect(()=>{
    if(!userId||!client?.auth?.onAuthStateChange)return;
    let mounted=true;
    const clear=reason=>{
      scope.current?.abort();scope.current=null;preview.current=null;
      if(mounted){setStats(null);setBusy(false);if(reason)setMessage(reason);}
    };
    const {data}=client.auth.onAuthStateChange((event,session)=>{
      account.current=event!=="SIGNED_OUT"&&session?.user?.id===userId&&session.user.is_anonymous!==true;
      if(!account.current&&(scope.current||preview.current))clear(messages.account);
    });
    const offline=()=>{if(scope.current||preview.current)clear(messages.offline);};
    window.addEventListener("offline",offline);
    return ()=>{mounted=false;account.current=false;clear();data?.subscription?.unsubscribe();window.removeEventListener("offline",offline);};
  },[client,userId]);

  function begin(){
    if(scope.current)return null;
    if(!account.current||!online()){setMessage(!online()?messages.offline:messages.account);return null;}
    const current=new AbortController();scope.current=current;setBusy(true);
    const options={userId,signal:current.signal,online,active:()=>scope.current===current&&account.current&&!current.signal.aborted,
      get storage(){return window.localStorage;}};
    const timer=setTimeout(()=>{
      if(scope.current!==current)return;
      current.abort();scope.current=null;preview.current=null;setBusy(false);setStats(null);
      setMessage("Couldn’t verify the account in time. Nothing was imported. Try again.");
    },20000);
    return {options,finish:()=>{clearTimeout(timer);if(scope.current===current){scope.current=null;setBusy(false);}}};
  }

  async function inspect(file){
    if(!file||scope.current)return;
    preview.current=null;setStats(null);
    if(file.size>HABIT_TRANSFER_MAX_FILE){setMessage(messages.large);return;}
    const job=begin();
    if(!job)return;
    setMessage("Checking your copy…");
    try{
      const result=await previewHabitTransfer(client,await file.text(),job.options);
      if(job.options.active()){preview.current=result;setStats(result.stats);setMessage("");}
    }catch(err){if(job.options.active())setMessage(messages[err?.code]||messages.invalid);}
    finally{job.finish();}
  }

  async function apply(){
    const candidate=preview.current;
    if(!candidate)return;
    const job=begin();
    if(!job)return;
    try{
      const result=await commitHabitTransfer(client,candidate,job.options);
      if(!job.options.active())return;
      preview.current=null;setStats(null);
      window.dispatchEvent(new CustomEvent("plushlife:habit-transfer",{detail:{owner:userId}}));
      setMessage("Added "+summary(result)+" on this device. Your existing entries stayed as they were.");
    }catch(err){
      if(job.options.active()){preview.current=null;setStats(null);setMessage(messages[err?.code]||messages.local);}
    }finally{job.finish();}
  }

  const addition=stats&&summary(stats);
  return <section aria-labelledby="pl-habit-transfer-title">
    <h2 id="pl-habit-transfer-title" style={{fontSize:16,margin:"0 0 6px"}}>Import Habit Studio</h2>
    <p style={small}>Choose a PlushLife JSON exported by this same account. This adds missing goals, amounts, and a routine on this device. It never replaces existing entries or uploads them.</p>
    <p style={small}>If the copy was made in a browser, it can only include habits stored in that browser. Room items, Stitches, and Plus do not transfer here.</p>
    <input ref={picker} type="file" accept="application/json,.json" aria-label="Habit Studio JSON file" style={{display:"none"}}
      onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)void inspect(file);}}/>
    <button type="button" style={buttonStyle} disabled={busy||!userId} onClick={()=>picker.current?.click()}>Choose Habit Studio JSON</button>
    {stats&&<div style={{marginTop:9}}>
      <p style={small}><strong>Import preview:</strong> {addition?"Add "+addition+".":"Nothing can be added from this copy."}</p>
      {!!stats.existing&&<p style={small}>Existing entries stay on this device and will be skipped.</p>}
      {!!stats.full&&<p style={small}>Some entries don’t fit within Habit Studio’s storage limits. No existing entries will be removed.</p>}
      {addition&&<button type="button" style={buttonStyle} disabled={busy} onClick={apply}>Add to this device</button>}
      <button type="button" style={buttonStyle} disabled={busy} onClick={()=>{setStats(null);preview.current=null;setMessage(messages.stopped);}}>Cancel import</button>
    </div>}
    {message&&<p role="status" aria-live="polite" style={small}>{message}</p>}
  </section>;
}
