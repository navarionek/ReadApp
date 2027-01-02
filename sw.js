// Podbij wersję przy zmianie listy ASSETS; zwykłe deploye i tak łapie network-first
const CACHE_NAME = 'czytanko-v243';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './js/vendor/lucide-1.52.0.min.js',
  './js/vendor/supabase-2.117.2.js',
  './js/main.js',
  './js/back.js',
  './js/ask.js',
  './js/archive.js',
  './js/state.js',
  './js/quiz.js',
  './js/viewas.js',
  './js/supabase.js',
  './js/ui.js',
  './js/shell.js',
  './js/auth.js',
  './js/form.js',
  './js/admin.js',
  './js/feedback.js',
  './js/data.js',
  './js/goal.js',
  './js/special.js',
  './js/yeargoal.js',
  './js/stats.js',
  './js/statsview.js',
  './js/tv.js',
  './js/bulk.js',
  './js/tron.js',
  './js/coverwall.js',
  './js/eink.js',
  './js/dither.js',
  './js/badgeaward.js',
  './js/comments.js',
  './js/coreteam.js',
  './js/aura.js',
  './js/navbar.js',
  './js/ripple.js',
  './js/logo.js',
  './js/look.js',
  './js/wallpause.js',
  './js/pagekeys.js',
  './js/bookeditor.js',
  './js/colorpicker.js',
  './js/badges.js',
  './js/ranking.js',
  './js/sample.js',
  './js/insights.js',
  './js/confetti.js',
  './js/summary.js',
  './js/ratings.js',
  './js/wrapped.js',
  './js/wrapped/palette.js',
  './js/cover.js',
  './js/welcome.js',
  './js/install.js',
  './js/settings.js',
  './look.css',
  './settings.css',
  './stats.css',
  './quiz.css',
  './welcome.css',
  './js/discourage.js',
  './js/push.js',
  './js/shelf.js',
  './js/swipedown.js',
  './js/cropper.js',
  './supabase/functions/_shared/logic.js',
  './supabase/functions/_shared/badges.js',
  './manifest.json',
  './manifest-eink.json',
  './manifest-light.json',
  './icon-192x192.png',
  './icon-512x512.png'
];

// Install Service Worker
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activate Service Worker: usuń stare cache (m.in. cache-first z v1)
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames
          .filter(cache => cache !== CACHE_NAME)
          .map(cache => caches.delete(cache))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetching strategy: Network-First, cache tylko jako fallback offline
self.addEventListener('fetch', event => {
  const req = event.request;
  // Supabase, CDN itp. idą normalnie przez sieć
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Timer tury (/timer/) to osobna strona: bez cache, żeby nie nadpisał apki pod kluczem './'
  if (new URL(req.url).pathname.startsWith(new URL('./timer/', self.registration.scope).pathname)) return;

  // Zaproszenie (/zaproszenie/) też bez cache (zapisałoby się pod './' zamiast apki), ale zawsze świeże z serwera:
  // stary HTML z nowym skryptem dawał pustą stronę
  if (new URL(req.url).pathname.startsWith(new URL('./zaproszenie/', self.registration.scope).pathname)) {
    event.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }));
    return;
  }

  // Nawigacje (też powrót z OAuth z ?code=...) trzymamy pod jednym kluczem
  const cacheKey = req.mode === 'navigate' ? './' : req;

  // no-cache: zawsze pytaj serwer (304 jeśli bez zmian), omijając max-age=600 z GitHub Pages.
  // Requestu z mode 'navigate' nie da się sklonować z opcjami, więc budujemy go z URL.
  const netReq = req.mode === 'navigate'
    ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    : new Request(req, { cache: 'no-cache' });

  event.respondWith(
    fetch(netReq)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(cacheKey, copy));
        }
        return res;
      })
      .catch(() => caches.match(cacheKey))
  );
});

// Powiadomienia push (wysyła je funkcja notify-new-read)
self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(self.registration.showNotification(data.title || 'Czytanko', {
    body: data.body || '',
    icon: './icon-192x192.png',
    badge: './icon-192x192.png',
    tag: data.tag,
    data: { url: data.url || './' },
  }));
});

// Kliknięcie w powiadomienie: otwórz apkę (albo przełącz na już otwartą) na właściwym ekranie
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || './', self.location).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        if ('navigate' in client) await client.navigate(url).catch(() => {});
        return;
      }
    }
    await clients.openWindow(url);
  })());
});
