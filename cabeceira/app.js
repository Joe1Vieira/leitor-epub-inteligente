import{$,el,toast,busy,all,put,one,del,P,onPos}from'./base.js';
import{hooks,open,openZip,openPdf,isPdf,pdfInfo,applyCfg,setCfg,cfg,isDark,bar,reading}from'./leitor.js';
import{search,grab,norm,keyOf}from'./busca.js';
import{inClaude,downloads,askBooks,canWeb,pushBook,pushPos,dropBook,sync,storeCover,dropCover}from'./nuvem.js';

/* ---------- Dados ---------- */
const L=new Map;
const ST={quero:'Quero ler',lendo:'Lendo',lido:'Lido',parei:'Parei'};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const day=(d=new Date)=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const at=s=>new Date(s+'T12:00');
const daysTo=s=>Math.round((at(s)-at(day()))/864e5);
const short=s=>at(s).toLocaleDateString('pt-BR',{day:'numeric',month:'short',...(s.slice(0,4)===day().slice(0,4)?{}:{year:'numeric'})}).replace('.','');
const pl=(n,a,b)=>n.toLocaleString('pt-BR')+' '+(n===1?a:b);
const save=async b=>{b.mod=Date.now();L.set(b.id,b);const ok=await put('books',b);pushBook(b);if(b.cover&&!b.asset)storeCover(b).then(y=>{if(y&&L.get(b.id)===b){b.mod=Date.now();put('books',b);pushBook(b)}});if(!ok&&!inClaude)toast('O celular não deixou guardar. Veja se tem espaço livre.',8000);return ok};
const make=o=>({title:'',author:'',pages:null,year:null,isbn:'',own:false,status:'quero',stars:0,note:'',start:'',end:'',page:0,loan:null,hist:[],quotes:[],added:Date.now(),...o});
const list=()=>[...L.values()];
const frac=b=>b.status==='lido'?1:b.file?(P[b.id]?.pct||0):b.pages?Math.min(1,(b.page||0)/b.pages):0;
const setSt=(b,s)=>{b.status=s;if(s==='lendo'&&!b.start)b.start=day();if(s==='lido'&&!b.end)b.end=day();if(s!=='lido')b.end=''};
const people=()=>[...new Set(list().flatMap(b=>[b.loan,...b.hist]).filter(Boolean).map(l=>l.who))].sort((a,b)=>a.localeCompare(b,'pt'));

/* ---------- Capas e lombadas ---------- */
const urls=new Map,HUE=[[222,62],[8,68],[322,48],[168,56],[26,66],[250,44],[196,64],[345,58]];
const num=t=>{let h=2166136261;for(const c of t)h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>15;h=Math.imul(h,2246822507);h^=h>>>13;return h>>>0};
const urlOf=b=>{if(!b.cover)return b.asset?'/_blob/'+b.asset:b.thumb&&!b.id?b.thumb:b.curl||'';let u=urls.get(b.id);if(!u||u.c!==b.cover){if(u)URL.revokeObjectURL(u.u);urls.set(b.id,u={c:b.cover,u:URL.createObjectURL(new Blob([b.cover],{type:b.ctype}))})}return u.u};
const hue=b=>b.tint||HUE[num(b.title)%HUE.length];
const face=b=>{const text=()=>{const[h,s]=HUE[num(b.title)%HUE.length],e=el('span',{className:'x-face'},el('span',{textContent:b.title.length>70?b.title.slice(0,68)+'…':b.title}),el('small',{textContent:b.author||''}));e.classList.add('k'+(num(b.title)>>>4)%5);e.style.setProperty('--a',`hsl(${h} ${s}% 32%)`);e.style.setProperty('--b',`hsl(${(h+(num(b.title)%2?38:180))%360} ${s}% 58%)`);return e};
  const u=urlOf(b);if(!u)return text();const i=el('img',{alt:'',loading:'lazy',src:u});i.onerror=()=>i.replaceWith(text());return i};
const cv=(b,p={})=>el('span',{className:'cv',...p},face(b));
/* Cor da lombada: a que mais aparece na capa */
const tintOf=async b=>{if(!b.cover)return null;try{const m=await createImageBitmap(new Blob([b.cover],{type:b.ctype})),c=el('canvas',{width:24,height:36}),x=c.getContext('2d');x.drawImage(m,0,0,24,36);const d=x.getImageData(0,0,24,36).data,k=Array.from({length:12},()=>[0,0]);
    for(let i=0;i<d.length;i+=4){const[r,g,l]=[d[i]/255,d[i+1]/255,d[i+2]/255],M=Math.max(r,g,l),q=M-Math.min(r,g,l);if(q<.08)continue;const a=((M===r?(g-l)/q:M===g?2+(l-r)/q:4+(r-g)/q)*60+360)%360,z=k[Math.floor(a/30)%12];z[0]+=q;z[1]+=q*a}
    const t=k.reduce((a,z)=>z[0]>a[0]?z:a);return t[0]>12?[Math.round(t[1]/t[0]),62]:[220,8]}catch{return null}};
const FONT=['400 1.16em var(--serif)','600 .95em Literata','600 .98em "Inter Tight"','700 .92em "Atkinson Hyperlegible"','600 1em var(--ui)'];
const spine=(b,min,max,onclick,label)=>{const n=num(b.title+b.author),[h,s]=hue(b),light=n%4===0,e=el('button',{className:'spine',onclick,'aria-label':label||b.title},el('b',{textContent:b.title}),el('small',{textContent:(b.author||'').split(',')[0].split(' ').pop()}));
  const t=Math.round(Math.max(min,Math.min(max,(b.pages||220)/9)));Object.assign(e.style,{height:t+'px',width:76+n%21+'%',marginLeft:(n>>5)%5+'%',font:FONT[(n>>3)%FONT.length]});
  e.style.setProperty('--sb',light?`hsl(${h} ${s}% 82%)`:`hsl(${h} ${s}% 33%)`);if(light)e.style.setProperty('--sc','#17213a');return e};

