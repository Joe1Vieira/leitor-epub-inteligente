/* Contas do hábito de leitura. Nada aqui mexe na tela, para dar para testar separado. */
const Habito=(()=>{
  const MIN=120; /* 2 minutos já contam como dia lido */
  const key=(d=new Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const date=k=>{const[y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d,12)};
  const add=(k,n)=>{const d=date(k);d.setDate(d.getDate()+n);return key(d)};
  const diff=(a,b)=>Math.round((date(a)-date(b))/864e5);
  const read=(D,k)=>(D[k]?.s||0)>=MIN;
  const met=(D,k)=>!!D[k]&&D[k].s>=Math.max(MIN,(D[k].g||5)*60);
  /* 0 sem leitura, 1 leu um pouco, 2 cumpriu o combinado, 3 o dobro, 4 quatro vezes */
  const level=r=>{const s=r?.s||0,g=Math.max(MIN,(r?.g||5)*60);return s<MIN?0:s<g?1:s<g*2?2:s<g*4?3:4};
  /* Dias lidos em sequência até k. Um dia sem ler é folga, se o anterior foi lido e a outra folga tem 7 dias ou mais. */
  const run=(D,k)=>{let n=0,rest=null;for(;;){if(read(D,k))n++;else if(read(D,add(k,-1))&&(!rest||diff(rest,k)>=7))rest=k;else break;k=add(k,-1)}return n};
  const streak=(D,today)=>{const k=read(D,today)?today:add(today,-1);return run(D,k)};
  const restLeft=(D,today)=>{if(!streak(D,today))return true;for(let i=1;i<7;i++){const k=add(today,-i);if(!read(D,k)&&read(D,add(k,-1)))return false}return true};
  const best=D=>Object.keys(D).filter(k=>read(D,k)&&!read(D,add(k,1))).reduce((m,k)=>Math.max(m,run(D,k)),0);
  const weekStart=k=>add(k,-date(k).getDay());
  const sum=(D,from,n)=>{let s=0;for(let i=0;i<n;i++)s+=D[add(from,i)]?.s||0;return s};
  const total=D=>Object.values(D).reduce((a,r)=>a+(r.s||0),0);
  /* Tempo que falta no livro, pelo ritmo medido. Só aparece com dados suficientes. */
  const left=p=>p&&p.sec>=600&&p.adv>=.03&&p.pct<.995?(1-p.pct)*p.sec/p.adv:0;
  const dur=s=>{const m=Math.floor(s/60);if(m<60)return m+' min';const h=Math.floor(m/60),r=m%60;return h+' h'+(r?' '+r+' min':'')};
  const SEALS=[
    ['comeco','Primeiro dia','Leia 2 minutos em um dia'],['palavra','Palavra cumprida','Cumpra o combinado de um dia'],['tres','Três dias','Leia 3 dias em sequência'],
    ['semana','Semana cheia','Leia 7 dias em sequência'],['mes','Mês de leitura','Leia 30 dias em sequência'],['hora','Uma hora inteira','Some 1 hora no mesmo dia'],
    ['coruja','Coruja','Leia entre 22h e 4h'],['galo','Galo','Leia entre 5h e 8h'],['volta','De volta','Volte a ler depois de uma pausa'],
    ['dez','Dez horas','Some 10 horas de leitura'],['fim','Primeiro fim','Termine um livro'],['cinco','Cinco livros','Termine 5 livros']];
  const earned=(D,today,done)=>{const e=new Set,ks=Object.keys(D).filter(k=>read(D,k)).sort(),b=best(D);
    if(ks.length)e.add('comeco');if(ks.some(k=>met(D,k)))e.add('palavra');if(b>=3)e.add('tres');if(b>=7)e.add('semana');if(b>=30)e.add('mes');
    if(ks.some(k=>D[k].s>=3600))e.add('hora');if(ks.some(k=>(D[k].n||0)>=MIN))e.add('coruja');if(ks.some(k=>(D[k].m||0)>=MIN))e.add('galo');
    if(ks.some((k,i)=>i&&diff(k,ks[i-1])>=4))e.add('volta');if(total(D)>=36e3)e.add('dez');if(done>=1)e.add('fim');if(done>=5)e.add('cinco');return[...e]};
  /* Junta dois históricos sem somar duas vezes o mesmo dia */
  const merge=(a,b)=>{const o={...a};for(const k in b)if(/^\d{4}-\d\d-\d\d$/.test(k)&&b[k]?.s>0&&b[k].s>(o[k]?.s||0))o[k]=b[k];return o};
  return{MIN,key,date,add,diff,read,met,level,run,streak,restLeft,best,weekStart,sum,total,left,dur,SEALS,earned,merge}})();
if(typeof module!=='undefined')module.exports=Habito;
