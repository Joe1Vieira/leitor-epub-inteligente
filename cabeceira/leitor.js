/* Leitor de EPUB e PDF, vindo da Estante */
import{$,el,toast,busy,all,put,one,del,P,savePos,wait}from'./base.js';
export const hooks={paint(){},closed(){},opened(){},quotes:()=>[],quote(){},typeQuote(){}};
/* EPUB */
const dec=s=>{try{return decodeURIComponent(s)}catch{return s}};
const join=(base,rel)=>{const o=base.split('/').slice(0,-1);for(const p of dec(rel).split('/')){if(p==='..')o.pop();else if(p&&p!=='.')o.push(p)}return o.join('/')};
const xml=s=>new DOMParser().parseFromString(s.replace(/^\uFEFF/,'').trim(),'application/xml');
const tag=(d,n)=>[...d.getElementsByTagNameNS('*',n)];
const VOID=/^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
const page=s=>new DOMParser().parseFromString(s.replace(/<([\w:-]+)((?:\s[^<>]*?)?)\/>/g,(m,t,a)=>VOID.test(t)?m:`<${t}${a}></${t}>`),'text/html');
const openZip=async buf=>{
  const zip=await JSZip.loadAsync(buf),low={};
  zip.forEach((p,f)=>low[p.toLowerCase()]=f);
  const get=p=>zip.file(p)||low[p.toLowerCase()]||null,str=async p=>{const f=get(p);return f?f.async('string'):null};
  const con=await str('META-INF/container.xml');if(!con)throw Error('Este arquivo não é um EPUB.');
  const opfP=dec(tag(xml(con),'rootfile')[0]?.getAttribute('full-path')||''),opfS=await str(opfP);if(!opfS)throw Error('O EPUB está incompleto.');
  const o=xml(opfS),man={};
  tag(o,'item').forEach(i=>man[i.getAttribute('id')]={p:join(opfP,i.getAttribute('href')||''),type:i.getAttribute('media-type')||'',pr:i.getAttribute('properties')||''});
  const spine=tag(o,'itemref').map(r=>man[r.getAttribute('idref')]).filter(x=>x&&get(x.p)).map(x=>({p:x.p,n:get(x.p)._data?.uncompressedSize||1000}));
  if(!spine.length)throw Error('Não achei texto dentro deste EPUB.');
  const enc=await str('META-INF/encryption.xml');
  if(enc){const l=new Set(tag(xml(enc),'CipherReference').map(c=>dec(c.getAttribute('URI')||'')));if(spine.some(s=>l.has(s.p)))throw Error('Este livro tem trava da loja (DRM) e só abre no aplicativo dela.')}
  const mt=n=>tag(o,n)[0]?.textContent.trim()||'';
  const cid=tag(o,'meta').find(m=>m.getAttribute('name')==='cover')?.getAttribute('content');
  const items=Object.values(man),cov=items.find(i=>/cover-image/.test(i.pr))||man[cid]||items.find(i=>/^image/.test(i.type)&&/cover|capa/i.test(i.p));
  return{get,str,spine,items,man,opf:o,title:mt('title'),author:tag(o,'creator').map(c=>c.textContent.trim()).join(', '),lang:mt('language'),cover:cov&&/^image/.test(cov.type)?cov:null}};
const toc=async z=>{
  const nav=z.items.find(i=>/\bnav\b/.test(i.pr)),out=[];
  if(nav){const d=page(await z.str(nav.p)||''),n=[...d.querySelectorAll('nav')].find(n=>/toc/.test(n.getAttribute('epub:type')||n.getAttribute('role')||''))||d.querySelector('nav');
    n?.querySelectorAll('a[href]').forEach(a=>{let k=-1,p=a;while(p&&p!==n){if(p.localName==='ol')k++;p=p.parentElement}out.push({t:a.textContent.trim(),h:a.getAttribute('href'),b:nav.p,k:Math.max(0,k)})})}
  if(!out.length){const nc=z.items.find(i=>/ncx/.test(i.type));
    if(nc){const d=xml(await z.str(nc.p)||'');tag(d,'navPoint').forEach(n=>{let k=0,p=n.parentElement;while(p){if(p.localName==='navPoint')k++;p=p.parentElement}
      out.push({t:tag(n,'text')[0]?.textContent.trim()||'',h:tag(n,'content')[0]?.getAttribute('src')||'',b:nc.p,k})})}}
  const r=out.map(x=>{const[f,a]=x.h.split('#'),p=f?join(x.b,f):x.b;return{t:x.t,k:x.k,a:a&&dec(a),s:z.spine.findIndex(s=>s.p===p)}}).filter(x=>x.s>=0&&x.t);
  return r.length?r:z.spine.map((s,i)=>({t:'Parte '+(i+1),k:0,s:i}))};
