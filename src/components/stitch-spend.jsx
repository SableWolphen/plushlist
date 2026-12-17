// The shop and the workshop use the same two-step, stitches-only purchase.
export function StitchSpend({name,cost,balance,disabled,onSpend,craft=false}) {
  const [review,setReview]=React.useState(null);
  const [retry,setRetry]=React.useState(false);
  const trigger=React.useRef(null);
  const pending=review===balance && !disabled;
  return <div className="rh-spend">
    <button type="button" ref={trigger} className={pending?"":"tr-buy"} aria-expanded={pending}
      disabled={disabled || balance<cost} onClick={()=>{
        setRetry(false);
        setReview(pending?null:balance);
      }}>{pending?"Cancel":craft?"Craft for "+cost+" stitches":"Review · "+cost+" stitches"}</button>
    {pending && <div className="rh-confirm">
      <small role="status">{name} costs {cost} stitches. You’ll have {balance-cost} left.</small>
      <button type="button" className="tr-buy" onClick={()=>{
        if(!onSpend()){
          setReview(null);
          setRetry(true);
          trigger.current?.focus();
        }
      }}>Spend {cost} stitches</button>
    </div>}
    {retry && <small role="alert">Couldn’t save this item. No stitches spent.</small>}
  </div>;
}
