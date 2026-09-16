const CACHE_NAME = "tunu-shell-v7";
const STATIC_ASSETS = [
  "/offline.html",
  "/pwa/tunu-180.png?v=2",
  "/pwa/tunu-192.png?v=2",
  "/pwa/tunu-512.png?v=2",
  "/pwa/tunu-maskable-512.png?v=2",
  "/pwa/tunu-splash-logo-256.png?v=2",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(STATIC_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith("tunu-shell-") && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    if (self.registration.navigationPreload) {
      await self.registration.navigationPreload.enable();
    }
    await self.clients.claim();
  })());
});

async function recoveryPage() {
  return caches.match("/offline.html");
}

/**
 * Returns true for any navigation whose destination is the authenticated app
 * shell: /app and /app/* (e.g. /app/swipe, /app/messages).
 */
function isAppNavigation(url) {
  const p = url.pathname;
  return p === "/app" || p.startsWith("/app/");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        let response;

        if (isAppNavigation(url)) {
          // For /app/* navigations, bypass navigation preload entirely and
          // always fetch directly with cache:"no-store". This prevents the
          // browser (and any intermediate HTTP cache) from serving a stale
          // HTML document after a deployment, which was causing the installed
          // PWA to render an older app UI even though JS/CSS were up to date.
          response = await fetch(request, { cache: "no-store" });
        } else {
          // Marketing pages and other routes can benefit from navigation preload
          // because staleness is not a critical concern there.
          const preloaded = await event.preloadResponse;
          response = preloaded || await fetch(request);
        }

        if (response.status >= 500) {
          return (await recoveryPage()) || response;
        }
        return response;
      } catch {
        // Offline or network failure — show the offline shell.
        return (await recoveryPage()) || Response.error();
      }
    })());
    return;
  }

  // Let Next.js JavaScript and CSS use the browser/CDN cache directly.
  // Caching these URLs in the service worker can pin an older app build when
  // a generated chunk keeps the same pathname across deployments.
  if (url.pathname.startsWith("/_next/static/")) return;

  if (!url.pathname.startsWith("/pwa/")) return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});

self.addEventListener("push", (event) => {
  event.waitUntil(self.registration.showNotification("TUNU", {
    body: "You have new activity on TUNU.",
    tag: "tunu-activity",
    renotify: true,
    icon: "/pwa/tunu-192.png?v=2",
    badge: "/pwa/tunu-192.png?v=2",
    data: { url: "/app/notifications" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/app/notifications";
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    if (clients.openWindow) await clients.openWindow(target);
  })());
});
