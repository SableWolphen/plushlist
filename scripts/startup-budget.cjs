"use strict";
function collect(roots,graph,getBytes){
  const seen=new Set(),todo=[...roots];let bytes=0;
  while(todo.length){const f=todo.pop();if(seen.has(f))continue;seen.add(f);bytes+=getBytes(f);for(const to of graph.get(f)||[])todo.push(to);}
  return {count:seen.size,bytes};
}
function measureStartup({html,outputs,normalize,getBytes}){
  const graph=new Map(Object.entries(outputs).map(([file,data])=>[normalize(file),data.imports.filter(i=>!i.external&&i.kind==="import-statement").map(i=>normalize(i.path))]));
  const roots=pattern=>[...html.matchAll(pattern)].map(match=>match[1]);
  return {javascript:collect(roots(/<script\b[^>]*?\ssrc=["']\.\/([^"'?#]+)["']/gi),graph,getBytes),stylesheet:collect(roots(/<link\s+rel=["']stylesheet["']\s+href=["']\.\/([^"'?#]+)["']/gi),new Map(),getBytes)};
}
function startupFailures(stats){
  return Object.entries({javascript:1470000,stylesheet:675000}).flatMap(([kind,max])=>{
    const s=stats?.[kind];
    if(!Number.isInteger(s?.count)||s.count<1||!Number.isInteger(s?.bytes)||s.bytes<1)return ["Missing startup "+kind+" measurement"];
    return s.bytes>max ? ["Startup "+kind+" "+s.bytes+" bytes exceeds "+max+" bytes"] : [];
  });
}
module.exports={measureStartup,startupFailures};