/* Do CSS do livro fica só o que dá sentido ao texto */
const KEEP=['font-style','font-weight','text-align','text-indent','font-variant','text-transform','vertical-align','margin-left'];
const bookCss=async z=>{let out='';
  for(const i of z.items.filter(i=>/css/.test(i.type))){try{const st=new CSSStyleSheet;st.replaceSync(await z.str(i.p)||'');
    for(const r of st.cssRules){if(!r.selectorText)continue;let d='';for(const k of KEEP){const v=r.style.getPropertyValue(k);if(v&&!(k==='text-align'&&/left|justify/.test(v)))d+=k+':'+v+';'}
      if(d)out+=r.selectorText.split(',').map(s=>'#txt '+s.trim()).join(',')+'{'+d+'}\n'}}catch{}}
  return out};
const css=el('style');document.head.append(css);

/* PDF: cada página é uma imagem desenhada na hora pelo PDF.js, carregado só quando precisa */
const isPdf=buf=>{let t='';for(const c of new Uint8Array(buf,0,Math.min(1024,buf.byteLength)))t+=String.fromCharCode(c);return t.includes('%PDF-')};
let lib=null;const pdfLib=()=>lib??=import('./lib/pdf/pdf.min.js').then(m=>{m.GlobalWorkerOptions.workerSrc=new URL('lib/pdf/pdf.worker.min.js',document.baseURI).href;return m}).catch(e=>{lib=null;throw Error('Não consegui carregar o leitor de PDF. Conecte à internet uma vez e tente de novo.')});
const openPdf=async(buf,dims)=>{
  const L=await pdfLib(),u=p=>new URL('lib/pdf/'+p,document.baseURI).href;let d;
  const job=L.getDocument({data:new Uint8Array(buf.slice(0)),isEvalSupported:false,cMapUrl:u('cmaps/'),cMapPacked:true,standardFontDataUrl:u('fontes/')});
  try{d=await job.promise}catch(e){job.destroy();throw Error(e.name==='PasswordException'?'Este PDF tem senha. Salve uma cópia sem senha e adicione de novo.':'Este PDF está com defeito e não abriu.')}
  if(!dims){dims=[];for(let i=1;i<=d.numPages;i++){const p=await d.getPage(i),v=p.getViewport({scale:1});dims.push(v.height/v.width);p.cleanup()}}
  const tc=new Map,items=async s=>{if(!tc.has(s)){const p=await d.getPage(s+1);tc.set(s,(await p.getTextContent()).items.filter(x=>x.str!=null))}return tc.get(s)};
  const str=x=>x.str+(x.hasEOL?' ':'');
  return{pdf:d,dims,spine:dims.map((_,i)=>({p:i,n:1})),lang:'',
    text:async s=>(await items(s)).map(str).join(''),
    rects:async(s,q,n)=>{const it=await items(s),t=it.map(str).join('').toLowerCase();let i=-1;for(let k=0;k<=n;k++)i=t.indexOf(q,i+1);if(i<0)return[];
      const v=(await d.getPage(s+1)).getViewport({scale:1}),out=[];let at=0;
      for(const x of it){const l=x.str.length,a=Math.max(0,i-at),b=Math.min(l,i+q.length-at);if(b>a&&l){const[,,,,e,f]=x.transform,h=x.height||10,c=v.convertToViewportRectangle([e+x.width*a/l,f-h*.22,e+x.width*b/l,f+h*.95]);
          out.push({left:Math.min(c[0],c[2])/v.width*100,top:Math.min(c[1],c[3])/v.height*100,width:Math.abs(c[2]-c[0])/v.width*100,height:Math.abs(c[3]-c[1])/v.height*100})}at+=str(x).length}
      return out}}};
const pdfToc=async z=>{const out=[];
  const walk=async(l,k)=>{for(const o of l||[]){try{const x=typeof o.dest==='string'?await z.pdf.getDestination(o.dest):o.dest;const s=x?typeof x[0]==='number'?x[0]:await z.pdf.getPageIndex(x[0]):-1;if(s>=0&&o.title.trim())out.push({t:o.title.trim(),k,s})}catch{}await walk(o.items,k+1)}};
  try{await walk(await z.pdf.getOutline(),0)}catch{}
  if(!out.length){z.plain=true;return z.spine.map((_,i)=>({t:'Página '+(i+1),k:0,s:i}))}return out};
