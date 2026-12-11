(function(){
  "use strict";
  const KEY="plushlife:simple-view:v1";
  const TOOLS=".pl-home-extra-tools-body";
  const root=()=>document.getElementById("main-content");
  const read=()=>{try{return localStorage.getItem(KEY)==="on"}catch{return false}};
  let enabled=read(), observer, button;
  function ensureButton(){
    if(button)return button;
    button=document.createElement("button");
    button.type="button";button.id="pl-simple-toggle";button.className="pl-simple-toggle";
    button.setAttribute("aria-label","Switch simple view on or off");
    button.setAttribute("aria-pressed",String(enabled));
    button.innerHTML='<span aria-hidden="true">✨</span> <span class="pl-simple-toggle-label"></span>';
    button.addEventListener("click",()=>{enabled=!enabled;try{localStorage.setItem(KEY,enabled?"on":"off")}catch{};apply()});
    return button;
  }
  function apply(){
    const app=root();if(!app)return;
    app.classList.toggle("pl-simple-view",enabled);
    if(button){button.setAttribute("aria-pressed",String(enabled));const label=button.querySelector(".pl-simple-toggle-label");const next=enabled?"Simple view on":"Simple view off";if(label && label.textContent!==next)label.textContent=next;}
    const nav=app.querySelector(".pl-app-bottom-nav");
    if(nav)nav.setAttribute("aria-label","Main navigation");
  }
  // The switch only ever sits at the top of Today's extra tools. It is never
  // added straight into #main-content: React owns that container, so a node
  // added there ends up between page sections and covers them on other tabs.
  function place(){
    const app=root();if(!app)return;
    const toggle=ensureButton();
    const tools=app.querySelector(TOOLS);
    if(tools){if(toggle.parentElement!==tools)tools.prepend(toggle)}
    else if(toggle.isConnected)toggle.remove();
  }
  function sync(){if(!root())return;place();apply()}
  function start(){
    sync();
    observer=new MutationObserver(sync);
    observer.observe(document.getElementById("root")||document.body,{childList:true,subtree:true});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