/* ---------- Navegação ---------- */
const ic=d=>{const t=document.createElement('template');t.innerHTML=`<svg class="x-i" viewBox="0 0 24 24"><path d="${d}"/></svg>`;return t.content.firstChild};
let tab='inicio',filter='todos',year=+day().slice(0,4);
const paint=()=>{if(!reading())bar(getComputedStyle(tab==='inicio'?$.room:document.body).backgroundColor)};
const go=t=>{tab=t;for(const v of document.querySelectorAll('.view'))v.hidden=v.id!=='v-'+t;for(const b of $.nav.children)b.dataset.go===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');scrollTo(0,0);draw()};
$.nav.onclick=e=>{const b=e.target.closest('[data-go]');if(b)go(b.dataset.go)};
const draw=()=>{({inicio:home,livros:shelf,emprestados:loans,trechos:quotes,diario:diary})[tab]();paint()};
const btn=(t,f,c='soft')=>el('button',{textContent:t,className:c,onclick:f});
const nil=(h,p,...b)=>el('div',{className:'nil'},el('h2',{textContent:h}),el('p',{textContent:p}),el('div',{className:'btns'},...b));

/* ---------- Início ---------- */
const recent=b=>Math.max(P[b.id]?.r||0,b.mod||0,b.added||0);
const setPage=b=>small('Em que página você parou?',(f,done)=>{const i=el('input',{className:'inp',type:'number',inputMode:'numeric',min:0,value:b.page||'','aria-label':'Página em que parou'}),t=el('input',{className:'inp',type:'number',inputMode:'numeric',min:1,value:b.pages||'',id:'ptot'});
  f.append(el('p',{className:'dim',textContent:b.title,style:'margin:4px 0 14px'}),i);if(!b.pages)f.append(el('label',{htmlFor:'ptot',textContent:'Quantas páginas o livro tem'}),t);
  done('Guardar página',async()=>{b.page=Math.max(0,+i.value||0);if(!b.pages&&+t.value)b.pages=+t.value;if(b.status!=='lendo')setSt(b,'lendo');if(b.pages&&b.page>=b.pages){setSt(b,'lido');toast('Livro terminado. Foi para o seu diário.')}await save(b);refresh()});return i});
const cont=b=>b.file?btn('Continuar lendo',()=>openBook(b),'x-main'):btn('Anotar página',()=>setPage(b),'x-main');
const where=b=>b.file?Math.floor(frac(b)*100)+'% lido':b.pages?`Página ${b.page||0} de ${b.pages}`:b.page?'Página '+b.page:'Ainda sem página anotada';
const openBook=async(b,p)=>{if(!await one('files',b.id))return small('O arquivo não está neste aparelho',(f,done)=>{f.append(el('p',{textContent:`Escolha de novo o arquivo de "${b.title}". Sua página, os marcadores e os trechos continuam guardados.`}));done('Escolher arquivo',()=>pick(b))});for(const d of document.querySelectorAll('dialog[open]'))d.close();open(b,p)};
const home=()=>{
  const l=list(),now=l.filter(b=>b.status==='lendo').sort((a,b)=>recent(b)-recent(a));
  $.none.hidden=now.length>0;$.none.firstChild.textContent=l.length?'Nenhum livro aberto agora':'O que você está lendo?';
  $.pile.replaceChildren(...now.slice(0,5).map((b,i)=>{const s=spine(b,44,66,()=>bookPage(b),b.title+', '+where(b));if(frac(b)>0&&i===0)s.append(el('i'));return s}));
  const out=[];
  if(now.length)out.push(el('section',{className:'sec',style:'padding-top:12px'},...now.map(b=>{const f=frac(b),t=el('i');t.style.width=f*100+'%';
    return el('div',{className:'now'},el('button',{className:'cv',onclick:()=>bookPage(b),'aria-label':'Ver '+b.title},face(b)),el('div',{},el('h3',{textContent:b.title}),el('div',{className:'track'},t),el('p',{className:'dim',textContent:where(b)}),el('div',{className:'btns'},cont(b))))})));
  const ln=l.filter(b=>b.loan).sort(byLoan);
  if(ln.length)out.push(el('section',{className:'sec'},el('h2',{textContent:'Emprestados'}),...ln.slice(0,3).map(loanRow),ln.length>3?btn('Ver todos',()=>go('emprestados')):null));
  const qs=l.flatMap(b=>b.quotes.map(q=>[b,q]));
  if(qs.length){const[b,q]=qs[num(day())%qs.length];out.push(el('section',{className:'sec'},el('h2',{textContent:'Um trecho que você guardou'}),quoteRow(b,q)))}
  const w=l.filter(b=>b.status==='quero').sort((a,b)=>b.added-a.added);
  if(w.length)out.push(el('section',{className:'sec'},el('h2',{textContent:'Para ler depois'}),el('div',{className:'grid'},...w.slice(0,6).map(gridBook)),w.length>6?el('div',{className:'btns',style:'margin-top:20px'},btn('Ver todos',()=>{filter='quero';go('livros')})):null));
  if(!l.length)out.push(nil('Comece pelos títulos','Digite o nome de um livro e ele entra com autor e número de páginas. Se você usava a Estante, traga sua cópia de lá.',btn('Trazer cópia da Estante',()=>pick())));
  const ios=!inClaude&&/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone;
  if(ios)out.push(el('section',{className:'sec'},el('h2',{textContent:'Instale antes de adicionar livros'}),el('p',{textContent:'No Safari, toque em Compartilhar e em "Adicionar à Tela de Início". Depois abra pelo ícone novo. O que você coloca aqui no Safari não aparece no aplicativo instalado.'})));
  $.home.replaceChildren(...out)};

/* ---------- Livros ---------- */
const gridBook=b=>el('button',{className:'bk',onclick:()=>bookPage(b),'aria-label':b.title+(b.author?', de '+b.author:'')},el('span',{className:'cv'},face(b),b.loan?el('span',{className:'tag',textContent:(b.loan.out?'Com ':'De ')+b.loan.who}):null),el('span',{className:'t',textContent:b.title}),b.stars?el('span',{className:'stars',textContent:'★'.repeat(b.stars)}):null);
const FL={todos:['Todos',()=>true],...Object.fromEntries(Object.entries(ST).map(([k,v])=>[k,[v,b=>b.status===k]])),tenho:['Tenho',b=>b.own],arquivo:['Com arquivo',b=>b.file]};
const shelf=()=>{const l=list(),q=norm($.fs.value);
  $.fs.hidden=$.chips.hidden=!l.length;
  $.chips.replaceChildren(...Object.entries(FL).map(([k,[n,f]])=>[k,n,l.filter(f).length]).filter(x=>x[2]||x[0]==='todos'||x[0]===filter).map(([k,n,c])=>el('button',{textContent:`${n} ${c}`,'aria-pressed':k===filter,onclick:()=>{filter=k;shelf()}})));
  const r=l.filter(FL[filter][1]).filter(b=>!q||norm(b.title+' '+b.author).includes(q)).sort((a,b)=>b.added-a.added);
  $.grid.replaceChildren(...r.map(gridBook));
  $.gnil.replaceChildren(...(r.length?[]:[l.length?q?nil('Nenhum livro com esse nome','Ele não está entre os seus. Quer adicionar?',btn('Procurar e adicionar',()=>addDlg($.fs.value),'x-main')):nil('Nada por aqui','Mude a situação de um livro na página dele e ele aparece nesta lista.'):nil('Sua estante está vazia','Adicione os livros que você tem, já leu ou quer ler.',btn('Adicionar livro',()=>addDlg(),'x-main'))]))};
$.fs.oninput=shelf;

/* ---------- Empréstimos ---------- */
const byLoan=(a,b)=>(a.loan.due||'9999').localeCompare(b.loan.due||'9999')||a.loan.when.localeCompare(b.loan.when);
const loanText=l=>{const n=-daysTo(l.when),base=(l.out?'Está com ':'É de ')+l.who+(n>0?`, há ${pl(n,'dia','dias')}`:n<0?`, a partir de ${short(l.when)}`:', desde hoje');return base};
const dueText=l=>{if(!l.due)return'';const d=daysTo(l.due);return d<0?`Devia ter voltado há ${pl(-d,'dia','dias')}`:d===0?(l.out?'Volta hoje':'Devolver hoje'):`${l.out?'Volta':'Devolver'} em ${short(l.due)}`};
const back=async b=>{b.hist.push({...b.loan,back:day()});b.loan=null;await save(b);refresh();toast('Devolução anotada.')};
const share=async t=>{try{if(navigator.share&&!inClaude)await navigator.share({text:t});else{await navigator.clipboard.writeText(t);toast('Texto copiado. Agora é só colar na conversa.')}}catch(e){if(e.name!=='AbortError')toast('Não consegui compartilhar.')}};
const loanBtns=b=>[btn(b.loan.out?'Voltou para mim':'Já devolvi',()=>back(b)),b.loan.out?btn('Pedir de volta',()=>share(`Oi, ${b.loan.who}! Tudo bem? Você ainda está com o meu "${b.title}"? Quando terminar, me avisa para a gente combinar a devolução.`)):null].filter(Boolean);
const loanRow=b=>{const l=b.loan,d=dueText(l);return el('div',{className:'loan'},el('button',{className:'cv',onclick:()=>bookPage(b),'aria-label':'Ver '+b.title},face(b)),el('div',{},el('h3',{textContent:b.title}),el('p',{textContent:loanText(l)}),d?el('p',{className:l.due&&daysTo(l.due)<0?'late':'dim',textContent:d}):null,el('div',{className:'btns'},...loanBtns(b))))};
const loans=()=>{const l=list(),on=l.filter(b=>b.loan).sort(byLoan),o=on.filter(b=>b.loan.out),i=on.filter(b=>!b.loan.out),h=l.flatMap(b=>b.hist.map(x=>[b,x])).sort((a,b)=>b[1].back.localeCompare(a[1].back));
  const sec=(t,k)=>k.length?el('section',{className:'sec',style:'padding-top:18px'},el('h2',{textContent:t}),...k):null;
  $.loans.replaceChildren(...[sec('Com outras pessoas',o.map(loanRow)),sec('Comigo, para devolver',i.map(loanRow)),on.length?null:nil('Nenhum livro emprestado','Anote para quem emprestou e o dia combinado. O app conta os dias para você.'),
    sec('Já devolvidos',h.slice(0,30).map(([b,x])=>el('button',{className:'ent',style:'grid-template-columns:1fr',onclick:()=>bookPage(b)},el('span',{},el('b',{textContent:b.title}),el('p',{textContent:`${x.out?'Ficou com':'Era de'} ${x.who}, de ${short(x.when)} a ${short(x.back)}`})))))].filter(Boolean))};
const lend=b=>small(b?'Empréstimo':'Emprestar um livro',(f,done)=>{
  const free=list().filter(x=>!x.loan).sort((a,c)=>a.title.localeCompare(c.title,'pt'));let out=true;
  const pickB=b?null:el('select',{className:'inp',id:'lb'},...free.map(x=>el('option',{value:x.id,textContent:x.title}))),who=el('input',{className:'inp',id:'lw',autocomplete:'off',maxLength:60}),dl=el('datalist',{id:'ppl'},...people().map(p=>el('option',{value:p})));who.setAttribute('list','ppl');
  const when=el('input',{className:'inp',type:'date',id:'ld',value:day()}),due=el('input',{className:'inp',type:'date',id:'lu'}),lw=el('label',{htmlFor:'lw',textContent:'Para quem'});
  if(!b&&!free.length){f.append(el('p',{textContent:'Adicione o livro primeiro. Depois você anota o empréstimo.'}));done('Adicionar livro',()=>addDlg());return}
  const seg=pill([['1','Emprestei'],['0','Peguei emprestado']],()=>out?'1':'0',v=>{out=v==='1';lw.textContent=out?'Para quem':'De quem'});
  f.append(...[b?el('p',{className:'dim',textContent:b.title,style:'margin:4px 0 14px'}):null,seg,pickB?el('label',{htmlFor:'lb',textContent:'Livro'}):null,pickB,lw,who,dl,el('div',{className:'two'},el('div',{},el('label',{htmlFor:'ld',textContent:'Quando'}),when),el('div',{},el('label',{htmlFor:'lu',textContent:'Volta em (opcional)'}),due))].filter(Boolean));
  done('Guardar empréstimo',async()=>{const w=who.value.trim();if(!w){who.focus();toast('Escreva o nome da pessoa.');return false}const k=b||L.get(pickB.value);k.loan={who:w,out,when:when.value||day(),due:due.value||''};k.own=out;await save(k);refresh();toast('Empréstimo anotado.')})});
$.newloan.onclick=()=>lend();

/* ---------- Trechos ---------- */
const quoteRow=(b,q,only)=>el('article',{className:'qt'},el('blockquote',{textContent:q.t}),q.n?el('p',{className:'cm',textContent:q.n}):null,el('p',{className:'src',textContent:[only?null:b.title,q.p?'página '+q.p:only?q.l:null].filter(Boolean).join(', ')}),
  el('div',{className:'btns'},b.file&&q.s!=null?btn('Ver no livro',()=>openBook(b,{s:q.s,f:q.f,q:q.raw}),''):null,btn('Compartilhar',()=>share(`"${q.t}"\n${b.title}${b.author?', '+b.author:''}`),''),btn('Editar',()=>quoteDlg(b,q),'')));
const quoteDlg=(b,q,pre={})=>small(q?'Editar trecho':'Novo trecho',(f,done)=>{const bs=list().sort((a,c)=>recent(c)-recent(a));
  if(!b&&!bs.length){f.append(el('p',{textContent:'Adicione o livro primeiro. Depois você guarda os trechos dele.'}));done('Adicionar livro',()=>addDlg());return}
  const sel=b?null:el('select',{className:'inp',id:'qb'},...bs.map(x=>el('option',{value:x.id,textContent:x.title}))),t=el('textarea',{className:'inp',id:'qt',value:q?.t||''}),p=el('input',{className:'inp',id:'qp',type:'number',inputMode:'numeric',value:q?.p||pre.p||''}),n=el('input',{className:'inp',id:'qc',value:q?.n||''});
  f.append(...[sel?el('label',{htmlFor:'qb',textContent:'Livro'}):null,sel,el('label',{htmlFor:'qt',textContent:'Trecho'}),t,el('label',{htmlFor:'qp',textContent:'Página (opcional)'}),p,el('label',{htmlFor:'qc',textContent:'Seu comentário (opcional)'}),n].filter(Boolean));
  done(q?'Guardar mudanças':'Guardar trecho',async()=>{const v=t.value.trim();if(!v){t.focus();toast('Escreva o trecho.');return false}const k=b||L.get(sel.value);if(q)Object.assign(q,{t:v,p:+p.value||null,n:n.value.trim()});else k.quotes.push({id:uid(),at:Date.now(),...pre,t:v,p:+p.value||null,n:n.value.trim()});await save(k);refresh();toast('Trecho guardado.')},
    q?['Apagar trecho',async()=>{b.quotes=b.quotes.filter(x=>x!==q);await save(b);refresh();toast('Trecho apagado.')}]:null)});
const quotes=()=>{const s=norm($.qs.value),a=list().flatMap(b=>b.quotes.map(q=>[b,q])).sort((x,y)=>y[1].at-x[1].at),r=a.filter(([b,q])=>!s||norm(q.t+' '+(q.n||'')+' '+b.title+' '+b.author).includes(s));$.qs.hidden=!a.length;
  $.quotes.replaceChildren(...(r.length?r.map(([b,q])=>quoteRow(b,q)):[a.length?nil('Nenhum trecho com essas palavras','Tente uma palavra só, ou o nome do livro.'):nil('Guarde as frases que marcaram você','Em livro de papel, digite o trecho aqui. No EPUB, selecione o texto e toque em Guardar trecho.')]))};
$.qs.oninput=quotes;$.newq.onclick=()=>quoteDlg();

/* ---------- Diário ---------- */
const diary=()=>{const l=list().filter(b=>b.status==='lido'&&b.end.startsWith(year+'')).sort((a,b)=>b.end.localeCompare(a.end)||b.mod-a.mod);
  $.yn.textContent=year;$.yf.disabled=year>=+day().slice(0,4);$.yf.style.opacity=$.yf.disabled?.3:1;
  const pg=l.reduce((a,b)=>a+(b.pages||0),0),r=l.filter(b=>b.stars),av=r.length?(r.reduce((a,b)=>a+b.stars,0)/r.length).toLocaleString('pt-BR',{maximumFractionDigits:1}):'';
  $.sum.hidden=$.ypile.hidden=!l.length;$.sum.textContent=`${pl(l.length,'livro lido','livros lidos')} em ${year}`+(pg?`, ${pl(pg,'página','páginas')}`:'')+(av?` e nota média ${av}.`:'.');
  $.ypile.replaceChildren(...l.map(b=>{const s=spine(b,20,44,()=>bookPage(b));s.style.width=52+num(b.title)%22+'%';s.style.fontSize='14px';s.tabIndex=-1;return s}));
  const m={};for(const b of l)(m[b.end.slice(0,7)]??=[]).push(b);
  $.months.replaceChildren(...(l.length?Object.entries(m).map(([k,bs])=>el('section',{className:'mon'},el('h2',{textContent:at(k+'-01').toLocaleDateString('pt-BR',{month:'long'}).replace(/^./,c=>c.toUpperCase())}),...bs.map(b=>el('button',{className:'ent',onclick:()=>bookPage(b)},el('span',{className:'d',textContent:+b.end.slice(8)}),el('span',{},el('b',{textContent:b.title}),b.stars?el('span',{className:'stars',textContent:'★'.repeat(b.stars),'aria-label':b.stars+' de 5 estrelas'}):null,b.note?el('p',{textContent:b.note}):null)))))
    :[nil(`Nenhum livro terminado em ${year}`,'Quando você marcar um livro como lido, ele entra aqui na data em que terminou.')]))};
$.yb.onclick=()=>{year--;diary()};$.yf.onclick=()=>{year++;diary()};

/* ---------- Folhas ---------- */
const pill=(o,get,set)=>{const s=el('div',{className:'x-seg'}),d=()=>s.replaceChildren(...o.map(([k,n])=>el('button',{type:'button',textContent:n,'aria-pressed':get()===k,onclick:()=>{set(k);d()}})));d();return s};
const small=(title,build)=>{const f=el('form'),x=el('button',{type:'button',textContent:'Fechar',onclick:()=>$.dSmall.close()});$.dSmall.replaceChildren(el('div',{className:'x-hd'},el('h2',{textContent:title}),x),f);
  const foc=build(f,(t,ok,extra)=>{f.onsubmit=async e=>{e.preventDefault();if(await ok()!==false&&$.dSmall.contains(f))$.dSmall.close()};f.append(el('div',{className:'btns'},el('button',{className:'x-main',textContent:t}),extra?el('button',{type:'button',className:'warn',textContent:extra[0],onclick:async()=>{await extra[1]();if($.dSmall.contains(f))$.dSmall.close()}}):null))});
  if(!$.dSmall.open)$.dSmall.showModal();foc?.focus?.()};
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d&&e.clientY<d.getBoundingClientRect().top)d.close()});
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close();
let cur=null;$.dBook.addEventListener('close',()=>cur=null);
const refresh=()=>{draw();if(cur&&$.dBook.open)L.has(cur)?fill(L.get(cur)):$.dBook.close()};
const bookPage=b=>{cur=b.id;fill(b);if(!$.dBook.open)$.dBook.showModal();$.dBook.scrollTop=0};
const fill=b=>{
  const up=async()=>{await save(b);refresh()},box=(t,...k)=>el('section',{className:'box'},el('h3',{textContent:t}),...k.filter(Boolean));
  const rate=el('div',{id:'rate',role:'group','aria-label':'Sua nota'},...[1,2,3,4,5].map(n=>el('button',{textContent:'★',className:n<=b.stars?'on':'','aria-label':pl(n,'estrela','estrelas'),'aria-pressed':n===b.stars,onclick:()=>{b.stars=b.stars===n?0:n;up()}})));
  const note=el('textarea',{className:'inp',id:'bn',value:b.note,style:'min-height:92px',onchange:()=>{b.note=note.value.trim();up()}}),own=el('input',{type:'checkbox',checked:b.own,onchange:()=>{b.own=own.checked;up()}});
  const dt=(k,t)=>{const i=el('input',{className:'inp',type:'date',id:'d'+k,value:b[k],onchange:()=>{b[k]=i.value;if(k==='end'&&!i.value)b.end=day();up()}});return el('div',{},el('label',{htmlFor:'d'+k,textContent:t}),i)};
  $.bk.replaceChildren(...[el('div',{id:'bkhd'},cv(b),el('div',{},el('h2',{textContent:b.title}),el('p',{textContent:b.author}),el('p',{textContent:[b.year,b.pages&&b.pages+' páginas'].filter(Boolean).join(', ')}))),
    pill(Object.entries(ST),()=>b.status,s=>{const w=b.status;setSt(b,s);if(s==='lido'&&w!=='lido')toast('Foi para o seu diário.');up()}),
    el('label',{className:'chk'},own,'Tenho este livro'),
    b.file?box('Leitura',el('p',{className:'dim',textContent:frac(b)>0?where(b):'Você ainda não abriu este livro.'}),el('div',{className:'btns'},btn(frac(b)>0&&b.status!=='lido'?'Continuar lendo':'Ler agora',()=>openBook(b),'x-main')))
      :box('Leitura',b.status==='lido'?null:el('p',{className:'dim',textContent:where(b)}),el('div',{className:'btns'},b.status==='lido'?null:btn('Anotar página',()=>setPage(b),b.status==='lendo'?'x-main':'soft'),btn('Juntar EPUB ou PDF',()=>pick(b)))),
    b.status!=='quero'?el('div',{className:'two'},dt('start','Comecei em'),b.status==='lido'?dt('end','Terminei em'):null):null,
    b.status==='lido'||b.status==='parei'||b.stars||b.note?box('O que achei',rate,el('label',{htmlFor:'bn',textContent:'Comentário'}),note):null,
    box('Empréstimo',b.loan?el('div',{},el('p',{textContent:loanText(b.loan)}),dueText(b.loan)?el('p',{className:b.loan.due&&daysTo(b.loan.due)<0?'warn':'dim',textContent:dueText(b.loan)}):null,el('div',{className:'btns'},...loanBtns(b))):el('div',{className:'btns'},btn('Anotar empréstimo',()=>lend(b)))),
    box('Trechos',...b.quotes.map(q=>quoteRow(b,q,true)),el('div',{className:'btns'},btn('Novo trecho',()=>quoteDlg(b)))),
    el('div',{className:'btns box'},btn('Remover livro',()=>small('Remover este livro?',(f,done)=>{f.append(el('p',{textContent:`"${b.title}" sai do app junto com a nota, os trechos e o histórico de empréstimos.`}));done('Remover',async()=>{L.delete(b.id);await del('books',b.id);await del('files',b.id);await del('pos',b.id);delete P[b.id];dropBook(b.id);dropCover(b.asset);refresh();toast('Livro removido.')})}),'warn'))].filter(Boolean));
  $.bedit.onclick=()=>edit(b)};

