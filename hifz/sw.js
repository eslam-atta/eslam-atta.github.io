/* حِفظي — يشتغل من غير نت بعد أول فتح */
var CACHE='hifz-v4';
var SHELL=['./','index.html','app.webmanifest','icon.svg','assets/avatar.jpg','assets/portrait.jpg','assets/audio/welcome-app.mp3'];
self.addEventListener('install',function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(SHELL);}).then(function(){return self.skipWaiting();}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.map(function(k){return k===CACHE?null:caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  var url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  var scope=new URL('./',self.location).pathname;
  if(url.pathname.indexOf(scope)!==0)return;
  if(url.pathname.indexOf('.json')!==-1){
    e.respondWith(fetch(req).then(function(r){
      if(r&&r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp);});}
      return r;
    }).catch(function(){return caches.match(req);}));
    return;
  }
  var isDoc=(req.mode==='navigate')||/\.html$/.test(url.pathname)||url.pathname.slice(-1)==='/';
  if(isDoc){
    e.respondWith(fetch(req).then(function(r){
      if(r&&r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp);});}
      return r;
    }).catch(function(){return caches.match(req).then(function(h){return h||caches.match('index.html');});}));
    return;
  }
  e.respondWith(caches.match(req).then(function(hit){
    if(hit)return hit;
    return fetch(req).then(function(r){
      if(r&&r.ok&&r.type==='basic'){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp);});}
      return r;
    }).catch(function(){return caches.match('index.html');});
  }));
});
