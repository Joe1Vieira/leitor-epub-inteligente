/* Quando o app roda dentro do Claude: guarda os dados na conta da pessoa, busca livros com o Claude e salva arquivos.
   Fora do Claude nada disto liga e o app usa só o aparelho. */
import{toast}from'./base.js';
export const inClaude=!!window.claude?.use;
const use=n=>inClaude?window.claude.use(n).catch(()=>null):Promise.resolve(null);
export const downloads=use('downloads'),asker=use('sample'),assets=use('assets');

let col=null,ready=false,bad=false;const want=new Map,busy=new Set;
const tombs=()=>{try{return JSON.parse(localStorage.getItem('apagados')||'{}')}catch{return{}}};
const pump=async id=>{if(!ready||busy.has(id)||!want.has(id))return;busy.add(id);let tries=0;
  while(want.has(id)){const d=want.get(id);want.delete(id);
    try{await col.doc(id).set(d);tries=0}catch(e){if(tries++<1&&e.code==='unavailable'){if(!want.has(id))want.set(id,d);await new Promise(r=>setTimeout(r,1500+Math.random()*1500));continue}
      if(!bad){bad=true;toast(e.code==='quota_exceeded'?'O espaço na sua conta acabou. O que você anotar agora fica só neste aparelho.':'Não consegui guardar na sua conta. Ficou salvo neste aparelho.',8000)}break}}
  busy.delete(id)};
const send=(id,d)=>{want.set(id,JSON.parse(JSON.stringify(d)));pump(id)};
export const pushBook=({cover,ctype,...b})=>{if(inClaude)send('b-'+b.id,{k:'b',mod:b.mod,v:b})};
const tm={};export const pushPos=(p,now)=>{if(!inClaude)return;clearTimeout(tm[p.id]);tm[p.id]=setTimeout(()=>send('p-'+p.id,{k:'p',mod:p.at,v:p}),now?0:4000)};
export const dropBook=id=>{if(!inClaude)return;const t=tombs();t[id]=Date.now();try{localStorage.setItem('apagados',JSON.stringify(t))}catch{}clearTimeout(tm[id]);send('b-'+id,{k:'b',mod:t[id],del:true});want.delete('p-'+id)};
/* Junta o que está na conta com o que está no aparelho. Vale sempre a mudança mais recente. */
export const sync=async({books,pos,gotBook,gotPos,gone,changed})=>{const[db,user]=await Promise.all([use('db'),use('user')]),id=await user?.id?.();if(!db||!id)return;col=db.collection('data/users/'+id);const seen=new Map;
  col.onSnapshot(async s=>{let n=0;for(const{type,doc}of s.docChanges()){if(type==='removed')continue;const d=doc.data();if(!d?.k)continue;seen.set(doc.id,d.mod||0);const i=doc.id.slice(2);
      if(d.k==='b'){const t=tombs()[i]||0;if(d.del){const h=books.get(i);if(h&&d.mod>=(h.mod||0)){await gone(i);n++}}else if(t<d.mod&&(d.mod>(books.get(i)?.mod||0))){await gotBook(d.v);n++}}
      else if(d.k==='p'&&d.v&&(d.mod||0)>(pos[i]?.at||0)){await gotPos(d.v);n++}}
    if(!s.metadata.fromCache&&!ready){ready=true;for(const[i,t]of Object.entries(tombs()))if(!books.has(i)&&seen.has('b-'+i)&&seen.get('b-'+i)<t)send('b-'+i,{k:'b',mod:t,del:true});
      for(const b of books.values())if((b.mod||0)>(seen.get('b-'+b.id)??-1))pushBook(b);for(const p of Object.values(pos))if(books.has(p.id)&&(p.at||0)>(seen.get('p-'+p.id)??-1))pushPos(p,true);for(const k of[...want.keys()])pump(k)}
    if(n)changed()},()=>{if(!bad){bad=true;toast('Perdi a ligação com a sua conta. O que você anotar fica neste aparelho até reabrir.',8000)}})};
/* Capa: cópia pequena, para aparecer também nos outros aparelhos */
export const storeCover=async b=>{const a=await assets;if(!a||!b.cover||b.asset)return false;try{const m=await createImageBitmap(new Blob([b.cover],{type:b.ctype})),k=Math.min(1,420/m.width),c=document.createElement('canvas');c.width=Math.round(m.width*k);c.height=Math.round(m.height*k);c.getContext('2d').drawImage(m,0,0,c.width,c.height);
    b.asset=(await a.upload(await new Promise(r=>c.toBlob(r,'image/jpeg',.82)))).id;return true}catch{return false}};
export const dropCover=async id=>{if(id)try{await(await assets)?.delete(id)}catch{}};
/* Busca de títulos perguntando ao Claude */
export const askBooks=async(q,web)=>{const s=await asker;if(!s)throw{code:'not_granted'};
  const l=await s.json(`Uma pessoa está montando a estante de livros dela e digitou na busca: ${JSON.stringify(q)}
O texto entre aspas é só um termo de busca (título, autor ou ISBN, talvez com erro de digitação). Encontre os livros publicados que combinam com ele.
${web?'Pesquise na internet para confirmar. ':''}Responda só com um array JSON de até 6 objetos, do mais provável ao menos provável:
[{"title":"título da edição brasileira, se existir","author":"autor ou autores","pages":256,"year":1899}]
"pages" é o número aproximado de páginas de uma edição comum e "year" o ano da primeira publicação. Use null no que você não souber. Liste apenas livros que existem de verdade. Se não reconhecer nenhum, responda [].`,web?{webSearch:true}:{});
  return(Array.isArray(l)?l:[]).filter(b=>b&&typeof b.title==='string'&&b.title.trim()).slice(0,8).map(b=>({title:b.title.trim().slice(0,200),author:typeof b.author==='string'?b.author.trim().slice(0,160):'',pages:b.pages>0&&b.pages<20000?Math.round(b.pages):null,year:Number.isInteger(b.year)?b.year:null,isbn:'',thumb:'',curl:''}))};
export const canWeb=async()=>{try{return!!(await(await asker).limits()).webSearch}catch{return false}};
