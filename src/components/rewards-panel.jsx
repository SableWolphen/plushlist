import { RoomPanel, RoomContext } from "./room-context.jsx";
import { nextCompanionReward } from "../companion-experience.js";
import { CozyScene, ThemeScene, useThemeCopy } from "./theme-world.jsx";
import { ToolPanel } from "./shared.jsx";

function plural(count, one, many = `${one}s`) {
  return Number(count) === 1 ? one : many;
}

export function RewardsPanel({ guardianGifts, saveMessage, open, onClose, inline = false, selectedOutfit, activityDaysTotal, careDaysTotal, preferences, mascotGrowth, unlockedOutfits, earnedBadgeIdSet, BADGE_DEFS, unlockedIdSet, mascotRequirementProgress, saveMascotCollection, mascotCollection, savedBestStreak, collectionTab, setCollectionTab, winsJarEntries, littleWinsTotal, memorySteps, memoryDone, theme }) {
  const [showAllOutfits, setShowAllOutfits] = React.useState(false);
  const [showAllBadges, setShowAllBadges] = React.useState(false);
  const [shownWins, setShownWins] = React.useState(4);
  const copy = useThemeCopy();
  const room = React.useContext(RoomContext);
  const calm = room?.tab === "Calm";
  if (!open) return null;
  const { MASCOT_OUTFITS } = window.PlushLifeContent;
  const available = MASCOT_OUTFITS.filter(item => unlockedIdSet.has(item.id));
  const locked = MASCOT_OUTFITS.filter(item => !unlockedIdSet.has(item.id));
  const earned = BADGE_DEFS.filter(item => earnedBadgeIdSet.has(item.id));
  const nextReward = nextCompanionReward(MASCOT_OUTFITS, unlockedIdSet, mascotRequirementProgress);
  const next = nextReward?.outfit;
  const wear = (outfit) => {
    if (!unlockedIdSet.has(outfit.id)) return;
    saveMascotCollection({ ...mascotCollection, bestStreak: savedBestStreak, unlockedIds: [...unlockedIdSet], selectedId: outfit.id });
  };
  const outfitCard = (outfit, unlocked) => {
    const selected = selectedOutfit.id === outfit.id;
    const progress = Math.max(0, Math.min(outfit.unlock.count, mascotRequirementProgress(outfit)));
    return <button key={outfit.id} type="button" className="pl-collection-item" disabled={!unlocked} aria-pressed={unlocked ? selected : undefined} onClick={() => wear(outfit)}>
      <span className="pl-outfit-preview"><ThemeScene outfit={outfit} focus decorative/></span>
      <strong>{outfit.name}</strong>
      <span>{unlocked ? selected ? "✓ Wearing now" : "Wear this look" : `${progress} / ${outfit.unlock.count}`}</span>
      {!unlocked && <small>{outfit.hint}</small>}
    </button>;
  };
  return <ToolPanel title="🧸 Plush & Keepsakes" displayTitle="Plush" inline={inline} hideClose={inline} hideHeader={inline} onClose={onClose}>
    <div className="pl-closet-shell">
      {(!room || calm)&&<header className="pl2-rewards-intro pl-workspace-heading"><h1>{calm?"A moment together":"My Plush"}</h1><p>{calm?"What would help right now?":"Little things worth keeping. Everything you earn stays yours."}</p></header>}
      <RoomPanel collection={{
        tab:collectionTab, badges:earned.length, earnedBadges:earned.slice(-3), wins:winsJarEntries.length, littleWinsTotal, memorySteps, memoryDone, guardianGifts,
        show:id=>{setCollectionTab(id);room.setTab("Collection");}
      }}/>
      {(!room?.tab||room.tab==="Collection")&&<>
      {!room?.tab&&<CozyScene title={selectedOutfit.name} subtitle={copy["Your story is bigger than a streak."] || "Every little win belongs to you, even when you need time to rest."} outfit={selectedOutfit} focus />}
      <section className="pl-design-card pl-closet-summary">
        {saveMessage && <p role="status">{saveMessage}</p>}
        <p>{collectionTab==="mascot"?"Wear your earned looks anywhere in the app. They don't cost stitches.":"Your earned keepsakes stay yours, even if you take time away."}</p>
        {!room?.tab&&<div role="tablist" aria-label="Your collection" className="pl-collection-tabs pl-workspace-tabs">
          {[["mascot", "Outfits"], ["badges", "Badges"], ["wins", "Memories"]].map(([id, label]) => <button type="button" key={id} role="tab" aria-selected={collectionTab === id} onClick={() => setCollectionTab(id)}>{label}</button>)}
        </div>}
      </section>
      <div role={room?.tab?"region":"tabpanel"} aria-label={collectionTab === "mascot" ? "App outfits" : collectionTab === "badges" ? "Badge collection" : "Kindness jar"}>
        {collectionTab === "mascot" && <>
          <section className="pl-design-card">
            <h2>App looks{available.length>0?" · "+available.length:""}</h2>
            <div className="pl-collection-grid">{(showAllOutfits ? available : [selectedOutfit, ...available.filter(item => item.id !== selectedOutfit.id)].slice(0, 4)).map(item => outfitCard(item, true))}</div>
            {available.length > 4 && <button type="button" className="pl-collection-more" aria-expanded={showAllOutfits} onClick={() => setShowAllOutfits(value => !value)}>{showAllOutfits ? "Show fewer outfits" : `See all ${available.length} outfits`}</button>}
          </section>
          {next && <section className="pl-design-card pl-next-unlock"><h2>Next unlock</h2><p>{next.badge} {next.name} · {nextReward.count} / {nextReward.total}</p><p>{nextReward.copy}. {next.hint}</p><progress value={nextReward.count} max={nextReward.total} aria-label={`Progress toward ${next.name}`} /></section>}
          {locked.length > 0 && <details className="pl-design-card pl-collection-details"><summary>Still to unlock · {locked.length}</summary><p>Your progress is shown on each reward. Everything you earn stays yours.</p><div className="pl-collection-grid">{locked.map(item => outfitCard(item, false))}</div></details>}
        </>}
        {collectionTab === "badges" && <>
          <section className="pl-design-card"><h2>Celebrations · {earned.length}</h2><div className="pl-collection-grid">{(showAllBadges ? earned : earned.slice(0, 4)).map(item => <article className="pl-collection-item" key={item.id}><span className="pl-collection-icon" aria-hidden="true">{item.badge}</span><strong>{item.name}</strong><span>Earned · +15 stitches</span><small>{item.hint}</small></article>)}</div>{!earned.length && <p>Your first badge is waiting for a little care.</p>}{earned.length > 4 && <button type="button" className="pl-collection-more" aria-expanded={showAllBadges} onClick={() => setShowAllBadges(value => !value)}>{showAllBadges ? "Show fewer badges" : `See all ${earned.length} badges`}</button>}</section>
          <details className="pl-design-card pl-collection-details"><summary>Badges to discover · {BADGE_DEFS.length - earned.length}</summary><div className="pl-collection-grid">{BADGE_DEFS.filter(item => !earnedBadgeIdSet.has(item.id)).map(item => <article key={item.id} className="pl-collection-item"><span className="pl-collection-icon" aria-hidden="true">{item.badge}</span><strong>{item.name}</strong><small>{item.hint}</small></article>)}</div></details>
        </>}
        {collectionTab === "wins" && <section className="pl-design-card"><h2>{theme?.startsWith("baby") ? "Nursery keepsakes" : theme === "dino" ? "Adventure keepsakes" : "Your little wins"}</h2><p>Little moments, kept with love.</p>{!winsJarEntries.length && <p>Your first little win will find a home here.</p>}<div className="pl-wins-list">{winsJarEntries.slice(0, shownWins).map(entry => <article key={entry.date}><span aria-hidden="true">{entry.emoji}</span><div><strong>{entry.title}</strong><time dateTime={entry.date}>{new Date(`${entry.date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time><p>{entry.text}</p></div></article>)}</div>{shownWins < winsJarEntries.length && <button type="button" className="pl-collection-more" onClick={() => setShownWins(value => value + 10)}>More little memories</button>}</section>}
      </div>
      <details className="pl-design-card pl-collection-details"><summary>Celebration settings</summary><p>Earned rewards stay yours, even when you take time away.</p><label className="pl-collection-setting"><input type="checkbox" checked={mascotCollection.celebrationSound} onChange={event => saveMascotCollection({ ...mascotCollection, bestStreak: savedBestStreak, unlockedIds: [...unlockedIdSet], celebrationSound: event.target.checked })} />Play a soft chime at 100% (silent during quiet hours)</label><p>Reduce animation in Settings keeps celebrations still and calm.</p></details>
      </>}
    </div>
  </ToolPanel>;
}
