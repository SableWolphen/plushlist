export function ProgressWaiting({review,onDownload,onClear,buttonStyle}) {
  const [downloaded,setDownloaded]=React.useState(false);
  const held=review.legacy || review.ops.some(op=>op.blocked);
  return <details style={{marginTop:12}}>
    <summary>Waiting changes on this device</summary>
    {review.ops.length>0 && <p>{review.ops.length} saved change{review.ops.length===1?"":"s"} still waiting for confirmation.</p>}
    {review.unavailable && <p>Some changes couldn’t be read. PlushLife won’t clear them automatically.</p>}
    {held && <p>Older or unconfirmed changes are held for review. They won’t overwrite your synced progress. Download them, check that the file saved, then re-enter only what’s missing.</p>}
    <button type="button" style={buttonStyle} onClick={()=>setDownloaded(onDownload?.()===true)}>Download waiting changes</button>
    {downloaded && held && <button type="button" style={buttonStyle} onClick={onClear}>Clear held changes</button>}
  </details>;
}
