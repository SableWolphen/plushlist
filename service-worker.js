const CACHE_NAME = "plushlife-v87";
const APP_SHELL = [
  "./assets/calm-guardian.css",
  "./assets/figma/toybox-next-star.svg",
  "./assets/figma/baby-happy.svg",
  "./assets/figma/baby-night-happy.svg",
  "./assets/figma/dino-happy.svg",
  "./assets/figma/garden-happy.svg",
  "./assets/figma/garden.svg",
  "./assets/figma/meadow-happy.svg",
  "./assets/figma/peach-happy.svg",
  "./assets/figma/pink-happy.svg",
  "./assets/figma/soft-light-happy.svg",
  "./assets/figma/strawberry-happy.svg",
  "./assets/figma/twilight-happy.svg",
  "./assets/figma/soft-happy.svg",
  "./assets/figma/signature-dino-happy.svg",
  "./assets/figma/signature-nursery-happy.svg",
  "./assets/figma-design.css",
  "./assets/companion.css",
  "./assets/final-mobile-ui.css",
  "./assets/figma/icon-progress.svg",
  "./assets/figma/icon-guardian.svg",
  "./assets/figma/icon-plush.svg",
  "./assets/figma/pink.svg",
  "./assets/figma/icon-care.svg",
  "./assets/figma/icon-journal.svg",
  "./assets/figma/icon-breathe.svg",
  "./assets/figma/icon-cloud.svg",
  "./assets/figma/icon-sprout.svg",
  "./assets/figma/icon-cup.svg",
  "./assets/figma/peach.svg",
  "./assets/figma/icon-tasks.svg",
  "./assets/figma/dino.svg",
  "./assets/figma/icon-gear.svg",
  "./assets/figma/icon-home.svg",
  "./assets/figma/icon-check.svg",
  "./assets/figma/icon-sun.svg",
  "./assets/figma/icon-fork.svg",
  "./assets/figma/icon-moon.svg",
  "./assets/figma/icon-sparkle.svg",
  "./assets/figma/icon-gift.svg",
  "./assets/figma/icon-heart.svg",
  "./assets/figma/icon-headphones.svg",
  "./assets/figma/icon-bedtime.svg",
  "./assets/figma/icon-trophy.svg",
  "./assets/figma/icon-book.svg",
  "./assets/figma/icon-shield.svg",
  "./assets/figma/icon-people.svg",
  "./assets/figma/icon-calendar.svg",
  './assets/figma/icon-edit.svg',
  "./assets/figma/icon-chevron.svg",
  "./assets/figma/icon-companion.svg",
  "./assets/figma/meadow.svg",
  "./assets/figma/strawberry.svg",
  "./assets/figma/baby-night.svg",
  "./assets/figma/soft-light.svg",
  "./assets/figma/soft.svg",
  "./assets/plush-outfits.svg",
  "./assets/plush-wardrobe-v1.svg",
  "./assets/plush-wardrobe-stitch-v1.svg",
  "./assets/figma/signature-dino.svg",
  "./assets/figma/signature-nursery.svg",
  "./assets/plush-theme-copy.js",
  "./assets/login-theme.js",
  "./assets/figma/twilight.svg",
  "./assets/figma/baby.svg",
  "./assets/fonts/nunito-extrabold.woff2",
  "./assets/fonts/nunito-regular.woff2",
  "./assets/fonts/quicksand-bold.woff2",
  "./assets/fonts/nunito-bold.woff2",

  "./",
  "./login.html",
  "./oauth.html",
  "./legal.html",
  "./support.html",
  "./account-deletion.html",
  "./manifest.webmanifest",
  "./vendor/react.production.min.js",
  "./vendor/react-dom.production.min.js",
  "./vendor/supabase.min.js",
  "./assets/fast-start.js",
  "./assets/plush-tools-fix.js",
  "./assets/care-upgrades.js",
  "./assets/entitlements.js",
  "./assets/plush-content.js",
  "./assets/plush-helpers.js",
  "./assets/plush-schedule.js",
  "./assets/plush-billing.js",
  "./assets/plush-runtime.js",
  "./assets/prefetch-manifest.json",
  "./assets/gentle-discovery-ui.js",
  "./assets/plushlife-completion.js",
  "./assets/cloudflare-primary.js",
  "./assets/plush-guide.js",
  "./assets/app.bundle.js",
  "./icon.svg?v=2",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-192.png",
  "./icon-maskable-512.png",
];
// NOTE: ./assets/thunderstorm.mp3 is intentionally NOT precached — at 1.6MB it
// would force every user to re-download it on each cache-version bump. Audio
// requests are cached stale-while-revalidate on first play (see the fetch
// handler below), which is the right tradeoff for a large media file.
const PRIVATE_TRACKER_URL = new URL("./", self.registration.scope).href;

