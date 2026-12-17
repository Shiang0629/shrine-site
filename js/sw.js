/* 神社巡禮互動導覽：離線快取（PWA）
   網站檔案有更新時，把 VERSION 改一個新的名字，使用者下次開啟就會換成新版。 */
const VERSION = 'jinja-2026-12-18-2';
const CORE = [
  './',
  './index.html',
  './css/style.css',
  './js/script.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];
const FONT_CACHE = 'jinja-fonts';
const LIB_CACHE = 'jinja-libs';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== FONT_CACHE && k !== LIB_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* 網頁本身：先上網拿最新版，沒網路時用快取 */
  if (req.mode === 'navigate' && url.origin === location.origin) {
    e.respondWith(
      fetch(req).then(res => { const c = res.clone(); caches.open(VERSION).then(x => x.put('./index.html', c)); return res; })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  /* 音樂檔：瀏覽器會分段下載，直接交給網路處理，不放進快取 */
  if (url.origin === location.origin && (req.headers.has('range') || /\.mp3$/i.test(url.pathname))) return;

  /* 網站自己的檔案（樣式、程式、圖示）：先用快取，背景再更新 */
  if (url.origin === location.origin) {
    e.respondWith(
      caches.open(VERSION).then(c => c.match(req, { ignoreSearch: true }).then(hit => {
        const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      }))
    );
    return;
  }

  /* Google 字型：第一次下載後存起來，離線也能顯示 */
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(FONT_CACHE, req));
    return;
  }

  /* Firebase 程式庫（只快取程式檔，雲端資料照常連線） */
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(cacheFirst(LIB_CACHE, req));
  }
});

function cacheFirst(name, req) {
  return caches.open(name).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') c.put(req, res.clone());
    return res;
  })));
}
