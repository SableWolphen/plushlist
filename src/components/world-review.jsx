import { RoomContext } from "./companion-contexts.js";
import { worldSummary } from "../plushworld.mjs";
export function WorldReview({inline=false}={}){
  const room=React.useContext(RoomContext);
  if(!room)return null;
  const {dates}=room.stats;
  const summary=worldSummary(room.saved,dates);
  const Wrapper=inline?"section":"details";
  return <Wrapper className="pw pw-review">
    {inline?<h2>My world · {dates.length} caring days</h2>:<summary>My world · {dates.length} caring days</summary>}
    <div className="pw-section">
      <p>You returned {summary.returns} {summary.returns===1?"time":"times"} after two or more days away.</p>
      <div className="pw-grid">
        <strong>{Math.floor(summary.focus/60)} focus min</strong>
        <strong>{summary.pauses} days with a pause</strong>
        <strong>{room.saved.claimedQuests?.length||0} camp friends</strong>
      </div>
      {summary.answers>0&&<p>You found {summary.yes} of your last {summary.answers} rated {summary.answers===1?"practice":"practices"} helpful.</p>}
      <small>Personal activity on this device. Feedback is optional.</small>
      <button type="button" onClick={()=>room.open("World")}>Past adventures</button>
      {summary.answers>0&&<button type="button" onClick={()=>{if(window.confirm("Clear private helpfulness answers on this device? Your rewards will stay."))room.update({helpfulness:{}});}}>Clear care ratings</button>}
    </div>
  </Wrapper>;
}
