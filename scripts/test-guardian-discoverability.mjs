import { COZY_DESTINATIONS } from "../src/navigation.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildSync } from "esbuild";

const app = fs.readFileSync("src/app-source.jsx", "utf8");
const guardian = fs.readFileSync("src/components/guardian-panel.jsx", "utf8") + fs.readFileSync("src/components/guardian-space-header.jsx", "utf8");
const progress = fs.readFileSync("src/components/progress-panel-core.jsx", "utf8");
const docs = fs.readFileSync("docs/plushlife-ui-source-of-truth.md", "utf8");
const nav = app.split('<nav className="pl-app-bottom-nav" aria-label="Main navigation">')[1]?.split("</nav>")[0];
assert(nav, "Guardian and other destinations must use the actual mobile bottom navigation");

assert.deepEqual(COZY_DESTINATIONS.map(item=>item.label), ["Today","Plan","Care","Progress","Guardian"], "Five stable destinations across roles");
assert(fs.readFileSync("src/components/care-panel.jsx","utf8").includes("props.onOpenSupport?.()"), "Care offers a clear way into Guardian");
assert(fs.readFileSync("src/components/organized-settings.jsx","utf8").includes('id === "guardian" ? onOpenGuardian'), "Settings offers a direct Guardian route");
assert(!nav.includes("pl-app-nav-quick-add"), "Task creation is contextual, not a competing navigation destination");
assert(nav.includes('MAIN_DESTINATIONS.map'), "Bottom navigation uses the shared destination list");
assert(nav.includes('visibleDestination === id') && app.includes('const visibleDestination = mainDestination(dashboard)'), "Calendar selects Plan; Guardian has a selected tab");
assert(nav.includes('selectMainDestination(id)') && app.includes('setCollectionOpen(false)') && app.includes('goToDashboard(id)'), "Switching from a collection closes it and opens the destination");
assert(fs.existsSync("assets/figma/icon-guardian.svg"), "Real Guardian tab icon must be included in the build");
assert(fs.readFileSync("assets/figma/icon-guardian.svg", "utf8").includes("<svg"), "Guardian icon must have valid SVG content");

assert(guardian.includes('aria-label="Optional human Guardian"'), "Guardian needs a clear, unified support card");
assert(!guardian.includes("useGuardianState(user?.id)"), "Human Guardian does not load bot preferences");
assert(guardian.includes("You don\'t need a Guardian to use PlushLife"), "Daily support is provided without a human Guardian");
assert(guardian.indexOf('aria-label="Optional human Guardian"') < guardian.indexOf('aria-label="Guardian sections"'), "Optional human Guardian card remains prominent above advanced sections");
assert(guardian.includes('mode === "person"') && guardian.includes('setGuardianArea("support")'), "Human Guardian invitation and permissions are accessible");
assert(guardian.includes('guardianMode(ownedSupportLinks'), "Automatic mode must defer to an accepted human Guardian");
assert(guardian.includes("<CozySharing links={ownedSupportLinks} />") && guardian.includes('guardianArea === "together"'), "Human Guardian and Together features stay intact");
assert(guardian.includes('guardianArea === "support"'), "Existing sharing and invitations remain accessible");

assert(progress.includes("My Plush & Rewards"), "Plush cannot vanish when its tab becomes Guardian");
assert(progress.includes('onClick={() => onOpenPlush?.()}'), "Plush rewards need a working direct button");
assert(app.includes('onOpenPlush={() => setCollectionOpen(true)}'), "The Plush button must open the original collection");
assert(app.includes("<RewardsPanel inline={collectionOpen}"), "Original earned plush rewards and outfits must stay intact");
assert(docs.includes("Today · Plan · Care · Progress · Guardian"), "UI source of truth must match shipped navigation");

buildSync({
  entryPoints: ["src/components/guardian-panel.jsx","src/components/progress-panel-core.jsx"],
  bundle: true, format: "esm", platform: "browser", target: "es2022",
  loader: {".jsx":"jsx"}, write: false, outdir: "out",
});
console.log("Guardian findability passed: unified Guardian navigation, exclusive person/automatic type and visible rewards.");
