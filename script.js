// ---- Dados editáveis ----
const JOGOS=[];

// ---- Armazenamento seguro ----
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

// ---- Rotas por hash ----
const ROTAS=["inicio","links","filmes","jogos","enviar","votacao","admin"];
function rota(){
  const h=(location.hash||"#inicio").slice(1);
  const r=ROTAS.includes(h)?h:"inicio";
  document.querySelectorAll("main>section").forEach(s=>s.hidden=s.id!==r);
  document.querySelectorAll(".links a").forEach(a=>{a.getAttribute("href")==="#"+r?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current")});
  window.scrollTo(0,0);
}
addEventListener("hashchange",rota);

// ---- Filmes e jogos ----
function lista(id,arr){
  $(id).innerHTML=arr.map(x=>`<div class="card"><div class="row"><h3>${esc(x.t)}</h3><span class="score">${x.n}</span></div><p>${esc(x.s)}</p></div>`).join("");
}
let jogosAtuais=JOGOS;

// ---- Filmes (TMDB) ----
// Cole aqui o "Token de Acesso de Leitura da API" (conta em themoviedb.org > Configurações > API).
// Configuração: na Vercel (variáveis de ambiente), entregue pelas funções em /api. Veja o LEIA-ME.txt.
// Os valores abaixo só valem se /api/config não responder (por exemplo, abrindo o index.html direto no computador).
let CANAL_TWITCH="k4rlla";
let AWARDS_URL="";
// Filmes: {id:603,titulo:"Matrix",nota:9.5}. id = número do filme na URL do TMDB (themoviedb.org/movie/603); nota = nota da K4rlla (0 a 10).
// Fica vazio até você adicionar (aqui ou pela Administração).
const FILMES=[];
const cacheTm=new Map();
let filmesAtuais=FILMES;
async function tmdbFilme(id){
  if(cacheTm.has(id))return cacheTm.get(id);
  const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);
  try{
    const r=await fetch("/api/tmdb?id="+encodeURIComponent(id),{headers:{accept:"application/json"},signal:c.signal});
    if(!r.ok)return null;const j=await r.json();cacheTm.set(id,j);return j;
  }catch(e){return null}finally{clearTimeout(t)}
}
const fmtNota=n=>typeof n==="number"&&isFinite(n)?n.toFixed(1).replace(".",","):"—";
let filmesBusca="",filmesMin=0,filmesOrdem="recentes";
const norm=t=>String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const poster=d=>d&&/^\/[\w.-]+\.(jpg|png)$/.test(d.poster_path||"")?"https://image.tmdb.org/t/p/w342"+d.poster_path:"";
const tituloFilme=f=>{const d=cacheTm.get(f.id);return(d&&d.title)||f.titulo||"Filme "+f.id};
function haQuanto(iso){
  const t=new Date(iso).getTime();if(!isFinite(t))return"";
  const seg=Math.max(0,(Date.now()-t)/1000),rtf=new Intl.RelativeTimeFormat("pt-BR",{numeric:"auto"});
  for(const [u,s] of [["year",31536000],["month",2592000],["week",604800],["day",86400],["hour",3600],["minute",60]])if(seg>=s)return rtf.format(-Math.floor(seg/s),u);
  return"agora há pouco";
}
function renderDestaque(){
  const box=$("#film-destaque");
  const rec=filmesAtuais.slice().sort((a,b)=>String(b.criado||"").localeCompare(String(a.criado||"")))[0];
  if(!rec){box.hidden=true;box.innerHTML="";return}
  const d=cacheTm.get(rec.id),t=tituloFilme(rec),img=poster(d),ano=d&&d.release_date?d.release_date.slice(0,4):"",min=d&&d.runtime?d.runtime+" min":"";
  const tm=d&&d.vote_count>0?d.vote_average:null,quando=haQuanto(rec.criado);
  const dog=document.querySelector(".mini svg");
  box.innerHTML=`<div class="fd-poster">${img?`<img src="${img}" alt="Pôster de ${esc(t)}">`:""}<span class="ph" aria-hidden="true">${esc(t.slice(0,1))}</span></div><div class="fd-info"><small>Último assistido${quando?", "+esc(quando):""}</small><h3>${esc(t)}</h3><code>${esc([ano,min].filter(Boolean).join(" · "))}</code></div><div class="fd-nota"><div><b>${fmtNota(rec.nota)}</b><span>nota da K4rlla, de 0 a 10</span><em>TMDB ${fmtNota(tm)}</em></div>${dog?dog.outerHTML.replace(/ width="\d+" height="\d+"/,' width="84" height="84"'):""}</div>`;
  box.hidden=false;
  box.querySelectorAll("img").forEach(i=>i.addEventListener("error",()=>i.remove()));
}
function cartaoFilme(f){
  const d=cacheTm.get(f.id),t=tituloFilme(f),img=poster(d),ano=d&&d.release_date?d.release_date.slice(0,4):"",tm=d&&d.vote_count>0?d.vote_average:null;
  return `<article class="pc${img?"":" sem"}" tabindex="0" data-id="${esc(f.id)}"><div class="pimg">${img?`<img src="${img}" alt="Pôster de ${esc(t)}" loading="lazy">`:""}<span class="ph" aria-hidden="true">${esc(t.slice(0,1))}</span></div><span class="pnota" title="Nota da K4rlla">${fmtNota(f.nota)}</span><div class="pcap"><b>${esc(t)}</b><small>${esc([ano,tm!=null?"TMDB "+fmtNota(tm):""].filter(Boolean).join(" · "))}</small></div></article>`;
}
function renderFilmes(){
  const box=$("#lista-filmes");
  renderDestaque();
  if(!filmesAtuais.length){box.innerHTML="<p>Nenhum filme por aqui ainda.</p>";return}
  let l=filmesAtuais.filter(f=>(f.nota||0)>=filmesMin&&norm(tituloFilme(f)).includes(norm(filmesBusca)));
  const cmp={recentes:(a,b)=>String(b.criado||"").localeCompare(String(a.criado||"")),maior:(a,b)=>(b.nota==null?-1:b.nota)-(a.nota==null?-1:a.nota),menor:(a,b)=>(a.nota==null?11:a.nota)-(b.nota==null?11:b.nota),az:(a,b)=>tituloFilme(a).localeCompare(tituloFilme(b),"pt-BR")}[filmesOrdem];
  l=l.sort(cmp);
  box.innerHTML=l.length?l.map(cartaoFilme).join(""):"<p>Nenhum filme encontrado com esses filtros.</p>";
  box.querySelectorAll(".pimg img").forEach(i=>i.addEventListener("error",()=>i.remove()));
}
async function carregarFilmes(){
  renderFilmes();
  const faltam=filmesAtuais.filter(f=>!cacheTm.has(f.id));
  await Promise.all(faltam.map(f=>tmdbFilme(f.id)));
  if(faltam.length)renderFilmes();
}
carregarFilmes();
document.querySelectorAll("#filmes .film-tools button").forEach(b=>b.addEventListener("click",()=>{
  const on=b.getAttribute("aria-pressed")!=="true";b.setAttribute("aria-pressed",on);
  document.querySelector('#film-ctrl label[data-c="'+b.dataset.c+'"]').hidden=!on;
  $("#film-ctrl").hidden=![...document.querySelectorAll("#film-ctrl label")].some(x=>!x.hidden);
  if(on){const c=document.querySelector('#film-ctrl label[data-c="'+b.dataset.c+'"] input,#film-ctrl label[data-c="'+b.dataset.c+'"] select');if(c)c.focus()}
}));
$("#fc-q").addEventListener("input",e=>{filmesBusca=e.target.value;renderFilmes()});
$("#fc-min").addEventListener("change",e=>{filmesMin=Number(e.target.value)||0;renderFilmes()});
$("#fc-ord").addEventListener("change",e=>{filmesOrdem=e.target.value;renderFilmes()});

// ---- Jogos (capas do IGDB e nota da K4rlla) ----
let jogosBusca="",jogosMin=0,jogosOrdem="recentes";
const capaJogo=j=>/^https:\/\/\S+$/.test(j.capa||"")?j.capa:"";
function renderJogosDestaque(){
  const box=$("#jogo-destaque");
  const rec=jogosAtuais.slice().sort((a,b)=>String(b.criado||"").localeCompare(String(a.criado||"")))[0];
  if(!rec){box.hidden=true;box.innerHTML="";return}
  const img=capaJogo(rec),quando=haQuanto(rec.criado),dog=document.querySelector(".mini svg");
  box.innerHTML=`<div class="fd-poster jg">${img?`<img src="${esc(img)}" alt="Capa de ${esc(rec.t)}">`:""}<span class="ph" aria-hidden="true">${esc(rec.t.slice(0,1))}</span></div><div class="fd-info"><small>Último jogado${quando?", "+esc(quando):""}</small><h3>${esc(rec.t)}</h3>${rec.s?`<code>${esc(rec.s)}</code>`:""}</div><div class="fd-nota"><div><b>${fmtNota(rec.n)}</b><span>nota da K4rlla, de 0 a 10</span></div>${dog?dog.outerHTML.replace(/ width="\d+" height="\d+"/,' width="84" height="84"'):""}</div>`;
  box.hidden=false;
  box.querySelectorAll("img").forEach(i=>i.addEventListener("error",()=>i.remove()));
}
function cartaoJogo(j){
  const img=capaJogo(j);
  return `<article class="pc jg${img?"":" sem"}" tabindex="0"><div class="pimg">${img?`<img src="${esc(img)}" alt="Capa de ${esc(j.t)}" loading="lazy">`:""}<span class="ph" aria-hidden="true">${esc(j.t.slice(0,1))}</span></div><span class="pnota" title="Nota da K4rlla">${fmtNota(j.n)}</span><div class="pcap"><b>${esc(j.t)}</b>${j.s?`<small>${esc(j.s.length>70?j.s.slice(0,70)+"…":j.s)}</small>`:""}</div></article>`;
}
function renderJogos(){
  const box=$("#lista-jogos");
  renderJogosDestaque();
  if(!jogosAtuais.length){box.innerHTML="<p>Nenhum jogo por aqui ainda.</p>";return}
  let l=jogosAtuais.filter(j=>(j.n||0)>=jogosMin&&norm(j.t).includes(norm(jogosBusca)));
  const cmp={recentes:(a,b)=>String(b.criado||"").localeCompare(String(a.criado||"")),maior:(a,b)=>(b.n==null?-1:b.n)-(a.n==null?-1:a.n),menor:(a,b)=>(a.n==null?11:a.n)-(b.n==null?11:b.n),az:(a,b)=>a.t.localeCompare(b.t,"pt-BR")}[jogosOrdem];
  l=l.sort(cmp);
  box.innerHTML=l.length?l.map(cartaoJogo).join(""):"<p>Nenhum jogo encontrado com esses filtros.</p>";
  box.querySelectorAll(".pimg img").forEach(i=>i.addEventListener("error",()=>i.remove()));
}
document.querySelectorAll("#jogos .film-tools button").forEach(b=>b.addEventListener("click",()=>{
  const on=b.getAttribute("aria-pressed")!=="true";b.setAttribute("aria-pressed",on);
  const lb=document.querySelector('#jogo-ctrl label[data-c="'+b.dataset.c+'"]');lb.hidden=!on;
  $("#jogo-ctrl").hidden=![...document.querySelectorAll("#jogo-ctrl label")].some(x=>!x.hidden);
  if(on){const c=lb.querySelector("input,select");if(c)c.focus()}
}));
$("#jc-q").addEventListener("input",e=>{jogosBusca=e.target.value;renderJogos()});
$("#jc-min").addEventListener("change",e=>{jogosMin=Number(e.target.value)||0;renderJogos()});
$("#jc-ord").addEventListener("change",e=>{jogosOrdem=e.target.value;renderJogos()});

// ---- Links ----
// Cada link: {grupo:"YouTube",nome:"Canal",desc:"Os vídeos do canal",url:"https://youtube.com/@canal",icone:"yt"}
// icone: twitch, yt, tt, ig, x, dc ou link. Coloque destaque:true em um deles para virar a faixa grande do topo.
let LINKS=[];
const ICONES={
 twitch:['<path d="M11.64 5.93h1.43v4.28h-1.43m3.93-4.28H17v4.28h-1.43M7 2L3.43 5.57v12.86h4.28V22l3.57-3.57h2.85L20.57 12V2m-1.43 9.29l-2.85 2.85h-2.86l-2.5 2.5v-2.5H7.71V3.43h11.43z"/>',1],
 yt:['<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.2v5.6l4.8-2.8z"/>'],
 tt:['<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.9 2.4 4.5 5 4.7"/>'],
 ig:['<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".6"/>'],
 x:['<path d="M4 4l16 16M20 4L4 20"/>'],
 dc:['<path d="M5 5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><circle cx="9" cy="11.5" r=".9"/><circle cx="15" cy="11.5" r=".9"/>'],
 link:['<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>']
};
const ARW='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
function icone(k,sz){
  const [d,fill]=ICONES[k]||ICONES.link;
  return `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" ${fill?'fill="currentColor"':'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${d}</svg>`;
}
function renderLinks(){
  const box=$("#lista-links"),ok=LINKS.filter(l=>l&&l.nome&&/^https:\/\//.test(l.url||""));
  if(!ok.length){box.innerHTML='<div class="card"><h3>Nenhum link ainda</h3><p>Os links das redes da K4rlla vão aparecer aqui.</p></div>';return}
  const dest=ok.find(l=>l.destaque),grupos=new Map(),mostra=u=>u.replace(/^https:\/\//,"").replace(/\/$/,"");
  ok.filter(l=>l!==dest).forEach(l=>{const g=l.grupo||"Links";if(!grupos.has(g))grupos.set(g,[]);grupos.get(g).push(l)});
  let h="";
  if(dest)h+=`<a class="lk-hero" href="${esc(dest.url)}" target="_blank" rel="noopener"><div class="lh-t"><span class="tag">${esc(dest.grupo||"Destaque")}</span><h3>${esc(dest.nome)}</h3>${dest.desc?`<p>${esc(dest.desc)}</p>`:""}<code>${esc(mostra(dest.url))}</code></div><div class="lh-r"><span class="gl">${icone(dest.icone,110)}</span><span class="watch">Abrir ${ARW}</span></div></a>`;
  if(grupos.size)h+='<div class="cols">'+[...grupos].map(([g,l])=>`<div class="col"><h3>${esc(g)}</h3>${l.map(x=>`<a class="rl" href="${esc(x.url)}" target="_blank" rel="noopener"><span class="ib">${icone(x.icone,24)}</span><span class="tx"><b>${esc(x.nome)}</b>${x.desc?`<small>${esc(x.desc)}</small>`:""}<code>${esc(mostra(x.url))}</code></span><span class="ar">${ARW}</span></a>`).join("")}</div>`).join("")+'</div>';
  box.innerHTML=h;
}
renderLinks();

// ---- Enviar ----
let tipo="Vídeo";
$("#tipo").addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b)return;
  tipo=b.dataset.v;
  document.querySelectorAll("#tipo button").forEach(x=>x.setAttribute("aria-pressed",x===b));
});
// Converte o link enviado em um player embutido (só endereços montados a partir de IDs validados)
function embed(raw){
  let u;try{u=new URL(raw)}catch(e){return null}
  if(u.protocol!=="https:"&&u.protocol!=="http:")return null;
  const h=u.hostname.replace(/^(www\.|m\.)/,""),p=u.pathname;let m;
  if(h==="youtube.com"||h==="youtu.be"){
    let id=null;
    if(h==="youtu.be")id=p.slice(1).split("/")[0];
    else if((m=p.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)))id=m[1];
    else if(p==="/watch")id=u.searchParams.get("v");
    if(id&&/^[\w-]{11}$/.test(id))return{nome:"YouTube",src:"https://www.youtube.com/embed/"+id,vert:true};
  }
  if(h==="tiktok.com"&&(m=p.match(/\/video\/(\d{8,25})/)))return{nome:"TikTok",src:"https://www.tiktok.com/embed/v2/"+m[1],vert:true};
  if(h==="instagram.com"&&(m=p.match(/\/(p|reel|reels|tv)\/([\w-]+)/)))return{nome:"Instagram",src:"https://www.instagram.com/"+(m[1]==="reels"?"reel":m[1])+"/"+m[2]+"/embed",vert:false};
  return null;
}
function playerHTML(url){
  const e=embed(url);
  if(!e)return `<p>${esc(url)}</p><p>Este link não abre aqui. Use o link completo do vídeo (TikTok, YouTube Shorts ou Instagram).</p>`;
  const alto=/\/(reel|tv)\//.test(e.src),classe=e.vert?"vert":"ig "+(alto?"reel":"post");
  const original=/^https?:\/\//i.test(url)?` <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abrir o original</a>`:"";
  return `<div class="player ${classe}"><iframe src="${e.src}" title="${e.nome}" loading="lazy" allowfullscreen allow="encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation"></iframe></div><p class="fallback">Se o vídeo não aparecer ou não tocar, o ${e.nome} pode estar bloqueando a exibição aqui.${original}</p>`;
}
// ---- Comunicação com o servidor (/api) ----
async function api(url,op={}){
  const r=await fetch(url,{method:op.metodo||"GET",credentials:"same-origin",headers:op.corpo?{"Content-Type":"application/json",accept:"application/json"}:{accept:"application/json"},body:op.corpo?JSON.stringify(op.corpo):undefined});
  let d=null;try{d=await r.json()}catch(e){}
  if(!r.ok)throw Object.assign(new Error((d&&d.erro)||"Erro"),{status:r.status,detalhe:d&&d.detalhe});
  return d;
}
let USUARIO=null,ADMIN=false,meusEnvios=[],todosEnvios=[];
const ST={analise:"Em análise",aprovado:"Aprovado",recusado:"Recusado"},CL={aprovado:"st-ok",recusado:"st-no"};
const aviso=t=>{$("#adm-aviso").textContent=t||""};
function itemEnvio(x,admin){
  const st=ST[x.status]?x.status:"analise";
  const quem=admin&&x.usuarios?" · "+esc(x.usuarios.login):"";
  return `<div class="opt" data-id="${esc(x.id)}"><div class="row"><span class="tag">${esc(x.tipo)}${quem}</span><span class="tag ${CL[st]||""}">${ST[st]}</span></div>${playerHTML(x.url)}${x.mensagem?`<p>${esc(x.mensagem)}</p>`:""}${admin?'<div class="seg"><button type="button" data-a="aprovado">Aprovar</button><button type="button" data-a="recusado">Recusar e excluir</button><button type="button" data-a="del">Excluir</button></div>':""}</div>`;
}
function meus(){
  $("#meus").innerHTML=!USUARIO?"<p>Entre com a Twitch para enviar e acompanhar seus envios.</p>":meusEnvios.length?meusEnvios.map(x=>itemEnvio(x,false)).join(""):"<p>Nada por aqui ainda. Envie o primeiro.</p>";
}
async function carregarMeus(){
  meusEnvios=[];
  if(USUARIO){try{meusEnvios=(await api("/api/envios")).envios||[]}catch(e){}}
  meus();
}
$("#f-env").addEventListener("submit",async e=>{
  e.preventDefault();
  if(!USUARIO){$("#env-msg-ok").textContent="Entre com a Twitch para enviar.";abrirEntrar();return}
  const url=$("#env-url").value.trim();
  try{
    await api("/api/envios",{metodo:"POST",corpo:{tipo,url,mensagem:$("#env-msg").value}});
    e.target.reset();
    $("#env-msg-ok").textContent=embed(url)?"Enviado. A moderação vai analisar.":"Enviado, mas este link não abre aqui. Use o link completo do vídeo.";
    carregarMeus();
  }catch(err){
    if(err.status===401){USUARIO=null;meus();abrirEntrar()}
    $("#env-msg-ok").textContent=err.status===401?"Sua sessão acabou. Entre com a Twitch de novo.":err.status===429?"Você enviou muitos links seguidos. Tente mais tarde.":err.status===400?"Confira o link e tente de novo.":"Não foi possível enviar agora.";
  }
});

