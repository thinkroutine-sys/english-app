// 오프라인에서도 학습이 되도록 앱 파일을 캐시합니다.
// 콘텐츠(JSON)를 수정하면 CACHE 버전을 올려야 사용자에게 반영됩니다.
const CACHE = 'egame-v2';
const ASSETS = [
  './', 'index.html', 'css/style.css',
  'js/app.js', 'js/ui.js', 'js/games.js', 'js/storage.js', 'js/srs.js',
  'data/curriculum.json', 'data/vocab.json', 'data/principles.json',
  'data/topics.json', 'data/travel.json', 'data/daily.json', 'data/news-ai.json', 'data/news-econ.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) =>
    Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request))
  );
});
