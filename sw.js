const CACHE='ndf-2026-12-16-lecture-locale';
const FILES=["./", "./index.html", "./apple-touch-icon.png", "./exceljs.min.js", "./fra.traineddata", "./heic2any.min.js", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./jspdf.umd.min.js", "./jszip.min.js", "./lecture.js", "./manifest.webmanifest", "./pdf.min.js", "./pdf.worker.min.js", "./template.js", "./tesseract-core-lstm.wasm.js", "./tesseract-core-simd-lstm.wasm.js", "./tesseract.min.js", "./worker.min.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put('./index.html',c));return r}).catch(()=>caches.match('./index.html')));return}
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));
});
