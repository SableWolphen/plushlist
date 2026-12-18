import {ROOM_SCENES,roomSceneFor} from "../plus-room-scenes.mjs";

export default function PlusRoomScenes({controller,renderScene,onBack}){
  const [choice,setChoice]=React.useState("");
  const {verified,scene,status,saving,message,save}=controller;
  const selected=roomSceneFor(choice);
  return <section className="pl-room-weather" aria-label="Room scenes">
    <style>{`
      .pl-room-weather{display:grid;gap:8px;min-width:0}
      .pl-room-weather h1,.pl-room-weather p{margin:0}
      .pl-room-weather .weather-back{justify-self:start}
      .pl-room-weather .weather-header,.pl-room-weather .weather-note{padding:10px 11px;border:1px solid var(--pl-theme-line);border-radius:16px;background:var(--pl-theme-surface-2);color:var(--pl-theme-ink)}
      .pl-room-weather .weather-art{border:1px solid var(--pl-theme-line);border-radius:17px;overflow:hidden}
      .pl-room-weather .weather-door{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(90px,100%),1fr));gap:6px}
      #main-content .threadroom .pl-room-weather .weather-door button{display:grid;gap:4px;justify-items:center;line-height:1.22;text-align:center;min-height:56px;padding:7px 5px;overflow-wrap:anywhere}
      #main-content .threadroom .pl-room-weather .weather-door button[aria-pressed=true]{background:var(--pl-theme-surface-2);color:var(--pl-theme-ink);outline:2px solid currentColor;outline-offset:-2px}
      .pl-room-weather .weather-chip{border:1px solid #83735e;width:18px;height:18px;border-radius:50%}
      .pl-room-weather .weather-chip[data-weather=golden]{background:#f8d696}
      .pl-room-weather .weather-chip[data-weather=rainy]{background:#91aebb}
      .pl-room-weather .weather-chip[data-weather=dusk]{background:#6a628d}
      .pl-room-weather button:focus-visible{outline:2px solid currentColor!important;outline-offset:2px}
      .pl-room-weather .weather-actions{display:flex;align-items:start;gap:6px;flex-wrap:wrap}
    `}</style>
    <button type="button" className="weather-back" onClick={onBack}>‹ My Plush</button>
    <header className="weather-header tb-heading"><small>PLUS · OPTIONAL ROOM EXTRA</small>
      <h1>Room scenes</h1><p>Change the view through your window, not the room you’ve made.</p>
    </header>
    <div className="weather-art" role="region" aria-label="Room scene preview">{renderScene(choice||scene)}</div>
    <p className="weather-note" role="status">{selected?`Preview: ${selected.name}. ${selected.detail}. Nothing saved.`:scene?`Saved here: ${roomSceneFor(scene)?.name}.`:"Your usual room view. Pick a scene to try it."}</p>
    <div className="weather-door" role="group" aria-label="Try a room scene">
      {ROOM_SCENES.map(option=><button key={option.id} type="button" aria-pressed={choice===option.id} onClick={()=>setChoice(option.id)} disabled={saving}>
        <span className="weather-chip" data-weather={option.id} aria-hidden="true"/>{option.name}
      </button>)}
    </div>
    {verified?<div className="weather-actions">
      {selected&&choice!==scene&&<button type="button" disabled={saving} onClick={async()=>{if(await save(choice))setChoice("");}}>{saving?"Checking Plus…":"Use this scene"}</button>}
      {scene&&<button type="button" disabled={saving} onClick={async()=>{if(await save(""))setChoice("");}}>Use my usual view</button>}
      {choice&&<button type="button" disabled={saving} onClick={()=>setChoice("")}>Stop preview</button>}
      <small>Saved to this device for this account. Your furniture, outfit, and Stitches stay the same.</small>
    </div>:<><p>{status==="checking"?"Checking Plus. You can still try every scene.":status==="unavailable"?"Plus couldn’t be verified. You can still preview every scene.":"Preview only. Saving a scene requires verified Plus."}</p>
      {choice&&<button type="button" onClick={()=>setChoice("")}>Stop preview</button>}</>}
    {message&&<p role="status">{message}</p>}
  </section>;
}
