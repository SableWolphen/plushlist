import {ShopItemArt} from "./stitch-shop-art.jsx";
import {RewardLink} from "./reward-hub.jsx";

const toolItems=[
  ["dress","Dress up","wardrobe-stitch-daisy-snap"],
  ["decor","Decorate","decor-cushion"],
  ["light","Lighting","decor-little-lamp"],
];

export function PlushPlayroom({balance,failed,scene,greeting,actions,children}){
  const showBalance=!failed&&Number.isSafeInteger(balance)&&balance>=0;
  return <>
    <header className="tb-heading tb-playroom-heading">
      <div><small>YOUR COMPANION</small><h1>My Plush</h1></div>
      <span className="tb-playroom-balance">{showBalance?balance+" Stitches":"Balance unavailable"}</span>
    </header>
    <section className="tb-playroom rh-group" aria-label="Playroom">
      <div className="tb-playroom-stage">{scene}</div>
      <div className="tb-playroom-caption">
        <strong>Plush’s playroom</strong>
        <small role="status">{greeting?"Plush says hi!":"Tap Plush to say hi"}</small>
      </div>
      <div className="tb-playroom-tools" role="group" aria-label="Playroom tools">
        {toolItems.map(([id,label,item])=><button key={id} type="button" onClick={actions[id]}>
          <span aria-hidden="true"><ShopItemArt id={item}/></span><strong>{label}</strong>
        </button>)}
      </div>
    </section>
    <section className="tb-playroom-destinations" aria-label="In this space">
      <RewardLink title="Stitch Shop" art="✧" action={actions.shop}/>
      <RewardLink title="Memories" art="♡" action={actions.memories}/>
    </section>
    <section className="rh-group tb-playroom-benefit" aria-labelledby="tb-playroom-plus">
      <h2 id="tb-playroom-plus">What Plus adds</h2>
      <p>Deep Dive for mood and habit patterns, more outfits and room décor, reusable routine packs, and saved Sleep mixes.</p>
      <button type="button" onClick={actions.plus}>Explore Plus</button>
    </section>
    {children}
  </>;
}
