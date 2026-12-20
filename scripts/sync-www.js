#!/usr/bin/env node
const { measureStartup } = require("./startup-budget.cjs");
// Builds www/ — the Capacitor Android app and Cloudflare static deployment —
// from the same static source files kept at the repository root.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const esbuild = require("esbuild");

const ROOT = path.join(__dirname, "..");
const WWW = path.join(ROOT, "www");
const VENDOR = path.join(WWW, "vendor");
const APP_SOURCE_ENTRY = path.join(ROOT, "src", "app-source.jsx");
// Android 10's stock WebView is Chrome 74. All executable bytes must be
// parseable there, including the unbundled helpers and account SDK.
const WEBVIEW_TARGET = ["chrome74"];
function lowerClassicScript(source, sourcefile) {
  return esbuild.transformSync(source, {
    target: WEBVIEW_TARGET,
    sourcefile,
    loader: "js",
    charset: "utf8",
  }).code;
}

const SITE_FILES = [
  "index.html",
  "404.html",
  "robots.txt",
  "login.html",
  "oauth.html",
  "legal.html",
  "support.html",
  "account-deletion.html",
  "business.html",
  "plans-preview.html",
  "service-worker.js",
  "manifest.webmanifest",
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-192.png",
  "icon-maskable-512.png",
  "social-preview.png",
  "social-preview.svg",
];

const SITE_DIRECTORIES = ["assets"];

const VENDOR_FILES = [
  { src: "node_modules/react/umd/react.production.min.js", dest: "react.production.min.js" },
  { src: "node_modules/react-dom/umd/react-dom.production.min.js", dest: "react-dom.production.min.js" },
  { src: "node_modules/@supabase/supabase-js/dist/umd/supabase.js", dest: "supabase.min.js" },
];

const CDN_REPLACEMENTS = [
  ["https://unpkg.com/react@18/umd/react.production.min.js", "./vendor/react.production.min.js"],
  ["https://unpkg.com/react-dom@18/umd/react-dom.production.min.js", "./vendor/react-dom.production.min.js"],
  [/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^/]+\/dist\/umd\/supabase\.min\.js/, "./vendor/supabase.min.js"],
];

const GENERATED_INDEX_PRELOADS = [
  '<link rel="preload" href="./vendor/react.production.min.js" as="script">',
  '<link rel="preload" href="./vendor/react-dom.production.min.js" as="script">',
  // crossorigin + integrity must match the <script> tag exactly, or the
  // browser throws the preload away and downloads the library a second time.
  '<link rel="preload" href="./vendor/supabase.min.js" as="script" crossorigin="anonymous" integrity="__SUPABASE_INTEGRITY__">',
  '<link rel="preload" href="./assets/fast-start.js" as="script">',
  '<link rel="preload" href="./assets/plush-content.js" as="script">',
  '<link rel="preload" href="./assets/plush-helpers.js" as="script">',
  '<link rel="preload" href="./assets/plush-schedule.js" as="script">',
  '<link rel="preload" href="./assets/plush-runtime.js" as="script">',
  '<link rel="modulepreload" href="./assets/app.bundle.js">',
];

const GENERATED_INDEX_SCRIPTS = [
  '<script src="./assets/plush-runtime.js"></script>',
  '<script src="./assets/cloudflare-primary.js"></script>',
  '<script src="./assets/plush-guide.js"></script>',
  '<script src="./assets/plush-tools-fix.js"></script>',
];

const BOOT_SHELL_STYLE = `<style id="plush-boot-style">
#plush-boot-shell{min-height:100vh;padding:max(16px,env(safe-area-inset-top)) 16px 24px;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#FFF6FB;color:#5B4B6B;box-sizing:border-box}
#plush-boot-shell .boot-head{display:flex;align-items:center;gap:10px;max-width:760px;margin:0 auto 18px;font-weight:900;font-size:20px}
#plush-boot-shell .boot-bear{font-size:27px}
#plush-boot-shell .boot-card{max-width:760px;margin:0 auto;padding:16px;border:1px solid #E7D9EC;border-radius:18px;background:rgba(255,255,255,.82);box-shadow:0 7px 22px rgba(118,85,138,.07)}
#plush-boot-shell .boot-kicker{font-size:10px;letter-spacing:.14em;font-weight:900;color:#A65DC1}
#plush-boot-shell .boot-line{height:13px;margin-top:11px;border-radius:999px;background:linear-gradient(90deg,#EADCF2,#F8EFFB,#EADCF2);animation:plushBootPulse 1.1s ease-in-out infinite}
#plush-boot-shell .boot-line.main{width:56%;height:18px}.boot-line.mid{width:86%}.boot-line.short{width:67%}
#plush-boot-shell .boot-status{margin-top:14px;font-size:11px;font-weight:800;color:#8C6B9E}
@keyframes plushBootPulse{0%,100%{opacity:.5}50%{opacity:1}}
@media(prefers-reduced-motion:reduce){#plush-boot-shell .boot-line{animation:none}}
</style>`;

