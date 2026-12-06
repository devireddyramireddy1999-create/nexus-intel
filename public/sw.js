const CACHE_NAME = "nexus-intel-v7";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/logo.svg",
  "/icons/icon-maskable-512.png",
  "/icons/favicon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  if (new URL(self.location.href).searchParams.has("dev")) {
    self.skipWaiting();
    return;
  }
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

// Registered as /sw.js?dev=1 by the Vite dev server: push works, but nothing is cached so edits show up.
const DEV = new URL(self.location.href).searchParams.has("dev");

self.addEventListener("fetch", (event) => {
  if (DEV || event.request.method !== "GET") {
    return;
  }

  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match("/")));
    return;
  }

  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});


// Push notifications: big moves, price levels, major news and daily reminders (see server/services/pushService.js).
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "NEXUS", body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "NEXUS";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      icon: "/icons/icon-192.png",
      badge: "/icons/favicon.png",
      data: { url: data.url || "/" },
    }),
  );
});

// Tapping a notification focuses NEXUS if it is open (and jumps to the right tab), or opens it.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        return open.focus().then((client) => (client && "navigate" in client ? client.navigate(target) : client));
      }
      return self.clients.openWindow(target);
    }),
  );
});
