#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const failures = [];

const login = read("login.html");
const manifest = read("android/app/src/main/AndroidManifest.xml");
const entitlements = read("assets/entitlements.js");
const fastStart = read("assets/fast-start.js");
const landingMobileAuth = read("assets/landing-mobile-auth.js");
const landing = read("src/components/landing.jsx");
const googleSetup = read("docs/google-sign-in-setup.md");

function expect(value, message) {
  if (!value) failures.push(message);
}

expect(login.includes('id="googleSignIn"'), "Login must expose a Google sign-in button");
expect(/provider\s*:\s*["']google["']/.test(login), "Login must call Supabase Google OAuth");
expect(/redirectTo\s*:\s*nativeApp\s*\?\s*nativeRedirect\s*:\s*webRedirect/.test(login), "Google OAuth must use platform-specific redirect targets");
expect(/skipBrowserRedirect\s*:\s*nativeApp/.test(login), "Native Google OAuth should obtain the authorization URL before leaving the app");
expect(login.includes('client.auth.setSession') || login.includes('exchangeCodeForSession'), "Native OAuth callback must finish a Supabase session");
expect(login.includes("signInWithOtp") && login.includes("signInWithPassword"), "Email code and password fallbacks must remain available");
const css = read("assets/login-redesign.css");
expect(login.includes(":root{color-scheme:light}") && login.includes("login-theme.js"), "Login starts light and restores the saved theme");
for (const source of [login, landing]) {
  expect(source.includes("pl-welcome-auth") && source.includes("login-redesign.css"), "Both entry points use the same mobile sign-in design");
  expect(source.includes("Sign in") && source.includes("Create account") && source.includes("aria-pressed"), "Both account choices are visible and accessible");
  expect(source.includes("one-time-code") && source.includes("current-password") && source.includes('type="email"'), "Keep email, password and autofill fallbacks");
  expect(source.includes("Guardian") && source.includes('role="status"'), "Invite help and account feedback must be accessible");
}
expect(!login.includes("tier-grid") && !login.includes("plans-preview"), "Standalone login stays focused on authentication");
expect(login.includes('id="codeStage" hidden') && login.includes('id="passwordSection" hidden'), "Email code and password start hidden");
expect(login.includes('displayStep("code")') && login.includes('id="changeEmail"'), "Code step has a way back");
expect(css.includes('max-width:760px') && css.includes("min-height:44px") && css.includes("safe-area-inset-top"), "Compact phone layout respects touch sizes and safe areas");
expect(entitlements.includes('./assets/landing-mobile-auth.js'), "Main app loads the native welcome code");
expect(landing.includes('./login.html?provider=google'), "Embedded Google sign-in keeps its standalone redirect handler");
expect(landingMobileAuth.includes('window.Capacitor?.isNativePlatform?.()') && landingMobileAuth.includes('plushlife-native-landing'), "Signed-out native apps must show a concise welcome");
expect(landing.includes('landing-detail-section') && landingMobileAuth.includes('.landing-detail-section'), "Native welcome must hide long-form landing details");
expect(!landingMobileAuth.includes("MutationObserver") && !landingMobileAuth.includes("window.location.href"), "Native login does not inject duplicate controls or abandon a draft");

expect(manifest.includes('android:scheme="plushlife"'), "Android manifest must register the PlushLife auth callback scheme");
expect(manifest.includes('android:host="login-callback"'), "Android manifest must register the login-callback host");
expect(manifest.includes('android.intent.category.BROWSABLE'), "Android auth callback must be browsable");

expect(!entitlements.includes('./assets/dark-mode.js'), "Main app runtime must not load a separate dark-mode runtime");
expect(fastStart.includes('dataset.plushlifeColorMode = startupMode'), "Startup must restore the saved appearance before React mounts");
expect(fastStart.includes('startupMode = savedAppearance === "light" || savedAppearance === "dark" ? savedAppearance : "dark"'), "Startup must fall back to dark when no appearance is stored");

expect(googleSetup.includes('plushlife://login-callback'), "Google setup docs must name the Android redirect URI");
expect(googleSetup.includes('https://sablewolphen.github.io/plushlist/**'), "Google setup docs must name the web redirect allow-list entry");
expect(googleSetup.includes('https://plushlife.plushlife-app.workers.dev/**'), "Google setup docs must name the primary web redirect allow-list entry");
expect(/Do not commit the Google client secret/i.test(googleSetup), "Google setup docs must prohibit committing OAuth secrets");

if (failures.length) {
  console.error("Auth/theme readiness checks failed:\n- " + failures.join("\n- "));
  process.exit(1);
}

console.log("Auth/theme readiness checks passed: Google entry point, compact mobile login and landing auth, Android callback, fallbacks, and saved appearance are wired.");
