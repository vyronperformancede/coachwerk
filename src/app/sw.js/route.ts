/**
 * Service Worker (als Route, damit die Build-Version eingebettet wird → automatische Updates nach jedem Deployment).
 * Zwischengespeichert werden nur unveränderliche Build-Dateien, Icons, die Offline-Seite und – auf Wunsch
 * („Woche aufs Handy laden“) – die Seite „Training ohne Netz“, deren HTML keine Nutzerdaten enthält
 * (der Plan liegt in IndexedDB). Niemals andere HTML-Seiten, API-Antworten oder Dateien mit Nutzerdaten.
 */
export const dynamic = "force-static";

const VERSION = `${process.env.NEXT_PUBLIC_APP_VERSION}-${process.env.NEXT_PUBLIC_BUILD_TIME}`;

const source = `
const VERSION = ${JSON.stringify(VERSION)};
const CACHE = "cw-static-ai1-" + VERSION;
const OFFLINE_URL = "/offline";
const TRAINER_URL = "/offline/training";
const PRECACHE = [OFFLINE_URL, "/branding/icons/app-icon-192.png", "/branding/header-700.webp"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Nach einem Update: war „Training ohne Netz“ vorbereitet, mit den neuen Build-Dateien neu speichern
    let hadTrainer = false;
    for (const key of await caches.keys()) {
      if (key === CACHE) continue;
      if (await (await caches.open(key)).match(TRAINER_URL)) hadTrainer = true;
      await caches.delete(key);
    }
    if (hadTrainer) await cacheTrainer().catch(() => false);
    await self.clients.claim();
  })());
});

async function cacheTrainer() {
  const cache = await caches.open(CACHE);
  const res = await fetch(TRAINER_URL, { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) return false;
  const html = await res.clone().text();
  const assets = new Set();
  const re = new RegExp('(?:src|href)="(/_next/static/[^"]+)"', "g");
  for (const m of html.matchAll(re)) assets.add(m[1].split("&amp;").join("&"));
  await Promise.all([...assets].map(async (u) => {
    if (await cache.match(u)) return;
    const r = await fetch(u);
    if (r.ok) await cache.put(u, r);
  }));
  await cache.put(TRAINER_URL, res);
  return true;
}

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
  if (event.data && event.data.type === "CACHE_OFFLINE_TRAINER") {
    const port = event.ports && event.ports[0];
    event.waitUntil(cacheTrainer().catch(() => false).then((ok) => { if (port) port.postMessage(ok); }));
    return;
  }
  if (event.data === "VERSION" && event.source) event.source.postMessage({ type: "VERSION", version: VERSION });
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/branding/")) {
    event.respondWith(caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (req.mode === "navigate") {
    // Ohne Netz: Training-Seiten → gespeicherte „Training ohne Netz“-Seite (falls vorbereitet), sonst Offline-Hinweis
    const trainer = url.pathname === TRAINER_URL || url.pathname.startsWith("/kunde/training");
    event.respondWith(fetch(req).catch(async () =>
      (trainer && (await caches.match(TRAINER_URL, { ignoreSearch: true }))) || (await caches.match(OFFLINE_URL)) || Response.error()));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  const title = typeof data.title === "string" ? data.title : "";
  const body = typeof data.body === "string" ? data.body : "";
  event.waitUntil(self.registration.showNotification(title, {
    body, tag: data.tag || "cw", icon: "/branding/icons/app-icon-192.png", badge: "/branding/icons/app-icon-192.png",
    data: { url: typeof data.url === "string" && data.url.startsWith("/") && !data.url.startsWith("//") ? data.url : "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data && event.notification.data.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) if (c.url === target && "focus" in c) return c.focus();
    return self.clients.openWindow(target);
  })());
});
`;

export function GET() {
  return new Response(source, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-cache, no-store, must-revalidate" },
  });
}