const BOOT_SHELL_HTML = `<div id="plush-boot-shell" role="status" aria-live="polite">
  <div class="boot-head"><span class="boot-bear" aria-hidden="true">🧸</span><span>PlushLife</span></div>
  <div class="boot-card">
    <div class="boot-kicker">TODAY</div>
    <div class="boot-line main"></div>
    <div class="boot-line mid"></div>
    <div class="boot-line short"></div>
    <div class="boot-status">Opening your day…</div>
  </div>
</div>`;

// If the app module fails before React mounts, its skeleton must not stay frozen.
// We show a user-initiated retry without clearing accounts, tasks, or offline data.
const BOOT_RECOVERY_SCRIPT = `<script id="plush-boot-recovery">
(function () {
  var failed = false;
  var hasShell = function () { return !!document.getElementById("plush-boot-shell"); };
  function showRecovery() {
    if (!hasShell() || document.getElementById("plush-boot-retry")) return;
    var shell = document.getElementById("plush-boot-shell");
    if (!shell) return;
    var status = shell.querySelector(".boot-status");
    if (status) status.textContent = "PlushLife is taking longer than expected.";
    var card = shell.querySelector(".boot-card") || shell;
    var note = document.createElement("p");
    note.textContent = navigator.onLine ? "Your data is safe. Try opening the app again." : "You seem offline. Reconnect or try again when ready.";
    note.style.cssText = "font:600 13px/1.5 system-ui;color:#755e83;margin:12px 0 8px";
    var retry = document.createElement("button");
    retry.type = "button";
    retry.id = "plush-boot-retry";
    retry.textContent = "Retry PlushLife";
    retry.style.cssText = "min-height:46px;padding:10px 18px;border:0;border-radius:13px;background:#9d6cc0;color:white;font:800 14px system-ui;cursor:pointer";
    retry.addEventListener("click", function () { window.location.reload(); });
    card.appendChild(note);card.appendChild(retry);
  }
  window.addEventListener("error", function (event) {
    if (event && (event.filename || event.target && event.target.tagName === "SCRIPT")) { failed = true; setTimeout(showRecovery, 500); }
  }, true);
  window.addEventListener("unhandledrejection", function () { failed = true; setTimeout(showRecovery, 500); });
  setTimeout(function () { if (hasShell()) showRecovery(); }, 15000);
})();
</script>`;

// These panels are rendered in the root tree even while closed. Keeping their
// tiny wrappers in the startup bundle, while loading their real implementations
// only when open becomes true, prevents rarely-used screens from bloating the
// first authenticated render.
const LAZY_PANEL_MODULES = new Map([
  ["./components/schedule-editor-panel.jsx", ["ScheduleEditorPanel"]],
  ["./components/rewards-panel.jsx", ["RewardsPanel"]],
  ["./components/admin-panel.jsx", ["AdminPanel"]],
  ["./components/settings-panel.jsx", ["SettingsPanel"]],
  // Tasks is opened from Home's View all and the primary Add action. Keep it
  // in the entry bundle so a missing lazy asset cannot crash core navigation.
  ["./components/guardian-panel.jsx", ["GuardianPanel"]],
  ["./components/care-panel.jsx", ["CarePanel"]],
  ["./components/progress-panel.jsx", ["ProgressPanel"]],
  ["./components/week-panel.jsx", ["WeekPanel"]],
]);

const IDLE_PREFETCH_PRIORITY = [
  "week-panel.jsx",
  "progress-panel.jsx",
  "settings-panel.jsx",
];

