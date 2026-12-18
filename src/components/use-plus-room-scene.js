import {loadRoomSceneAccess,readRoomScene,roomSceneFor,roomSceneKey} from "../plus-room-scenes.mjs";

const empty={status:"checking",until:0};
const online=()=>typeof navigator!=="undefined"&&navigator.onLine!==false;
export function usePlusRoomScene({owner,client,active}){
  const {useEffect,useRef,useState}=React;
  const [access,setAccess]=useState(empty);
  const [stored,setStored]=useState("");
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const request=useRef(0);
  const pending=useRef(false);
  const latest=useRef({owner,active});
  latest.current={owner,active};
  const key=roomSceneKey(owner);
  const valid=scope=>latest.current.owner===scope&&latest.current.active;
  async function read(){
    const attempt=++request.current, scope=owner;
    const reply=online()?await loadRoomSceneAccess(client,scope):{status:"unavailable",until:0};
    if(!valid(scope)||request.current!==attempt)return null;
    setAccess(reply);
    if(reply.status==="verified"){
      try { setStored(readRoomScene(window.localStorage,scope)); } catch(_error) { setStored(""); }
    }
    return reply;
  }
  useEffect(()=>{
    if(!active)return;
    setMessage("");
    const reload=()=>{if(!pending.current)void read();};
    const offline=()=>{request.current+=1;setAccess({status:"unavailable",until:0});};
    reload();
    const timer=setInterval(reload,60_000);
    window.addEventListener("focus",reload);
    window.addEventListener("online",reload);
    window.addEventListener("offline",offline);
    return ()=>{
      request.current+=1;
      clearInterval(timer);
      window.removeEventListener("focus",reload);
      window.removeEventListener("online",reload);
      window.removeEventListener("offline",offline);
    };
  },[active,client,owner]);
  useEffect(()=>{
    if(!active||!access.until)return;
    const timer=setTimeout(()=>setAccess({status:"unavailable",until:0}),Math.min(2_000_000_000,Math.max(0,access.until-Date.now())));
    return()=>clearTimeout(timer);
  },[active,access.until]);

  const verified=active&&access.status==="verified"&&online()&&access.until>Date.now();
  async function save(scene){
    if(!verified||!key||pending.current||(scene&&!roomSceneFor(scene)))return false;
    const scope=owner;
    pending.current=true;setSaving(true);setMessage("");
    try{
      const fresh=await read();
      if(!valid(scope)||!fresh)return false;
      if(fresh.status!=="verified"||!online()||fresh.until<=Date.now()){
        setMessage("Plus could not be verified. No room preference was changed.");
        return false;
      }
      try{
        if(scene)window.localStorage.setItem(key,scene);
        else window.localStorage.removeItem(key);
      }catch(_error){
        setMessage("This device couldn’t save the scene. Your room is unchanged.");
        return false;
      }
      setStored(scene);
      setMessage(scene?`${roomSceneFor(scene).name} saved on this device.`:"Your usual room view is back.");
      return true;
    }finally{
      pending.current=false;
      if(valid(scope))setSaving(false);
    }
  }
  return {verified,scene:verified?stored:"",status:access.status,saving,message,save};
}
