const CACHE_NAME = "tunu-shell-v13";
const STATIC_ASSETS = [
  "/offline.html",
  "/pwa/tunu-mark.svg?v=2",
  "/pwa/tunu-app-icon-180.png?v=1",
  "/pwa/tunu-app-icon-192.png?v=1",
  "/pwa/tunu-app-icon-512.png?v=1",
  "/pwa/tunu-app-icon-maskable-512.png?v=1",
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

function offlineResponse() {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#fff8f3"><title>TUNU — Offline</title><style>*{box-sizing:border-box}body{margin:0;min-height:100dvh;padding:24px;background:#fff8f3;color:#33203a;font-family:Arial,sans-serif;display:grid;place-items:center}.card{width:min(100%,430px);padding:36px 28px;border:1px solid rgba(51,32,58,.08);border-radius:30px;background:#fffdf9;text-align:center;box-shadow:0 18px 48px rgba(51,32,58,.10)}.mark{width:82px;height:82px;margin:0 auto 22px;border-radius:50%;background:#f1e6f6;display:grid;place-items:center;font-size:34px}.card h1{margin:0;font-size:30px;line-height:1.08;letter-spacing:-1px}.card p{margin:14px auto 26px;max-width:320px;color:#6f626d;font-size:14px;line-height:1.6}.card button{min-height:52px;padding:0 26px;border:0;border-radius:999px;background:#33203a;color:#fff;font-size:14px;font-weight:900}</style></head><body><main class="card"><div class="mark">↻</div><h1>You’re offline.</h1><p>TUNU can’t connect right now. Check your internet connection, then try again.</p><button onclick="location.reload()">Try again</button></main></body></html>`, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function recoveryPage() {
  return (await caches.match("/offline.html")) || offlineResponse();
}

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

        if (response.status >= 500) return recoveryPage();
        return response;
      } catch {
        return recoveryPage();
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
    icon: "/pwa/tunu-app-icon-192.png?v=1",
    badge: "/pwa/tunu-app-icon-192.png?v=1",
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
