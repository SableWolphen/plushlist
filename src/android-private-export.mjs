// Native only. The Capacitor plugin gets metadata, never export contents (its
// generic plugin bridge can log all PluginCall data). Use the origin-scoped
// WebKit message port to transfer bytes after choosing and rechecking ownership.
const MAX_ANDROID_BYTES = 192 * 1024;
const REPLY_TIMEOUT_MS = 25_000;

export const fitsAndroidExport = content => typeof content === "string"
  && new TextEncoder().encode(content).length <= MAX_ANDROID_BYTES;

export function androidExportBridge(surface) {
  if (surface?.Capacitor?.isNativePlatform?.() !== true || surface.Capacitor.getPlatform?.() !== "android" ||
      surface.Capacitor.isPluginAvailable?.("PrivateExportSave") !== true) return null;
  const channel=surface.PlushPrivateExportWriter;
  const picker=surface.Capacitor.Plugins?.PrivateExportSave;
  if (!channel || !picker || typeof channel.postMessage !== "function" ||
      typeof channel.addEventListener !== "function" || typeof channel.removeEventListener !== "function" ||
      typeof surface.crypto?.randomUUID !== "function") return null;
  return {picker,channel,requestId:()=>surface.crypto.randomUUID()};
}

function nativeWrite(channel, requestId, content, signal) {
  return new Promise(resolve=>{
    const complete=status=>{
      clearTimeout(timer);
      signal.removeEventListener("abort",onAbort);
      channel.removeEventListener("message",onReply);
      resolve(status);
    };
    const onAbort=()=>complete("incomplete");
    const onReply=event=>{
      let reply;
      try {reply=JSON.parse(event.data);} catch {return;}
      if (reply?.requestId!==requestId) return;
      complete(reply.status==="saved"?"saved":"incomplete");
    };
    const timer=setTimeout(onAbort,REPLY_TIMEOUT_MS);
    if (signal.aborted) {onAbort();return;}
    signal.addEventListener("abort",onAbort,{once:true});
    try {
      channel.addEventListener("message",onReply);
      channel.postMessage(JSON.stringify({requestId,content}));
    } catch {complete("incomplete");}
  });
}

export async function saveAndroidExport({bridge,metadata,verify,readContent,active,signal,onPicker}) {
  // Fail before opening the picker for a signed-out, guest or switched account.
  await verify();
  if (signal.aborted || !active()) return "cancelled";

  const requestId=bridge.requestId();
  let revoked=false;
  const cancel=()=>{
    if (revoked) return;
    revoked=true;
    try {Promise.resolve(bridge.picker.cancel({requestId})).catch(()=>{});} catch {}
  };
  signal.addEventListener("abort",cancel,{once:true});
  let outcome="incomplete";
  try {
    onPicker?.();
    const pick=await bridge.picker.chooseDocument({requestId,filename:metadata.filename,mime:metadata.mime.split(";")[0]});
    if (signal.aborted || !active()) return outcome;
    if (pick?.status === "cancelled" || pick?.status === "unavailable") {
      outcome=pick.status;
      return outcome;
    }
    if (pick?.status !== "selected") return outcome;
    // The chooser can take minutes; the original verification is not sufficient.
    await verify();
    if (signal.aborted || !active()) return outcome;
    const content=readContent();
    if (!fitsAndroidExport(content)) return outcome;
    outcome=await nativeWrite(bridge.channel,requestId,content,signal);
    return outcome;
  } catch {
    return outcome;
  } finally {
    signal.removeEventListener("abort",cancel);
    if (outcome!=="saved") cancel();
  }
}