function rimraf(target) {
  if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
}

function copyDirectory(source, destination) {
  if (!fs.existsSync(source)) return false;
  fs.cpSync(source, destination, { recursive: true });
  return true;
}

function lazyPanelPlugin() {
  return {
    name: "plushlife-lazy-panels",
    setup(build) {
      build.onResolve({ filter: /^\.\/components\/.*-panel\.jsx$/ }, (args) => {
        if (path.resolve(args.importer || "") !== APP_SOURCE_ENTRY) return null;
        if (!LAZY_PANEL_MODULES.has(args.path)) return null;
        return { path: args.path, namespace: "plushlife-lazy-panel" };
      });

      build.onLoad({ filter: /.*/, namespace: "plushlife-lazy-panel" }, (args) => {
        const exportNames = LAZY_PANEL_MODULES.get(args.path);
        const realModule = args.path.replace("./components/", "");
        const source = exportNames.map((exportName) => `
function ${exportName}LoadError() {
  return React.createElement("section", { className: "plush-lazy-skeleton", role: "status" },
    React.createElement("strong", null, "This view didn’t open."),
    React.createElement("p", null, "Check your connection. If PlushLife was just updated, finish any open edits before reloading."));
}
const Lazy${exportName} = React.lazy(() => import("plush-real:${realModule}").then(
  (module) => ({ default: module.${exportName} }),
  () => ({ default: ${exportName}LoadError })
));
function ${exportName}Fallback() {
  return React.createElement(
    "div",
    { className: "plush-lazy-skeleton", role: "status", "aria-live": "polite", "data-panel": "${exportName}" },
    React.createElement("div", { className: "plush-lazy-skeleton__title" }),
    React.createElement("div", { className: "plush-lazy-skeleton__line" }),
    React.createElement("div", { className: "plush-lazy-skeleton__line plush-lazy-skeleton__line--short" }),
    React.createElement("span", { className: "plush-lazy-skeleton__label" }, "Opening ${exportName.replace(/Panel$/, "")}…")
  );
}
export function ${exportName}(props) {
  if (!props || !props.open) return null;
  return React.createElement(
    React.Suspense,
    { fallback: React.createElement(${exportName}Fallback) },
    React.createElement(Lazy${exportName}, props)
  );
}
`).join("\n");
        return { contents: source, loader: "js" };
      });

      build.onResolve({ filter: /^plush-real:/ }, (args) => ({
        path: path.join(ROOT, "src", "components", args.path.slice("plush-real:".length)),
      }));
    },
  };
}

function outputAbsolutePath(outputPath) {
  return path.isAbsolute(outputPath) ? outputPath : path.resolve(ROOT, outputPath);
}

function writeIdlePrefetchManifest(metafile) {
  const outputs = Object.entries(metafile.outputs || {});
  const files = [];

  for (const wanted of IDLE_PREFETCH_PRIORITY) {
    const match = outputs.find(([, meta]) => {
      const entryPoint = String(meta.entryPoint || "").replace(/\\/g, "/");
      return entryPoint.endsWith("/" + wanted) || entryPoint.endsWith(wanted);
    });
    if (!match) continue;
    const relative = path.relative(path.join(WWW, "assets"), outputAbsolutePath(match[0])).replace(/\\/g, "/");
    if (!relative.startsWith("..")) files.push("./assets/" + relative);
  }

  fs.writeFileSync(
    path.join(WWW, "assets", "prefetch-manifest.json"),
    JSON.stringify(files, null, 2) + "\n"
  );
  return files;
}

