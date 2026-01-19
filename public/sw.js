const CACHE_VERSION = 'dmode-v1';
const CACHE_NAME = `dmode-${CACHE_VERSION}`;
const API_CACHE = 'dmode-api';

const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/login.html',
    '/register.html',
    '/schedule.html',
    '/analytics.html',
    '/style.css',
    '/app.js',
    '/schedule.js',
    '/analytics.js',
    '/auth.js',
    '/common.js',
    '/particles.js',
    '/manifest.json'
];

// Установка
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(STATIC_ASSETS))
            .then(() => self.skipWaiting())
    );
});

// Активация
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.filter(name => {
                    return name !== CACHE_NAME && name !== API_CACHE;
                }).map(name => caches.delete(name))
            );
        }).then(() => self.clients.claim())
    );
});

// Стратегия: Network First для API, Cache First для статики
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // API запросы
    if (url.pathname.startsWith('/api/')) {
        event.respondWith(
            fetch(event.request)
                .then(response => {
                    // Кэшируем только успешные GET запросы
                    if (response.ok && event.request.method === 'GET') {
                        const clone = response.clone();
                        caches.open(API_CACHE).then(cache => {
                            cache.put(event.request, clone);
                        });
                    }
                    return response;
                })
                .catch(() => {
                    // Fallback из кэша только для GET
                    if (event.request.method === 'GET') {
                        return caches.match(event.request);
                    }
                    return new Response(JSON.stringify({ error: "offline" }), {
                        headers: { "Content-Type": "application/json" },
                        status: 503
                    });
                })
        );
        return;
    }

    // Статика
    event.respondWith(
        caches.match(event.request)
            .then(cached => {
                if (cached) return cached;

                return fetch(event.request)
                    .then(response => {
                        if (!response.ok) throw new Error('Network error');

                        const clone = response.clone();
                        caches.open(CACHE_NAME)
                            .then(cache => cache.put(event.request, clone));

                        return response;
                    })
                    .catch(() => {
                        // Fallback для навигации
                        if (event.request.mode === 'navigate') {
                            return caches.match('/index.html');
                        }
                        return new Response('Оффлайн', { status: 503 });
                    });
            })
    );
});

// Фоновая синхронизация
self.addEventListener('sync', event => {
    if (event.tag === 'sync-data') {
        event.waitUntil(syncData());
    }
});

async function syncData() {
    // Можно реализовать фоновую синхронизацию логов
    console.log('Background sync started');
}