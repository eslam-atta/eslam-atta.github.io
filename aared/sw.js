/* اعرض — يشتغل من غير نت */
var CACHE='aared-v4';
var ASSETS=['./','index.html','channels.json','radio.json','app.webmanifest','icon.svg'];
self.addEventListener('install',function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(ASSETS)}).then(function(){return self.skipWaiting()}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.map(function(k){return k===CACHE?null:caches.delete(k)}));
  }).then(function(){return self.clients.claim()}));
});
self.addEventListener('message',function(e){if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  var url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  var scope=new URL('./',self.location).pathname;
  if(url.pathname.indexOf(scope)!==0)return;
  if(url.pathname.indexOf('/p2/')!==-1){
    e.respondWith(caches.match(req).then(function(hit){
      if(hit)return hit;
      return fetch(req).then(function(r){
        if(r&&r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp)})}
        return r;
      });
    }));
    return;
  }
  if(url.pathname.indexOf('.part')!==-1){
    e.respondWith(fetch(req).then(function(r){
      if(r&&r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp)})}
      return r;
    }).catch(function(){return caches.match(req)}));
    return;
  }
  if(url.pathname.indexOf('.json')!==-1){
    e.respondWith(fetch(req).then(function(r){
      if(r&&r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp)})}
      return r;
    }).catch(function(){return caches.match(req)}));
    return;
  }
  var isDoc=(req.mode==='navigate')||/\.html$/.test(url.pathname)||url.pathname.slice(-1)==='/';
  if(isDoc){
    e.respondWith(fetch(req).then(function(r){
      if(r&&r.ok){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp)})}
      return r;
    }).catch(function(){return caches.match(req).then(function(h){return h||caches.match('index.html')})}));
    return;
  }
  e.respondWith(caches.match(req).then(function(hit){
    if(hit)return hit;
    return fetch(req).then(function(r){
      if(r&&r.ok&&r.type==='basic'){var cp=r.clone();caches.open(CACHE).then(function(c){c.put(req,cp)})}
      return r;
    }).catch(function(){return caches.match('index.html')});
  }));
});
