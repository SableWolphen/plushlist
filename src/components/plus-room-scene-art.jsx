// Existing window frames clip this view, including their original shape and
// rails. Static artwork by design: no moving rain, twinkle, sound or flashes.
export function RoomWindowWeather({scene}){
  if(!["golden","rainy","dusk"].includes(scene))return null;
  const golden=scene==="golden", rainy=scene==="rainy";
  return <g aria-hidden="true" data-room-window-weather={scene}>
    <rect x="94" y="5" width="172" height="155" fill={golden?"#f8d696":rainy?"#91aebb":"#514b78"}/>
    {golden?<><circle cx="209" cy="49" r="25" fill="#f6b962" opacity=".55"/><circle cx="209" cy="49" r="18" fill="#fff0ba"/>
      <path d="M120 83q8-14 18-5 9-15 19-1 11-3 17 6Zm66 10q10-16 22-5 16-12 25 5Z" fill="#fff4dc" opacity=".73"/></>
      :rainy?<><path d="M107 42q11-14 24-5 13-22 28-6 10-8 19 3 18-15 37-5 14-1 21 13Z" fill="#c7d8dd" opacity=".84"/>
      {Array.from({length:16},(_,i)=><path key={i} d={`M${112+i*9} ${53+i*17%58}l-3.4 7`} stroke="#e3f3f7" strokeWidth="2" strokeLinecap="round" opacity={i%3?.72:.48}/>)}</>
      :<><path d="M207 31a18 18 0 1 0 13 26 17 17 0 0 1-13-26Z" fill="#ffe6a8"/>
      {[[130,37],[147,52],[163,25],[175,69],[225,24],[236,74],[118,78]].map(([x,y],i)=><path key={i} d={`M${x} ${y-3.2}v6.4m-3.2-3.2h6.4`} stroke="#fff0ce" strokeWidth={i%2?1.1:1.8} strokeLinecap="round"/>)}</>}
    <path d="M96 118q42-47 73-18t91-5v65H96Z" fill={golden?"#aab480":rainy?"#718e90":"#726990"}/>
    <path d="M96 135q47-25 83-8 38 9 81-12v45H96Z" fill={golden?"#8d9e74":rainy?"#5e7e81":"#5b5779"}/>
  </g>;
}
