/* Peças comuns: elementos, avisos e guarda local */
export const $={};document.querySelectorAll('[id]').forEach(e=>$[e.id]=e);
export const el=(t,p={},...k)=>{const e=document.createElement(t);for(const a in p)a in e?e[a]=p[a]:e.setAttribute(a,p[a]);e.append(...k.filter(x=>x!=null));return e};
let tt;export const toast=(m,ms=4500)=>{$.toast.textContent=m;$.toast.hidden=false;try{$.toast.popover='manual';if($.toast.matches(':popover-open'))$.toast.hidePopover();$.toast.showPopover()}catch{}clearTimeout(tt);if(ms)tt=setTimeout(()=>$.toast.hidden=true,ms)};
export const busy=b=>{if(!b)$.toast.hidden=true};

/* Guarda local: livros no IndexedDB, com reserva em memória */
const mem={books:new Map,files:new Map,pos:new Map};
const idb=new Promise(ok=>{try{const r=indexedDB.open('cabeceira',1);r.onupgradeneeded=()=>{r.result.createObjectStore('books',{keyPath:'id'});r.result.createObjectStore('files',{keyPath:'id'});r.result.createObjectStore('pos',{keyPath:'id'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null)}catch{ok(null)}});
const tx=async(st,mode,fn)=>{const d=await idb;if(!d)throw 0;return new Promise((ok,no)=>{const t=d.transaction(st,mode),r=fn(t.objectStore(st));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})};
export const all=async st=>{let a=[];try{a=await tx(st,'readonly',s=>s.getAll())}catch{}const m=new Map(a.map(x=>[x.id,x]));mem[st].forEach((v,k)=>m.set(k,v));return[...m.values()]};
export const put=async(st,v)=>{try{await tx(st,'readwrite',s=>s.put(v));return true}catch{mem[st].set(v.id,v);return false}};
export const one=async(st,id)=>{let v;try{v=await tx(st,'readonly',s=>s.get(id))}catch{}return v||mem[st].get(id)};
export const del=async(st,id)=>{mem[st].delete(id);try{await tx(st,'readwrite',s=>s.delete(id))}catch{}};

export const P={};let posFn=()=>{};export const onPos=f=>posFn=f;
const tm={};
export const savePos=id=>{P[id].at=Date.now();clearTimeout(tm[id]);tm[id]=setTimeout(()=>{if(P[id]){put('pos',P[id]);posFn(P[id])}},250)};
export const wait=ms=>new Promise(r=>setTimeout(r,ms));

