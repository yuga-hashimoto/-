const CACHE = __CACHE_ID__;
const FILES = __FILES__;
// 配信サーバーの Vary ヘッダーのせいで、保存済みのファイルが見つからなくなるのを防ぐ
const LOOSE = { ignoreSearch: true, ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('zuretore-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // 画面本体は新しい版を優先し、つながらないときだけ保存済みを使う
    event.respondWith(fetch(request).catch(() => caches.match('./', LOOSE)));
    return;
  }
  event.respondWith(caches.match(request, LOOSE).then((hit) => hit ?? fetch(request)));
});
