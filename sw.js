/* Guarda o aplicativo no celular para abrir sem internet. Mude VERSAO a cada atualização. */
const VERSAO='estante-1';
const ARQUIVOS=['./','./fontes/atkinson-hyperlegible-latin-400-italic.woff2','./fontes/atkinson-hyperlegible-latin-400-normal.woff2','./fontes/atkinson-hyperlegible-latin-700-normal.woff2','./fontes/inter-latin-wght-italic.woff2','./fontes/inter-latin-wght-normal.woff2','./fontes/inter-tight-latin-wght-normal.woff2','./fontes/libre-caslon-display-latin-400-normal.woff2','./fontes/literata-latin-wght-italic.woff2','./fontes/literata-latin-wght-normal.woff2','./icones/180.png','./icones/192.png','./icones/512.png','./lib/jszip.min.js','./lib/purify.min.js','./manifest.webmanifest'];
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(VERSAO).then(c=>c.addAll(ARQUIVOS.map(u=>new Request(u,{cache:'reload'})))))});
addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('estante-')&&k!==VERSAO)await caches.delete(k);await clients.claim()})()));
addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith((async()=>{const c=await caches.open(VERSAO),r=await c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true});return r||fetch(e.request)})())});