function privateTrackerUrl(candidate) {
  try {
    const scopeUrl = new URL(self.registration.scope);
    const targetUrl = new URL(candidate || PRIVATE_TRACKER_URL, self.registration.scope);
    const staysInsideApp = targetUrl.origin === scopeUrl.origin && targetUrl.pathname.startsWith(scopeUrl.pathname);
    return staysInsideApp ? targetUrl.href : PRIVATE_TRACKER_URL;
  } catch (_error) {
    return PRIVATE_TRACKER_URL;
  }
}

function refreshCachedRequest(request) {
  return fetch(request)
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    });
}

function currentAsset(request) {
  return caches.open(CACHE_NAME).then((cache) => cache.match(request));
}

function staleWhileRevalidate(event) {
  event.respondWith(
    currentAsset(event.request).then((cached) => {
      const refresh = refreshCachedRequest(event.request).catch(() => null);
      if (cached) {
        event.waitUntil(refresh);
        return cached;
      }
      return refresh.then((response) => response || Response.error());
    })
  );
}

function networkFirst(event) {
  event.respondWith(
    fetch(event.request, { cache: "no-store" })
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)));
        }
        return response;
      })
      .catch(() => currentAsset(event.request).then((cached) => cached || Response.error()))
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(APP_SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      // Keep the nearest previous app cache for already-open tabs, while
      // bounding storage. We only reuse it by exact content-hashed URL below.
      .then((keys) => {
        const versions = keys.filter((key) => key !== CACHE_NAME && /^plushlife-v\d+$/.test(key))
          .sort((a,b) => Number(b.slice(11)) - Number(a.slice(11)));
        return Promise.all(versions.slice(1).map((key) => caches.delete(key)));
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const requestUrl = new URL(event.request.url);
  const sameOrigin = requestUrl.origin === self.location.origin;

  if (event.request.mode === "navigate" || event.request.destination === "document") {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then((response) => {
          if (sameOrigin && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => currentAsset(event.request).then((cached) => cached || currentAsset("./")))
    );
    return;
  }

  if (sameOrigin && requestUrl.pathname.endsWith("/assets/gentle-discovery-ui.js")) {
    event.respondWith(
      Promise.all([
        fetch(event.request, { cache: "no-store" }).then((response) => response.ok ? response.text() : Promise.reject(new Error("Core UI unavailable"))),
        fetch(new URL("./assets/plushlife-completion.js", self.registration.scope), { cache: "no-store" }).then((response) => response.ok ? response.text() : ""),
      ])
        .then(([core, completion]) => {
          const response = new Response(`${core}\n;${completion}`, {
            headers: {
              "Content-Type": "application/javascript; charset=utf-8",
              "Cache-Control": "no-store",
            },
          });
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, response.clone()));
          return response;
        })
        .catch(() => currentAsset(event.request))
    );
    return;
  }

  // A hashed chunk or stylesheet is immutable. A previous tab can keep using
  // the exact bytes it previously loaded even after that URL is undeployed.
  const ownAssets = new URL("./assets/", self.registration.scope).pathname;
  const assetPath = requestUrl.pathname.slice(ownAssets.length);
  const versionedAsset = sameOrigin && requestUrl.pathname.startsWith(ownAssets) &&
    /^(?:chunks\/[\w-]+-[A-Z0-9]{8}\.js|app-styles\.[a-f0-9]{10}\.css)$/.test(assetPath);
  if (versionedAsset) {
    event.respondWith(caches.match(event.request).then((cached) => cached || refreshCachedRequest(event.request)));
    return;
  }

  // Entry bundles keep stable filenames, so cache-first delivery can leave an
  // installed PWA multiple releases behind. Fetch executable app resources
  // from the network first and retain the cached copy only as an offline
  // fallback. Large media remains stale-while-revalidate.
  if (sameOrigin && ["script", "style", "manifest"].includes(event.request.destination)) {
    networkFirst(event);
    return;
  }

  if (sameOrigin && ["image", "font", "audio"].includes(event.request.destination)) {
    staleWhileRevalidate(event);
    return;
  }

  event.respondWith(
    currentAsset(event.request).then((cached) => cached || fetch(event.request).then((response) => {
      if (sameOrigin && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
      }
      return response;
    }))
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_error) {}
  event.waitUntil(self.registration.showNotification(data.title || "Just checking on you 💛", {
    body: data.body || "Hi sweetheart, how are you doing? Come check in when you're ready.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: data.tag || "plushlist-reminder",
    data: { url: privateTrackerUrl(data.url) },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = privateTrackerUrl(event.notification.data?.url);
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
    for (const windowClient of windows) {
      if ("focus" in windowClient) {
        windowClient.navigate(targetUrl);
        return windowClient.focus();
      }
    }
    return clients.openWindow(targetUrl);
  }));
});
