import {shopSeason} from "./stitch-shop-rules.mjs";

// Art only. Keep these IDs out of the wardrobe, decor, checkout and ownership
// lists until permanent entitlement and acquisition are actually implemented.
export const RAINY_DAY_PREVIEW=Object.freeze({
  tab:"Rainy Day",
  coat:"wardrobe-stitch-preview-cherry-raincoat",
  paper:"preview-rainy-day-paper",
  season:"spring",
  wallpaper:Object.freeze({design:"rainy-day",fill:"#e9e5ca",trim:"#52787a"}),
});
export const isRainyDayArt=id=>id===RAINY_DAY_PREVIEW.coat||id===RAINY_DAY_PREVIEW.paper;
export const rainyDayInSeason=date=>shopSeason(date)===RAINY_DAY_PREVIEW.season;