/* Digitar ou editar */
let onPhoto=null;$.photo.onchange=async()=>{const f=$.photo.files[0];$.photo.value='';if(!f)return;try{const m=await createImageBitmap(f),k=Math.min(1,600/m.width),c=el('canvas',{width:Math.round(m.width*k),height:Math.round(m.height*k)});c.getContext('2d').drawImage(m,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));onPhoto?.({cover:await b.arrayBuffer(),ctype:'image/jpeg'})}catch{toast('Não consegui usar essa foto.')}};
const edit=(b,pre={})=>small(b?'Editar livro':'Digitar à mão',(f,done)=>{const v=b||pre,i=(id,k,t,p={})=>{const e=el('input',{className:'inp',id,value:v[k]||'',autocomplete:'off',...p});f.append(el('label',{htmlFor:id,textContent:t}),e);return e};let ph=null;
  const t=i('et','title','Título'),a=i('ea','author','Autor'),pg=i('ep','pages','Páginas (opcional)',{type:'number',inputMode:'numeric'});
  const pb=btn('Usar uma foto como capa',()=>{onPhoto=x=>{ph=x;pb.textContent='Foto escolhida. Trocar'};$.photo.click()});pb.type='button';f.append(el('div',{className:'btns'},pb));
  done(b?'Guardar mudanças':'Adicionar livro',async()=>{if(!t.value.trim()){t.focus();toast('Escreva o título.');return false}const k=b||make({id:uid()});Object.assign(k,{title:t.value.trim(),author:a.value.trim(),pages:+pg.value||null},ph||{});if(ph){dropCover(k.asset);k.asset='';k.tint=await tintOf(k)}if(!b)setSt(k,addSt);await save(k);refresh();if(!b){$.dAdd.close();toast('Livro adicionado.');bookPage(k)}});return b?null:t.value?a:t});