const pdfCanvas=async(z,i,pw)=>{const p=await z.pdf.getPage(i+1),v=p.getViewport({scale:1}),vp=p.getViewport({scale:pw/v.width});
  const c=el('canvas',{width:Math.round(vp.width),height:Math.round(vp.height)}),task=p.render({canvasContext:c.getContext('2d'),viewport:vp});return{c,task}};
const pdfInfo=async(z,name)=>{let m={};try{m=(await z.pdf.getMetadata()).info||{}}catch{}
  const t=(m.Title||'').trim(),bad=t.length<3||/^(microsoft|untitled|sem t[ií]tulo|documento?\d*$)|\.\w{2,4}$/i.test(t);
  let cover=null;try{const{c,task}=await pdfCanvas(z,0,480);await task.promise;cover=await(await new Promise(ok=>c.toBlob(ok,'image/jpeg',.85))).arrayBuffer();c.width=0}catch{}
  return{title:bad?name.replace(/\.pdf$/i,'').replace(/_+/g,' ').trim()||'PDF':t,author:(m.Author||'').trim(),cover,ctype:'image/jpeg',dims:z.dims,pdf:true}};

/* Preferências */
let C={size:19,font:'literata',tone:'auto',at:0,lh:'1.6',align:'left',flow:'pagina'};
try{C={...C,...JSON.parse(localStorage.getItem('leitor-cfg')||'{}')}}catch{}
const FF={inter:'Inter,system-ui,sans-serif',literata:'Literata,Georgia,serif',atkinson:'"Atkinson Hyperlegible",Verdana,sans-serif',sistema:'system-ui,sans-serif'};
const applyCfg=()=>{
  for(const e of [$.rd,$.dToc,$.dFind,$.dCfg])e.dataset.tone=C.tone;$.rd.dataset.flow=C.flow;Object.assign($.txt.style,{fontSize:C.size+'px',fontFamily:FF[C.font],lineHeight:C.lh,textAlign:C.align});
  $.size.value=C.size;$.size.style.setProperty('--p',(C.size-14)/20);
  if(B)paint();
  document.querySelectorAll('[data-k] button').forEach(b=>b.setAttribute('aria-pressed',C[b.parentNode.dataset.k]===b.dataset.v));
  try{localStorage.setItem('leitor-cfg',JSON.stringify(C))}catch{}
  layout()};

const saveCfg=()=>{C.at=Date.now();applyCfg();};
/* Páginas do PDF na tela */
let Z=1,pd=0,pinch=null,zt,hl=null;const pool=new Map,fly=new Map;
const isP=()=>!!B?.z.pdf,box=i=>$.pdf.querySelector(`[data-i="${i}"]`);
const pdfWant=()=>{const n=B.z.dims.length;let l=[S];
  if(rolar()){const t=$.view.scrollTop,h=$.view.clientHeight;l=[];for(const e of $.pdf.children){const y=e.offsetTop;if(y>t+h)break;if(y+e.offsetHeight>=t)l.push(+e.dataset.i)}if(!l.length)l=[S]}
  return[l,[...l,l.at(-1)+1,l[0]-1].filter(i=>i>=0&&i<n)]};
const pdfPaint=(z,i,pw)=>{const o=pool.get(i);if(o&&o.pw>=pw&&o.pw<pw*2)return;const k=i+':'+pw;if(fly.has(k))return fly.get(k).p;
  const f={i,task:null,dead:false};f.p=(async()=>{try{const{c,task}=await pdfCanvas(z,i,pw);if(f.dead)return task.cancel();f.task=task;await task.promise;if(f.dead||B?.z!==z){c.width=0;return}
      const s=el('canvas',{width:24,height:32}),x=s.getContext('2d');x.drawImage(c,0,0,24,32);const d=x.getImageData(0,0,24,32).data;let w=0;for(let j=0;j<d.length;j+=4)if(Math.min(d[j],d[j+1],d[j+2])>170)w++;
      if(w>24*32*.6)c.className='x-pap';c.pw=pw;c.setAttribute('role','img');c.setAttribute('aria-label','Página '+(i+1));
      const old=pool.get(i);pool.set(i,c);const e=box(i);if(old){old.remove();old.width=0}e?.prepend(c)}catch(e){if(e.name!=='RenderingCancelledException')console.warn(e)}finally{fly.delete(k)}})();
  fly.set(k,f);return f.p};
const pdfDraw=async()=>{if(!isP())return;const me=++pd,z=B.z,[see,want]=pdfWant(),dpr=Math.min(3,devicePixelRatio||1),w=parseFloat($.pdf.style.getPropertyValue('--w'));
  pool.forEach((c,i)=>{if(!want.includes(i)){c.remove();c.width=0;pool.delete(i)}});
  fly.forEach(f=>{if(!want.includes(f.i)){f.dead=true;f.task?.cancel()}});
  for(const i of want){if(me!==pd||B?.z!==z)return;const vis=see.includes(i);await pdfPaint(z,i,Math.round(Math.min(w*dpr*(vis?Z:1),Math.sqrt((vis?8e6:3e6)/z.dims[i]))))}};
