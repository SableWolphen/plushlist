import { plusBuyingOpen, isFoundingMember } from "../plush-gold.js";
import { planFromEntitlementRows } from "../subscription-policy.mjs";
import { DEPTH_AUDIO_EVENT,MIX_LAYERS,PACKS,levelsFor,startMix,readDepth,writeDepth,cleanPack } from "../plus-depth.mjs";

const panelStyle={display:"grid",gap:12,color:"var(--pl-theme-ink)",background:"var(--pl-theme-surface)",border:"1px solid var(--pl-theme-line)",borderRadius:18,padding:14};
const taps={display:"flex",flexWrap:"wrap",alignItems:"center",gap:8};
const inputStyle={display:"block",width:"100%",minHeight:44,marginBlock:3,boxSizing:"border-box"};
const safeStore={getItem:k=>window.localStorage.getItem(k),setItem:(k,v)=>window.localStorage.setItem(k,v)};
const Btn=({children,...props})=><button type="button" className="pl-care-soft-btn" style={{minHeight:44}} {...props}>{children}</button>;

export function PlusDepth({user,client,kind,onPlay}){
  const owner=user?.id;
  const title=kind==="mix"?"Soundscape mixer":"Routine packs";
  const [open,setOpen]=React.useState(false);
  const [verification,setVerification]=React.useState(null);
  const [tick,setTick]=React.useState(Date.now);
  const tester=!!(owner&&client&&plusBuyingOpen(user));
  const founding=!!owner&&isFoundingMember(user?.created_at);
  React.useEffect(()=>{
    if(!open||!tester)return;
    const refresh=()=>setTick(Date.now());
    const timer=setInterval(refresh,60_000);
    window.addEventListener("focus",refresh);
    return ()=>{clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[open,tester,owner]);
  React.useEffect(()=>{
    if(!open||!tester||founding)return;
    let alive=true;
    const provider=window.PlushLifeBilling?.getBillingProvider?.();
    Promise.resolve().then(()=>provider?.getSubscriptionStatus?.({supabase:client,userId:owner,enabled:true}))
      .then(rows=>{if(alive)setVerification({owner,rows});})
      .catch(()=>{if(alive)setVerification({owner,rows:[]});});
    return ()=>{alive=false;};
  },[open,tester,founding,client,owner,tick]);
  const verified=verification?.owner===owner&&owner!=null;
  const member=founding||!!(tester&&verified&&planFromEntitlementRows(verification.rows)==="plushplus");
  return <details className="pl-design-card" onToggle={e=>{setOpen(e.currentTarget.open);if(!e.currentTarget.open)setVerification(null);}}>
    <summary style={{minHeight:44,alignContent:"center",fontWeight:850,cursor:"pointer"}}>{title} <small>· Plus</small></summary>
    {open&&(!member?<p role="status">{tester&&!verified?"Checking your Plus access…":kind==="mix"?"Plus combines sounds and saves a personal mix. The regular sounds are still available in My Cozy Space.":"Plus lets you edit and reuse a starter checklist. You can still create tasks and routines for free."}</p>
      :kind==="mix"?<Mixer key={owner} owner={owner} onPlay={onPlay}/>:<RoutinePacks key={owner} owner={owner}/>)}
  </details>;
}

function Mixer({owner,onPlay}){
  const [levels,setLevels]=React.useState({rain:45,breeze:20,hum:0});
  const [saved,setSaved]=React.useState(()=>levelsFor(readDepth(safeStore,owner,"mix")));
  const hasSaved=Object.values(saved).some(Boolean);
  const [playing,setPlaying]=React.useState(false);
  const [status,setStatus]=React.useState("");
  const active=React.useRef(null);
  const stop=()=>{active.current?.close();active.current=null;setPlaying(false);};
  React.useEffect(()=>{
    const stopWhenAnotherStarts=()=>stop();
    window.addEventListener(DEPTH_AUDIO_EVENT,stopWhenAnotherStarts);
    return ()=>{window.removeEventListener(DEPTH_AUDIO_EVENT,stopWhenAnotherStarts);active.current?.close();active.current=null;};
  },[]);
  const play=()=>{
    stop();
    try{
      const Ctx=window.AudioContext||window.webkitAudioContext;
      if(!Ctx)throw Error();
      onPlay?.();
      window.dispatchEvent(new Event(DEPTH_AUDIO_EVENT));
      active.current=startMix(Ctx,levels,()=>{stop();setStatus("This device couldn’t play the mix.");});
      setPlaying(true);setStatus("Playing your mix.");
    }catch{setStatus("This device couldn’t play the mix.");}
  };
  const adjust=(key,value)=>{const next=levelsFor({...levels,[key]:value});setLevels(next);active.current?.update(next);};
  return <section aria-label="Mix soundscapes" style={panelStyle}>
    <p>Blend three sounds. Your mix is saved to this device for this account.</p>
    {Object.entries(MIX_LAYERS).map(([key,label])=><label key={key}>{label} <span aria-hidden="true">{levels[key]}%</span>
      <input aria-label={label+" volume"} type="range" min="0" max="100" value={levels[key]} onChange={e=>adjust(key,e.target.value)} style={inputStyle}/>
    </label>)}
    <div style={taps}>
      {playing?<Btn onClick={()=>{stop();setStatus("Mix stopped.");}}>Stop mix</Btn>:<Btn onClick={play} disabled={!Object.values(levels).some(Boolean)}>Play mix</Btn>}
      <Btn disabled={!Object.values(levels).some(Boolean)} onClick={()=>{if(writeDepth(safeStore,owner,"mix",levels)){setSaved(levelsFor(levels));setStatus("Mix saved on this device.");}else setStatus("Couldn’t save the mix on this device.");}}>Save mix</Btn>
      {hasSaved&&<Btn onClick={()=>{setLevels(saved);active.current?.update(saved);setStatus("Saved mix loaded.");}}>Load saved mix</Btn>}
    </div>
    <p role="status">{status}</p>
  </section>;
}

function RoutinePacks({owner}){
  const [saved,setSaved]=React.useState(()=>{const value=readDepth(safeStore,owner,"packs");return value&&typeof value==="object"?value:{};});
  const [pack,setPack]=React.useState(PACKS[0].id);
  const [draft,setDraft]=React.useState(null);
  const [run,setRun]=React.useState(null);
  const [tiny,setTiny]=React.useState(false);
  const [done,setDone]=React.useState({});
  const [status,setStatus]=React.useState("");
  const starter=PACKS.find(item=>item.id===pack);
  const current=cleanPack(saved[pack]?.name,saved[pack]?.steps)||starter;
  const openEditor=()=>{setDraft({name:current.name,steps:current.steps.map(step=>({...step}))});setStatus("");};
  const change=(index,key,value)=>setDraft({...draft,steps:draft.steps.map((step,i)=>i===index?{...step,[key]:value}:step)});
  return <section aria-label="Editable routine packs" style={panelStyle}>
    <p>Use a pack as a checklist or make it yours. Packs save on this device. They don’t add tasks or reminders to your plan.</p>
    {run?<><h3>{run.name}</h3><label><input type="checkbox" checked={tiny} onChange={e=>setTiny(e.target.checked)}/> Use Tiny versions</label>
      {run.steps.map((step,index)=><label key={index} style={{display:"flex",gap:8,alignItems:"center",minHeight:44}}><input type="checkbox" checked={!!done[index]} onChange={e=>setDone({...done,[index]:e.target.checked})}/>{(tiny&&step.tiny)||step.full}</label>)}
      <Btn onClick={()=>{setRun(null);setStatus("Checklist closed. Your tasks and reminders didn’t change.");}}>Close checklist</Btn>
    </>:draft?<form onSubmit={e=>{e.preventDefault();const cleaned=cleanPack(draft.name,draft.steps);if(!cleaned){setStatus("Name the pack and give it at least one step.");return;}const next={...saved,[pack]:cleaned};if(writeDepth(safeStore,owner,"packs",next)){setSaved(next);setDraft(null);setStatus("Pack saved on this device.");}else setStatus("Couldn’t save the pack on this device.");}}>
        <label>Pack name<input value={draft.name} maxLength={60} onChange={e=>setDraft({...draft,name:e.target.value})} style={inputStyle}/></label>
        {draft.steps.map((step,i)=><fieldset key={i} style={{marginBlock:8,border:"1px solid var(--pl-theme-line)",minWidth:0}}><legend>Step {i+1}</legend>
          <label>Step {i+1} name<input value={step.full} maxLength={100} onChange={e=>change(i,"full",e.target.value)} style={inputStyle}/></label>
          <label>Step {i+1} Tiny version (optional)<input value={step.tiny} maxLength={100} onChange={e=>change(i,"tiny",e.target.value)} style={inputStyle}/></label>
          {draft.steps.length>1&&<Btn onClick={()=>setDraft({...draft,steps:draft.steps.filter((_,j)=>i!==j)})}>Remove step {i+1}</Btn>}</fieldset>)}
        <div style={taps}>{draft.steps.length<8&&<Btn onClick={()=>setDraft({...draft,steps:[...draft.steps,{full:"",tiny:""}]})}>Add step</Btn>}
          <button type="submit" className="pl-care-soft-btn" style={{minHeight:44}}>Save pack</button>
          <Btn onClick={()=>{setDraft(null);setStatus("Changes canceled.");}}>Cancel edits</Btn></div>
      </form>:<>
        <label>Choose a pack<select value={pack} onChange={e=>{setPack(e.target.value);setStatus("");}} style={inputStyle}>{PACKS.map(item=><option key={item.id} value={item.id}>{cleanPack(saved[item.id]?.name,saved[item.id]?.steps)?.name||item.name}</option>)}</select></label>
        <ol>{current.steps.map((step,i)=><li key={i}>{step.full}{step.tiny&&<div><small>Tiny version: {step.tiny}</small></div>}</li>)}</ol>
        <div style={taps}><Btn onClick={openEditor}>Edit pack</Btn><Btn onClick={()=>{setDone({});setTiny(false);setRun(current);setStatus("");}}>Start checklist</Btn></div>
      </>}
    <p role="status">{status}</p>
  </section>;
}
