/* CropWise shell-only PWA cache. Never cache /api responses or fabricate data. */
const CACHE = 'cropwise-react-shell-v1';
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/app-assets/manifest.webmanifest','/app-assets/cropwise-icon.svg'])));self.skipWaiting();});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('cropwise-react-shell-')&&k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(event.request.mode==='navigate'){
   event.respondWith(fetch(event.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put('/',copy));}return r;}).catch(async()=> (await caches.match('/'))||Response.error()));return;
 }
 if(url.pathname.startsWith('/app-assets/assets/'))event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(resp=>{if(resp.ok){caches.open(CACHE).then(c=>c.put(event.request,resp.clone()));}return resp;})));
});