/* ---------- Adicionar ---------- */
let addSt='quero',sn=0;
const addDlg=(q='',st)=>{if(st)addSt=st;$.ast.replaceWith($.ast=pill([['quero',ST.quero],['lendo',ST.lendo],['lido',ST.lido]],()=>addSt,v=>addSt=v));$.ast.id='ast';$.aq.value=q;$.ar.replaceChildren();$.an.textContent='';if(!$.dAdd.open)$.dAdd.showModal();q?find():$.aq.focus()};
const row=r=>{const had=()=>list().find(b=>keyOf(b)===keyOf(r)),em=el('em'),e=el('button',{type:'button',className:'res'},cv(r),el('span',{},el('b',{textContent:r.title}),el('small',{textContent:[r.author,r.year].filter(Boolean).join(', ')})),em);
  const mark=()=>{const h=had();e.classList.toggle('has',!!h);em.textContent=h?'Abrir':'Adicionar'};mark();
  e.onclick=async()=>{const h=had();if(h){$.dAdd.close();return bookPage(h)}const{thumb,...d}=r,b=make({id:uid(),...d});setSt(b,addSt);await save(b);mark();draw();toast(`Adicionado em ${ST[addSt]}.`,2200);
    if(b.curl){const g=await grab(b.curl);if(g&&L.has(b.id)){Object.assign(b,g);b.tint=await tintOf(b);await save(b);if(!reading())refresh()}}};return e};
