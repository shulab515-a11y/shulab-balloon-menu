
const CACHE = 'shulab-balloon-v2';
const IMAGE_CACHE = 'shulab-balloon-images-v1';

const ASSETS = [
  './',
  './index.html',
  './admin.html',
  './style.css',
  './app.js',
  './admin.js',
  './manifest.json',
  './balloon-placeholder.svg'
];

// インストール時にアプリ本体を保存
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// 有効化時に古いアプリ本体キャッシュを整理
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key =>
            key.startsWith('shulab-balloon-') &&
            key !== CACHE &&
            key !== IMAGE_CACHE
          )
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// オフライン用画像の保存要求を受け取る
self.addEventListener('message', event => {
  if (!event.data || event.data.type !== 'CACHE_IMAGES') return;

  event.waitUntil((async () => {
    const urls = event.data.urls || [];
    const cache = await caches.open(IMAGE_CACHE);

    let success = 0;
    let failed = 0;

    for (const url of urls) {
      try {
        const request = new Request(url, { mode: 'no-cors' });
        const response = await fetch(request);

        if (response.ok || response.type === 'opaque') {
          await cache.put(url, response);
          success++;
        } else {
          failed++;
        }
      } catch (error) {
        failed++;
      }
    }

    const clients = await self.clients.matchAll();
    clients.forEach(client => {
      client.postMessage({
        type: 'CACHE_IMAGES_RESULT',
        success,
        failed,
        total: urls.length
      });
    });
  })());
});

// アプリ本体・画像の通信を処理
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 画像キャッシュを確認（Google Drive画像など）
  if (request.destination === 'image') {
    event.respondWith((async () => {
      const imageCache = await caches.open(IMAGE_CACHE);
      const cachedImage = await imageCache.match(request.url);

      if (cachedImage) return cachedImage;

      try {
        return await fetch(request);
      } catch (error) {
        const fallback = await caches.match('./balloon-placeholder.svg');
        return fallback || Response.error();
      }
    })());
    return;
  }

  // アプリ本体は同じサイトのファイルだけ処理
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);

      if (response.ok) {
        const cache = await caches.open(CACHE);
        cache.put(request, response.clone());
      }

      return response;
    } catch (error) {
      return caches.match('./index.html');
    }
  })());
});
