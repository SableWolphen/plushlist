import { preparePrivateExport, verifyExportOwner } from "../private-data-export.mjs";
import { androidExportBridge, fitsAndroidExport, saveAndroidExport } from "../android-private-export.mjs";
import { HABIT_LOG_DATE_LIMIT } from "../habit-log-retention.mjs";

const small = {fontSize:13,lineHeight:1.5,margin:"6px 0"};
const online = () => typeof navigator==="undefined" || navigator.onLine !== false;
const nativeIncomplete = "The save didn’t finish. The location you chose may contain an empty or incomplete file. Check it before keeping it.";
const nativeLarge = "This file is too large for in-app Save As. Try the smaller daily progress CSV. The browser can save synced records but can’t include habits kept only in this app.";
const messageFor = {
  offline:"You’re offline. Reconnect to check your synced records. No file was saved.",
  account:"We couldn’t verify this account. Sign in again and start a new export. No file was saved.",
  incomplete:"Some of the selected records couldn’t be verified. No file was saved. Try again when your records have finished syncing.",
  local:"We couldn’t read this browser’s habit data. No file was saved. To export synced data only, uncheck the habit option and try again.",
  large:"This copy is too large to prepare safely in one file. No file was saved. You can try the smaller Daily progress CSV.",
  stopped:"The export stopped before a file was saved. Try again.",
};