const find=async()=>{const q=$.aq.value.trim(),me=++sn;if(q.length<2)return;$.aq.blur();$.ar.replaceChildren();$.an.textContent='Procurando…';let n=0;
  const show=l=>{n=l.length;$.ar.replaceChildren(...l.map(row));if(n)$.an.textContent=''};
  if(inClaude){const ask=async web=>{$.an.textContent=web?'O Claude está pesquisando na internet…':'O Claude está procurando…';try{const l=await askBooks(q,web);if(me!==sn)return;show(l);$.an.textContent=n?'Confira autor e páginas. Dá para corrigir depois em Editar.':'Não achei esse título. Tente com o nome do autor, ou digite à mão.';
        if(!web&&await canWeb()&&me===sn){const w=btn('Procurar na internet',()=>{w.remove();ask(true)});w.type='button';w.style.marginTop='14px';$.ar.append(w)}}
      catch(e){if(me===sn)$.an.textContent=['not_granted','sampling_disabled','not_declared','capability_disabled'].includes(e.code)?'A busca precisa da sua permissão para usar o Claude. Sem ela, digite o livro à mão.':e.code==='rate_limited'?'Muitas buscas seguidas. Espere um pouco, ou digite à mão.':'A busca não respondeu agora. Tente de novo, ou digite à mão.'}};return ask(false)}
  const ok=await search(q,l=>{if(me===sn)show(l)});if(me!==sn||n)return;
  $.an.textContent=ok?'Não achei esse título. Tente com o nome do autor, ou digite à mão.':navigator.onLine?'A busca não respondeu agora. Tente de novo daqui a pouco, ou digite à mão.':'Você está sem internet. Digite o livro à mão.'};