const pdfLayout=()=>{const z=B.z,r=rolar(),v=$.view,w=v.clientWidth,h=v.clientHeight,key=r?'r':'p'+S;if(!w||!h)return;
  if(z.key!==key){z.key=key;const x=v.scrollLeft;$.pdf.replaceChildren(...(r?z.dims.map((_,i)=>i):[S]).map(i=>{const e=el('div',{className:'x-pg'});e.dataset.i=i;e.style.aspectRatio='1/'+z.dims[i];if(pool.has(i))e.append(pool.get(i));return e}));z.nx=x}
  $.pdf.style.setProperty('--w',(r?Math.min(w,900):Math.min(w,h/z.dims[S]))+'px');$.pdf.style.setProperty('--z',Z);
  if(r){const e=box(S);v.scrollTop=e.offsetTop+F*e.offsetHeight}else if(z.nx!=null){v.scrollTop=0;v.scrollLeft=z.nx}
  z.nx=null;pg=0;pgs=1;zoomUi();status();pdfDraw()};
const pdfRead=()=>{const v=$.view,t=v.scrollTop+2;if(v.scrollTop+v.clientHeight>=v.scrollHeight-3){S=B.z.dims.length-1;F=1;return}
  let e=$.pdf.children[0];for(const x of $.pdf.children){if(x.offsetTop>t)break;e=x}S=+e.dataset.i;F=Math.max(0,Math.min(1,(v.scrollTop-e.offsetTop)/e.offsetHeight))};
const zoomUi=()=>{$.zoom.value=Z*100;$.zoom.style.setProperty('--p',(Z-1)/3);$.zn.textContent=Math.round(Z*100)+'%'};
const setZ=(n,x,y)=>{if(!isP())return;const v=$.view,q=v.getBoundingClientRect();x??=q.left+q.width/2;y??=q.top+q.height/2;n=Math.max(1,Math.min(4,n));if(n<1.04)n=1;
  const e=document.elementsFromPoint(x,y).find(k=>k.classList.contains('x-pg'))||box(S)||$.pdf.firstChild,a=e.getBoundingClientRect(),u=(x-a.left)/a.width,t=(y-a.top)/a.height;
  Z=n;$.pdf.style.setProperty('--z',Z);const b=e.getBoundingClientRect();v.scrollLeft+=b.left+u*b.width-x;v.scrollTop+=b.top+t*b.height-y;
  zoomUi();clearTimeout(zt);zt=setTimeout(()=>{if(!isP())return;P[B.id].z=Z;savePos(B.id);pdfDraw()},180)};
const pdfGo=async(s,f,hit)=>{const z=B.z;S=s;F=rolar()?f:0;B.ready=true;$.pdf.querySelectorAll('i').forEach(e=>e.remove());pdfLayout();keep();
  if(!hit)return;const l=await z.rects(s,hit.q,hit.n),e=B?.z===z&&box(s);if(!e||!l.length)return;
  e.append(...l.map(r=>{const m=el('i');for(const k in r)m.style[k]=r[k]+'%';return m}));e.querySelector('i').scrollIntoView({block:'center',inline:'center'});if(rolar()){pdfRead();keep()}};
const pdfEnd=()=>{pd++;clearTimeout(zt);fly.forEach(f=>{f.dead=true;f.task?.cancel()});pool.forEach(c=>c.width=0);pool.clear();$.pdf.replaceChildren();$.pdf.hidden=true;for(const e of[$.rd,$.dCfg])e.classList.remove('x-pdf');$.cfgt.textContent='Letra e página'};
/* Leitura */
let B=null,S=0,F=0,pg=0,pgs=1,W=0,GAP=44,urls=[],tk=0,words=0;
const rolar=()=>C.flow==='rolar';
const xOf=r=>r.left-$.txt.getBoundingClientRect().left;
const layout=()=>{
  if(!B)return;if(isP()){if(B.ready)pdfLayout();return}const w=$.view.clientWidth,h=$.view.clientHeight;if(!w||!h)return;
  $.view.style.setProperty('--vh',(h-8)+'px');W=w-GAP;
  const t=$.txt.style;t.marginLeft=t.marginRight=GAP/2+'px';
  if(rolar()){Object.assign(t,{width:'auto',height:'auto',columnWidth:'auto',columnGap:'normal'});$.view.scrollTop=F*Math.max(0,$.view.scrollHeight-h)}
  else{$.view.scrollTop=0;Object.assign(t,{width:W+'px',height:h+'px',columnWidth:W+'px',columnGap:GAP+'px',columnFill:'auto'});
    const e=$.txt.lastElementChild;pgs=e?Math.max(1,Math.floor((xOf(e.getBoundingClientRect())+2)/(W+GAP))+1):1;
    pg=Math.min(pgs-1,Math.floor(F*pgs+1e-6));move(false)}
  status()};
