import {ShopItemArt} from "./stitch-shop-art.jsx";
import {RewardLink} from "./reward-hub.jsx";

const toolItems=[
  ["dress","Dress up","wardrobe-stitch-daisy-snap"],
  ["decor","Decorate","decor-cushion"],
  ["light","Lighting","decor-little-lamp"],
];

export function PlushPlayroom({scene,greeting,actions,starter,balance,children}){
  const starterHintId=React.useId();
  return <>
    <header className="tb-heading tb-playroom-heading">
      <div><small>YOUR COMPANION</small><h1>My Plush</h1></div>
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
      <RewardLink title="Stitch Shop" art="✧" action={actions.shop} describedBy={starter ? starterHintId : undefined}/>
      {starter&&<p id={starterHintId} className="rh-shop-entry"><strong>{starter[1]} · {starter[3]} Stitches</strong><br/>
        <span>{balance>=starter[3]?"You have enough to get it. Try it on first.":(starter[3]-balance)+" more Stitches to go. You can still try it on."}</span></p>}
      <RewardLink title="Memories" art="♡" action={actions.memories}/>
    </section>
    <section className="rh-group tb-playroom-benefit" aria-labelledby="tb-playroom-plus">
      <h2 id="tb-playroom-plus">What Plus adds</h2>
      <p>Habit Deep Dive, more outfits and room décor, and extra themes. Your saved history stays free.</p>
      <button type="button" onClick={actions.plus}>Explore Plus</button>
    </section>
    {children}
  </>;
}
