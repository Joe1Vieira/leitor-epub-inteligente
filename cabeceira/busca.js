/* Busca de livros por título, autor ou ISBN em dois catálogos públicos: Open Library e Google Livros */
export const norm=s=>(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const get=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error(r.status);return r.json()};
const isbnOf=q=>{const d=q.replace(/[\s-]/g,'');return/^(\d{9}[\dXx]|\d{13})$/.test(d)?d:null};
const openLib=async q=>{const i=isbnOf(q),f='key,title,author_name,cover_i,number_of_pages_median,first_publish_year,isbn,editions,editions.title,editions.cover_i,editions.language,editions.isbn';
  const d=await get(`https://openlibrary.org/search.json?q=${encodeURIComponent(i?'isbn:'+i:q)}&lang=pt&limit=12&fields=${f}`);
  return(d.docs||[]).map(b=>{const e=b.editions?.docs?.[0],pt=e&&(i||e.language?.includes('por')),c=(pt&&e.cover_i)||b.cover_i;
    return{title:(pt&&e.title)||b.title,author:(b.author_name||[]).slice(0,2).join(', '),pages:b.number_of_pages_median||null,year:b.first_publish_year||null,isbn:i||(pt&&e.isbn?.[0])||'',
      thumb:c?`https://covers.openlibrary.org/b/id/${c}-M.jpg`:'',curl:c?`https://covers.openlibrary.org/b/id/${c}-L.jpg`:''}})};
const google=async q=>{const i=isbnOf(q),d=await get(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(i?'isbn:'+i:q)}&maxResults=12&printType=books&country=BR`);
  return(d.items||[]).map(({volumeInfo:v})=>{const c=(v.imageLinks?.thumbnail||'').replace(/^http:/,'https:').replace('&edge=curl','');
    return{title:v.title||'',author:(v.authors||[]).slice(0,2).join(', '),pages:v.pageCount||null,year:parseInt(v.publishedDate)||null,isbn:v.industryIdentifiers?.find(x=>x.type==='ISBN_13')?.identifier||'',thumb:c,curl:c}})};
export const keyOf=b=>norm(b.title)+'|'+(norm(b.author.split(',')[0]).split(' ').pop()||'');
/* Chama show() a cada catálogo que responde. Devolve quantos responderam. */
export const search=async(q,show)=>{const got=[[],[]];let ok=0;
  const mix=()=>{const m=new Map;for(let i=0;i<12;i++)for(const l of got){const b=l[i];if(!b?.title)continue;const k=keyOf(b),o=m.get(k);if(!o)m.set(k,{...b});else for(const p of['pages','year','isbn'])o[p]||=b[p];if(o&&!o.curl){o.curl=b.curl;o.thumb=b.thumb}}return[...m.values()].slice(0,16)};
  await Promise.all([openLib,google].map(async(f,i)=>{try{got[i]=await f(q);ok++;show(mix())}catch{}}));return ok};
/* Tenta guardar a imagem da capa no aparelho; se o site não deixar, fica o endereço */
export const grab=async u=>{try{const r=await fetch(u,{signal:AbortSignal.timeout(15000)}),b=await r.blob();if(r.ok&&/^image/.test(b.type)&&b.size>900)return{cover:await b.arrayBuffer(),ctype:b.type}}catch{}return null};