// ---- Conteúdo público (filmes, jogos e links do Supabase) ----
async function carregarConteudo(fresco){
  try{
    const c=await api("/api/conteudo"+(fresco?"?v="+Date.now():""));
    if(ADMIN&&c.falhas&&c.falhas.length)aviso("Não foi possível ler do banco: "+c.falhas.join(", ")+". Veja os logs da Vercel.");
    filmesAtuais=(c.filmes||[]).map(f=>({id:f.tmdb_id,titulo:f.titulo||"",nota:f.nota==null?null:Number(f.nota),criado:f.criado_em||""}));
    jogosAtuais=(c.jogos||[]).map(j=>({id:j.id,t:j.titulo,s:j.comentario||"",n:j.nota==null?null:Number(j.nota),capa:j.capa||"",criado:j.criado_em||""}));
    LINKS=(c.links||[]).map(l=>({id:l.id,grupo:l.grupo,nome:l.nome,desc:l.descricao||"",url:l.url,icone:l.icone,destaque:l.destaque}));
  }catch(e){}
  carregarFilmes();renderJogos();renderLinks();
  if(ADMIN){admFilmes();admJogos();admLinks()}
}

const recarregar=()=>carregarConteudo(true);

// ---- Administração ----
const nomeNum=v=>{const n=parseFloat(String(v).replace(",","."));return isFinite(n)?Math.min(10,Math.max(0,n)):null};
function admUI(){
  $("#adm-login").hidden=ADMIN;$("#adm-painel").hidden=!ADMIN;$("#card-fila").hidden=!ADMIN;
}
function erroAdm(e,verbo){
  if(e.status===401){ADMIN=false;admUI();return "Sua sessão acabou. Entre de novo."}
  if(e.status===400)return "Confira os dados e tente de novo.";
  return "Não foi possível "+(verbo||"salvar")+"."+(e.detalhe?" Motivo: "+e.detalhe:" Tente de novo.");
}
async function admAcao(url,op,depois){
  try{await api(url,op);aviso("");if(depois)await depois()}catch(e){aviso(erroAdm(e))}
}
function renderFila(){
  if(!ADMIN)return;
  const h=todosEnvios.length?todosEnvios.map(x=>itemEnvio(x,true)).join(""):"<p>Nenhum envio por aqui ainda.</p>";
  $("#fila-enviar").innerHTML=h;$("#adm-envios").innerHTML=h;
  const rec=todosEnvios.filter(x=>x.status==="recusado").length;
  $("#adm-limpar").hidden=!rec;$("#adm-limpar").textContent="Excluir todos os recusados ("+rec+")";
}
async function admEnvios(){
  try{todosEnvios=(await api("/api/admin?r=envios")).itens||[];renderFila()}catch(e){aviso(erroAdm(e,"carregar os envios"))}
}
function admFilmes(){
  $("#adm-lista-filmes").innerHTML=filmesAtuais.length?filmesAtuais.map((f,i)=>`<div class="opt"><div class="row"><b>${esc(f.titulo||"Filme "+f.id)} <small>(TMDB ${esc(f.id)})</small></b><button class="btn" type="button" data-rm="${i}">Remover</button></div><label>Nota da K4rlla<input type="number" min="0" max="10" step="0.1" value="${f.nota==null?"":esc(f.nota)}" data-nota="${i}"></label></div>`).join(""):"<p>Nenhum filme ainda.</p>";
}
function admJogos(){
  $("#adm-lista-jogos").innerHTML=jogosAtuais.length?jogosAtuais.map((j,i)=>`<div class="opt"><div class="row"><b>${esc(j.t)}</b><button class="btn" type="button" data-rm="${i}">Remover</button></div><label>Nota da K4rlla<input type="number" min="0" max="10" step="0.1" value="${j.n==null?"":esc(j.n)}" data-nota="${i}"></label>${j.s?`<p>${esc(j.s)}</p>`:""}</div>`).join(""):"<p>Nenhum jogo ainda.</p>";
}
function admLinks(){
  $("#adm-lista-links").innerHTML=LINKS.length?LINKS.map((l,i)=>`<div class="opt"><div class="row"><b>${esc(l.nome)} <small>(${esc(l.grupo||"Links")}${l.destaque?" · destaque":""})</small></b><button class="btn" type="button" data-rm="${i}">Remover</button></div><p>${esc(l.url)}</p></div>`).join(""):"<p>Nenhum link ainda.</p>";
}
async function buscarTmdb(q){
  try{const r=await fetch("/api/tmdb?q="+encodeURIComponent(q),{headers:{accept:"application/json"}});return r.ok?(await r.json()).results||[]:null}catch(e){return null}
}
$("#af-bt").addEventListener("click",async()=>{
  const q=$("#af-q").value.trim(),box=$("#af-res");if(!q)return;
  box.textContent="Buscando…";const r0=await buscarTmdb(q);
  if(r0===null){box.textContent="A busca não está disponível agora. Confira se o TMDB_TOKEN está configurado na Vercel. Você pode colar o link do filme no campo abaixo.";return}
  const r=r0.slice(0,6);
  box.innerHTML=r.length?r.map(m=>`<button type="button" data-id="${esc(m.id)}" data-t="${esc(m.title)}">${esc(m.title)} ${m.release_date?`(${esc(m.release_date.slice(0,4))})`:""}</button>`).join(""):"Nada encontrado.";
});
$("#af-res").addEventListener("click",e=>{const b=e.target.closest("button[data-id]");if(b){$("#af-id").value=b.dataset.id;$("#af-t").value=b.dataset.t}});
$("#af-add").addEventListener("click",()=>{
  const v=$("#af-id").value.trim(),m=v.match(/movie\/(\d+)/)||v.match(/^(\d+)$/);
  if(!m){aviso("Cole o link do filme no TMDB ou o número dele.");return}
  admAcao("/api/admin?r=filmes",{metodo:"POST",corpo:{tmdb_id:Number(m[1]),titulo:$("#af-t").value.trim(),nota:nomeNum($("#af-n").value)}},async()=>{["#af-id","#af-t","#af-n","#af-q"].forEach(i=>$(i).value="");$("#af-res").textContent="";await carregarConteudo(true)});
});
$("#adm-lista-filmes").addEventListener("click",e=>{
  const b=e.target.closest("button[data-rm]");if(!b)return;
  admAcao("/api/admin?r=filmes&id="+encodeURIComponent(filmesAtuais[+b.dataset.rm].id),{metodo:"DELETE"},recarregar);
});
$("#adm-lista-filmes").addEventListener("change",e=>{
  const i=e.target.dataset.nota;if(i==null)return;
  admAcao("/api/admin?r=filmes&id="+encodeURIComponent(filmesAtuais[+i].id),{metodo:"PATCH",corpo:{nota:nomeNum(e.target.value)}},recarregar);
});
async function buscarIgdb(q){
  try{
    const r=await fetch("/api/igdb?q="+encodeURIComponent(q),{credentials:"same-origin",headers:{accept:"application/json"}});
    let d=null;try{d=await r.json()}catch(e){}
    return r.ok?(d&&d.results)||[]:{erro:(d&&d.erro)||"Erro "+r.status}
  }catch(e){return{erro:"Não foi possível falar com o servidor."}}
}
$("#aj-bt").addEventListener("click",async()=>{
  const q=$("#aj-q").value.trim(),box=$("#aj-res");if(!q)return;
  box.textContent="Buscando…";const r=await buscarIgdb(q);
  if(!Array.isArray(r)){box.textContent="A busca de jogos não está disponível: "+r.erro+" Você pode preencher o nome e o link da capa à mão.";return}
  box._r=r;
  box.innerHTML=r.length?r.map((g,i)=>`<button type="button" data-i="${i}">${esc(g.nome)}${g.ano?` (${esc(g.ano)})`:""}</button>`).join(""):"Nada encontrado.";
});
$("#aj-res").addEventListener("click",e=>{
  const b=e.target.closest("button[data-i]");if(!b)return;
  const g=$("#aj-res")._r[+b.dataset.i];$("#aj-t").value=g.nome;$("#aj-c").value=g.capa||"";
});
$("#aj-add").addEventListener("click",()=>{
  const t=$("#aj-t").value.trim(),capa=$("#aj-c").value.trim();
  if(!t){aviso("Escreva o nome do jogo.");return}
  if(capa&&!/^https:\/\//i.test(capa)){aviso("O link da capa precisa começar com https://");return}
  admAcao("/api/admin?r=jogos",{metodo:"POST",corpo:{titulo:t,comentario:$("#aj-s").value.trim(),nota:nomeNum($("#aj-n").value),capa}},async()=>{["#aj-q","#aj-t","#aj-s","#aj-n","#aj-c"].forEach(i=>$(i).value="");$("#aj-res").textContent="";await carregarConteudo(true)});
});
$("#adm-lista-jogos").addEventListener("change",e=>{
  const i=e.target.dataset.nota;if(i==null)return;
  admAcao("/api/admin?r=jogos&id="+encodeURIComponent(jogosAtuais[+i].id),{metodo:"PATCH",corpo:{nota:nomeNum(e.target.value)}},recarregar);
});
$("#adm-lista-jogos").addEventListener("click",e=>{
  const b=e.target.closest("button[data-rm]");if(!b)return;
  admAcao("/api/admin?r=jogos&id="+encodeURIComponent(jogosAtuais[+b.dataset.rm].id),{metodo:"DELETE"},recarregar);
});
$("#al-add").addEventListener("click",()=>{
  const nome=$("#al-n").value.trim(),url=$("#al-u").value.trim();
  if(!nome||!/^https:\/\//i.test(url)){aviso("Escreva o nome e um endereço que comece com https://");return}
  admAcao("/api/admin?r=links",{metodo:"POST",corpo:{grupo:$("#al-g").value.trim(),nome,descricao:$("#al-d").value.trim(),url,icone:$("#al-i").value,destaque:$("#al-dest").checked}},async()=>{["#al-g","#al-n","#al-d","#al-u"].forEach(i=>$(i).value="");$("#al-dest").checked=false;await carregarConteudo(true)});
});
$("#adm-lista-links").addEventListener("click",e=>{
  const b=e.target.closest("button[data-rm]");if(!b)return;
  admAcao("/api/admin?r=links&id="+encodeURIComponent(LINKS[+b.dataset.rm].id),{metodo:"DELETE"},recarregar);
});
$("#adm-tabs").addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b)return;
  document.querySelectorAll("#adm-tabs button").forEach(x=>x.setAttribute("aria-pressed",x===b));
  document.querySelectorAll(".adm-p").forEach(p=>p.hidden=p.dataset.p!==b.dataset.t);
});
function cliqueModerar(e){
  const b=e.target.closest("button[data-a]");if(!b)return;
  const id=encodeURIComponent(b.closest(".opt").dataset.id),url="/api/admin?r=envios&id="+id;
  if(b.dataset.a==="aprovado")return admAcao(url,{metodo:"PATCH",corpo:{status:"aprovado"}},admEnvios);
  // Recusar = excluir o envio. Excluir = excluir sem marcar como recusado. Os dois pedem confirmação.
  const msg=b.dataset.a==="recusado"?"Recusar e excluir este envio? Isso não pode ser desfeito.":"Excluir este envio? Isso não pode ser desfeito.";
  if(confirm(msg))admAcao(url,{metodo:"DELETE"},admEnvios);
}
$("#adm-limpar").addEventListener("click",()=>{
  if(confirm("Excluir todos os envios recusados? Isso não pode ser desfeito."))admAcao("/api/admin?r=envios&status=recusado",{metodo:"DELETE"},admEnvios);
});
$("#fila-enviar").addEventListener("click",cliqueModerar);$("#adm-envios").addEventListener("click",cliqueModerar);
$("#bt-lock").addEventListener("click",()=>{location.hash="#admin"});
async function verificarAdmin(){
  try{await api("/api/admin?a=sessao");ADMIN=true}catch(e){ADMIN=false}
  admUI();
  if(ADMIN){admEnvios();admFilmes();admJogos();admLinks()}
}
$("#f-adm").addEventListener("submit",async e=>{
  e.preventDefault();$("#adm-rt").textContent="";
  try{
    await api("/api/admin?a=login",{metodo:"POST",corpo:{usuario:$("#adm-u").value.trim(),senha:$("#adm-s").value}});
    $("#adm-s").value="";await verificarAdmin();
  }catch(err){$("#adm-rt").textContent=err.status===401?"Usuário ou senha incorretos.":err.status===429?"Muitas tentativas. Tente de novo mais tarde.":"Não foi possível entrar agora."}
});
$("#adm-sair").addEventListener("click",async()=>{
  try{await api("/api/admin?a=sair",{metodo:"POST"})}catch(e){}
  ADMIN=false;todosEnvios=[];admUI();
});

