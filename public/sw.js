const CACHE_VERSION = "v4.1.0";
const CACHE_NAME = `hardplan-${CACHE_VERSION}`;
const API_CACHE = "hardplan-api";

const ASSETS = [
    "/",
    "/index.html",
    "/schedule.html",
    "/analytics.html",
    "/slots.html",
    "/settings.html",
    "/style.css",
    "/common.js",
    "/home.js",
    "/schedule.js",
    "/analytics.js",
    "/slots.js",
    "/settings.js",
    "/manifest.json",
    "/icons/icon-192.png",
    "/icons/icon-512.png"
];

// Установка
self.addEventListener("install", (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(ASSETS))
            .then(() => self.skipWaiting())
            .catch(err => console.log("Cache install error:", err))
    );
});

// Активация
self.addEventListener("activate", (e) => {
    e.waitUntil(
        caches.keys().then(keys =>
            Promise.all(
                keys.filter(k => k !== CACHE_NAME && k !== API_CACHE)
                    .map(k => caches.delete(k))
            )
        ).then(() => self.clients.claim())
    );
});

// Стратегия кэширования: Stale-While-Revalidate для API
self.addEventListener("fetch", (e) => {
    const url = new URL(e.request.url);

    // API запросы - сеть с кэшем на случай оффлайна
    if (url.pathname.startsWith("/api/")) {
        e.respondWith(
            caches.open(API_CACHE).then(cache => {
                return fetch(e.request.clone())
                    .then(networkResponse => {
                        cache.put(e.request, networkResponse.clone());
                        return networkResponse;
                    })
                    .catch(() => {
                        return cache.match(e.request)
                            .then(cached => cached || new Response(JSON.stringify({ error: "offline" }), {
                                headers: { "Content-Type": "application/json" },
                                status: 503
                            }));
                    });
            })
        );
        return;
    }

    // Статика - кэш первый, потом сеть
    e.respondWith(
        caches.match(e.request).then(cached => {
            const fetchPromise = fetch(e.request).then(networkResponse => {
                if (networkResponse.ok) {
                    const responseClone = networkResponse.clone();
                    caches.open(CACHE_NAME).then(cache => {
                        cache.put(e.request, responseClone);
                    });
                }
                return networkResponse;
            }).catch(() => {
                if (cached) return cached;
                if (e.request.mode === 'navigate') {
                    return caches.match('/index.html');
                }
                return new Response("Оффлайн", { status: 503 });
            });

            return cached || fetchPromise;
        })
    );
});

// Фоновая синхронизация для логов
self.addEventListener('sync', event => {
    if (event.tag === 'sync-logs') {
        event.waitUntil(syncLogs());
    }
});

async function syncLogs() {
    // Можно реализовать синхронизацию с бэкэндом
    console.log('Background sync...');
}