import { usePlusRoomScene } from "./use-plus-room-scene.js";
const PlusRoomScenes=React.lazy(()=>import("./plus-room-scenes.jsx"));
import { RAINY_DAY_PREVIEW } from "../rainy-day-preview.mjs";
const RainyDayCollection=React.lazy(()=>import("./rainy-day-collection.jsx"));
import { MORE_ROOM_ITEMS, MORE_WEARABLE_ITEMS, SHOP_DETAILS } from "../stitch-shop-catalog.mjs";
import { ShopItemArt, ShopRoomSurfaces, hasShopItemArt } from "./stitch-shop-art.jsx";
import { seasonalLabel, itemPlacement, itemPositions, placeRoomItem, previewRoomItem, roomPositions as positions, wardrobePair, wardrobePart } from "../stitch-shop-rules.mjs";
import { RewardHub, RewardLink } from "./reward-hub.jsx";
import {PlushPlayroom} from "./plush-playroom.jsx";
const RoomPlusPlans=React.lazy(()=>import("./plus-plans-sheet.jsx").then(m=>({default:m.PlusPlansSheet})));
const RewardShop=React.lazy(()=>import("./stitch-shop.jsx"));
import { ownedBlankets } from "../plushworld.mjs";
const CharmShelf=React.lazy(()=>import("./keepsakes.jsx").then(m=>({default:m.CharmCollection})));
import { DressedPlush, Textile, quiltNames, textile } from "./textiles.jsx";
import { skyNotes, seasonFor } from "../world-friend.mjs";
const World=React.lazy(()=>import("./plushworld.jsx"));
import {CozyComfortContext,CozySpace} from "./cozy-space.jsx";
const PlushMemoriesShelf=React.lazy(()=>import("./plush-memories-shelf.jsx").then(m=>({default:m.PlushMemoriesShelf})));
import {ThemeWorldContext} from "./theme-world.jsx";
import {Bedroom,wallNames} from "./room-art.jsx";
import {decorateRoom} from "../room-packs.mjs";
import { WardrobePlush } from "./wardrobe-plush.jsx";
import { ROOM_WEARABLES as wearables, MINT_ROOM_LEVEL, WARDROBE_GROUPS, ownsRoomWearable, roomWearable } from "../room-wardrobe.mjs";
import {roomItemStory} from "../room-model.mjs";
import {chime} from "./companion-today.jsx";
import {validDate,weeklyDates, summarize} from "../companion-journey.mjs";
const Calm=React.lazy(()=>import("./companion-calm.jsx"));
const Book=React.lazy(()=>import("./companion-book.jsx"));
const extras=[["pillow","Peach pillow","🍑",5],["camp","Camp lantern","🏕️",15],["fox","Little fox","🦊",20],["tree","Tree house view","🌳",30],["panda","Panda friend","🐼",50],["special","Shooting star","🌠",100]];
const missions=[["Drink water","Hydration Hero","💧"],["Clear one surface","Little Tidy","🧹"],["Stretch for a minute","Morning Sunshine","☀️"],["Get ready for a bath","Bubble Bath","🫧"],["Lay out pajamas","Sleepy Time","🌙"],["Name one kind thing","Kind to Myself","💗"],["Read a page","Story Time","📖"],["Take a quiet minute","Cozy Reset","🧸"]];

const seasons=["Snowy Snuggles","Sweetheart Cottage","Little Garden","Rainy Day Friends","Strawberry Picnic","Beach Babies","Cozy Camping","Little Adventures","Storybook School","Spooky Stuffies","Pumpkin Patch","Winter Wonderland"];
const art=["snow","blossom","garden","cloud","strawberry","ocean","night","dino","nursery","galaxy","autumn","snow"];
const stories=[
  "Two tiny footprints appeared beside the snow fort.","Someone had tucked a heart into the mitten basket.",
  "A green shoot poked through the blanket of leaves.","The puddle reflected a little boat made of paper.",
  "The picnic basket wobbled under a strawberry leaf.","A shell whispered the tune of a faraway lullaby.",
  "A firefly lit up the smallest tent.","The folded map had a paw print where the treasure should be.",
  "An acorn rolled out of a library book.","A shy ghost asked to borrow a blanket.",
  "The pumpkin had a little round door.","A silver bell rang under the tree."
];
const chapters=[
  ["followed them to a mitten half buried in the snow.","Two mice peeked out. “Our house needs a roof.”","A pinecone cap made the perfect roof. By morning a tiny snow family stood outside."],
  ["found a map stitched on the back of the heart.","It led to a picnic for two. Someone was hiding behind the jam.","Out hopped a rabbit, pink with shyness. The heart became a little napkin between friends."],
  ["made a sign for the shoot. “Someone small lives here.”","The next day a snail arrived with a watering can.","The first flower opened wide enough for both friends to sit in its shade."],
  ["sent a second paper boat to meet the first.","A ladybug on deck waved a blade of grass. “Race you to the curb!”","They crossed the finish line together and folded their boats into hats."],
  ["carefully raised the lid. A tiny bear sat in the berries.","“I thought this was the bus,” said the bear.","They carried the basket to the hill. The bear rang a spoon at each picnic stop."],
  ["held the shell near the waves. It sang three notes.","A little whale answered with a fourth, then waited.","They sang until sunset. The shell kept the last note safe for tomorrow."],
  ["crawled inside to find a map of stars drawn on the roof.","“One is missing,” blinked the firefly.","The firefly settled in the blank spot. For the first time, the whole sky fit in a tent."],
  ["held a paw against the mark. A secret flap opened.","Underneath, a trail of crumbs wound around the kitchen.","The treasure was a warm cookie and a second chair, pulled out just in time."],
  ["found a tiny library stamp on its shell.","A squirrel hurried in. “That book is due back in the oak!”","They read the last page together. A whole forest of books waited upstairs."],
  ["found a quilt with just enough room for two.","“I’m practicing my boo,” said the ghost. It came out as a hiccup.","They giggled until the moon came up. A very soft boo floated out from under the quilt."],
  ["knocked twice. The door swung open onto a busy bakery.","The baker needed one more customer to taste the cinnamon rolls.","The first roll was just right. The second went home in a box tied with a vine."],
  ["found a rabbit trying to tie the bell to a star.","“Could you hold this corner?” Together they lifted a blanket sewn with stars.","That night the sky was warm enough to sleep under. Every time a star twinkled, the bell rang."]
];
const tokens=Array.from("⛄💝🌱☔🍓🐚⛺🎒📚👻🎃🎄");
const pieces=[
  ["plant","Fern","🪴",25],["bear","Honey bear","🧸",50],["lamp","Night light","🏮",75],
  ["chair","Reading chair","🪑",90],["pup","Pip","🐶",120],["cat","Bean","🐈",120],
  ["bed","Cloud bed","🛏️",150],["rabbit","Mallow","🐇",180],
  ...seasons.map((name,i)=>["season"+i,name,tokens[i],100]),
  ...MORE_ROOM_ITEMS
];
const voices={
  Gentle:"One small thing is plenty.",Playful:"Last one to the pillow pile is a potato!",
  Nurturing:"You can take a breather here, sweetheart.",Sleepy:"Blankets first. Then a little stretch.",
  Encouraging:"You showed up. That counts.",Silly:"Have you seen my left sock?",Structured:"Let's pick one step for today."
};
function ItemStory({item,saved,milestone}){
  const story=item&&roomItemStory(saved,item[0],milestone);
  return story?<div className="tb-item-story" role="note" aria-label="Item story">
    <strong>{item[1]}</strong><span>{story}</span>
  </div>:null;
}

