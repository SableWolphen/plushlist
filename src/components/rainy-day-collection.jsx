import {rainyDayInSeason} from "../rainy-day-preview.mjs";
import {shopDate} from "../stitch-shop-rules.mjs";

const inSeason=()=>rainyDayInSeason(shopDate());
export default function RainyDayCollection({renderOutfit,renderRoom,onShop,onProgress,roomCanRead=true}){
  const [season,setSeason]=React.useState(inSeason);
  const [trying,setTrying]=React.useState(false);
  const focus=React.useRef(null);
  const back=React.useRef(null);
  const previous=React.useRef(null);
  React.useEffect(()=>{
    const refresh=()=>{
      const open=inSeason();
      setSeason(open);
      if(!open)setTrying(false);
    };
    const id=setInterval(refresh,5000);
    window.addEventListener("focus",refresh);
    document.addEventListener("visibilitychange",refresh);
    return()=>{clearInterval(id);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[]);
  const available=season&&inSeason();
  const combined=available&&trying;
  React.useEffect(()=>{
    if(previous.current!==null&&previous.current!==combined)(focus.current||back.current)?.focus({preventScroll:true});
    previous.current=combined;
  },[combined]);
  return <div className="rainy-day">
    <style>{`
      .rainy-day{display:grid;gap:10px;min-width:0}
      .rainy-day h1,.rainy-day p,.rainy-day h2{margin:0}
      .rainy-day .rainy-back{justify-self:start;border:0;background:transparent;padding-inline:2px}
      .rainy-day .rainy-heading{background:var(--pl-theme-surface-2,#f6dfb2);border:1px solid var(--pl-theme-line,#cda978);border-radius:17px;padding:12px}
      .rainy-day .rainy-heading small{display:block;font-weight:800;letter-spacing:.045em;text-transform:uppercase}
      .rainy-day .rainy-heading h1{font-size:clamp(1.58rem,6vw,2.28rem);line-height:1.15;margin-block:4px}
      .rainy-day .rainy-twins{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
      .rainy-day figure{display:grid;gap:4px;margin:0;padding:5px;border:1px solid var(--pl-theme-line,#d4b890);border-radius:12px;overflow:hidden;min-width:0}
      .rainy-day .rainy-card-art{height:clamp(89px,26vw,144px);display:grid;place-items:center;overflow:hidden;border-radius:8px;background:#ebcda4}
      .rainy-day .rainy-coat .lp-character{display:block;width:clamp(75px,22vw,125px);height:clamp(75px,22vw,125px);max-width:100%;margin:auto}
      .rainy-day figure .tr-scene{width:100%;height:100%;border-radius:0}
      .rainy-day figure .tr-pat{transform:scale(.57);bottom:4%}
      .rainy-day figcaption{padding:0 4px;font-size:.86rem;line-height:1.3;overflow-wrap:anywhere}
      .rainy-day figcaption small{display:block;margin-top:3px;font-size:.78rem}
      .rainy-day .rainy-live{position:relative;border:1px solid var(--pl-theme-line,#cda978);border-radius:17px;overflow:hidden}
      .rainy-day .rainy-stage .tr-scene{height:clamp(180px,47vw,270px)}
      .rainy-day .rainy-live p{padding:7px 9px;font-size:.87rem;background:var(--pl-theme-surface-2,#f6dfb2)}
      .rainy-day .rainy-try{display:grid;gap:2px;text-align:left;min-height:44px;width:100%;font-weight:800}
      #main-content .threadroom .rainy-day .rainy-try{background:#53664a;color:#fff;border-color:#3e5139}
      .rainy-day .rainy-try small{font-size:.81rem;font-weight:600}
      #main-content .threadroom .rainy-day .rainy-try:not([aria-pressed=true]) small{color:#fff4dd!important}
      .rainy-day .rainy-ends{display:grid;gap:5px;padding:2px 2px 3px}
      .rainy-day .rainy-ends p{padding-inline:5px;font-size:.86rem}
      .rainy-day .rainy-ends button{text-align:start}
      .rainy-day .rainy-owned{border-top:1px dashed var(--pl-theme-line,#d4b890);padding-block:7px}
      .rainy-day .rainy-out{display:grid;gap:5px;padding:10px;border-radius:13px;border:1px solid var(--pl-theme-line,#d4b890)}
      .rainy-day button:focus-visible{outline-offset:2px}
    `}</style>
    <button type="button" className="rainy-back" ref={back} onClick={onShop}>‹ Stitch Shop</button>
    <header className="rainy-heading tb-heading">
      <small>Plus · Optional seasonal extra</small>
      <h1>Rainy Day collection</h1>
      <p>Match an outfit with a room detail without changing the regular shop.</p>
    </header>
    {available ? <>
      {combined ? <div className="rainy-live" role="region" aria-label="Both items in your room">
        <div className="rainy-stage">{renderRoom("both")}</div>
        <p role="status">Cherry Raincoat and Raindrop wallpaper {roomCanRead?"on your Plush and room":"on a room preview because device storage is unavailable"}. Nothing saved or spent.</p>
      </div> : <div className="rainy-twins">
        <figure><div className="rainy-card-art rainy-coat">{renderOutfit()}</div><figcaption><strong>Cherry Raincoat</strong><small>Outfit · special colorway</small></figcaption></figure>
        <figure><div className="rainy-card-art rainy-wallpaper">{renderRoom("wall")}</div><figcaption><strong>Raindrop wallpaper</strong><small>Room · matching design</small></figcaption></figure>
      </div>}
      <button type="button" className="rainy-try" ref={focus} aria-pressed={combined} onClick={()=>{
        if(!inSeason()){setSeason(false);setTrying(false);return;}
        setTrying(value=>!value);
      }}>
        {combined?"Stop trying the set":"Preview both, save neither"}
        <small>{combined?"Your original room and outfit stay just as they were.":"Try the coat on your Plush and the wallpaper on your room walls."}</small>
      </button>
      <p>Preview only. This set isn’t available to buy or claim.</p>
    </> : <section className="rainy-out" aria-label="Seasonal availability">
      <h2>Available to preview in spring</h2>
      <p>Check back March through May. The regular Stitch Shop is open as usual.</p>
    </section>}
    <div className="rainy-ends">
      <button type="button" onClick={onShop}>Keep using the regular Stitch Shop <span aria-hidden="true">›</span></button>
      <p>You can still earn, preview, and buy standard items.</p>
      <div className="rainy-owned"><strong>Your collection stays yours</strong><p>Owned items stay available year-round.</p></div>
      <button type="button" onClick={onProgress}>See regular Progress</button>
    </div>
  </div>;
}
