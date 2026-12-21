/* Agronex PWA cache. Never cache /api responses or fabricate data. */
const CACHE = 'Agronex-react-shell-v2';
// Photos get their own cache so a new app shell doesn't throw them away.
const PHOTOS = 'Agronex-photos-v1';
const MAX_PHOTOS = 80;
const PHOTO_PATH = /^\/(crops|photos)\/[^/]+\.webp$/;

self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/manifest.webmanifest','/Agronex-icon.svg'])));self.skipWaiting();});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('Agronex-react-shell-')&&k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim();});

async function trimPhotos(){
 const cache=await caches.open(PHOTOS);
 const keys=await cache.keys();
 await Promise.all(keys.slice(0,Math.max(0,keys.length-MAX_PHOTOS)).map(k=>cache.delete(k)));
}
async function photo(request){
 const cache=await caches.open(PHOTOS);
 const cached=await cache.match(request);
 if(cached)return cached;
 const resp=await fetch(request);
 if(resp.ok){await cache.put(request,resp.clone());trimPhotos();}
 return resp;
}

self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(event.request.mode==='navigate'){
   event.respondWith(fetch(event.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put('/',copy));}return r;}).catch(async()=> (await caches.match('/'))||Response.error()));return;
 }
 // Crop and Home photos: cache-first, so they work offline after the first view.
 if(PHOTO_PATH.test(url.pathname)){event.respondWith(photo(event.request));return;}
 if(url.pathname.startsWith('/assets/'))event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(resp=>{if(resp.ok){caches.open(CACHE).then(c=>c.put(event.request,resp.clone()));}return resp;})));
});