$.af.onsubmit=e=>{e.preventDefault();find()};
$.ahand.onclick=()=>edit(null,{title:$.aq.value.trim()});$.afile.onclick=()=>pick();
for(const b of document.querySelectorAll('[data-add]'))b.onclick=()=>addDlg('',b.dataset.add||undefined);

/* ---------- Arquivos ---------- */
let target=null;const pick=b=>{target=b||null;$.file.value='';$.file.click()};
const readFile=async(buf,name)=>{if(isPdf(buf)){const z=await openPdf(buf);try{const i=await pdfInfo(z,name);return{title:i.title,author:i.author,cover:i.cover,ctype:i.ctype,dims:i.dims,pages:i.dims.length,file:'pdf'}}finally{z.pdf.loadingTask.destroy()}}
  const z=await openZip(buf),c=z.cover&&z.get(z.cover.p);return{title:z.title||name.replace(/\.epub$/i,''),author:z.author,cover:c?await c.async('arraybuffer'):null,ctype:z.cover?.type,file:'epub'}};
const sha=async b=>{try{return[...new Uint8Array(await crypto.subtle.digest('SHA-1',b))].map(x=>x.toString(16).padStart(2,'0')).join('')}catch{return uid()}};
const addFile=async(buf,name,to,id)=>{const i=await readFile(buf,name);let b=to;
  if(b){if(!b.cover&&i.cover){b.cover=i.cover;b.ctype=i.ctype}b.pages||=i.pages||null;b.dims=i.dims;if(!b.file)delete P[b.id]?.s;b.file=i.file}
  else{id||=await sha(buf);const o=L.get(id)||list().find(x=>!x.file&&keyOf(x)===keyOf(i));if(o)return addFile(buf,name,o);b=make({id,...i})}
  b.own=!b.loan||b.loan.out;b.tint=await tintOf(b)||b.tint;const ok=await put('files',{id:b.id,file:buf});if(!ok)toast('O celular não deixou guardar o arquivo. Veja se tem espaço livre.',8000);await save(b);return b};