const move=an=>{$.txt.style.transition=an?'':'none';$.txt.style.transform=`translateX(${-pg*(W+GAP)}px)`};
const here=()=>{let l=null;const v=$.view.getBoundingClientRect();
  for(const t of B.toc){if(t.s>S)continue;
    if(t.s===S&&t.a){const r=$.txt.querySelector('[id="'+CSS.escape('user-content-'+t.a)+'"]')?.getBoundingClientRect();
      if(r&&(rolar()?r.top>v.top+v.height/2:Math.floor((xOf(r)+2)/(W+GAP))>pg))continue}
    l=t}return l};
const label=()=>B.z.plain?B.title:here()?.t||B.title;
const pct=()=>{const z=B.z.spine,tot=z.reduce((a,x)=>a+x.n,0),f=rolar()?F:(pg+1)/pgs;return(z.slice(0,S).reduce((a,x)=>a+x.n,0)+f*z[S].n)/tot};
const hasMark=m=>m.s===S&&(isP()||rolar()?Math.abs(m.f-F)<.02:Math.floor(m.f*pgs+1e-6)===pg);
const status=()=>{
  const p=pct(),left=Math.ceil(words*(1-(rolar()?F:pg/pgs))/220);
if(B.ready&&P[B.id].r)P[B.id].pct=p;  $.pos.value=p*1000;$.pos.style.setProperty('--p',p);$.ttl.textContent=label();
  $.fl.textContent=isP()?`${S+1} de ${B.z.spine.length}`:rolar()?'':`${pg+1} de ${pgs}`;$.time.textContent=left>1?left+' min':'1 min';$.fr.textContent=Math.floor(p*100+1e-6)+'%';
  $.more.hidden=isP()||S>=B.z.spine.length-1;
  $.mark.setAttribute('aria-pressed',(P[B.id].marks||[]).some(hasMark))};
const keep=()=>{Object.assign(P[B.id],{s:S,f:F,pct:pct(),r:Date.now()});savePos(B.id);B.moved=true;status()};
const clean=(doc,base)=>{
  doc.querySelectorAll('image').forEach(i=>{const s=i.closest('svg'),n=doc.createElement('img');n.setAttribute('src',i.getAttribute('xlink:href')||i.getAttribute('href')||'');(s||i).replaceWith(n)});
  doc.querySelectorAll('img').forEach(i=>{i.dataset.z=join(base,i.getAttribute('src')||'');i.removeAttribute('src');i.removeAttribute('srcset')});
  return DOMPurify.sanitize(doc.body.innerHTML,{RETURN_DOM_FRAGMENT:true,SANITIZE_NAMED_PROPS:true,FORBID_TAGS:['style','form','input','button','textarea','select','video','audio','dialog'],FORBID_ATTR:['style','background']})};
const rangeOf=(q,n=0)=>{const w=document.createTreeWalker($.txt,4),ns=[];let k,at=0,all='';while(k=w.nextNode()){ns.push([at,k]);at+=k.length;all+=k.data}
  let i=-1;for(let j=0;j<=n;j++){i=all.toLowerCase().indexOf(q,i+1);if(i<0)return null}
  const spot=x=>{let r=ns[0];for(const y of ns)if(y[0]<=x)r=y;else break;return[r[1],Math.min(x-r[0],r[1].length)]},g=document.createRange(),e=spot(i+q.length-1);g.setStart(...spot(i));g.setEnd(e[0],e[1]+1);return g};