// ---- Awards (site à parte) ----
function iniciarAwards(){
  if(!/^https:\/\//.test(AWARDS_URL))return;
  const l=$("#aw-link");l.href=AWARDS_URL;l.hidden=false;
  $("#aw-txt").textContent="A votação e as categorias do Awards estão no site oficial. Clique para abrir.";
}

// ---- Entrar (popup) ----
const dlg=$("#dlg-entrar");
function abrirEntrar(msg){
  $("#lg-ok").textContent=msg||"";
  $("#dlg-deslogado").hidden=!!USUARIO;$("#dlg-logado").hidden=!USUARIO;
  if(USUARIO)$("#dlg-nome").textContent="Você entrou como "+(USUARIO.nome||USUARIO.login)+".";
  if(!dlg.open)dlg.showModal();
}
document.querySelector(".links a.login").addEventListener("click",e=>{e.preventDefault();abrirEntrar()});
$("#dlg-x").addEventListener("click",()=>dlg.close());
dlg.addEventListener("click",e=>{if(e.target===dlg)dlg.close()});
$("#bt-twitch").addEventListener("click",async()=>{
  const bt=$("#bt-twitch"),msg=$("#lg-ok");
  bt.disabled=true;msg.textContent="Abrindo a Twitch…";
  try{
    const r=await fetch("/api/auth?a=twitch&modo=json",{credentials:"same-origin",headers:{accept:"application/json"}});
    let d=null;try{d=await r.json()}catch(e){}
    if(r.ok&&d&&/^https:\/\/id\.twitch\.tv\//.test(d.url)){location.href=d.url;return}
    msg.textContent=r.status===404?"O servidor do site não respondeu (api/auth não encontrado). Confira se a pasta api foi enviada para a Vercel.":(d&&d.erro)||"Não foi possível iniciar o login com a Twitch.";
  }catch(e){msg.textContent="Não foi possível falar com o servidor do site. Abra o site pelo endereço publicado e tente de novo."}
  bt.disabled=false;
});
$("#bt-convidado").addEventListener("click",()=>dlg.close());
$("#bt-sair").addEventListener("click",async()=>{
  try{await api("/api/auth?a=sair",{metodo:"POST"})}catch(e){}
  USUARIO=null;meusEnvios=[];meus();atualizarConta();dlg.close();
});
function atualizarConta(){
  const l=document.querySelector(".links a.login");
  l.setAttribute("aria-label",USUARIO?"Conta de "+(USUARIO.nome||USUARIO.login):"Entrar");
  l.title=USUARIO?(USUARIO.nome||USUARIO.login):"Entrar";
}
async function carregarSessao(){
  try{USUARIO=(await api("/api/auth?a=me")).usuario||null}catch(e){USUARIO=null}
  atualizarConta();
  if(USUARIO)carregarMeus();else meus();
  if(/[?&]erro=login/.test(location.search)){
    const m=(location.search.match(/[?&]motivo=(\w+)/)||[])[1];
    history.replaceState(null,"",location.pathname+location.hash);
    abrirEntrar("Não foi possível entrar com a Twitch."+(m==="recusado"?" Você não autorizou o acesso.":" Tente de novo.")+(m&&m!=="recusado"?" (código: "+m+")":""));
  }
}

// ---- Prévia da transmissão ----
function iniciarTwitch(){
  const f=$("#tw-player");if(!f)return;
  const parent=location.hostname||"localhost";
  f.src="https://player.twitch.tv/?channel="+encodeURIComponent(CANAL_TWITCH)+"&parent="+encodeURIComponent(parent)+"&muted=true&autoplay=true";
}

// ---- Configuração vinda da Vercel (/api/config) ----
async function carregarConfig(){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),4000);
  try{
    const r=await fetch("/api/config",{headers:{accept:"application/json"},signal:c.signal});
    if(r.ok){
      const j=await r.json();
      if(/^[A-Za-z0-9_]{3,25}$/.test(j.canalTwitch||""))CANAL_TWITCH=j.canalTwitch;
      if(/^https:\/\//.test(j.awardsUrl||""))AWARDS_URL=j.awardsUrl;
    }
  }catch(e){}finally{clearTimeout(t)}
  iniciarTwitch();iniciarAwards();
}
carregarConfig();

rota();
carregarSessao();
verificarAdmin();
carregarConteudo();