const addFiles=async fs=>{const to=target;target=null;let last=null,n=0,err='',res=false;try{navigator.storage?.persist?.()}catch{}
  for(const f of fs){toast('Trazendo '+f.name+'…',0);try{const buf=await f.arrayBuffer(),z=isPdf(buf)?null:await JSZip.loadAsync(buf);
      if(z?.file('cabeceira.json')){n+=await restore(z);res=true}else if(z?.file('estante.json')){n+=await fromEstante(z);res=true}else{last=await addFile(buf,f.name,to);n++}}
    catch(e){err=/^(Este|O EPUB|Não)/.test(e.message)?e.message:`"${f.name}" não parece ser um EPUB, um PDF ou uma cópia.`}}
  for(const d of[$.dAdd,$.dSmall])if(d.open&&n)d.close();refresh();if(err)toast(err,7000);else toast(res?`Cópia trazida: ${pl(n,'livro','livros')}.`:pl(n,'livro guardado.','livros guardados.'));if(last&&fs.length===1&&!err)bookPage(last)};
$.file.onchange=()=>addFiles([...$.file.files]);
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();if(!reading()&&e.dataTransfer.files.length)addFiles([...e.dataTransfer.files])});

/* ---------- Cópia de segurança ---------- */
const mergePos=async l=>{for(const p of l||[])if(!P[p.id]||(p.at||0)>(P[p.id].at||0)){P[p.id]=p;await put('pos',p)}};
const fromEstante=async z=>{const m=JSON.parse(await z.file('estante.json').async('string'));let n=0;await mergePos(m.pos);
  for(const o of m.books){toast(`Trazendo ${n+1} de ${m.books.length}…`,0);const f=z.file(`livros/${o.id}.epub`)||z.file(`livros/${o.id}.pdf`);if(!f)continue;const p=P[o.id]&&{...P[o.id]},b=await addFile(await f.async('arraybuffer'),o.title,null,o.id);b.added=o.added||b.added;
    if(p){P[b.id]={...p,id:b.id};await put('pos',P[b.id]);if(p.pct>0&&b.status==='quero'){const d=day(new Date(p.r||p.at||Date.now()));b.status=p.pct>=.995?'lido':'lendo';if(b.status==='lido')b.end=d}}await save(b);n++}
  if(m.cfg)setCfg(m.cfg);return n};
