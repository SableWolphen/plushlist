// LOCAL proof only: the v1 endpoints are NOT deployed.
const off={editable:false, items:new Map()};
export const TaskDaypart=React.createContext(off);
export const DAYPARTS=[["morning","Morning"],["afternoon","Afternoon"],["evening","Evening"],["anytime","Anytime"]];
export const partLabel=value=>DAYPARTS.find(([id])=>id===value)?.[1] || "";
export function useTaskDayparts(client,owner) {
  const [state,setState]=React.useState(null);
  const active=React.useRef(owner);
  const request=React.useRef(0);
  active.current=owner;
  const refresh=async()=>{
    if(!owner)return;
    const version=++request.current;
    try{
      const {data,error}=await client.rpc("read_task_dayparts_v1");
      if(version!==request.current || active.current!==owner || error || data?.owner!==owner || data?.version!==1)return;
      setState({owner,editable:data.editable===true,items:new Map((Array.isArray(data.items)?data.items:[]).map(row=>[row.task_key,row]))});
    }catch{/* This add-on must never block the task list. */}
  };
  React.useEffect(()=>{
    refresh();
    window.addEventListener("online",refresh);
    window.addEventListener("focus",refresh);
    return ()=>{++request.current;window.removeEventListener("online",refresh);window.removeEventListener("focus",refresh);};
  },[client,owner]);
  const record=entry=>{
    if(active.current!==owner || typeof entry?.task_key!=="string")return;
    ++request.current;
    setState(s=>s?.owner===owner?{...s,items:new Map(s.items).set(entry.task_key,entry)}:s);
  };
  return {...(state?.owner===owner?state:off),record,refresh};
}
export function DaypartPicker({value,onChange}) {
  return <label className="pl-daypart-picker">Time of day <select value={value||""} onChange={e=>onChange(e.target.value)} aria-label="Time of day" style={{minHeight:44}}>
    <option value="">Automatic</option>{DAYPARTS.map(([id,label])=><option key={id} value={id}>{label}</option>)}
  </select><small>Organizes your list. It doesn’t set a reminder.</small></label>;
}