/* Trechos guardados aparecem grifados no texto */
const markQuotes=()=>{if(!B||isP())return;try{CSS.highlights.delete('trecho');const g=hooks.quotes(B.id).filter(q=>q.raw&&q.s===S).map(q=>rangeOf(q.raw.toLowerCase())).filter(Boolean);if(g.length)CSS.highlights.set('trecho',new Highlight(...g))}catch{}};
const go=async(s,f=0,a=null,hit=null)=>{
  const me=++tk,z=B.z;s=Math.max(0,Math.min(z.spine.length-1,s));
  if(z.pdf)return pdfGo(s,f,hit);
  if(s!==S||!B.ready){
    const base=z.spine[s].p,frag=clean(page(await z.str(base)||''),base);if(me!==tk||!B)return;
    const nu=[];
    await Promise.all([...frag.querySelectorAll('img')].map(async i=>{const fl=z.get(i.dataset.z);if(!fl)return i.remove();
      const ty=z.items.find(x=>x.p===i.dataset.z)?.type||'image/jpeg',u=URL.createObjectURL(new Blob([await fl.async('arraybuffer')],{type:ty}));nu.push(u);i.src=u;try{await i.decode()}catch{}}));
    if(me!==tk||!B)return nu.forEach(URL.revokeObjectURL);
    urls.forEach(u=>URL.revokeObjectURL(u));urls=nu;
    const cap=B.toc.some(t=>t.s===s&&!t.a)&&[...frag.querySelectorAll('p')].slice(0,8).find(p=>p.textContent.trim().length>140);
    if(cap&&/^\s*\p{L}/u.test(cap.textContent)&&!cap.querySelector('img'))cap.dataset.cap='';
    words=frag.textContent.split(/\s+/).length;
    frag.append(el('span',{style:'display:inline-block;width:1px;height:1px'}));
    $.txt.replaceChildren(frag);S=s;B.ready=true}
  try{CSS.highlights?.delete('achado')}catch{}
  F=f;layout();
  let r=null;
  if(a)r=$.txt.querySelector('[id="'+CSS.escape('user-content-'+a)+'"]')?.getBoundingClientRect();
  if(hit){const g=rangeOf(hit.q,hit.n);if(g){r=g.getBoundingClientRect();try{CSS.highlights.set('achado',new Highlight(g))}catch{}}}
  markQuotes();
  if(r){if(rolar()){$.view.scrollTop+=r.top-$.view.getBoundingClientRect().top-30;readScroll()}else{pg=Math.max(0,Math.min(pgs-1,Math.floor((xOf(r)+2)/(W+GAP))));F=pg/pgs;move(false)}}
  keep()};
const readScroll=()=>{if(isP())return pdfRead();const m=$.view.scrollHeight-$.view.clientHeight;F=m>0?Math.min(1,$.view.scrollTop/m):0};
const turn=d=>{
  if(!B)return;
  if(rolar()){$.view.scrollBy({top:d*$.view.clientHeight*.88,behavior:'smooth'});return}
  const n=pg+d;
  if(n>=0&&n<pgs){pg=n;F=pg/pgs;move(true);keep()}
  else if(n<0&&S>0)go(S-1,1);
  else if(n>=pgs){if(S<B.z.spine.length-1)go(S+1,0);else toast('Você chegou ao fim do livro.')}};
/* Tela acesa durante a leitura e cor da barra do celular */
let lock=null;const awake=async()=>{try{if(B&&!lock){lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>lock=null)}}catch{}};
const isDark=()=>document.documentElement.hasAttribute('data-dark');
const bar=c=>document.querySelector('meta[name=theme-color]').content=c;
const paint=()=>{if(B)bar(getComputedStyle($.rd).backgroundColor);else hooks.paint()};
const open=async(b,at=null)=>{
  toast('Abrindo o livro…',0);
  try{const f=await one('files',b.id);if(!f)throw Error('Não achei o arquivo deste livro. Adicione de novo.');const pf=isPdf(f.file),z=pf?await openPdf(f.file,b.dims):await openZip(f.file);const t=await(pf?pdfToc:toc)(z);css.textContent=pf?'':await bookCss(z);
    if(pf){Z=P[b.id]?.z||1;$.pdf.hidden=false;$.rd.classList.add('x-pdf');$.dCfg.classList.add('x-pdf');$.cfgt.textContent='Página'}
    B={id:b.id,title:b.title,z,toc:t};P[b.id]??={id:b.id,marks:[]};P[b.id].title=b.title;
    $.txt.lang=z.lang||'pt';$.lib.hidden=true;$.rd.hidden=false;$.rd.classList.remove('x-off');$.qr.replaceChildren();$.qn.textContent='';$.q.value='';
    S=0;hooks.opened(b.id);if(at)await go(at.s,at.f||0,null,at.q?{q:at.q.toLowerCase(),n:0}:null);else await go(P[b.id].s||0,P[b.id].f||0);if(B)B.moved=false;$.view.focus({preventScroll:true});busy(false);try{localStorage.setItem('aberto',b.id)}catch{}awake();paint()}
  catch(e){close();toast(e.message&&!/zip|undefined|null/i.test(e.message)?e.message:'Não consegui abrir este arquivo.')}};
