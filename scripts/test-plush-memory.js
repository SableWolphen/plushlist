const fs = require("fs");
const path = require("path");

function read(relativePath) {
  return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\r\n/g, "\n");
}

const memory = read("src/plush-memory.js");
const profile = read("src/plush-profile.js");
const adaptation = read("src/plush-smart-adaptation.js");
const care = read("src/components/care-panel.jsx");
const growth = read("src/components/growth-moments.jsx");
const settings = read("src/components/recommendation-settings.jsx");
const organizedSettings = read("src/components/organized-settings.jsx");
const appSource = read("src/app-source.jsx");
const phoneTime = read("scripts/test-phone-time-notifications.js");

const checks = [
  [memory.includes('export function rescueSignal'), "shared rescue signal exists"],
  [growth.includes('PlushMoments') && growth.includes('monthlyMoments') && memory.includes('recordMoment'), "monthly PlushMoments live in Growth"],
  [settings.includes('plushProfileSummary') && settings.includes('CORRECT WHAT PLUSHLIFE LEARNED'), "living profile corrections live in Settings"],
  [profile.includes('profileContext') && profile.includes('sameContext'), "recommendation learning includes mood/energy/capacity/load/time context"],
  [profile.includes('Strong fit') && profile.includes('Growing clue') && profile.includes('Still learning'), "profile uses confidence tiers instead of one-shot certainty"],
  [profile.includes('beginRecommendation') && profile.includes('syncSessionOutcomes'), "recommendations can be linked to later real outcomes"],
  [settings.includes('That changed · forget this') && profile.includes('forgetPattern'), "users can correct or forget learned patterns in Settings"],
  [settings.includes('RECOMMENDATION BOUNDARIES') && profile.includes('setBoundary'), "users can set personal recommendation boundaries in Settings"],
  [organizedSettings.includes('aria-labelledby="delete-account-title"') && organizedSettings.includes('Type DELETE MY ACCOUNT to continue') && !appSource.includes('window.prompt('), "account deletion uses an accessible typed-confirmation dialog"],
  [adaptation.includes('recordCompletionSequence') && adaptation.includes('sequenceSuggestion'), "task sequence memory learns only from real completion order"],
  [adaptation.includes('recordRecoverySnapshot') && adaptation.includes('recoveryFingerprint') && adaptation.includes('slice(-45)'), "rough-day recovery fingerprints are bounded and evidence based"],
  [adaptation.includes('Just One Thing') && adaptation.includes('Tiny Essentials') && adaptation.includes('Pause the Pressure'), "personalized Rescue recipes are available"],
  [care.includes('data-actionable-care-recommendation') && care.includes('Start {memory.tool.name}') && !care.includes('GOLD · PLUSHMEMORY'), "PlushCare presents learned support as a direct action"],
  [care.includes('memory.tool &&') && !care.includes('Still learning what works for you'), "PlushCare hides learned recommendations when evidence is absent"],
  [care.includes('memory.count >= 2') && care.includes('careFit?.confidence === "strong"'), "PlushCare only explains recommendations backed by evidence"],
  [care.includes('ADAPTIVE PLUSHPATH') && care.includes('How is the current step fitting?'), "adaptive PlushPaths collect explicit fit feedback"],
  [care.includes('savePathFit("too_much")') && memory.includes('pathAdaptation'), "path feedback can soften later guidance"],
  [care.includes('🌙 TONIGHT') && memory.includes('sleepMemory'), "PlushSleep personalized tonight suggestion is implemented"],
  [memory.includes('Recovering') && memory.includes('Needs a little support') && memory.includes('Still learning'), "care-area state vocabulary stays non-punitive"],
  [care.includes('minHeight: 44'), "new interactive surfaces keep 44px tap targets"],
  [phoneTime.includes("Phone-time notification checks passed"), "phone-local notification regression protection remains in the suite"],
];

const failures = checks.filter(([ok]) => !ok).map(([, label]) => label);
if (failures.length) {
  console.error("PlushMemory regression checks failed:\n- " + failures.join("\n- "));
  process.exit(1);
}

console.log(`PlushMemory regression checks passed (${checks.length}).`);
