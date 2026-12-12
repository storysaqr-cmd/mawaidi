var C='mawaidi-v1';
var ASSETS=['./app.html','./manifest.webmanifest'];
self.addEventListener('install',function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(function(c){ return c.addAll(ASSETS) }).catch(function(){}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){ return k!==C }).map(function(k){ return caches.delete(k) }));
  }).then(function(){ return self.clients.claim() }));
});
self.addEventListener('fetch',function(e){
  if(e.request.method!=='GET') return;
  e.respondWith(caches.match(e.request).then(function(r){
    if(r) return r;
    return fetch(e.request).then(function(resp){
      var cp=resp.clone();
      caches.open(C).then(function(c){ c.put(e.request,cp) });
      return resp;
    }).catch(function(){ return caches.match('./app.html') });
  }));
});
