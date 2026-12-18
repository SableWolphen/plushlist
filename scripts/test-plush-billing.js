const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {transformSync} = require("esbuild");
const billing = require("../assets/plush-billing.js");
const UNIT_OWNER = "unit-owner";
const localToken = "synthetic.owner.session";
const purchaseToken = "synthetic_play_token";

(async () => {
  const provider = billing.getBillingProvider();
  assert.equal(provider.provider, "google_play");
  assert.equal(billing.PLUS_BILLING_ENABLED, false);
  assert.equal(billing.PLUS_PRODUCT_ID, "plushlife_plus");
  let touches = 0;
  const off = { plugin: new Proxy({}, { get() { touches++; } }), userId: UNIT_OWNER };
  await assert.rejects(() => provider.getProducts(off), /aren't open yet/);
  await assert.rejects(() => provider.purchase({}, off), /aren't open yet/);
  await assert.rejects(() => provider.restorePurchases(off), /aren't open yet/);
  await assert.rejects(() => provider.manageSubscription(off), /aren't open yet/);
  assert.equal(touches, 0);

  const phase = (price, billingPeriod, priceAmountMicros, currencyCode="CAD") => ({
    formattedPrice:price, billingPeriod, priceAmountMicros, currencyCode, recurrenceMode:1
  });
  const monthly = {basePlanId:"plus-monthly",offerId:null,pricingPhases:[phase("CA$5.49","P1M",5490000)]};
  const yearly = {basePlanId:"plus-yearly",offerId:null,pricingPhases:[phase("CA$42.99","P1Y",42990000)]};
  const intro = {...yearly,offerId:"trial",pricingPhases:[phase("Free","P1W",0),...yearly.pricingPhases]};
  const proposedQuote = { basePlanId:"plus-monthly",price:"CA$5.49",period:"P1M",currencyCode:"CAD",priceAmountMicros:5490000 };
  const setup = (patch = {}) => {
    const opts = {owner:UNIT_OWNER,result:{status:"cancelled"}, product:"plushlife_plus",
      plans:[monthly,yearly,intro],rows:[],owned:[],ready:true,...patch}, log=[];
    const chain = {
      select(fields){log.push(["select",fields]);return this;}, eq(field,value){log.push([field,value]);return this;},
      order(){return this;}, limit(){return Promise.resolve(opts.dbError?{error:new Error("db unavailable")}:{data:opts.rows});}
    };
    const deps = {enabled:true,userId:UNIT_OWNER,
      supabase:{
        auth:{getSession:async()=>({data:{session:opts.owner?{user:{id:opts.owner},access_token:localToken}:null}})},
        functions:{invoke:async(name,{body,headers})=>{
          assert.equal(name,"verify-play-subscription");
          assert.equal(headers.Authorization,"Bearer "+localToken);
          log.push([body.action,body.purchaseToken]);
          if(body.action==="readiness"){opts.afterReadiness?.();return opts.ready?{data:{ok:true,checkoutReady:true}}:{error:new Error("not ready")};}
          return opts.verifyError?{error:new Error("verify down")}:{data:{ok:true,plan:opts.verified || "free"}};
        }},
        from(table){assert.equal(table,"entitlements");return chain;},
      },
      plugin:{
        getProducts:async()=>{log.push(["native-products"]);return {productId:opts.product,plans:opts.plans};},
        purchase:async args=>{log.push(["native-sheet",args]);opts.inSheet?.();return opts.result;},
        queryPurchases:async()=>{log.push(["native-restore"]);return {purchases:opts.owned};},
      }
    };
    return { opts, log, deps };
  };

  let h = setup();
  assert.deepEqual((await provider.getProducts(h.deps)).map(p=>[p.basePlanId,p.price,p.currencyCode,p.period]),[
    ["plus-yearly","CA$42.99","CAD","P1Y"],["plus-monthly","CA$5.49","CAD","P1M"]
  ]);
  assert.deepEqual(h.log.map(call=>call[0]),["readiness","native-products"]);
  h=setup({plans:[intro,{...monthly,pricingPhases:[phase("","P1M",5490000)]}]});
  assert.deepEqual(await provider.getProducts(h.deps),[],"no blank or trial-only quote");
  h=setup({product:"unexpected-product"});
  assert.deepEqual(await provider.getProducts(h.deps),[]);

  for (const patch of [{ready:false},{owner:null},{owner:"other-owner"},{dbError:true},
    {rows:[{user_id:"other-owner",product_id:"plushlife_plus"}]},
    {rows:[{user_id:UNIT_OWNER,product_id:"plushlife_plus:plus-yearly",status:"active",expires_at:"2099-01-01"}]}]) {
    h=setup(patch);
    await assert.rejects(() => provider.purchase(proposedQuote,h.deps), e=>e.code==="purchase_not_started");
    assert.equal(h.log.some(call=>call[0]==="native-sheet"),false);
  }
  h=setup({ready:false});
  await assert.rejects(()=>provider.getProducts(h.deps),/No purchase was opened/);
  assert.equal(h.log.some(call=>call[0].startsWith("native")),false);
  h=setup();h.opts.afterReadiness=()=>{h.opts.owner="other-owner";};
  await assert.rejects(()=>provider.purchase(proposedQuote,h.deps),/account changed/);
  assert.equal(h.log.some(call=>call[0]==="native-sheet"),false);

  h=setup();
  let result = await provider.purchase(proposedQuote,h.deps);
  assert.equal(result.status,"cancelled");
  assert.equal(h.log.filter(c=>c[0]==="verify").length,0);
  const args = h.log.find(c=>c[0]==="native-sheet")[1];
  assert.match(args.accountHash,/^[0-9a-f]{64}$/);
  assert.equal(args.priceAmountMicros,"5490000");
  assert.equal(args.currencyCode,"CAD");
  assert.equal(args.period,"P1M");

  h=setup({result:{status:"pending"}});
  result=await provider.purchase(proposedQuote,h.deps);
  assert.equal(result.status,"pending");assert.equal(result.success,false);assert.equal(h.log.some(c=>c[0]==="verify"),false);
  h=setup({result:{status:"purchased",purchaseToken},verified:"plushplus"});
  h.opts.inSheet=()=>{h.opts.owner="other-owner";};
  await assert.rejects(()=>provider.purchase(proposedQuote,h.deps),/account changed/);
  assert.equal(h.log.some(c=>c[0]==="verify"),false,"a former account’s device token is never sent under the next session");
  h=setup({result:{status:"purchased",purchaseToken},verified:"plushplus"});
  result=await provider.purchase(proposedQuote,h.deps);
  assert.equal(result.success,true);assert.ok(h.log.some(c=>c[0]==="verify"&&c[1]===purchaseToken));
  h=setup({result:{status:"purchased",purchaseToken},verifyError:true});
  await assert.rejects(()=>provider.purchase(proposedQuote,h.deps),/Don’t buy again/);

  h=setup({owned:[{products:["unrelated"],purchaseToken:"other"},{products:["plushlife_plus"],purchaseToken}]});
  result=await provider.restorePurchases(h.deps);
  assert.deepEqual(result,{success:false,restoredCount:0,foundCount:1,plan:"free"});
  assert.equal(h.log.filter(c=>c[0]==="verify").length,1);
  await assert.rejects(()=>provider.getProducts({enabled:true}),/Android app/);

  // Mock exact deployed handler over anonymous, disabled, configured, and
  // malformed-key scenarios; Google and the DB are deliberately unreachable.
  const edge=fs.readFileSync("supabase/functions/verify-play-subscription/index.ts","utf8")
    .replace(/^import[\s\S]+?;\s*/,"").replace(/^import[\s\S]+?;\s*/,"");
  const compiled=transformSync(edge,{loader:"ts"}).code;
  async function readiness({enabled="true", bearer="Bearer fixture-auth", secret='{"client_email":"fixture@example.invalid","private_key":"AQID"}', broken=false}={}) {
    let handler,calls=0;
    const context={Request,Response,TextEncoder,Uint8Array,atob,btoa,PLAY_PACKAGE_NAME:"com.PlushLife",
      fetch(){throw new Error("Readiness must not call Google");},
      createClient:()=>({auth:{getUser:async jwt=>{calls++;return jwt==="fixture-auth"?{data:{user:{id:UNIT_OWNER}}}:{error:new Error("bad token")};}},from(){throw new Error("Readiness must not read or mutate entitlements");}}),
      crypto:{subtle:{importKey:async()=>{if(broken)throw new Error("invalid key");return {};}}},
      Deno:{env:{get:key=>({SUPABASE_URL:"fixture",SUPABASE_SERVICE_ROLE_KEY:"fixture",PLUS_BILLING_ENABLED:enabled,
        GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:secret})[key]},serve:callback=>{handler=callback;}}
    };
    vm.runInNewContext(compiled,context);
    const result=await handler(new Request("http://localhost/",{method:"POST",headers:{authorization:bearer},body:JSON.stringify({action:"readiness"})}));
    return [result.status,await result.json(),calls];
  }
  assert.deepEqual(await readiness({enabled:"false"}),[503,{ok:false,reason:"not_open"},0]);
  assert.equal((await readiness({bearer:""}))[0],401);
  assert.equal((await readiness({bearer:"Bearer wrong"}))[0],401);
  assert.deepEqual(await readiness({broken:true}),[503,{ok:false,checkoutReady:false},1]);
  assert.deepEqual(await readiness(),[200,{ok:true,checkoutReady:true},1]);

  const native=fs.readFileSync("android/app/src/main/java/com/PlushLife/PlushBillingPlugin.java","utf8");
  for(const marker of ["offer.getOfferId() != null","phases.size() != 1","INFINITE_RECURRING","priceMicros.equals(Long.toString","formattedPrice.equals(phase.getFormattedPrice())","currency.equals(phase.getPriceCurrencyCode())"]) assert.ok(native.includes(marker),marker);
  assert.match(fs.readFileSync("account-deletion.html","utf8"), /does not cancel the subscription/);
  console.log("Plus readiness, quotes, cancellation, pending, ownership, verified restore, and mock auth/config only verifier passed.");
})().catch(error=>{ console.error(error);process.exit(1); });