export default function PrivateExportPanel({client,userId,buttonStyle}) {
  const [include,setInclude]=React.useState(false);
  const [stage,setStage]=React.useState("");
  const [message,setMessage]=React.useState("");
  const current=React.useRef(null);
  const file=React.useRef(null);
  const mounted=React.useRef(false);
  const accountValid=React.useRef(false);
  const pickerStarted=React.useRef(false);
  const isNative=typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.() === true;
  const bridge=isNative ? androidExportBridge(window) : null;
  const canExport=!isNative || bridge!=null;
  const place=bridge ? "this app" : "this browser";
  const stop=(fallback)=>pickerStarted.current ? nativeIncomplete : fallback;
  const abort=()=>{
    current.current?.abort();
    current.current=null;
    file.current=null;
    pickerStarted.current=false;
  };

  React.useLayoutEffect(()=>{
    if (!userId || !canExport || !client?.auth?.onAuthStateChange) return;
    mounted.current=true;
    const off=()=>{if (current.current || file.current) {const why=stop(messageFor.offline);abort();setStage("");setMessage(why);}};
    const {data}=client.auth.onAuthStateChange((event,session)=>{
      accountValid.current=event!=="SIGNED_OUT" && session?.user?.id===userId && session.user.is_anonymous!==true;
      if (!accountValid.current && (current.current || file.current)) {
        const why=stop(messageFor.account);abort();setStage("");setMessage(why);
      }
    });
    window.addEventListener("offline",off);
    return ()=>{
      mounted.current=false;accountValid.current=false;abort();
      data?.subscription?.unsubscribe();
      window.removeEventListener("offline",off);
    };
  },[client,userId,canExport]);

  function begin() {
    if (current.current) return null;
    if (!online() || !accountValid.current) {
      setMessage(!online() ? messageFor.offline : messageFor.account);
      return null;
    }
    const request = new AbortController();
    current.current=request;
    return request;
  }

  function stopAfter(request, millis) {
    // A stalled identity request is not necessarily abortable by the SDK.
    // Release the view immediately and discard any late auth or data reply.
    return setTimeout(()=>{
      if (current.current!==request) return;
      const why=stop(messageFor.stopped);abort();setStage("");setMessage(why);
    },millis);
  }

  async function prepare(format) {
    const request=begin();
    if (!request) return;
    file.current=null;
    setStage("reading");setMessage("Checking your synced records…");
    const timeout=stopAfter(request,60000);
    try {
      const result=await preparePrivateExport(client,{format,userId,includeHabits:include,signal:request.signal,online,
        storage:format==="json" && include ? window.localStorage : undefined,localPlatform:bridge?"android":"browser"});
      if (mounted.current && current.current===request && accountValid.current && !request.signal.aborted) {
        if (bridge && !fitsAndroidExport(result.content)) {setStage("");setMessage(nativeLarge);return;}
        file.current=result;
        setStage(format);
        setMessage(result.noLocal ? "Ready. No habit goals or amounts were saved for this account in "+place+"." : "Your file is ready. Save it somewhere private.");
      }
    } catch(error) {
      if (mounted.current && current.current===request) {
        setStage("");setMessage(error?.code==="local" && bridge ? "We couldn’t read habit data saved in this app. No file was saved. Uncheck the habit option to try synced data only." : messageFor[error?.code] || messageFor.incomplete);
      }
    } finally {
      clearTimeout(timeout);
      if (current.current===request) current.current=null;
    }
  }

  async function save() {
    if (!file.current) return;
    const metadata={filename:file.current.filename,mime:file.current.mime};
    const request=begin();
    if (!request) {file.current=null;setStage("");return;}
    setStage("saving");
    const timeout=stopAfter(request,bridge?240000:15000);
    const active=()=>mounted.current && current.current===request && accountValid.current && file.current!=null && !request.signal.aborted;
    const verify=()=>verifyExportOwner(client,{userId,signal:request.signal,online});
    try {
      if (bridge) {
        const outcome=await saveAndroidExport({bridge,metadata,verify,active,signal:request.signal,
          readContent:()=>active() ? file.current.content : null,onPicker:()=>{pickerStarted.current=true;setMessage("Choose a private location in Android’s file picker.");}});
        if (!active()) return;
        setMessage(outcome==="saved" ? "Saved to the location you chose. Keep this file somewhere private."
          : outcome==="cancelled" ? "Save canceled. No export was written."
          : outcome==="unavailable" ? "Couldn’t open Save As. You can try again or export synced records in your phone’s browser." : nativeIncomplete);
      } else {
        await verify();
        if (!active()) return;
        const url=URL.createObjectURL(new Blob([file.current.content],{type:metadata.mime}));
        const link=document.createElement("a");
        link.href=url;link.download=metadata.filename;
        document.body.appendChild(link);
        try {link.click();}
        finally {link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
        setMessage("Download requested. Check your browser’s downloads. Keep this file somewhere private.");
      }
    } catch(error) {
      if (mounted.current && current.current===request) setMessage(stop(messageFor[error?.code] || messageFor.stopped));
    } finally {
      clearTimeout(timeout);
      if (current.current===request) {file.current=null;current.current=null;pickerStarted.current=false;setStage("");}
    }
  }

  const busy=stage==="reading" || stage==="saving";
  const action={...buttonStyle,minHeight:44,textAlign:"left"};
  return <section aria-labelledby="pl-private-export-title">
    <h2 id="pl-private-export-title" style={{fontSize:16,margin:"0 0 6px"}}>Download my data</h2>
    <p style={small}><strong>We don’t sell your data.</strong> No data brokers and no sale of your habits, moods, or reflections.</p>
    {!canExport ? <p style={{...small,overflowWrap:"anywhere"}}>To save a file, open PlushLife in your phone’s browser at plushlife.plushlife-app.workers.dev. Sign in, then go to Settings → Privacy &amp; Data. Habit goals and amounts saved in the app, and changes that haven’t synced, will not appear in the browser download.</p>
      : <>
        <p style={small}>Before downloading: sync any waiting changes, choose the file type below, and save the file somewhere private. Neither download is encrypted.</p>
        <p style={small}><strong>JSON</strong> copies synced tasks, schedules, reflections, intentions, check-ins, and progress. <strong>CSV</strong> has dates, completed-step counts, and rest days only.</p>
        <details style={small}><summary style={{minHeight:44,alignContent:"center",cursor:"pointer"}}>What’s not included</summary>
          <p style={small}>Guardian records, billing, account credentials, room items, preferences, legacy chats and changes still waiting to sync are not included. Only the listed synced records are checked. There’s no guest or full offline export.</p></details>
        <label style={{display:"flex",gap:8,alignItems:"center",minHeight:44,fontSize:13}}>
          <input type="checkbox" checked={include} disabled={busy} onChange={event=>{abort();setInclude(event.target.checked);setStage("");setMessage("");}}/>
          Include habit goals and amounts from {place} in the JSON
        </label>
        <p style={small}>Habit Studio keeps up to its {HABIT_LOG_DATE_LIMIT} most recent logged dates here. Export only includes what’s still saved.</p>
        <p style={small}>The optional habit data is for your records only. Restore can import supported account records from JSON, but not habit goals and amounts. CSV can’t be used to restore.</p>
        {bridge && <p style={small}>Android lets you choose where to save. Choose a private location; a cloud folder may sync the file with its provider.</p>}
        <div style={{display:"grid",gap:8}}>
          <button type="button" style={action} onClick={()=>prepare("json")} disabled={!userId || busy}>Prepare private JSON</button>
          <button type="button" style={action} onClick={()=>prepare("csv")} disabled={!userId || busy}>Prepare daily progress CSV</button>
          {(stage==="json" || stage==="csv")&&<button type="button" style={action} onClick={save}>{bridge?"Save as":"Save"} {stage.toUpperCase()} file</button>}
        </div>
        <p style={small} role="status" aria-live="polite">{!userId?"Sign in to prepare a copy.":message}</p>
      </>}
  </section>;
}
