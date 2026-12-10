/* الميزان — العمل بدون إنترنت */
var CACHE = 'mizan-v6';
var ASSETS = ['./', 'index.html', 'app.webmanifest', 'hero.jpg', 'photo.jpg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'directory.js', 'complaints.js', 'police.json', 'courts.json', 'complaints.json'];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(ASSETS); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ return k === CACHE ? null : caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('message', function(e){ if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var scope = new URL('./', self.location).pathname;
  if (url.pathname.indexOf(scope) !== 0) return;

  // البيانات: من الشبكة الأول عشان التحديثات تظهر
  var isIndex = url.pathname === scope + 'audio/index.json' || url.pathname.slice(-15) === '/audio/index.json';
  if (isIndex){
    e.respondWith(fetch(req).then(function(r){
      var copy = r.clone();
      caches.open(CACHE).then(function(c){ c.put(req, copy); });
      return r;
    }).catch(function(){ return caches.match(req); }));
    return;
  }
  if (url.pathname.slice(-5) === '.json'){
    e.respondWith(fetch(req).then(function(r){
      var copy = r.clone();
      caches.open(CACHE).then(function(c){ c.put(req, copy); });
      return r;
    }).catch(function(){ return caches.match(req); }));
    return;
  }
  // الصفحات: شبكة ثم كاش
  if (req.mode === 'navigate'){
    e.respondWith(fetch(req).catch(function(){ return caches.match(req).then(function(r){ return r || caches.match(scope); }); }));
    return;
  }
  // الصور والأصول: شبكة أولاً (عشان أي تعديل يظهر) وكاش لو النت فصل
  if (req.destination === 'image' || req.destination === 'style' || req.destination === 'script' || url.pathname.slice(-5) === '.html'){
    e.respondWith(fetch(req).then(function(res){
      var copy = res.clone();
      caches.open(CACHE).then(function(c){ c.put(req, copy); });
      return res;
    }).catch(function(){ return caches.match(req); }));
    return;
  }
  // الباقي: كاش ثم شبكة
  e.respondWith(caches.match(req).then(function(r){
    return r || fetch(req).then(function(res){
      var copy = res.clone();
      caches.open(CACHE).then(function(c){ c.put(req, copy); });
      return res;
    }).catch(function(){ return r; });
  }));
});
