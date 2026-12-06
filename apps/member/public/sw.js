// Member app service worker: installable app, quick start from cache, and push notifications.
const CACHE = "jb-shell-v2";
const SB = "https://onvvdaoovcprojjhsvgj.supabase.co";
const KEY = "sb_publishable_-mQB_2rpKry1pxWiCnDWlA_6OhPGD-K";

self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/"]))); });
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  if (r.url.endsWith(".apk")) return;
  if (r.mode === "navigate") { e.respondWith(fetch(r).catch(() => caches.match("/"))); return; }
  if (r.url.includes("/assets/")) e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(r)) || fetch(r).then((res) => { c.put(r, res.clone()); return res; })));
});

// ---------- Push ----------
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  const title = d.title || "Jukto Borno";
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || "",
    tag: d.tag || undefined,
    renotify: !!d.tag,
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    data: { url: d.url || "/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin) {
        await c.focus();
        try { await c.navigate(url); } catch { c.postMessage({ type: "open", url }); }
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});

// The browser replaced our subscription by itself: subscribe again and tell the server.
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil((async () => {
    const old = e.oldSubscription && e.oldSubscription.endpoint;
    let sub = e.newSubscription;
    if (!sub) {
      const cfg = await fetch(`${SB}/rest/v1/rpc/push_public_config`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: "{}" }).then((r) => r.json());
      const t = cfg.vapid.replace(/-/g, "+").replace(/_/g, "/");
      const raw = atob(t + "===".slice((t.length + 3) % 4));
      sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
    }
    if (!old) return;
    const j = sub.toJSON();
    await fetch(`${SB}/rest/v1/rpc/swap_push_token`, {
      method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ _old: old, _new: sub.endpoint, _p256dh: j.keys.p256dh, _auth: j.keys.auth }),
    });
  })());
});
