// Packaged only in the instrumentation APK. No production page serves this file.
// Installed by the test runner at document start of the local packaged WebView.
(() => {
  if (location.origin !== "https://localhost") return;
  const account = "00000000-0000-4000-8000-000000000041";
  const key = "sb-pvitdhixycegmcovapyh-auth-token";
  const habitKey = "plushlife:habit-studio:"+account+":v1";
  const globalKey = "__plushAndroidSafFixture";
  // Require the fresh runner. Do not inspect, replace or clear any existing session.
  if (localStorage.getItem(key) !== null) {
    window[globalKey] = {blocked:true};return;
  }

  const one = "2025-03-04", two = "2025-03-05", stamp = one+"T12:00:00Z";
  const label = "Synthetic Android file test";
  const owner = {id:account,aud:"authenticated",role:"authenticated",email:"saf-device-test@example.invalid",
    app_metadata:{provider:"email"},user_metadata:{},is_anonymous:false,created_at:"2024-01-01T12:00:00Z"};
  const expires = Math.floor(Date.now()/1000)+3600;
  const b64 = obj => btoa(JSON.stringify(obj)).replace(/=+$/,"").replace(/\+/g,"-").replace(/\//g,"_");
  const session = {user:owner,expires_at:expires,expires_in:3600,token_type:"bearer",refresh_token:"not-a-production-token",
    access_token:[b64({alg:"HS256",typ:"JWT"}),b64({sub:account,aud:"authenticated",role:"authenticated",exp:expires}),"synthetic"].join(".")};
  const mon = new Date();
  mon.setUTCDate(mon.getUTCDate()-(mon.getUTCDay()+6)%7);
  const kickoff = "plushlife:weekly-kickoff-done:"+mon.toISOString().slice(0,10);
  const fixtureSession = JSON.stringify(session);
  localStorage.setItem(key,fixtureSession);
  localStorage.setItem(kickoff,"1");
  localStorage.setItem("plushlife:daily-reflection-journal-saved:"+account+":"+new Date().toISOString().slice(0,10),"saved");
  localStorage.setItem(habitKey,JSON.stringify({version:1,goals:{walk:{minimum:3,stretch:5,unit:"miles"}},
    logs:{[one]:{walk:{amount:2.5,unit:"miles",minimum:false,stretch:false}},
      [two]:{walk:{amount:null,unit:"miles",lighter:true,minimum:false,stretch:false}}}}));
  const state = {blocked:false,authChecks:0,exportQueries:0,keeper:account,
    clear:()=>{if(localStorage.getItem(key)===fixtureSession)localStorage.removeItem(key);
      localStorage.removeItem(habitKey);localStorage.removeItem(kickoff);}};
  // Discover the hit point only. Neither the fixture nor the WebView evaluator can
  // open a panel or click a control; the runner sends a normal touchscreen event.
  state.tapInfo=(query,predicate)=>{
    const b=[...document.querySelectorAll(query)].find(x=>x.getClientRects().length>0&&!x.disabled&&predicate(x));
    const context={phase:"no visible control",settings:!!document.querySelector("[data-plush-panel=Settings] .pl-settings-workspace"),
      modal:!!document.querySelector("[role=dialog]")};
    if (!b) return context;
    b.scrollIntoView({block:"center",inline:"nearest",behavior:"auto"});
    const r=b.getBoundingClientRect(),vv=window.visualViewport,w=vv?vv.width:innerWidth,h=vv?vv.height:innerHeight;
    const left=vv?vv.offsetLeft:0,top=vv?vv.offsetTop:0,x=r.left+r.width/2,y=r.top+r.height/2;
    if (x<left || y<top || x>=left+w || y>=top+h || !b.contains(document.elementFromPoint(x,y))) {
      return {...context,phase:"obscured or clipped"};
    }
    state.tapReceipt={clicked:false,touched:false,events:[]};
    hitTarget=b;
    return {phase:"ready",x:x-left,y:y-top,w,h,clientX:x,clientY:y,visualLeft:left,visualTop:top,
      scale:vv?vv.scale:1,devicePixelRatio:window.devicePixelRatio};
  };
  let hitTarget=null;
  // Read-only diagnostics separate native delivery from coordinate and usable-page
  // issues. Report only whitelisted event names/flags/geometry, never page text.
  ["touchstart","touchend","touchcancel","pointerdown","pointerup","pointercancel","click"].forEach(name=>{
    document.addEventListener(name,event=>{
      const r=state.tapReceipt;
      if(!r||!hitTarget)return;
      const match=hitTarget.contains(event.target);
      const touch=(event.changedTouches&&event.changedTouches[0])||event;
      if(r.events.length<20)r.events.push({type:name,trusted:event.isTrusted,target:match,
        x:Number.isFinite(touch.clientX)?Math.round(touch.clientX):null,
        y:Number.isFinite(touch.clientY)?Math.round(touch.clientY):null});
      if(match&&event.isTrusted&&(name==="pointerdown"||name==="touchstart"))r.touched=true;
      if(match&&event.isTrusted&&name==="click")r.clicked=true;
    },{capture:true,passive:true});
  });
  state.tapDiagnostics=()=>({ready:document.readyState,visibility:document.visibilityState,
    main:!!document.querySelector("#main-content"),settings:!!document.querySelector("[data-plush-panel=Settings] .pl-settings-workspace"),
    dialog:!!document.querySelector("[role=dialog]"),seen:state.tapReceipt||null});
  window[globalKey] = state;
  // The runner's WebViewClient separately denies all non-local connections. This shim
  // is the only path to these pretend responses, including the normal SDK identity call.
  const original = window.fetch.bind(window);
  const records = {
    app_preferences:[{user_id:account,onboarding_complete:true,weekly_intention_intro_seen:true,
      last_seen_changelog:"2026-12-17-rewards",notifications_enabled:false,timezone:"UTC"}],
    tracker_profiles:[{user_id:account,display_name:label,account_type:"little",guardian_read_only:true,show_personal_schedule:false}],
    daily_progress:[{user_id:account,progress_date:one,completed_keys:["walk","walk"],updated_at:stamp}],
    rest_days:[{user_id:account,rest_date:two,created_at:stamp}],
    private_notes:[{user_id:account,note_date:one,body:"Synthetic UTF-8 🧸 reflection",prompt:"Synthetic prompt",updated_at:stamp,
      auth_token:"fixture-never-export"}],
  };
  const json = (data,headers={},status=200) => Promise.resolve(new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json",...headers}}));
  window.fetch = (input,opts) => {
    const url = new URL(typeof input==="string" || input instanceof URL ? input : input.url,location.href);
    const method=(opts && opts.method) || (input && input.method) || "GET";
    const headers=new Headers((opts && opts.headers) || (input && input.headers));
    if (url.origin===location.origin) return original(input,opts);
    if (url.hostname!=="pvitdhixycegmcovapyh.supabase.co") return json({}, {}, 403);
    if (url.pathname==="/auth/v1/user" && method==="GET") {state.authChecks++;return json(owner);}
    if (url.pathname.startsWith("/auth/v1/token")) return json(session);
    if (url.pathname.startsWith("/rest/v1/rpc/")) return json([]);
    if (!url.pathname.startsWith("/rest/v1/")) return json({});
    if (method!=="GET" && method!=="HEAD") return json({message:"Fixture writes are disabled"},{},403);
    const table=url.pathname.split("/")[3];
    let rows=records[table] || [];
    const day=url.searchParams.get("progress_date");
    if (day && day.startsWith("eq.")) rows=rows.filter(r=>r.progress_date===day.slice(3));
    if ((headers.get("prefer") || "").includes("count=exact") && url.searchParams.has("limit")) {
      state.exportQueries++;
      if(url.searchParams.get("user_id")!=="eq."+account)return json({message:"Fixture rejected owner scope"},{},403);
      const start=Number(url.searchParams.get("offset")||0),limit=Number(url.searchParams.get("limit"));
      const keys=url.searchParams.get("select").split(",");
      const out=rows.slice(start,start+limit).map(row=>Object.fromEntries(keys.map(key=>[key,row[key] == null ? null : row[key]])));
      return json(out,{"content-range":out.length?start+"-"+(start+out.length-1)+"/"+rows.length:"*/0"},206);
    }
    return (headers.get("accept") || "").includes("vnd.pgrst.object") ? (rows[0]?json(rows[0]):json({message:"No rows"},{},406)) : json(rows);
  };
  // Keep fixture realtime away from the network even without an auth session.
  class OfflineFixtureSocket {
    constructor() { this.readyState = 3; this.binaryType = "blob"; }
    addEventListener() {} removeEventListener() {} close() {} send() {}
  }
  Object.assign(OfflineFixtureSocket, {CONNECTING:0, OPEN:1, CLOSING:2, CLOSED:3});
  window.WebSocket = OfflineFixtureSocket;
})();
