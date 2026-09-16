const CACHE_NAME = "tunu-shell-v8";
const STATIC_ASSETS = [
  "/offline.html",
  "/pwa/tunu-180.png?v=3",
  "/pwa/tunu-192.png?v=3",
  "/pwa/tunu-512.png?v=3",
  "/pwa/tunu-maskable-512.png?v=3",
  "/pwa/tunu-splash-logo-256.png?v=3",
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
          response = await fetch(request, { cache: "no-store" });
        } else {
          const preloaded = await event.preloadResponse;
          response = preloaded || await fetch(request);
        }

        if (response.status >= 500) {
          return (await recoveryPage()) || response;
        }
        return response;
      } catch {
        return (await recoveryPage()) || Response.error();
      }
    })());
    return;
  }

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
    icon: "/pwa/tunu-192.png?v=3",
    badge: "/pwa/tunu-192.png?v=3",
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