async function compileAppSource() {
  // The app entry remains the critical Today/startup path. Heavy dashboard and
  // management panels are turned into dynamic imports by the plugin above, so
  // esbuild can emit independent chunks that are fetched only when needed.
  const result = await esbuild.build({
    entryPoints: [APP_SOURCE_ENTRY],
    bundle: true,
    write: true,
    outdir: path.join(WWW, "assets"),
    entryNames: "app.bundle",
    chunkNames: "chunks/[name]-[hash]",
    target: WEBVIEW_TARGET,
    format: "esm",
    splitting: true,
    plugins: [lazyPanelPlugin()],
    loader: { ".jsx": "jsx" },
    jsx: "transform",
    minifyWhitespace: true,
    minifySyntax: true,
    minifyIdentifiers: true,
    treeShaking: true,
    legalComments: "none",
    charset: "utf8",
    metafile: true,
  });

  const outputs = Object.entries(result.metafile.outputs || {});
  const emittedFiles = outputs.map(([file]) => file);
  const chunkCount = emittedFiles.filter((file) => file.includes("/chunks/") || file.includes("\\chunks\\")).length;
  const prefetchFiles = writeIdlePrefetchManifest(result.metafile);
  const entryMeta = outputs.find(([, meta]) => path.resolve(meta.entryPoint || "") === APP_SOURCE_ENTRY)?.[1];
  const entryBytes = Number(entryMeta?.bytes || 0);
  const lazyChunkBytes = outputs
    .filter(([file]) => file.includes("/chunks/") || file.includes("\\chunks\\"))
    .map(([, meta]) => Number(meta.bytes || 0));
  const largestChunkBytes = lazyChunkBytes.length ? Math.max(...lazyChunkBytes) : 0;
  return { emittedFiles: emittedFiles.length, chunkCount, prefetchCount: prefetchFiles.length, entryBytes, largestChunkBytes, metafile: result.metafile };
}

// The jsDelivr SRI hash pinned on the Supabase CDN tag does not match the
// npm-vendored bytes, so after rewriting the URL to ./vendor we must also
// rewrite the integrity attribute. A stale hash makes the browser block the
// SDK, leaving window.supabase undefined and every login button dead.
let compatibleSupabase;
function compatibleSupabaseBytes() {
  if (!compatibleSupabase) {
    const source = path.join(ROOT, "node_modules", "@supabase", "supabase-js", "dist", "umd", "supabase.js");
    compatibleSupabase = Buffer.from(lowerClassicScript(fs.readFileSync(source, "utf8"), "supabase.js"));
  }
  return compatibleSupabase;
}

function supabaseVendorIntegrity(bytes = compatibleSupabaseBytes()) {
  return "sha384-" + crypto.createHash("sha384").update(bytes).digest("base64");
}

function rewriteVendorSupabaseIntegrity(content) {
  if (!content.includes("./vendor/supabase.min.js")) return content;
  const integrity = supabaseVendorIntegrity();
  return content.replace(
    /<script\b[^>]*\.\/vendor\/supabase\.min\.js[^>]*>/g,
    (tag) =>
      tag.includes("integrity=")
        ? tag.replace(/integrity="[^"]*"/, `integrity="${integrity}"`)
        : tag.replace(/<script\b/, `<script integrity="${integrity}"`)
  );
}