const restore=async z=>{const m=JSON.parse(await z.file('cabeceira.json').async('string'));let n=0;await mergePos(m.pos);
  for(const o of m.books){const h=L.get(o.id);if(!h||(o.mod||0)>(h.mod||0)){const c=z.file('capas/'+o.id);const b=make({...o,cover:c?await c.async('arraybuffer'):null});L.set(b.id,b);await put('books',b)}
    const f=z.file('livros/'+o.id);if(f&&!await one('files',o.id))await put('files',{id:o.id,file:await f.async('arraybuffer')});n++}
  if(m.cfg)setCfg(m.cfg);return n};
const backup=async()=>{toast('Preparando a cópia…',0);try{const z=new JSZip,l=list();z.file('cabeceira.json',JSON.stringify({v:1,cfg:cfg(),pos:Object.values(P),books:l.map(({cover,...b})=>b)}));
    for(const b of l){if(b.cover)z.file('capas/'+b.id,b.cover);if(b.file){const f=await one('files',b.id);if(f)z.file('livros/'+b.id,f.file)}}
    const file=new File([await z.generateAsync({type:'blob'})],`cabeceira-${day()}.zip`,{type:'application/zip'});busy(false);
    small('Cópia pronta',(f,done)=>{f.append(el('p',{textContent:'O arquivo tem seus livros, empréstimos, trechos e a página em que você parou. Guarde fora do celular, no seu e-mail ou na nuvem.'}));done('Salvar arquivo',async()=>{try{const dl=inClaude&&await downloads;if(inClaude){if(!dl){toast('Não dá para salvar arquivos por aqui.');return false}await dl.save({filename:file.name,data:file})}else if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file]});else{const a=el('a',{href:URL.createObjectURL(file),download:file.name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}}catch(e){if(e.name!=='AbortError'&&e.code!=='declined')toast(e.code==='host_unavailable'?'Abra no navegador ou no computador para salvar a cópia.':'Não consegui salvar a cópia.');return false}})})}catch{toast('Não consegui preparar a cópia.')}};
$.menu.onclick=()=>small('Cópia e ajustes',f=>{const m=(t,s,g)=>el('button',{type:'button',onclick:g},t,el('small',{textContent:s}));
  f.append(el('div',{className:'menu'},m('Fazer cópia','Salva tudo em um arquivo, para não perder se trocar de celular.',backup),m('Trazer cópia','Aceita cópias da Cabeceira e também da Estante.',()=>pick()),m('Apagar ou acender a luz','Troca entre o tema claro e o escuro. O abajur faz a mesma coisa.',lamp)),el('p',{className:'dim',style:'margin-top:16px;font-size:15px',textContent:inClaude?'Livros, empréstimos e trechos ficam na sua conta do Claude. Os arquivos EPUB e PDF ficam só neste aparelho.':'Tudo fica guardado só neste aparelho. A busca de títulos usa a Open Library e o Google Livros.'}))});
const lamp=()=>{const d=!isDark();document.documentElement.toggleAttribute('data-dark',d);applyCfg();try{localStorage.setItem('tema',d?'escuro':'claro')}catch{}paint()};$.lamp.onclick=lamp;

/* ---------- Ligação com o leitor ---------- */
hooks.paint=paint;
hooks.quotes=id=>L.get(id)?.quotes||[];
hooks.opened=id=>{const b=L.get(id);if(b&&(b.status==='quero'||b.status==='parei')){setSt(b,'lendo');save(b)}};
hooks.closed=id=>{const b=L.get(id);if(b&&b.status==='lendo'&&P[id]?.pct>=.995){setSt(b,'lido');save(b);toast('Livro terminado. Foi para o seu diário.')}if(P[id])pushPos(P[id],true);draw()};
hooks.quote=(id,q)=>{const b=L.get(id);if(!b)return;b.quotes.push({id:uid(),at:Date.now(),...q});save(b);toast('Trecho guardado.',2000)};
hooks.typeQuote=(id,p)=>quoteDlg(L.get(id),null,p);

onPos(p=>pushPos(p));
new MutationObserver(()=>{let t;try{t=localStorage.getItem('tema')}catch{}if(!t){document.documentElement.toggleAttribute('data-dark',document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme:dark)').matches));paint()}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
window.claude?.hot?.snapshot?.(()=>({tab}));
const start=async()=>{for(const p of await all('pos'))P[p.id]=p;for(const b of await all('books'))L.set(b.id,b);applyCfg();go('inicio');
  sync({books:L,pos:P,gotBook:async v=>{const h=L.get(v.id),b=make({...v,cover:h&&h.asset===v.asset?h.cover:null,ctype:h?.ctype});L.set(b.id,b);await put('books',b)},gotPos:async v=>{if(reading()?.id===v.id)return;P[v.id]=v;await put('pos',v)},gone:async i=>{if(reading()?.id===i)return;L.delete(i);delete P[i];await del('books',i);await del('files',i);await del('pos',i)},changed:()=>{if(!reading()&&!document.activeElement?.matches('textarea,input'))refresh()}});
  let id;try{id=localStorage.getItem('aberto')}catch{}if(id&&L.has(id))open(L.get(id))};
start();
if(!inClaude&&'serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