export default function PlushRoom({saved,stats,balance,update,collection,failed,today,quiet,tab,setTab,open,go,canChime,onJournal,onCheck,calm,userId,accountStart,commitReward,roomSceneClient,plusUser}){
  const outfit=React.useContext(ThemeWorldContext)?.outfit?.id;
  React.useEffect(()=>{
    // A direct visit from the Plus example is a read-only fitting, not a
    // room visit that should record even the current app outfit in Keepsakes.
    if(tab!==RAINY_DAY_PREVIEW.tab && outfit && saved.looks?.[0]!==outfit)
      update(old=>({looks:[outfit,...(old.looks||[]).filter(id=>id!==outfit)].slice(0,60)}));
  },[outfit,tab]);
  const [effect,setEffect]=React.useState("");
  const [roomPlans,setRoomPlans]=React.useState(false);
  const [notice,setNotice]=React.useState("");
  const [shopStart,setShopStart]=React.useState(null);
  const shopOrigin=React.useRef("Room");
  const memoriesOrigin=React.useRef("Room");
  const openMemories=()=>{memoriesOrigin.current=tab==="Rewards"?"Rewards":"Room";setTab("Keepsakes");};
  function openShop(item=null){
    if(tab!=="Collection")shopOrigin.current=tab==="Rewards"?"Rewards":"Room";
    setShopStart(item);setTab("Shop");
  }
  const [friend,setFriend]=React.useState("");
  const [roomDraft,setRoomDraft]=React.useState(null);
  const [pickedItem,pickItem]=React.useState("");
  const [decorGroup,setDecorGroup]=React.useState("");
  const [wardrobeDraft,setWardrobeDraft]=React.useState(null);
  const [wardrobeGroup,setWardrobeGroup]=React.useState("");
  const wardrobeReturn=React.useRef(null);
  const [collectionOrigin,setCollectionOrigin]=React.useState(null);
  const showCollection=(id,item=null)=>{
    setCollectionOrigin({owner:userId,tab,item});
    collection.show(id);
  };
  const origin=collectionOrigin?.owner===userId?collectionOrigin:null;
  const collectionBack=({Room:"My Plush",Rewards:"Rewards",Shop:"Stitch Shop",Keepsakes:"Memories"})[origin?.tab]||(collection.tab==="mascot"?"My Plush":"Memories");
  function returnFromCollection(){
    if(origin?.tab==="Shop"){openShop(origin.item);return;}
    setTab(["Room","Rewards","Keepsakes"].includes(origin?.tab)?origin.tab:collection.tab==="mascot"?"Room":"Keepsakes");
  }
  const showOwned=id=>{
    if(roomWearable(id)){
      setWardrobeGroup("");
      if((saved.wear??"auto")!==id&&extra?.[0]!==id)previewOutfit(id);
      showCollection("mascot",id);return;
    }
    setRoomDraft(null);setDecorGroup("");pickItem(id);setNotice("");setTab("Decorate");
  };
  function requestDecorate(){setRoomDraft(null);setDecorGroup("");setNotice("");setTab("Decorate");}
  React.useEffect(()=>{
    if(tab!=="Decorate")setRoomDraft(null);
    if(tab!=="Room")setRoomPlans(false);
    if(tab!=="Shop")setShopStart(null);
    if(tab!=="Collection"||collection.tab!=="mascot"){
      setWardrobeDraft(null);
      setWardrobeGroup("");
    }
    setNotice("");
  },[tab,collection.tab,userId]);
  const sceneController=usePlusRoomScene({owner:userId,client:roomSceneClient,active:tab==="Room"||tab==="Room scenes"});
  const tucked=saved.tuckedDate===today;
  const setTucked=value=>update({tuckedDate:value?today:null});
  React.useEffect(()=>{
    if(!effect)return;
    const id=setTimeout(()=>setEffect(""),effect==="dance"?2250:1550);
    return ()=>clearTimeout(id);
  },[effect]);
  const cozy=React.useContext(CozyComfortContext);
  const profile=cozy?.profile;
  const [draft,setDraft]=React.useState(null);
  const [pin,setPin]=React.useState("");
  async function requestWidget(){
    const fallback="Press and hold your Home screen, choose Widgets, then PlushLife.";
    setPin("Opening Home screen options…");
    try {
      const result=await window.Capacitor.Plugins.WidgetBridge.requestHomeWidget();
      setPin(result?.requested?"Check your launcher for the placement request.":fallback);
    }catch{setPin(fallback)}
  }
  const petName=profile?.pet_name || "Your plush";


  const [hour,setHour]=React.useState(()=>new Date().getHours());
  React.useEffect(()=>{const timer=setInterval(()=>setHour(new Date().getHours()),60000);return ()=>clearInterval(timer)},[]);
  const month=Number(today.slice(5,7))-1;
  const night=hour>=21||hour<6;
  const scenes=[...new Set([...art,"lavender","peach","mint","lemonade","dino","nursery-night"])];
  const decorating=tab==="Decorate";
  const preview=decorating && roomDraft?{...saved,...roomDraft}:saved;
  const scene=({Rain:"ocean",Sunshine:"lemonade",Snow:"snow",Clouds:"cloud"})[preview.sky]|| (scenes.includes(preview.scene)?preview.scene:(night?"night":hour>=17?"peach":hour<11?"cloud":art[month]));
  const slot=preview.slot||"A";
  const layout=preview.layout[slot]||{};
  const owned=pieces.filter(([id])=>saved.owned.includes(id)).concat(extras.filter(item=>stats.level>=item[3]));
  const ownedLooks=wearables.filter(([id])=>ownsRoomWearable(saved,stats.level,id));
  const featuredLooks=[...ownedLooks].sort(([left],[right])=>
    Number(right===saved.wear||right===saved.wearExtra)-Number(left===saved.wear||left===saved.wearExtra)).slice(0,3);
  const wardrobe=ownedLooks.find(([id])=>saved.wear===id&&id.startsWith("wardrobe-"));
  const extra=ownedLooks.find(([id])=>saved.wearExtra===id&&wardrobePart(id,roomWearable)&&
    wardrobePart(saved.wear,roomWearable)===(wardrobePart(id,roomWearable)==="body"?"head":"body"));
  const accessoryCut=textile(saved.accessory)?.cut;
  // Keep the saved textile setting; only hide a layer that shares this garment's anchor.
  const hideFor=looks=>looks.some(look=>look&&(look[4]==="costumes"||(look[4]==="cozy"?accessoryCut===0:accessoryCut===1)));
  const hideAccessory=hideFor([wardrobe,extra]);
  const wardrobeView=wardrobeDraft?.next;
  const wearOptions=[...ownedLooks,["auto","Pajamas at night"],["","No room outfit"]];
  const visibleLooks=wearOptions.filter(([, , , , group])=>!wardrobeGroup||group===wardrobeGroup);
  const inspectedLook=visibleLooks.find(([id])=>id&&id!=="auto"&&id===(wardrobeDraft?.inspectedId??saved.wear));
  function previewOutfit(id){
    if(failed || (id!=="auto" && id!=="" && !ownedLooks.some(([key])=>key===id)))return;
    const original={wear:saved.wear,wearExtra:saved.wearExtra};
    const current=wardrobeView||{wear:saved.wear??"auto",wearExtra:extra?.[0]};
    const equipped=current.wear===id||current.wearExtra===id;
    if(equipped&&(id==="auto"||id===""))return;
    const next=equipped
      ?{wear:current.wear===id?current.wearExtra||"":current.wear,wearExtra:undefined}
      :wardrobePair(current.wear,current.wearExtra,id==="auto"?null:id,roomWearable);
    next.wearExtra=next.wearExtra||undefined;
    const changed=(next.wear??"auto")!==(saved.wear??"auto")||next.wearExtra!==(extra?.[0]||undefined);
    setWardrobeDraft(changed?{original,next,inspectedId:id}:null);
    setNotice(changed?"Preview only. Save to wear this outfit.":"Back to your saved outfit.");
  }
  function saveOutfit(){
    if(!wardrobeDraft||failed)return;
    const {original,next}=wardrobeDraft;
    const stillOwned=[next.wear,next.wearExtra].every(id=>!id||id==="auto"||ownsRoomWearable(saved,stats.level,id));
    if(!stillOwned||original.wear!==saved.wear||original.wearExtra!==saved.wearExtra){
      setWardrobeDraft(null);setNotice("Your saved outfit changed. Try the look again.");return;
    }
    if(commitReward(old=>{
      if(old.wear!==original.wear||old.wearExtra!==original.wearExtra||
        ![next.wear,next.wearExtra].every(id=>!id||id==="auto"||ownsRoomWearable(old,stats.level,id)))return old;
      return {...old,...next};
    })){
      setWardrobeDraft(null);setNotice("Outfit saved. No Stitches spent.");
      wardrobeReturn.current?.focus();
    }else setNotice("Couldn’t save this outfit. Your previous outfit is unchanged.");
  }
  const ownedShop=[...pieces.filter(([id])=>saved.owned.includes(id)),...ownedLooks];
  const goal=[...pieces,...wearables].find(([id])=>id===saved.goal && !ownedShop.some(([key])=>key===id));
  const starterId="wardrobe-stitch-daisy-snap";
  const starter=!failed && Number.isSafeInteger(balance) && balance>=0 && !goal &&
    (saved.spent??0)===0 && !saved.owned.includes(starterId) &&
    !SHOP_DETAILS[starterId]?.plusCollection && !seasonalLabel(starterId,SHOP_DETAILS[starterId])
    ? MORE_WEARABLE_ITEMS.find(([id])=>id===starterId) : null;

  const friends=owned.filter(([id])=>["pup","cat","rabbit","fox","bear","panda"].includes(id));
  const missionIndex=saved.mission?.date===today?saved.mission.index:Number(today.slice(8))%missions.length;
  const mission=missions[missionIndex]||missions[0];
  const weekDays=weeklyDates(today);
  const week=weekDays.map(day=>saved.days[day]||{});
  const anniversary=accountStart && accountStart<today && accountStart.slice(5)===today.slice(5);
  const birthday=saved.birthday===today.slice(5);
  const lastDay=stats.dates.filter(d=>d<today).slice(-1)[0];
  const previous=lastDay&&saved.days[lastDay];
  const voice=saved.voice||"Gentle";
  function edit(change){setRoomDraft(old=>({...old,...change}));setNotice("");}
  function place(id,position){
    if(!decorating||failed||!id)return;
    if(!owned.some(item=>item[0]===id)||SHOP_DETAILS[id]?.surface||
      (position&&!itemPositions(itemPlacement(id,SHOP_DETAILS[id])).includes(position)))return;
    edit({layout:{...preview.layout,[slot]:placeRoomItem(layout,id,position)}});
  }
  function saveLayout(){
    if(!decorating||!roomDraft||failed)return;
    if(commitReward(old=>({...old,...roomDraft}))){
      setRoomDraft(null);setNotice("Layout "+slot+" saved.");
    }
  }
  const drag=React.useRef(null);
  function movePiece(e){
    const start=drag.current;
    if(!start || start.pointer!==e.pointerId)return;
    e.currentTarget.style.transform="translate("+(e.clientX-start.x)+"px,"+(e.clientY-start.y)+"px)";
  }
  function dropPiece(e){
    const start=drag.current;
    drag.current=null;
    e.currentTarget.style.transform="";
    if(!start||e.type==="pointercancel")return;
    if(Math.hypot(e.clientX-start.x,e.clientY-start.y)<7){
      if(start.id==="lamp"||start.id==="camp")update({lights:!(saved.lights??night)});
      if(start.id==="bed"||start.id==="pillow")setTucked(!tucked);
      if(friends.some(f=>f[0]===start.id)){setFriend(start.id);setEffect("dance")}
      return;
    }
    const bounds=e.currentTarget.parentElement.getBoundingClientRect();
    const x=(e.clientX-bounds.left)/bounds.width,y=(e.clientY-bounds.top)/bounds.height;
    if(x>=0&&x<=1&&y>=0&&y<=1)place(start.id,positions[(x>.5?1:0)+(y>.5?2:0)]);
  }
  const visibleDecor=owned.filter(([id])=>!decorGroup||(SHOP_DETAILS[id]?.surface||"furniture")===decorGroup);
  const decorId=visibleDecor.some(([id])=>id===pickedItem)?pickedItem:visibleDecor[0]?.[0]||"";
  const surface=SHOP_DETAILS[decorId]?.surface;
  function chooseSurface(use){
    if(!surface||!owned.some(([id])=>id===decorId)||failed)return;
    edit({design:{...preview.design,[slot]:{...preview.design?.[slot],[surface]:use?decorId:""}}});
  }
  function sceneArt(state,selection=null){
    const atmosphere=selection?.atmosphere;
    const rainy=selection?.rainyDay==="wall"||selection?.rainyDay==="both";
    const chosen=selection&&!rainy&&!Object.prototype.hasOwnProperty.call(selection,"atmosphere")&&!roomWearable(selection.id)?previewRoomItem(state,slot,selection.id,itemPlacement(selection.id,SHOP_DETAILS[selection.id]),selection.position):state;
    const design=chosen.design?.[slot]||{};
    const shell=Object.fromEntries(["wall","floor","window"].map(key=>[key,SHOP_DETAILS[design[key]]?.surface===key&&(chosen.owned.includes(design[key])||selection?.id===design[key])?design[key]:null]));
    if(rainy)shell.wall=RAINY_DAY_PREVIEW.paper; // Render override only: never placed in the saved layout.
    const picked=chosen.layout[slot]||{};
    const isNew=chosen.roomStyle==="bare";
    const isPreview=!!selection&&!selection.applied;
    const heroPosition=selection?.shopHero&&positions.findIndex(pos=>picked[pos]===selection.id&&pos===selection.position);
    const heroSide=heroPosition===2?"left":heroPosition===3?"right":undefined;
    const displayItems=isPreview&&selection.id&&!owned.some(([id])=>id===selection.id)
      ?[...owned,...pieces.filter(([id])=>id===selection.id)]:owned;
    const previewWear=isPreview&&!rainy&&roomWearable(selection.id)?selection.id:undefined;
    const combination=previewWear?wardrobePair(saved.wear,extra?.[0],previewWear,roomWearable):null;
    return <div className={"tr-scene"+(isNew?" tr-art-scene":"")+(isPreview?" tr-shop-scene":"")} data-shop-side={heroSide}>
      {isNew?<div className="tr-shell"><ShopRoomSurfaces {...shell} weather={atmosphere} scene={scene} night={night} placedShelves={positions.slice(0,2).map(pos=>!!picked[pos])}/></div>:
        <Bedroom {...decorateRoom(chosen,slot,scene)} weather={atmosphere} shell={shell} emptyShelves={positions.slice(0,2).map(pos=>!picked[pos])} night={night} lit={saved.lights??night} month={month}/>}
      {[3,4,2].map(n=>saved.owned.includes(saved["decor"+n])?<Textile key={n} id={saved["decor"+n]}/>:null)}
      {!atmosphere&&saved.sky==="Rain"&&<span aria-hidden="true" className="pw-rain"/>}
      {positions.map((pos,i)=>{
        const item=displayItems.find(([id])=>id===picked[pos]);
        if(!item)return null;
        const [id,name,icon]=item;
        return <span key={pos} className="tr-piece" data-room-position={pos} data-shop-featured={heroSide&&i===heroPosition?true:undefined} data-room-item-scale={i>=4?"wall":i<2?"shelf":"floor"}
          onPointerDown={e=>{
            if(isPreview||!decorating||drag.current||failed)return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current={id,x:e.clientX,y:e.clientY,pointer:e.pointerId};
          }} onPointerMove={isPreview?undefined:movePiece} onPointerUp={isPreview?undefined:dropPiece} onPointerCancel={isPreview?undefined:dropPiece}
          style={{touchAction:decorating&&!isPreview?"none":"auto",userSelect:"none",cursor:decorating&&!isPreview?"grab":"default",zIndex:2,[i%2?"right":"left"]:i>=4?"7%":"3%",bottom:i<2?"54%":i<4?"9%":"68%"}} title={name}>
          {hasShopItemArt(id)?<ShopItemArt id={id}/>:icon}
        </span>;
      })}
      {selection?.onPosition&&itemPositions(itemPlacement(selection.id,SHOP_DETAILS[selection.id])).filter(pos=>pos!==selection.position).map(pos=>{
        const i=positions.indexOf(pos);
        return <button key={pos} type="button" className="ss-position-marker" aria-label={"Preview on "+pos.toLowerCase()} style={{[i%2?"right":"left"]:"8%",bottom:i<2?"47%":i<4?"5%":"65%"}} onClick={()=>selection.onPosition(pos)}>+</button>;
      })}
      {!isPreview&&<span className="tb-scene-tag">{decorating&&roomDraft?"Layout preview":chosen.roomStyle==="bare"?"Your room":"Your cozy room"}</span>}
      {isPreview?<span className="tr-pat"><DressedPlush saved={saved} hideAccessory={selection.rainyDay==="both"||(combination?hideFor([roomWearable(combination.wear),roomWearable(combination.wearExtra)]):hideAccessory)}><WardrobePlush preview={previewWear} rainyDayPreview={selection.rainyDay==="both"} combine still/></DressedPlush></span>:
      <button className="tr-pat" type="button" aria-label={stage?"Say hi to Plush":"Give your plush a hug"} onClick={()=>setEffect("hug")}><DressedPlush saved={saved} bedtime={tucked} hideAccessory={hideAccessory}><WardrobePlush key={effect} tucked={tucked} reaction={effect}/></DressedPlush></button>}
    </div>
  }
  function showWearPreview(id){
    const pair=id?wardrobePair(saved.wear,extra?.[0],id,roomWearable):null;
    return <DressedPlush saved={saved} hideAccessory={pair?hideFor([roomWearable(pair.wear),roomWearable(pair.wearExtra)]):hideAccessory}><WardrobePlush preview={id} combine still/></DressedPlush>;
  }
  const active=stats.dates.includes(today);
  const intro=birthday?"Happy birthday! Let’s have a little dance.":anniversary?"It’s our PlushLife anniversary!":stats.dates.length===0?"Welcome home. I’m glad you’re here.":tucked?"All tucked in. Sweet dreams.":saved.affirmation||voices[voice];
  const stage=tab==="Room";
  const world=["World","Dream","Workshop","Camp"].includes(tab);
  const rewards=["Rewards","Workshop"].includes(tab)||(tab==="Keepsakes"&&memoriesOrigin.current==="Rewards");
  const blankets=tab==="Collection" && collection.tab==="mascot"?ownedBlankets(saved):[];
  const panel=React.useRef(null);
  const failure=React.useRef(null);
  React.useEffect(()=>{
    if(failed){
      failure.current?.focus({preventScroll:true});
      failure.current?.scrollIntoView({block:"center"});
      return;
    }
    panel.current?.focus({preventScroll:true});
    panel.current?.scrollIntoView({block:"start"});
  },[tab,failed]);
  function ownedShelf(){
    return <section className="rh-group tb-owned-shelf" aria-label="Your outfits">
          <h2>Your outfits</h2>
          <div className="tb-owned-looks">{featuredLooks.map(([id,name])=><button key={id} type="button" aria-label={(saved.wear===id||extra?.[0]===id?"Open outfit: ":"Try on ")+name} disabled={failed} onClick={()=>showOwned(id)}>
            <span className="tb-owned-art" aria-hidden="true"><WardrobePlush preview={id} still/></span>
            <strong>{name}</strong>{(saved.wear===id||extra?.[0]===id)&&<small>Wearing</small>}
          </button>)}</div>
        </section>;
  }
  return <section className="threadroom toybox-plush" data-toybox={rewards?"treats":"room"} aria-label="My Plush and Rewards" tabIndex={-1} ref={panel}>
    <style>{`
    .threadroom{display:grid;gap:12px;min-width:0;font-size:15px;line-height:1.45}
    .threadroom .tr-row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
    .threadroom button,.threadroom select{border:1px solid var(--pl-theme-line,#dbbdca);border-radius:15px;background:var(--pl-theme-surface,#fff);color:inherit;padding:9px;font:inherit;font-weight:700;min-height:44px;max-width:100%}
    .threadroom button[aria-pressed=true],.threadroom button.tr-buy{background:#814260;color:white}
    .threadroom .tr-scene{height:226px;position:relative;overflow:hidden;border-radius:24px;background-size:cover;background-position:center;background-color:#fae8dd;isolation:isolate}
    .tr-scene:before{content:"";position:absolute;inset:72% 0 0;background:repeating-linear-gradient(93deg,#e8c1a5 0 48px,#dcae91 49px 50px);border-top:7px solid #fff2e0;z-index:-1}
    .tr-scene:after{content:"";position:absolute;inset:74% 16% 5%;border:5px double #efc2cb;background:#fff4e8;border-radius:50%;z-index:-1}
    .threadroom .tr-pat{position:absolute;left:24%;width:52%;height:72%;bottom:16%;transform:scale(.74);padding:0;background:transparent!important;border:0;display:grid;place-items:center}
    .threadroom .tr-pat .pl-theme-scene{display:block;position:relative;overflow:visible!important;background:transparent!important;box-shadow:none!important;width:100px!important;height:100px!important;max-width:100%}
    .threadroom .tr-piece{position:absolute;width:23%;text-align:center;font-size:36px;line-height:1.25;filter:drop-shadow(0 3px 2px #63352733)}
    .tr-shell,.tr-shell svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
    .tr-art-scene::before,.tr-art-scene::after{display:none}
    .threadroom .tr-art-scene .tr-pat{bottom:9%}
    .threadroom .tr-piece svg{display:block;width:100%;height:auto;max-height:74px}
    .threadroom .tr-piece[data-room-item-scale="shelf"]{width:17%}
    .threadroom .tr-piece[data-room-item-scale="wall"]{width:15%;filter:drop-shadow(0 2px 1px #63352726)}
    .threadroom .tr-shop-scene{height:175px;border-radius:0}
    .threadroom .tr-shop-scene .tr-pat{pointer-events:none}
    .tb-wardrobe-top{display:grid;grid-template-columns:clamp(88px,25vw,104px) minmax(0,1fr);gap:10px;align-items:center;overflow-wrap:anywhere}
    .tb-wardrobe-top .tb-dress-preview{min-height:104px}
    .tb-wardrobe-top .tb-dress-preview .pw-friend{width:98px;height:98px}
    .tb-wardrobe-top h2,.tb-wardrobe-top p{margin:0}
    #main-content .threadroom .rh-room-looks .tb-wardrobe-filter{grid-template-columns:auto minmax(0,1fr);align-items:center;gap:8px}
    .tb-wardrobe-filter select{min-height:44px}
    .tb-item-groups{display:flex;flex-wrap:wrap;gap:6px}.tb-item-groups button{padding:6px 10px;font-size:.88rem}.tb-dress-preview[data-wardrobe-view="preview"]{outline:2px dashed var(--pl-theme-accent,#66794d);outline-offset:-3px}
    .tb-item-story{display:grid;gap:2px;padding:7px 10px;border-inline-start:2px solid currentColor;border-radius:6px;font-size:.875rem;line-height:1.35;overflow-wrap:anywhere}
    .tb-owned-shelf{display:grid;gap:8px}
    .tb-owned-shelf h2,.tb-owned-shelf p{margin:0}
    .tb-owned-looks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,78px),1fr));gap:6px}
    #main-content .threadroom .tb-owned-looks button{display:grid;align-content:start;justify-items:center;gap:4px;min-width:0;padding:5px;font-size:.78rem;line-height:1.2;overflow-wrap:anywhere}
    .tb-owned-art{display:grid;place-items:center;width:100%;max-width:105px;height:56px;border-radius:8px;background:var(--tb-tint);pointer-events:none;overflow:hidden}
    .tb-owned-art .pw-friend{display:block;width:54px;height:54px;position:relative}
    .tb-owned-art .lp-character{display:block;width:54px;height:54px;max-width:100%;max-height:100%}
    .tr-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .tr-card{padding:12px;border-radius:18px;border:1px solid var(--pl-theme-line,#dab6c1);display:grid;gap:7px;align-content:start;overflow-wrap:anywhere}
    .threadroom progress{width:100%;accent-color:#a34f75}
    @keyframes tr-hop{50%{transform:translateY(-12px) rotate(-6deg)}}
    @media(prefers-reduced-motion:no-preference){.tr-hop{animation:tr-hop .45s ease-out}}
    `}</style>
    <nav className="rh-switch" aria-label="My Plush and Rewards">
      <button type="button" aria-pressed={!rewards} onClick={()=>setTab("Room")}>My Plush</button>
      <button type="button" aria-pressed={rewards} onClick={()=>setTab("Rewards")}>Rewards</button>
    </nav>
    {stage&&<>
      <PlushPlayroom greeting={effect==="hug"} starter={starter} balance={balance}
        scene={sceneArt(saved,sceneController.scene?{atmosphere:sceneController.scene,applied:true}:null)}
        actions={{dress:()=>showCollection("mascot"),decor:requestDecorate,light:()=>setTab("Room scenes"),
          shop:()=>openShop(starter?.[0]),memories:openMemories,plus:()=>setRoomPlans(true)}}>
        {featuredLooks.length>0&&ownedShelf()}
        <button className="tb-secondary" type="button" onClick={()=>setTab("Play")}>Spend time together</button>
      </PlushPlayroom>
      {roomPlans&&<React.Suspense fallback={<p role="status">Opening Plus details…</p>}>
        <RoomPlusPlans user={plusUser} supabaseClient={roomSceneClient} onClose={()=>setRoomPlans(false)}/>
      </React.Suspense>}
    </>}
    {(decorating||tab==="Play")&&<>
      <header className="tb-heading">
        <small>{decorating?"MY PLUSH · ROOM":"MY PLUSH · TOGETHER"}</small>
        <h1>{decorating?"Decorate my room":"A moment together"}</h1>
        <p>{decorating?"Choose an owned item and try it in your room. Only Save layout changes your room.":"Take a quiet minute or explore together."}</p>
      </header>
      {decorating&&<button className="rh-back" type="button" onClick={()=>setTab("Room")}>‹ My Plush</button>}
      <div className="tb-stage">
        <div className="tb-stage-main">
          {sceneArt(preview)}
          {tab==="Play"&&<button className="tr-buy tb-hug" type="button" onClick={()=>setEffect("hug")}>Give a hug</button>}
          {(tab==="Play"||effect)&&!decorating&&<p className="tb-room-note" aria-live="polite">{effect==="hug"?"Hug received ♡":effect==="dance"?((saved.friendNames?.[friend]||friends.find(f=>f[0]===friend)?.[1]||"Let’s")+" dance together!"):intro}</p>}
        </div>
        {decorating&&<section className="tb-doors tb-layout" aria-label="Manual room decoration">
          <div className="tb-item-groups" role="group" aria-label="Owned room item categories">
            {[["","All"],["window","Windows"],["floor","Floors"],["wall","Walls"],["furniture","Furniture & decor"]].map(([value,label])=>
              <button type="button" key={value} aria-pressed={decorGroup===value} onClick={()=>setDecorGroup(value)}>{label}</button>)}
          </div>
          <label>Owned decoration<select value={decorId} onChange={e=>pickItem(e.target.value)} disabled={!visibleDecor.length||failed}>
            {visibleDecor.length?visibleDecor.map(([id,name,icon])=><option key={id} value={id}>{icon} {name}</option>):<option value="">No owned items in this group</option>}
          </select></label>
          <ItemStory item={visibleDecor.find(([id])=>id===decorId)} saved={saved} milestone={extras.find(([id])=>id===decorId)?.[3]}/>
          {surface?<label>Preview in this layout<select value={preview.design?.[slot]?.[surface]===decorId?"use":""} disabled={failed} onChange={e=>chooseSurface(e.target.value==="use")}>
            <option value="">Not in use</option><option value="use">Preview this {surface==="wall"?"wallpaper":surface}</option>
          </select></label>:visibleDecor.length>0?<label>Preview placement<select value={positions.find(key=>layout[key]===decorId)||""} disabled={failed} onChange={e=>place(decorId,e.target.value)}>
            <option value="">Put away</option>{[...new Set([...itemPositions(itemPlacement(decorId,SHOP_DETAILS[decorId])),...positions.filter(key=>layout[key]===decorId)])].map(key=><option key={key}>{key}</option>)}
          </select></label>:<RewardLink title="Browse stitch shop" action={()=>openShop()}/>}
          {visibleDecor.length>0&&!surface&&<small>Picking an occupied spot puts the other item away. You can also drag an item to a shelf or floor.</small>}
          <button className="tr-buy" type="button" disabled={!roomDraft||failed} onClick={saveLayout}>Save layout</button>
          {roomDraft&&<button type="button" onClick={()=>{setRoomDraft(null);setNotice("Unsaved changes discarded.");}}>Discard changes</button>}
          <p role="status">{notice}</p>
          <details><summary>Choose another layout or change its look</summary>
            <div className="tr-row">Layout {["A","B","C"].map(v=><button type="button" key={v} disabled={failed} aria-pressed={slot===v} onClick={()=>edit({slot:v})}>{v}</button>)}</div>
            {saved.roomStyle!=="bare"&&<><label>Window<select disabled={failed} value={preview.scene||""} onChange={e=>edit({scene:e.target.value})}><option value="">Time of day or saved style</option>{scenes.map(v=><option value={v} key={v}>{v[0].toUpperCase()+v.slice(1)}</option>)}</select></label>
            {[["wall","Wallpaper",wallNames],["floor","Floor",["Maple","Walnut","Pine"]],["rug","Rug",["Cloud","Berry","Meadow"]]].map(([part,label,choices])=>
              <label key={part}>{label}<select disabled={failed} value={preview.design?.[slot]?.[part]||""} onChange={e=>edit({design:{...preview.design,[slot]:{...preview.design?.[slot],[part]:e.target.value}}})}><option value="">Automatic</option>{SHOP_DETAILS[preview.design?.[slot]?.[part]]?.surface===part&&<option value={preview.design[slot][part]}>Current owned {label.toLowerCase()}</option>}{choices.map(name=><option key={name}>{name}</option>)}</select></label>)}</>}
          </details>
        </section>}
      </div>
      {tab==="Play"&&<><button className="rh-back" type="button" onClick={()=>setTab("Room")}>‹ My Plush</button>
        <div className="rh-plush-actions" role="group" aria-label="Spend time together">
          <button type="button" onClick={()=>setEffect("dance")}>Dance</button><button type="button" aria-pressed={tucked} onClick={()=>setTucked(!tucked)}>{tucked?"Wake up":"Tuck in"}</button>
          <button type="button" aria-pressed={saved.lights??night} onClick={()=>update({lights:!(saved.lights??night)})}>Lights</button>
        </div>
      </>}
    </>}
    {failed&&<strong ref={failure} tabIndex={-1} role="alert">Changes cannot be saved. Your previous room was preserved. Check device storage and reopen the app.</strong>}
    {tab!==RAINY_DAY_PREVIEW.tab && tab!=="Room scenes" && !failed && (!Number.isSafeInteger(balance) || balance<0) && <strong role="alert">Waiting for your progress. Spending is paused until your balance is available.</strong>}
    {tab==="Workshop"?<button className="rh-back" type="button" onClick={()=>setTab("Rewards")}>‹ Rewards</button>:null}
    {tab==="Rewards" && <RewardHub {...{collection,goal,openMemories}} openShop={()=>openShop()}/>}
    {tab==="Collection" && <>
      <button className="rh-back" type="button" onClick={returnFromCollection}>‹ {collectionBack}</button>
      <header className="tb-heading"><small>MY PLUSH · OWNED</small><h1>{collection.tab==="mascot"?"Outfits":collection.tab==="badges"?"Badges":"Kindness jar"}</h1></header>
      {collection.tab==="mascot" && <section className="rh-group rh-room-looks" aria-label="Room outfits">
        <div className="tb-wardrobe-top"><span className="tb-dress-preview" data-wardrobe-view={wardrobeView?"preview":"saved"}><DressedPlush saved={saved} bedtime={!wardrobeView&&tucked&&!wardrobe} hideAccessory={wardrobeView?hideFor([roomWearable(wardrobeView.wear),roomWearable(wardrobeView.wearExtra)]):hideAccessory}><WardrobePlush outfitDraft={wardrobeView} tucked={!wardrobeView&&tucked&&!wardrobe} still={!!wardrobeView}/></DressedPlush></span>
        <div>
          <h2 tabIndex={-1} ref={wardrobeReturn}>Room outfits</h2>
          <p>{wardrobeView?"Preview only · nothing saved or spent":"Try on an item you own. No Stitches needed."}</p>
        </div></div>
        <label className="tb-wardrobe-filter">Show <select value={wardrobeGroup} onChange={e=>setWardrobeGroup(e.target.value)}>
          {WARDROBE_GROUPS.map(([value,label])=><option key={value} value={value}>{value?label:"All outfits"}</option>)}
        </select></label>
        <div className="tr-grid">
          {visibleLooks.map(([id,name])=>{
            const selected=wardrobeView?(wardrobeView.wear??"auto")===id||wardrobeView.wearExtra===id:(saved.wear??"auto")===id||extra?.[0]===id;
            return <button type="button" disabled={failed} key={id} aria-pressed={selected} onClick={()=>previewOutfit(id)}>{name}</button>;
          })}
        </div>
        <ItemStory item={inspectedLook} saved={saved} milestone={inspectedLook?.[0]==="mint"?MINT_ROOM_LEVEL:undefined}/>
        {visibleLooks.length===0&&<p>No owned outfits in this group yet.</p>}
        {wardrobeView&&<div className="tb-item-groups" aria-label="Outfit preview choices">
          <button className="tr-buy" type="button" disabled={failed} onClick={saveOutfit}>Save outfit</button>
          <button type="button" onClick={()=>{setWardrobeDraft(null);setNotice("Preview discarded. Your saved outfit is unchanged.");wardrobeReturn.current?.focus()}}>Cancel preview</button>
        </div>}
        {blankets.length>0&&<label>Bedtime blanket <select disabled={failed} value={blankets.includes(saved.blanket)?String(saved.blanket):""} onChange={e=>{
          const id=e.target.value===""?null:Number(e.target.value);
          if(id!==null&&!blankets.includes(id))return;
          if(commitReward(old=>({...old,blanket:id})))setNotice(id===null?"Blanket put away. It’s still yours.":"Your plush will use this blanket when tucked in.");
        }}>
          <option value="">No saved blanket in use</option>
          {blankets.map(id=><option key={id} value={id}>{quiltNames[id%6]} blanket{id>=6?" · #"+(id+1):""}</option>)}
        </select></label>}
        <div role="status">{notice}</div>
      </section>}
    </>}
    {tab==="Keepsakes" && <section className="rh-home" aria-label="Memories shelf">
      <button className="rh-back" type="button" onClick={()=>setTab(memoriesOrigin.current)}>‹ {memoriesOrigin.current==="Rewards"?"Rewards":"My Plush"}</button>
      <header className="tb-heading"><small>KEEPSAKES · MEMORIES</small><h1>Memories</h1><p>One shelf for the things you’ve earned and saved.</p></header>
      <section className="tb-collection" aria-label="More memories">
        <RewardLink title="All badges" hint="See earned badges and milestones" art="✦" action={()=>showCollection("badges")}/>
        <RewardLink title="Kindness jar" hint="Revisit your little wins" art="♡" action={()=>showCollection("wins")}/>
      </section>
      <React.Suspense fallback={<p role="status">Opening Memories…</p>}>
        <PlushMemoriesShelf user={plusUser} littleWinsTotal={collection.littleWinsTotal} earnedBadges={collection.earnedBadges}>
          <CozySpace mode="memories" rows={collection.memorySteps} viewDone={collection.memoryDone}/>
        </PlushMemoriesShelf>
        <CharmShelf/>
      </React.Suspense>
    </section>}
    {tab==="Journey" && <><button type="button" className="rh-back" onClick={()=>setTab("Keepsakes")}>‹ Memories</button><h1>My album</h1></>}
    {tab==="World" && <button type="button" className="rh-back" onClick={()=>setTab("Keepsakes")}>‹ Memories</button>}
    {["Calm","Dream","Camp"].includes(tab) && <button type="button" className="rh-back" onClick={()=>setTab("Room")}>‹ My Plush</button>}
    {world&&<React.Suspense fallback={<p role="status">Opening past adventures…</p>}><World key={tab} petName={petName}/></React.Suspense>}
    {tab==="Calm"&&<React.Suspense fallback={<p>Opening comfort tools…</p>}><Calm saved={saved} update={update} quiet={quiet} go={go} calm={calm}/></React.Suspense>}
    {tab==="Play"&&<>
      <small>{skyNotes[saved.sky]||seasonFor(today).message}</small>
      <div className="tr-grid">
        <button type="button" onClick={()=>setTab("Calm")}>Comfort me</button>
      </div>
      {previous&&!active&&<small>{Date.parse(today)-Date.parse(lastDay)>=3*86400000?"Welcome back. Choose any activity to get 10 extra stitches.":previous.journal?"You wrote a reflection last time. Want another quiet minute?":"Last time you showed up for yourself. We can start small again."}</small>}
      {saved.capsule?.date<=today&&<button type="button" onClick={()=>setTab("Journey")}>Read your letter in My album</button>}
      <div className="tr-grid">
        <button type="button" onClick={onCheck}>Check in</button>
        <button type="button" onClick={onJournal}>{hour>=18?"One good thing":"Write a note"}</button>
      </div>
      <details className="tr-card"><summary>{mission[2]} {mission[1]} · optional</summary>
        <div className="tr-panel">
          <label>Today’s idea <select value={missionIndex} onChange={e=>update({mission:{date:today,index:Number(e.target.value)}})}>{missions.map(([action,title],i)=><option key={title} value={i}>{title}</option>)}</select></label>
          <span>{mission[0]}. Just for today, separate from your task list.</span>
          <button type="button" disabled={!!saved.days[today]?.adventure} onClick={()=>{update(old=>({days:{...old.days,[today]:{...old.days[today],adventure:1}}}));setEffect("win")}}>{saved.days[today]?.adventure?"✓ Adventure done":"I did it · 5 stitches"}</button>
        </div>
      </details>
      <details className="tr-card"><summary>Weekly adventures</summary>
        {[[week.filter(d=>d.steps).length,3,"Take a step on three days"],[week.filter(d=>d.calm).length,2,"Take two days to pause"],[week.reduce((n,d)=>n+(d.steps||0),0),5,"Finish five steps"],[week.filter(d=>d.journal).length,1,"Reflect on your week"]].map(([count,total,title])=><div key={title}>{count>=total?"✓ ":""}{title}<progress aria-label={title} value={Math.min(count,total)} max={total}/></div>)}
        <small>{seasons[month]} · {stats.month} active days this month. Seven opens the full story in My album.</small>
      </details>
      <details className="tr-card"><summary>Personalize my plush</summary>
      {cozy?.status==="ready"&&<details>
        <summary style={{minHeight:44,cursor:"pointer"}}>Name your plush</summary>
        <label className="tr-row">Plush name<input style={{width:"100%",padding:10,boxSizing:"border-box",fontSize:16}} maxLength={40} value={draft??profile.pet_name??""} onChange={e=>setDraft(e.target.value)}/></label>
        <button type="button" disabled={draft===null||cozy.busy} onClick={async()=>{
          if(await cozy.save({...profile,pet_name:draft.trim()}))setDraft(null);
        }}>Save name</button>
        <div role="status">{cozy.message}</div>
      </details>}
      <label className="tr-row">Personality<select value={voice} onChange={e=>{setEffect('');update({voice:e.target.value})}}>{Object.keys(voices).map(v=><option key={v}>{v}</option>)}</select></label>
      <details><summary>Birthday and effects</summary>
        <div className="tr-panel">
          <small>Optional. Only the month and day stay here.</small>
          <label>Birthday (MM-DD)<input className="tr-ink" defaultValue={saved.birthday||""} maxLength={5} placeholder="MM-DD" onBlur={e=>{const v=e.target.value.trim();if(!v||validDate("2024-"+v)){update({birthday:v});setNotice(v?"Birthday saved":"Birthday removed")}else setNotice("Enter a month and day, like 03-21.")}}/></label>
          <label className="tr-choice"><input type="checkbox" checked={!!saved.sound} onChange={e=>{update({sound:e.target.checked});if(e.target.checked&&canChime())chime()}}/>Play a chime for little wins outside quiet hours</label>
          <label className="tr-choice"><input type="checkbox" checked={saved.haptics!==false} onChange={e=>update({haptics:e.target.checked})}/>Vibrate when checking off a task</label>
          <small role="status">{notice}</small>
        </div>
      </details>
      </details>
      {friends.length>0&&<details className="tr-card"><summary>My little friends</summary>
        {friends.map(([id,name,icon])=><div key={id}><label>{icon} {name}<input className="tr-ink" placeholder={name} maxLength="24" value={saved.friendNames?.[id]||""} onChange={e=>update({friendNames:{...saved.friendNames,[id]:e.target.value}})}/></label>
        <button type="button" onClick={()=>{setFriend(id);setEffect("dance");document.querySelector(".tr-scene")?.scrollIntoView({block:"center"})}}>Dance with {saved.friendNames?.[id]||name}</button></div>)}
      </details>}
      {active && window.Capacitor?.isNativePlatform?.() && <details>
        <summary style={{minHeight:44,cursor:"pointer"}}>Keep your next step on your Home screen</summary>
        <p>Task titles can be visible to anyone who sees the widget.</p>
        <button type="button" onClick={requestWidget}>Add Android widget</button>
        <p role="status">{pin}</p>
      </details>}
    </>}
    {tab==="Room scenes"&&<React.Suspense fallback={<p role="status">Opening room scenes…</p>}><PlusRoomScenes controller={sceneController}
      onBack={()=>setTab("Room")} renderScene={atmosphere=>sceneArt(saved,{atmosphere})}/></React.Suspense>}
    {tab===RAINY_DAY_PREVIEW.tab&&<React.Suspense fallback={<p role="status">Opening season preview…</p>}><RainyDayCollection roomCanRead={!failed}
      renderOutfit={()=> <WardrobePlush rainyDayPreview/>} renderRoom={rainyDay=>sceneArt(saved,{rainyDay})}
      onShop={()=>openShop()} onProgress={()=>go("progress")}/></React.Suspense>}
    {tab==="Shop" && <React.Suspense fallback={<p role="status">Opening Stitch Shop…</p>}><RewardShop {...{pieces,wearables,ownedLooks,goal,showOwned,shopStart}} backLabel={shopOrigin.current==="Rewards"?"Rewards":"My Plush"} onBack={()=>setTab(shopOrigin.current)} renderRoom={selection=>sceneArt(saved,selection)} renderPlush={showWearPreview} roomLayout={saved.layout[slot]||{}} onBuy={()=>{
      if(saved.sound && canChime())chime();
    }}/></React.Suspense>}
    {tab==="Journey"&&<>
      <div className="tr-card"><strong>{tokens[month]} {seasons[month]}</strong>{stats.month} active {stats.month===1?"day":"days"} this month · {stats.year} this year
      <progress value={stats.dates.length%3} max="3" aria-label="Friendship level progress"/>{3-stats.dates.length%3} more active days to level up. Breaks are fine.</div>
      <article className="tr-card"><strong>{seasons[month]} · A little story</strong>
        {stories[month]}
        {stats.month>=2&&<span>{petName} {chapters[month][0]}</span>}
        {stats.month>=4&&<span>{chapters[month][1]}</span>}
        {stats.month>=7?<span>{chapters[month][2]}</span>:<small>Next page on active day {stats.month<2?2:stats.month<4?4:7} this month.</small>}
      </article>
      <React.Suspense fallback={<p>Opening your scrapbook…</p>}><Book {...{saved,stats,update,today}}/></React.Suspense>
      <strong>My monthly postcards</strong>
      {[...new Set(stats.dates.map(d=>d.slice(0,7)))].reverse().map(key=>{
        const i=Number(key.slice(5))-1;
        return <div key={key} className="tr-card"><img style={{width:"100%",borderRadius:12}} alt="" src={"./assets/worlds/"+art[i]+".svg"}/><strong>{seasons[i]} · {key.slice(0,4)}</strong>Active days · {summarize(saved.days,key).count}</div>
      })}
    </>}
    {["Room","Keepsakes","Rewards"].includes(tab) && <small>Room items and Stitches are saved to your account.</small>}
  </section>;
}