const close=()=>{tk++;const od=B?.z.pdf,oid=B?.id;B=null;pdfEnd();od?.loadingTask.destroy();try{localStorage.removeItem('aberto')}catch{}lock?.release?.();lock=null;urls.forEach(u=>URL.revokeObjectURL(u));urls=[];$.txt.replaceChildren();$.rd.hidden=true;$.lib.hidden=false;if(oid)hooks.closed(oid);paint()};


/* Toques e botões */
$.back.onclick=close;$.more.onclick=()=>go(S+1,0);
let sx=0,sy=0,swiped=0,tapped=0;
const dist=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
$.view.addEventListener('touchmove',e=>{if(!isP()||e.touches.length!==2||!pinch?.d)return;e.preventDefault();setZ(pinch.z*dist(e)/pinch.d,(e.touches[0].clientX+e.touches[1].clientX)/2,(e.touches[0].clientY+e.touches[1].clientY)/2)},{passive:false});
$.view.addEventListener('touchstart',e=>{pinch=isP()&&e.touches.length===2?{d:dist(e),z:Z}:null;sx=e.touches[0].clientX;sy=e.touches[0].clientY},{passive:true});
$.view.addEventListener('touchend',e=>{if(pinch){swiped=Date.now();return}if(isP()&&Z>1)return;const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;if(rolar()||getSelection().toString())return;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5){swiped=Date.now();turn(dx<0?1:-1)}},{passive:true});
$.view.addEventListener('click',e=>{
  if(!B||Date.now()-swiped<400||e.target===$.more)return;
  const a=e.target.closest('a');
  if(a&&$.txt.contains(a)){const h=a.getAttribute('href')||'';if(/^https?:/i.test(h)){a.target='_blank';a.rel='noopener';return}
    e.preventDefault();if(!h||/^\w+:/.test(h))return;const[f,i]=h.split('#'),p=f?join(B.z.spine[S].p,f):B.z.spine[S].p,s=B.z.spine.findIndex(x=>x.p===p);if(s>=0)go(s,0,i&&dec(i));return}
  if(getSelection().toString())return;
  const x=e.clientX/innerWidth;if(isP()&&(rolar()||x>=.28&&x<=.72)){if(Date.now()-tapped<320){tapped=0;$.rd.classList.toggle('x-off');setZ(Z>1?1:2,e.clientX,e.clientY);return}tapped=Date.now()}if(!rolar()&&x<.28)turn(-1);else if(!rolar()&&x>.72)turn(1);else $.rd.classList.toggle('x-off')});