function prepareHtml(file, source, buildSha) {
  let content = source.replaceAll("__PLUSHLIFE_BUILD_SHA__", buildSha);
  for (const [from, to] of CDN_REPLACEMENTS) content = content.split(from).join(to);
  content = rewriteVendorSupabaseIntegrity(content);

  if (file === "index.html") {
    if (content.includes("babel.min.js") || content.includes('id="app-source"') || content.includes("Babel.transform")) {
      throw new Error("index.html still contains runtime Babel compilation — module split phase 4 step 2 should have removed this");
    }

    // On Android, let the first auth read use a still-valid persisted local
    // session before the app module starts. Supabase continues its normal
    // verification in the background, but first paint no longer waits on it.
    if (!content.includes('<script src="./assets/fast-start.js"></script>')) {
      content = content.replace(
        '<script src="./assets/app.bundle.js"></script>',
        '<script src="./assets/fast-start.js"></script>\n<script src="./assets/app.bundle.js"></script>'
      );
    }

    // The split app entry is an ES module. Module scripts are deferred by
    // default, while modulepreload lets its critical fetch begin immediately.
    content = content.replace(
      '<script src="./assets/app.bundle.js"></script>',
      '<script type="module" src="./assets/app.bundle.js"></script>'
    );
    if (!content.includes('<script type="module" src="./assets/app.bundle.js"></script>')) {
      throw new Error("index.html is missing the generated ES-module app bundle entry");
    }
    if (!content.includes('<script src="./assets/fast-start.js"></script>')) {
      throw new Error("index.html is missing the fast-start session bridge");
    }

    content = combineIndexStylesheets(content);
    if (!content.includes('id="plush-boot-style"')) content = content.replace("</head>", `  ${BOOT_SHELL_STYLE}\n</head>`);
    content = content.replace('<div id="root"></div>', `<div id="root">${BOOT_SHELL_HTML}</div>`);
    // Arm recovery before any blocking SDK script. A stalled script must not
    // prevent the timer/error handlers themselves from being installed.
    if (!content.includes('id="plush-boot-recovery"')) content = content.replace(BOOT_SHELL_HTML + '</div>', BOOT_SHELL_HTML + '</div>\n' + BOOT_RECOVERY_SCRIPT);

    for (const template of GENERATED_INDEX_PRELOADS) {
      const preload = template.replace("__SUPABASE_INTEGRITY__", supabaseVendorIntegrity());
      if (!content.includes(preload)) content = content.replace("</head>", `  ${preload}\n</head>`);
    }

    for (const script of GENERATED_INDEX_SCRIPTS) {
      if (!content.includes(script)) content = content.replace("</body>", `  ${script}\n</body>`);
    }
  }

  // Only classic inline JS (not HTML comments, JSON-LD, or external scripts).
  return content.replace(/<!--[\s\S]*?-->|<script>([\s\S]*?)<\/script>/gi, (match, source) => {
    if (source === undefined) return match;
    const leadingComment = source.match(/^\s*(?:\/\/[^\n]*\n)*/)[0];
    return "<script>" + leadingComment + lowerClassicScript(source.slice(leadingComment.length), file)
      .replace(/<\/script/gi, "<\\/script") + "</script>";
  });
}

// Styling cleanup (Dec 2026): index.html links many stylesheets that load one
// by one before anything shows. The build joins them, in the same order, into
// one minified file. Same rules, same cascade order, so the page looks the
// same; the source files stay separate for editing. Other pages keep their
// own links, and the separate files still ship for them.
const STYLESHEET_LINK = /<link rel="stylesheet" href="\.\/assets\/([a-z0-9-]+\.css)"\s*\/?>\s*\n?/g;
function combineIndexStylesheets(content) {
  const names = [...content.matchAll(STYLESHEET_LINK)].map((match) => match[1]);
  if (names.length < 2) return content;
  const joined = names.map((name) => `/* ${name} */\n` + fs.readFileSync(path.join(ROOT, "assets", name), "utf8")).join("\n");
  const css = esbuild.transformSync(joined, { loader: "css", minify: true, legalComments: "none" }).code;
  const hash = require("crypto").createHash("sha256").update(css).digest("hex").slice(0, 10);
  const file = `app-styles.${hash}.css`;
  fs.mkdirSync(path.join(WWW, "assets"), { recursive: true });
  fs.writeFileSync(path.join(WWW, "assets", file), css);
  let first = true;
  const result = content.replace(STYLESHEET_LINK, () => {
    if (!first) return "";
    first = false;
    return `<link rel="stylesheet" href="./assets/${file}">\n`;
  });
  combinedStylesheet = { file, count: names.length, bytes: Buffer.byteLength(css), sourceBytes: Buffer.byteLength(joined) };
  return result;
}
let combinedStylesheet = null;

function formatKb(bytes) {
  return `${Math.round((Number(bytes || 0) / 1024) * 10) / 10} KB`;
}