let st,sd=0;$.view.addEventListener('scroll',()=>{if(!B||!rolar())return;if(isP()&&!sd)sd=setTimeout(()=>{sd=0;pdfDraw()},120);clearTimeout(st);st=setTimeout(()=>{if(B&&rolar()){readScroll();keep()}},150)},{passive:true});
addEventListener('keydown',e=>{if(!B||document.querySelector('dialog[open]')||e.target.matches('input,button'))return;
  if(['ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();turn(1)}else if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();turn(-1)}else if(e.key==='Escape')close()});
$.pos.oninput=()=>{$.pos.style.setProperty('--p',$.pos.value/1000);$.fr.textContent=Math.floor($.pos.value/10)+'%'};
$.pos.onchange=()=>{const z=B.z.spine;let x=$.pos.value/1000*z.reduce((a,b)=>a+b.n,0),s=0;while(s<z.length-1&&x>=z[s].n)x-=z[s++].n;go(s,Math.min(1,x/z[s].n))};
const snip=()=>{const v=$.view.getBoundingClientRect();for(const p of $.txt.querySelectorAll('p,h1,h2,h3,li,blockquote,div')){const r=p.getBoundingClientRect(),t=p.textContent.trim();if(t&&r.width&&(rolar()?r.bottom>v.top+10:r.right>v.left+10))return t.slice(0,90)}return''};
$.mark.onclick=async()=>{const b=B,at=S,tx=isP()?(await b.z.text(S)).trim().slice(0,90):'';if(B!==b||S!==at)return;const p=P[B.id];p.marks??=[];const had=p.marks.some(hasMark);p.marks=had?p.marks.filter(m=>!hasMark(m)):[...p.marks,isP()?{s:S,f:F,l:'Página '+(S+1),t:tx}:{s:S,f:F,l:label(),t:snip()}];savePos(B.id);status();toast(had?'Marcador removido.':'Página marcada.',1800)};
let tab='toc';
const list=()=>{document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===tab));
  const cur=here();
  const go2=(...a)=>()=>{$.dToc.close();go(...a)};
  const it=tab==='toc'?B.toc.map(t=>{const b=el('button',{textContent:t.t,'aria-current':t===cur,onclick:go2(t.s,0,t.a)});b.style.paddingLeft=4+t.k*18+'px';return b})
    :[...(P[B.id].marks||[])].sort((a,b)=>a.s-b.s||a.f-b.f).map(m=>el('button',{onclick:go2(m.s,m.f)},el('small',{textContent:m.l}),m.t||'Página marcada'));
  $.ls.replaceChildren(...(it.length?it:[el('p',{textContent:'Nenhuma página marcada. Use a fitinha no topo da leitura para guardar uma.'})]))};
$.tabs.onclick=e=>{if(e.target.dataset.t){tab=e.target.dataset.t;list()}};
$.toc.onclick=()=>{list();$.dToc.showModal();$.ls.querySelector('[aria-current=true]')?.scrollIntoView({block:'center'})};
$.find.onclick=()=>{$.dFind.showModal();$.q.focus()};
$.qf.onsubmit=async e=>{e.preventDefault();const q=$.q.value.trim().toLowerCase(),b=B;if(q.length<2)return;$.q.blur();$.qr.replaceChildren();$.qn.textContent='Procurando…';
  let n=0,some=false;const MAX=100;
  for(let s=0;s<b.z.spine.length&&n<MAX;s++){
    const x=b.z.pdf?await b.z.text(s):clean(page(await b.z.str(b.z.spine[s].p)||''),b.z.spine[s].p).textContent;if(x.trim())some=true;if(B!==b||$.q.value.trim().toLowerCase()!==q)return;
    const lw=x.toLowerCase();let i=-1,k=0,nm=b.z.pdf?'Página '+(s+1):b.toc.filter(t=>t.s<=s).pop()?.t||'';
    while((i=lw.indexOf(q,i+1))>=0&&n<MAX){const m=k++;n++;$.qr.append(el('button',{onclick:()=>{$.dFind.close();go(s,0,null,{q,n:m})}},el('small',{textContent:nm}),(i>40?'…':'')+x.slice(Math.max(0,i-40),i),el('mark',{textContent:x.slice(i,i+q.length)}),x.slice(i+q.length,i+q.length+60)+'…'))}}
  $.qn.textContent=n?(n>=MAX?'Primeiros 100 trechos':n===1?'1 trecho':n+' trechos'):b.z.pdf&&!some?'As páginas deste PDF são fotos, sem texto para buscar.':'Nada encontrado.'};
$.zoom.oninput=()=>setZ($.zoom.value/100);
$.cfg.onclick=()=>$.dCfg.showModal();
$.size.oninput=()=>{C.size=+$.size.value;saveCfg()};
$.dCfg.addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(!b)return;const k=b.parentNode.dataset.k;if(k==='flow'&&B&&C.flow!==b.dataset.v&&!rolar())F=pg/pgs;C[k]=b.dataset.v;saveCfg()});
const TN={claro:'Claro',sepia:'Sépia',escuro:'Escuro',preto:'Preto'};
$.sun.onclick=()=>{const k=Object.keys(TN),dark=isDark();
  C.tone=C.tone==='auto'?(dark?'claro':'sepia'):k[(k.indexOf(C.tone)+1)%4];saveCfg();toast(TN[C.tone],1200)};
const ro=new ResizeObserver(()=>layout());ro.observe($.view);
document.fonts?.addEventListener?.('loadingdone',()=>{if(!isP())layout()});
addEventListener('visibilitychange',()=>{if(document.hidden){if(B)put('pos',P[B.id])}else awake()});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>paint());


/* Guardar um trecho */
const picked=()=>{const s=getSelection();if(!B||isP()||!s.rangeCount||s.isCollapsed)return null;const g=s.getRangeAt(0);return $.txt.contains(g.commonAncestorContainer)&&s.toString().trim()?g:null};
document.addEventListener('selectionchange',()=>{$.sel.hidden=!picked()});
$.sel.addEventListener('pointerdown',e=>e.preventDefault());
$.sel.onclick=()=>{const g=picked();if(!g)return;const t=getSelection().toString().replace(/\s*\n\s*/g,'\n').trim(),raw=g.toString();getSelection().removeAllRanges();$.sel.hidden=true;hooks.quote(B.id,{t,raw,s:S,f:rolar()?F:pg/pgs,l:label()});markQuotes()};
$.qadd.onclick=()=>hooks.typeQuote(B.id,{p:S+1,s:S,f:F});

export{open,close,openZip,openPdf,isPdf,pdfInfo,applyCfg,isDark,bar};
export const cfg=()=>C;export const setCfg=c=>{C={...C,...c};applyCfg()};export const reading=()=>B;