async function main() {
  const buildSha = String(process.env.PLUSHLIFE_GIT_SHA || process.env.GITHUB_SHA || process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || "local").trim() || "local";
  rimraf(WWW);
  fs.mkdirSync(VENDOR, { recursive: true });

  let copiedFiles = 0;
  for (const file of SITE_FILES) {
    const src = path.join(ROOT, file);
    if (!fs.existsSync(src)) continue;
    const destination = path.join(WWW, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    if (/\.html$/.test(file)) {
      const content = prepareHtml(file, fs.readFileSync(src, "utf8"), buildSha);
      fs.writeFileSync(destination, content);
    } else {
      fs.copyFileSync(src, destination);
    }
    copiedFiles += 1;
  }

  let copiedDirectories = 0;
  for (const directory of SITE_DIRECTORIES) {
    const source = path.join(ROOT, directory);
    const destination = path.join(WWW, directory);
    if (copyDirectory(source, destination)) {
      copiedDirectories += 1;
      // Do not touch the already-compatible React vendor bundles or app assets
      // emitted by esbuild after this static copy.
      for (const relative of fs.readdirSync(destination, { recursive: true })) {
        const file = path.join(destination, relative);
        // Keep the original licensed font sources in the repo, but don't pack
        // the duplicate TTF when the corresponding WOFF2 is also available.
        if (/^fonts[\\/](nunito-(regular|bold|extrabold)|quicksand-bold)\.ttf$/.test(relative)
            && fs.existsSync(file.replace(/\.ttf$/, ".woff2"))) {
          fs.unlinkSync(file);
          continue;
        }
        if (relative.endsWith(".js") && fs.statSync(file).isFile()) {
          fs.writeFileSync(file, lowerClassicScript(fs.readFileSync(file, "utf8"), relative));
        }
      }
    }
  }

  const bundleStats = await compileAppSource();

  let missingVendorFiles = false;
  for (const { src, dest } of VENDOR_FILES) {
    const from = path.join(ROOT, src);
    if (!fs.existsSync(from)) {
      console.error(`Missing vendor source: ${src} — run "npm install" first.`);
      missingVendorFiles = true;
      continue;
    }
    const target = path.join(VENDOR, dest);
    if (dest === "supabase.min.js") fs.writeFileSync(target, compatibleSupabaseBytes());
    else fs.copyFileSync(from, target);
  }

  if (missingVendorFiles) process.exitCode = 1;

  // Fail loudly if any shipped HTML pins a Supabase SRI hash that doesn't
  // match the vendored bytes — a mismatch silently kills every login button.
  const expectedIntegrity = supabaseVendorIntegrity(fs.readFileSync(path.join(VENDOR, "supabase.min.js")));
  for (const htmlFile of SITE_FILES.filter((file) => /\.html$/.test(file))) {
    const htmlPath = path.join(WWW, htmlFile);
    if (!fs.existsSync(htmlPath)) continue;
    const html = fs.readFileSync(htmlPath, "utf8");
    const tags = html.match(/<script\b[^>]*\.\/vendor\/supabase\.min\.js[^>]*>/g) || [];
    for (const tag of tags) {
      const match = tag.match(/integrity="([^"]*)"/);
      if (!match || !match[1].split(/\s+/).includes(expectedIntegrity)) {
        throw new Error(
          `${htmlFile}: vendored Supabase SRI mismatch — the browser would block the SDK and login buttons would be dead.`
        );
      }
    }
  }

  const startup = measureStartup({
    html: fs.readFileSync(path.join(WWW, "index.html"), "utf8"),
    outputs: bundleStats.metafile.outputs,
    normalize: file => path.relative(WWW, outputAbsolutePath(file)).split(path.sep).join("/"),
    getBytes: file => fs.statSync(path.join(WWW, file)).size
  });
  // Stamp the generated artifact so every host / packaged app can be verified
  // against the exact source commit that produced it.
  fs.writeFileSync(
    path.join(WWW, "build-info.json"),
    JSON.stringify({
      app: "PlushLife",
      gitSha: buildSha,
      generatedAt: new Date().toISOString(),
      webDir: "www",
      startup
    }, null, 2) + "\n"
  );

  console.log(`www/ synced (${copiedFiles} files, ${copiedDirectories} directories, ${VENDOR_FILES.length} vendored scripts, ${bundleStats.emittedFiles} app outputs, ${bundleStats.chunkCount} lazy chunks, ${bundleStats.prefetchCount} idle-prefetch chunks). Build: ${buildSha.slice(0, 12)}.`);
  console.log(`Critical app entry: ${formatKb(bundleStats.entryBytes)}; largest lazy chunk: ${formatKb(bundleStats.largestChunkBytes)}.`);
  if (combinedStylesheet) console.log(`Stylesheets: ${combinedStylesheet.count} joined into ${combinedStylesheet.file}, ${formatKb(combinedStylesheet.sourceBytes)} → ${formatKb(combinedStylesheet.bytes)}.`);
}

if (require.main === module) main().catch((error) => {
  console.error(error);
  process.exit(1);
});
module.exports = { prepareHtml };
