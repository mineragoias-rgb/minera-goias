/* Blocos dos relatórios (plano da Frente 9, seção 3).

   Duas camadas:
   - CALC: contas puras sobre as bases, sem DOM. Cada bloco sabe se filtrar por município, empresa ou minério. Roda também
     no Node, e os testes (tests/test_relatorios.py) conferem estas somas contra as abas Atlas e Empresas.
   - DESENHO: o HTML de cada bloco, com o título, o que o número mede, a fonte e o período. Nenhum número é digitado à mão.

   Textos fixos vêm do dicionário (t('rl.…')); nomes de empresa, município e notícia vêm das bases e passam por esc(). */
(function(root){'use strict';
const isNode=typeof module!=='undefined'&&module.exports;
const C=isNode?require('./relatorio-catalogo.js'):root.RelCatalogo;
const norm=C.norm;

/* ================================================================ CALC ================================================== */

const ANO_CFEM=2025;          // último ano fechado da CFEM; 2026 é parcial
const soma=(xs,f=x=>x)=>xs.reduce((s,x)=>s+(+f(x)||0),0);

// CFEM do estado por ano, os 10 municípios que mais arrecadam e a CFEM por substância.
function cfemEstado(atlas,ano=ANO_CFEM){
  const anos=atlas.cfem_years.map(r=>({ano:r.Ano,valor:r.valor,municipios:r.municipios,empresas:r.empresas}));
  const top=atlas.cfem.linhas.map(r=>({mun:r['Município'],valor:+r[String(ano)]||0})).filter(r=>r.valor>0)
    .sort((a,b)=>b.valor-a.valor);
  const total=soma(top,r=>r.valor);
  const ch=atlas.charts.cfem_substances;
  const porSub=ch.labels.map((l,k)=>({sub:l,valor:ch.values[0][k]*1e6})); // o gráfico do atlas está em R$ milhões
  return {anos,top10:top.slice(0,10),total,municipiosComCfem:top.length,porSub,ano};
}

// CFEM de um município por ano e a posição dele no estado em cada ano.
function cfemMunicipio(atlas,nome){
  const k=norm(nome),linhas=atlas.cfem.linhas,anos=atlas.cfem.anos;
  const r=linhas.find(x=>norm(x['Município'])===k);
  if(!r)return null;
  return anos.map(a=>{
    const v=+r[String(a)]||0;
    const pos=v>0?1+linhas.filter(x=>(+x[String(a)]||0)>v).length:null;
    return {ano:a,valor:v,posicao:pos,total:soma(linhas,x=>x[String(a)])};
  });
}

// Quantidade comercializada em 2025 por substância (estado) e valor de venda da produção beneficiada.
function producaoEstado(atlas){
  const subs=[...atlas.production.subs].sort((a,b)=>b.cfem-a.cfem);
  return {subs,beneficiada:atlas.beneficiated};
}

// Substâncias de um município: atlas.production.dados[sub][código IBGE] = [t, CFEM, titulares].
function producaoMunicipio(atlas,codigo){
  const out=[];
  for(const [sub,porMun] of Object.entries(atlas.production.dados)){
    const v=porMun[codigo];if(v)out.push({sub,ton:v[0],cfem:v[1],titulares:v[2],base:(atlas.production.subs.find(s=>s.sub===sub)||{}).base});
  }
  return out.sort((a,b)=>b.cfem-a.cfem);
}

// Municípios que produzem um minério, do maior para o menor (CFEM), com o nome do município.
function municipiosDoMinerio(atlas,id){
  const m=C.minerio(id),nomes=new Map(atlas.municipalities.map(x=>[x.code,x.name])),out=[];
  for(const sub of m.anm){
    const porMun=atlas.production.dados[sub];if(!porMun)continue;
    for(const [cod,v] of Object.entries(porMun))out.push({cod,mun:nomes.get(cod)||cod,sub,ton:v[0],cfem:v[1],titulares:v[2]});
  }
  return out.sort((a,b)=>b.cfem-a.cfem);
}
function producaoDoMinerio(atlas,id){
  const m=C.minerio(id);
  return atlas.production.subs.filter(s=>m.anm.includes(s.sub));
}

/* Empresas com dados (aba Empresas, /api/empresas): uma linha por empresa, mineral e ano. A energia é da empresa inteira e se
   repete nas linhas de cada mineral do mesmo ano: aqui ela entra uma vez por empresa e ano. */
function empresasComDados(emp){
  const porCnpj=new Map();
  for(const l of emp.linhas){
    if(!porCnpj.has(l.cnpj_raiz))porCnpj.set(l.cnpj_raiz,{cnpj:l.cnpj_raiz,empresa:l.empresa,grupo:l.grupo,operacao:l.operacao,
      municipios:new Set(),minerais:new Set(),linhas:[]});
    const e=porCnpj.get(l.cnpj_raiz);
    (l.municipios||[]).forEach(m=>e.municipios.add(m));
    (l.mineral?[l.mineral]:(l.minerais_na_carga_ccee||[])).forEach(m=>e.minerais.add(m));
    e.linhas.push(l);
  }
  return [...porCnpj.values()].map(e=>({...e,municipios:[...e.municipios],minerais:[...e.minerais]}))
    .sort((a,b)=>a.empresa.localeCompare(b.empresa));
}
// Energia anualizada por empresa e ano (uma vez só).
function energiaPorAno(e){
  const m=new Map();
  for(const l of e.linhas)if(l.energia&&!m.has(l.ano))m.set(l.ano,l.energia.mwh_empresa_anualizado??l.energia.mwh_anualizado);
  return m;
}
/* Resumo do estado: para cada empresa, o ano fechado mais recente com produção declarada (até 2025, para as empresas ficarem
   comparáveis; 2026 só entra se for o único). Sem produção declarada, fica a energia de 2025. */
function resumoEmpresas(emp,anoMax=ANO_CFEM){
  return empresasComDados(emp).map(e=>{
    const comProd=e.linhas.filter(l=>l.producao),fechados=comProd.filter(l=>l.ano<=anoMax);
    const base=fechados.length?fechados:comProd;
    const ano=base.length?Math.max(...base.map(l=>l.ano)):(e.linhas.some(l=>l.ano===anoMax&&l.energia)?anoMax:null);
    const linhas=base.filter(l=>l.ano===ano);
    return {cnpj:e.cnpj,empresa:e.empresa,grupo:e.grupo,ano,minerais:e.minerais,
      producao:linhas.map(l=>({mineral:l.mineral,valor:l.producao.valor,unidade:l.producao.unidade,produto:l.producao.produto,
        coef:l.coeficiente?l.coeficiente.valor:null,coefUn:l.coeficiente?l.coeficiente.unidade:null,
        exclusiva:l.coeficiente?l.coeficiente.energia_exclusiva:null})),
      energia:ano!=null?energiaPorAno(e).get(ano)??null:null};
  });
}

// Estudo Mineração e Cerrado (Squad 2): soma por recorte. Soma de medianas por projeto, não mediana da soma.
const RISCOS=['Baixo','Médio','Alto','Muito alto'];
function impacto(features){
  const P=features.map(f=>f.properties);
  const porRisco=Object.fromEntries(RISCOS.map(r=>[r,0]));
  for(const p of P)if(p.risco in porRisco)porRisco[p.risco]++;
  return {n:P.length,areaLavrada:soma(P,p=>p.area_lavrada_2025),areaTitulo:soma(P,p=>p.area_titulo_ha),
    desmat:soma(P,p=>p.pot_desmat_nativa_ha_p50),desmat05:soma(P,p=>p.pot_desmat_nativa_ha_p05),desmat95:soma(P,p=>p.pot_desmat_nativa_ha_p95),
    co2:soma(P,p=>p.pot_tCO2_p50),co205:soma(P,p=>p.pot_tCO2_p05),co295:soma(P,p=>p.pot_tCO2_p95),
    porRisco,projetos:P.slice().sort((a,b)=>(b.risco_score-a.risco_score)||(b.pot_tCO2_p50-a.pot_tCO2_p50))};
}
const impactoMunicipio=(geo,nome)=>impacto(geo.features.filter(f=>norm(f.properties.municipio)===norm(nome)));
const impactoMinerio=(geo,id)=>impacto(geo.features.filter(f=>C.minerioDe(f.properties.categoria)===id||C.minerioDe(f.properties.mineral)===id));
function impactoEmpresa(geo,apelidos){
  const fs=geo.features.filter(f=>C.cita(f.properties.empresa,apelidos));
  const r=impacto(fs);r.nomes=[...new Set(fs.map(f=>f.properties.empresa))];return r;
}

// Titulares por CFEM (/api/empresas/atlas): rows = [empresa(i), ano, mun(idx), min(idx), valor].
function titularesPorCfem(ae,filtro,ano=ANO_CFEM){
  const porI=new Map(ae.empresas.map(e=>[e.i,e])),acc=new Map();
  for(const r of ae.cfem.rows){if(r[1]!==ano||!filtro(r))continue;acc.set(r[0],(acc.get(r[0])||0)+r[4])}
  const total=soma([...acc.values()]);
  return {total,lista:[...acc.entries()].map(([i,v])=>({i,nome:(porI.get(i)||{}).nome||'—',cnpj:(porI.get(i)||{}).cnpj,valor:v}))
    .sort((a,b)=>b.valor-a.valor)};
}
function titularesMunicipio(ae,codigo){
  const idx=ae.dims.mun.findIndex(m=>m[0]===codigo);
  return idx<0?{total:0,lista:[]}:titularesPorCfem(ae,r=>r[2]===idx);
}
function titularesMinerio(ae,id){
  const m=C.minerio(id),idx=new Set(ae.dims.min.map((x,k)=>m.anm.includes(x[0])?k:-1).filter(k=>k>=0));
  return titularesPorCfem(ae,r=>idx.has(r[3]));
}

// Radar de notícias (latest.json): as mais recentes, do estado, de um município ou de um minério.
// A mesma matéria chega por mais de um caminho (o feed do jornal e a busca, com " - Jornal" no fim): entra uma vez.
const chaveTitulo=s=>norm(String(s||'').replace(/\s[-–|]\s[^-–|]{2,60}$/,'')).slice(0,90);
function noticias(news,filtro,n=8){
  const vistos=new Set();
  return news.itens.filter(filtro).sort((a,b)=>String(b.published_at).localeCompare(String(a.published_at)))
    .filter(it=>{const k=chaveTitulo(it.title);if(vistos.has(k))return false;vistos.add(k);return true}).slice(0,n);
}
const noticiasEstado=news=>noticias(news,it=>it.regional===1);
// Município: as notícias do radar que o citam (termo regional ou título) e as que a aba Empresas ligou a empresas e que o
// citam no título. Uma lista só, a mesma matéria uma vez.
function noticiasMunicipio(news,nome,ae=null,n=8){
  const k=norm(nome),cita=s=>(' '+norm(s)+' ').includes(' '+k+' ');
  const doRadar=(news?news.itens:[]).filter(it=>norm(it.regiao_termo)===k||cita(it.title));
  const daAba=(ae?ae.noticias:[]).filter(x=>cita(x.t)).map(x=>({title:x.t,link:x.u,published_at:x.d,fonte:''}));
  return noticias({itens:[...doRadar,...daAba]},()=>true,n);
}

// Previsão: a de hoje (previsão 2, por operação) com a referência da previsão 1 ao lado.
// A aba mostra uma projeção só (vigentes + prováveis + possíveis, `totais_geral`); sem ela, os vigentes (`totais`).
function previsao(p2){
  const t=p2.totais_geral||p2.totais,anos=p2.anos;
  const ref1=(p2.comparacao_previsao1&&p2.comparacao_previsao1.total)||{};
  const serie=c=>anos.map(a=>{const r=t[c].find(x=>x.ano===a);return r?r.energia_mwh:null});
  const p1=c=>anos.map(a=>ref1[c]&&ref1[c][String(a)]!=null?ref1[c][String(a)]:null);
  return {anos,ano0:anos[0],anoN:anos[anos.length-1],cenarios:p2.meta.cenarios,serie:Object.fromEntries(p2.meta.cenarios.map(c=>[c,serie(c)])),
    p1ref:p1('referencia'),base:t.referencia[0].energia_mwh,metalurgia:p2.totais.referencia[0].metalurgia_mwh,built:p2.meta.built_on,
    novos:p2.totais_geral?t.referencia[t.referencia.length-1].novos_mwh:null};
}
// Energia projetada de um minério (previsão 2, por mineral e cenário).
function energiaMinerio(p2,id){
  const m=C.minerio(id),out={};
  for(const c of p2.meta.cenarios){
    const pm=(p2.por_mineral_geral||p2.por_mineral)[c]||{};let s=null;
    for(const nome of m.anm)if(pm[nome]){s=s||p2.anos.map(()=>0);pm[nome].forEach((v,k)=>s[k]+=v)}
    if(s)out[c]=s;
  }
  return Object.keys(out).length?{anos:p2.anos,serie:out}:null;
}
// Série da produção beneficiada (previsão 1, Anuário Mineral) — só os minérios do modelo.
function beneficiadaMinerio(p1,id){
  const m=C.minerio(id);
  const x=p1.minerais.find(v=>m.anm.includes(v.nome));
  return x?{nome:x.nome,base:x.base_producao,serie:x.historico.serie}:null;
}

const CALC={ANO_CFEM,cfemEstado,cfemMunicipio,producaoEstado,producaoMunicipio,municipiosDoMinerio,producaoDoMinerio,
  empresasComDados,energiaPorAno,resumoEmpresas,impacto,impactoMunicipio,impactoMinerio,impactoEmpresa,
  titularesMunicipio,titularesMinerio,noticias,noticiasEstado,noticiasMunicipio,previsao,energiaMinerio,beneficiadaMinerio};

if(isNode){module.exports={CALC};return}

/* ================================================================ DESENHO =============================================== */

const t=(k,v)=>root.t(k,v);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(v,d=0)=>v==null||!isFinite(v)?'—':root.I18N.num(v,{minimumFractionDigits:d,maximumFractionDigits:d});
// Número grande em texto curto: mil, mi, bi.
function curto(v,d=1){
  if(v==null||!isFinite(v))return '—';const a=Math.abs(v);
  if(a>=1e9)return num(v/1e9,d)+' '+t('rl.u.bi');
  if(a>=1e6)return num(v/1e6,d)+' '+t('rl.u.mi');
  if(a>=1e3)return num(v/1e3,d)+' '+t('rl.u.mil');
  return num(v,a<10?2:0);
}
const brl=v=>'R$ '+curto(v);
const gwh=v=>num(v/1e3,0)+' GWh';
const twh=v=>num(v/1e6,2)+' TWh';
const ha=v=>num(v,0)+' ha';
const data=s=>{if(!s)return '';const d=new Date(s);return isNaN(d)?String(s).slice(0,10):d.toLocaleDateString(root.I18N.locale())};
// Quantidade com a unidade certa: ouro e prata em kg (a base está em t).
function qtd(sub,ton){
  if(/^(Ouro|Prata)$/.test(sub))return num(ton*1e3,0)+' kg';
  return num(ton,ton<100?1:0)+' t';
}
const nomeMin=id=>{const m=C.minerio(id);return m?(root.I18N.lang==='en'?m.en:m.pt):id};

function bloco(id,titulo,corpo,fonte,status){
  return `<section class="rl-bloco" id="rl-b-${id}"><div class="rl-bh"><h2>${esc(titulo)}</h2>${status?`<span class="rl-st rl-st-${status}">${esc(t(`rl.st.${status}`))}</span>`:''}</div>${corpo}<p class="rl-fonte">${fonte}</p></section>`;
}
const fonte=(origem,periodo)=>`<b>${esc(t('rl.fonte'))}</b> ${esc(origem)}${periodo?` · <b>${esc(t('rl.periodo'))}</b> ${esc(periodo)}`:''}`;
const vazio=msg=>`<p class="rl-vazio">${esc(msg)}</p>`;
const nota=msg=>`<p class="rl-nota">${esc(msg)}</p>`;
function kpis(lista){
  return `<div class="rl-kpis">${lista.map(([v,l,s])=>`<div class="rl-kpi"><b>${esc(v)}</b><span>${esc(l)}</span>${s?`<small>${esc(s)}</small>`:''}</div>`).join('')}</div>`;
}
function tabela(cab,linhas,classe=''){
  if(!linhas.length)return '';
  return `<div class="rl-tw"><table class="${classe}"><thead><tr>${cab.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${
    linhas.map(l=>`<tr>${l.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// Barras horizontais em HTML: imprimem bem e se ajustam à largura da folha.
function barras(itens,fmt,max=null){
  if(!itens.length)return '';
  const m=max??(Math.max(...itens.map(i=>i.valor),0)||1);
  return `<div class="rl-barras">${itens.map(i=>`<div class="rl-barra"><span class="rl-bl" title="${esc(i.rotulo)}">${esc(i.rotulo)}</span><span class="rl-bt"><i style="width:${Math.max(0.5,i.valor/m*100).toFixed(1)}%"></i></span><span class="rl-bv">${esc(fmt(i.valor))}</span></div>`).join('')}</div>`;
}
// Colunas em SVG (séries anuais). parcial: rótulos que aparecem mais claros.
function colunas(rotulos,valores,fmt,parcial=[]){
  const W=640,H=200,pe=24,pt=18,n=rotulos.length,max=Math.max(...valores.filter(v=>v!=null),0)||1,lw=W/n,bw=Math.min(46,lw*.62);
  let s=`<svg class="rl-svg" viewBox="0 0 ${W} ${H+pe}" role="img" aria-label="${esc(t('rl.graf'))}">`;
  rotulos.forEach((r,k)=>{
    const v=valores[k]||0,h=(H-pt)*v/max,x=k*lw+(lw-bw)/2,y=H-h,p=parcial.includes(r);
    s+=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" class="${p?'rl-c-parcial':'rl-c'}"/>`;
    s+=`<text x="${(x+bw/2).toFixed(1)}" y="${(y-5).toFixed(1)}" text-anchor="middle" class="rl-tv">${esc(fmt(v))}</text>`;
    s+=`<text x="${(x+bw/2).toFixed(1)}" y="${H+16}" text-anchor="middle" class="rl-tx">${esc(r)}${p?'*':''}</text>`;
  });
  return s+'</svg>';
}
// Linhas em SVG. series: [{nome, valores, classe, tracejada}]
function linhas(rotulos,series,fmt){
  const W=640,H=220,pe=24,pl=74,pr=22,pt=12,todos=series.flatMap(s=>s.valores).filter(v=>v!=null);
  const max=Math.max(...todos)*1.05||1,min=Math.min(0,...todos);
  const X=k=>pl+(W-pl-pr)*k/Math.max(1,rotulos.length-1),Y=v=>pt+(H-pt)*(1-(v-min)/(max-min||1));
  let s=`<svg class="rl-svg" viewBox="0 0 ${W} ${H+pe}" role="img" aria-label="${esc(t('rl.graf'))}">`;
  for(let k=0;k<=4;k++){const v=min+(max-min)*k/4,y=Y(v);s+=`<line x1="${pl}" x2="${W-pr}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="rl-grade"/><text x="${pl-6}" y="${(y+4).toFixed(1)}" text-anchor="end" class="rl-tx">${esc(fmt(v))}</text>`}
  const passo=Math.ceil(rotulos.length/9);
  rotulos.forEach((r,k)=>{if(k%passo===0||k===rotulos.length-1)s+=`<text x="${X(k).toFixed(1)}" y="${H+16}" text-anchor="middle" class="rl-tx">${esc(r)}</text>`});
  for(const se of series){
    const pts=se.valores.map((v,k)=>v==null?null:`${X(k).toFixed(1)},${Y(v).toFixed(1)}`).filter(Boolean).join(' ');
    if(pts)s+=`<polyline points="${pts}" class="rl-l ${se.classe||''}"${se.tracejada?' stroke-dasharray="5 4"':''}/>`;
  }
  s+='</svg>';
  return s+`<div class="rl-legenda">${series.map(se=>`<span><i class="rl-l-${se.classe||''}${se.tracejada?' rl-trac':''}"></i>${esc(se.nome)}</span>`).join('')}</div>`;
}
const link=(u,txt)=>/^https?:\/\//.test(String(u))?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(txt)}</a>`:esc(txt);
function listaNoticias(itens,campos){
  return `<ol class="rl-news">${itens.map(it=>{const c=campos(it);return `<li>${link(c.url,c.titulo)}<small>${esc([c.fonte,data(c.data)].filter(Boolean).join(' · '))}</small></li>`}).join('')}</ol>`;
}
const camposLatest=it=>({url:it.link,titulo:it.title,fonte:it.fonte,data:it.published_at});

/* ---------- blocos que se repetem ---------- */
function blocoImpacto(id,r,ctx){
  const per=t('rl.te.periodo');
  if(!r||!r.n)return bloco(id,t('rl.b.impacto'),vazio(ctx.vazio||t('rl.te.vazio')),fonte(t('rl.te.fonte'),per),ctx.status);
  const top=r.projetos.slice(0,ctx.n||8);
  return bloco(id,t('rl.b.impacto'),
    kpis([[num(r.n),t('rl.te.projetos')],[ha(r.areaLavrada),t('rl.te.lavrada')],
      [ha(r.desmat),t('rl.te.desmat'),t('rl.te.faixa',{a:num(r.desmat05),b:num(r.desmat95)})],
      [num(r.co2/1e3,1)+' '+t('rl.u.ktco2'),t('rl.te.co2'),t('rl.te.faixa',{a:num(r.co205/1e3,1),b:num(r.co295/1e3,1)})]])+
    `<div class="rl-risco">${RISCOS.map(k=>`<span class="rl-r rl-r${RISCOS.indexOf(k)}"><b>${num(r.porRisco[k])}</b>${esc(t(`rl.te.risco.${RISCOS.indexOf(k)}`))}</span>`).join('')}</div>`+
    (ctx.lista===false?'':`<h3>${esc(t('rl.te.maiores',{n:top.length}))}</h3>`+tabela([t('rl.h.projeto'),t('rl.h.titular'),t('rl.h.mun'),t('rl.h.mineral'),t('rl.h.risco'),t('rl.h.co2')],
      top.map(p=>[esc(p.projeto),esc(p.empresa),esc(p.municipio),esc(p.mineral),esc(p.risco),num(p.pot_tCO2_p50/1e3,1)])))+
    (ctx.extra||'')+nota(t('rl.te.nota')),
    fonte(t('rl.te.fonte'),per),ctx.status);
}
function blocoNoticias(id,itens,ctx){
  const corpo=itens.length?listaNoticias(itens,ctx.campos||camposLatest):vazio(ctx.vazio);
  return bloco(id,ctx.titulo||t('rl.b.radar'),corpo+(ctx.nota?nota(ctx.nota):''),fonte(ctx.fonte||t('rl.news.fonte'),ctx.periodo),ctx.status);
}

/* ---------- Estado ---------- */
function estado(D){
  const out=[];
  // Previsão
  if(D.p2){
    const p=previsao(D.p2),ult=p.anos.length-1;
    out.push(bloco('previsao',t('rl.b.previsao'),
      kpis([[twh(p.base),t('rl.pv.base',{a:p.ano0}),t('rl.pv.baseSub',{m:num(p.metalurgia/p.base*100)})],
        [twh(p.serie.referencia[ult]),t('rl.pv.fim',{a:p.anoN}),t('rl.pv.faixa',{a:num(p.serie.baixo[ult]/1e6,2),b:num(p.serie.alto[ult]/1e6,2)})],
        [p.p1ref[ult]!=null?twh(p.p1ref[ult]):'—',t('rl.pv.p1',{a:p.anoN}),t('rl.pv.p1Sub')]])+
      linhas(p.anos,[{nome:t('rl.pv.alto'),valores:p.serie.alto,classe:'alto'},{nome:t('rl.pv.ref'),valores:p.serie.referencia,classe:'ref'},
        {nome:t('rl.pv.baixo'),valores:p.serie.baixo,classe:'baixo'},{nome:t('rl.pv.p1n'),valores:p.p1ref,classe:'p1',tracejada:true}],v=>num(v/1e6,1)+' TWh')+
      tabela([t('rl.h.ano'),t('rl.pv.baixo'),t('rl.pv.ref'),t('rl.pv.alto'),t('rl.pv.p1n')],
        p.anos.map((a,k)=>[a,k]).filter(([a])=>a===p.ano0||a%5===0).map(([a,k])=>[a,twh(p.serie.baixo[k]),twh(p.serie.referencia[k]),twh(p.serie.alto[k]),p.p1ref[k]!=null?twh(p.p1ref[k]):'—']))+
      nota(t('rl.pv.nota')),
      fonte(t('rl.pv.fonte'),t('rl.pv.periodo',{a:p.ano0,b:p.anoN,d:p.built}))));
  }else out.push(bloco('previsao',t('rl.b.previsao'),vazio(t('rl.falhaBase')),''));
  // Arrecadação
  if(D.atlas){
    const c=cfemEstado(D.atlas),ult=c.anos[c.anos.length-1];
    out.push(bloco('arrecadacao',t('rl.b.arrecadacao'),
      kpis([[brl(c.total),t('rl.cf.total',{a:c.ano})],[num(c.municipiosComCfem),t('rl.cf.muns',{a:c.ano})],[brl(ult.valor),t('rl.cf.parcial',{a:ult.ano}),D.atlas.meta.periods.cfem]])+
      `<h3>${esc(t('rl.cf.porAno'))}</h3>`+colunas(c.anos.map(a=>String(a.ano)),c.anos.map(a=>a.valor),v=>curto(v,0),[String(ult.ano)])+
      `<div class="rl-2"><div><h3>${esc(t('rl.cf.top',{a:c.ano}))}</h3>${barras(c.top10.map(r=>({rotulo:r.mun,valor:r.valor})),brl)}</div>`+
      `<div><h3>${esc(t('rl.cf.porSub',{a:c.ano}))}</h3>${barras(c.porSub.map(r=>({rotulo:r.sub==='outras'?t('rl.outras'):r.sub,valor:r.valor})),brl)}</div></div>`+
      nota(t('rl.cf.nota')),
      fonte(t('rl.cf.fonte'),D.atlas.meta.periods.cfem)));
    // Produção
    const pr=producaoEstado(D.atlas),b=pr.beneficiada;
    out.push(bloco('producao',t('rl.b.producao'),
      `<h3>${esc(t('rl.pr.qtd',{a:ANO_CFEM}))}</h3>`+
      tabela([t('rl.h.substancia'),t('rl.h.qtd'),t('rl.h.cfem'),t('rl.h.muns')],pr.subs.map(s=>[esc(s.sub),qtd(s.sub,s.ton),brl(s.cfem),num(s.municipios)]))+
      `<h3>${esc(t('rl.pr.benef',{a:b[0].ano,b:b[b.length-1].ano}))}</h3>`+
      colunas(b.map(x=>String(x.ano).slice(2)),b.map(x=>x.venda_rs),v=>curto(v,0))+
      nota(t('rl.pr.nota')),
      fonte(t('rl.pr.fonte'),t('rl.pr.periodo',{q:ANO_CFEM,a:b[0].ano,b:b[b.length-1].ano}))));
  }else out.push(bloco('arrecadacao',t('rl.b.arrecadacao'),vazio(t('rl.falhaBase')),''));
  // Empresas
  if(D.empresas){
    const r=resumoEmpresas(D.empresas);
    out.push(bloco('empresas',t('rl.b.empresas'),
      tabela([t('rl.h.empresa'),t('rl.h.ano'),t('rl.h.producao'),t('rl.h.energia'),t('rl.h.coef')],
        r.map(e=>[`<b>${esc(e.empresa)}</b><small>${esc(e.grupo)}</small>`,e.ano??'—',
          e.producao.length?e.producao.map(p=>`${num(p.valor)} ${esc(p.unidade)} <small>${esc(p.produto)}</small>`).join('<br>'):`<span class="rl-mut">${esc(t('rl.emp.semProd'))}</span>`,
          e.energia!=null?gwh(e.energia):'—',
          e.producao.filter(p=>p.coef!=null).map(p=>`${num(p.coef,p.coef<10?2:0)} ${esc(p.coefUn)}${p.exclusiva===false?' †':''}`).join('<br>')||'—']))+
      nota(t('rl.emp.nota')),
      fonte(t('rl.emp.fonte'),t('rl.emp.periodo',{d:D.empresas.meta.built_on}))));
  }else out.push(bloco('empresas',t('rl.b.empresas'),vazio(t('rl.falhaBase')),''));
  // Impacto
  out.push(D.geo?blocoImpacto('impacto',impacto(D.geo.features),{n:10}):bloco('impacto',t('rl.b.impacto'),vazio(t('rl.falhaBase')),''));
  // Radar
  out.push(D.news?blocoNoticias('radar',noticiasEstado(D.news),{vazio:t('rl.news.vazio'),periodo:t('rl.news.periodo',{d:data(D.news.atualizado_em)})})
    :bloco('radar',t('rl.b.radar'),vazio(t('rl.falhaBase')),''));
  return out.join('');
}

/* ---------- Município ---------- */
function municipio(D,codigo){
  const mun=D.atlas.municipalities.find(m=>m.code===codigo);if(!mun)return vazio(t('rl.itemNaoEncontrado'));
  const nome=mun.name,out=[];
  // Quem atua
  {
    const com=D.empresas?empresasComDados(D.empresas).filter(e=>e.municipios.some(m=>norm(m)===norm(nome))):[];
    const tit=D.ae?titularesMunicipio(D.ae,codigo):{total:0,lista:[]};
    let corpo='';
    corpo+=`<h3>${esc(t('rl.qa.comDados'))}</h3>`+(com.length?tabela([t('rl.h.empresa'),t('rl.h.operacao'),t('rl.h.mineral')],
      com.map(e=>[`<b>${esc(e.empresa)}</b><small>${esc(e.grupo)}</small>`,esc(e.operacao),esc(e.minerais.join(', '))])):vazio(t('rl.qa.semDados')));
    corpo+=`<h3>${esc(t('rl.qa.titulares',{a:ANO_CFEM}))}</h3>`+(tit.lista.length?barras(tit.lista.slice(0,10).map(r=>({rotulo:r.nome,valor:r.valor})),brl)
      +nota(t('rl.qa.titNota',{n:num(tit.lista.length),v:brl(tit.total)})):vazio(t('rl.qa.semCfem',{a:ANO_CFEM})));
    out.push(bloco('quem',t('rl.b.quem'),corpo,fonte(t('rl.qa.fonte'),t('rl.qa.periodo',{a:ANO_CFEM}))));
  }
  // Minérios
  {
    const p=producaoMunicipio(D.atlas,codigo);
    out.push(bloco('minerios',t('rl.b.minerios'),p.length?tabela([t('rl.h.substancia'),t('rl.h.qtd'),t('rl.h.cfem'),t('rl.h.titulares')],
      p.map(s=>[esc(s.sub),qtd(s.sub,s.ton),brl(s.cfem),num(s.titulares)]))+nota(t('rl.pr.nota')):vazio(t('rl.mi.vazio',{a:ANO_CFEM})),
      fonte(t('rl.pr.fonteQtd'),String(ANO_CFEM))));
  }
  // Arrecadação (CFEM) — a decisão sobre "cvm": é CFEM.
  {
    const c=cfemMunicipio(D.atlas,nome);
    const corpo=c&&c.some(r=>r.valor>0)?kpis(c.filter(r=>r.ano===ANO_CFEM).map(r=>[brl(r.valor),t('rl.cf.munAno',{a:r.ano}),
        r.posicao?t('rl.cf.pos',{p:r.posicao,n:D.atlas.municipalities.length}):t('rl.cf.semPos')]))+
      colunas(c.map(r=>String(r.ano)),c.map(r=>r.valor),v=>curto(v,1),[String(c[c.length-1].ano)])+
      tabela([t('rl.h.ano'),t('rl.h.cfem'),t('rl.h.posicao'),t('rl.h.parte')],c.map(r=>[r.ano,brl(r.valor),r.posicao?t('rl.ordinal',{p:r.posicao}):'—',r.total?num(r.valor/r.total*100,2)+'%':'—']))
      :vazio(t('rl.cf.munVazio'));
    out.push(bloco('arrecadacao',t('rl.b.arrecadacao'),corpo+nota(t('rl.cf.nota')),fonte(t('rl.cf.fonte'),D.atlas.meta.periods.cfem)));
  }
  // Impacto
  out.push(D.geo?blocoImpacto('impacto',impactoMunicipio(D.geo,nome),{vazio:t('rl.te.vazioMun')}):bloco('impacto',t('rl.b.impacto'),vazio(t('rl.falhaBase')),''));
  // Radar
  if(D.news||D.ae){
    const acompanhado=Object.keys((D.news||{}).municipios||{}).includes(norm(nome));
    out.push(blocoNoticias('radar',noticiasMunicipio(D.news,nome,D.ae),{status:'parcial',fonte:t('rl.news.fonteMun'),vazio:t(acompanhado?'rl.news.vazioMun':'rl.news.naoAcompanhado'),
      nota:t('rl.news.notaMun',{n:Object.keys((D.news||{}).municipios||{}).length}),periodo:D.news?t('rl.news.periodo',{d:data(D.news.atualizado_em)}):''}));
  }else out.push(bloco('radar',t('rl.b.radar'),vazio(t('rl.falhaBase')),''));
  // Energia (extra)
  {
    const e=D.atlas.energy.find(x=>x.cod===codigo);
    out.push(bloco('energia',t('rl.b.energia'),e?kpis([[gwh(e.mwh),t('rl.en.consumo')],[esc(e.sub),t('rl.en.sub')],
      [e.kwh_t!=null&&e.classe==='comparavel'?num(e.kwh_t,1)+' kWh/t':'—',t('rl.en.coef'),e.classe]])+nota(t('rl.en.nota')):vazio(t('rl.en.vazio')),
      fonte(t('rl.en.fonte'),'2025')));
  }
  return {nome,html:out.join('')};
}

/* ---------- Empresa ---------- */
function empresa(D,cnpj){
  const e=empresasComDados(D.empresas).find(x=>x.cnpj===cnpj);if(!e)return {nome:'',html:vazio(t('rl.itemNaoEncontrado'))};
  const aeE=D.ae?D.ae.empresas.find(x=>x.cnpj===cnpj):null,det=aeE&&D.ae.detalhes[String(aeE.i)]||{};
  const out=[];
  // Ficha
  {
    const en=energiaPorAno(e),anos=[...new Set(e.linhas.map(l=>l.ano))].sort();
    const fatos=[[t('rl.h.grupo'),e.grupo],[t('rl.h.operacao'),(det.operacoes||[e.operacao]).join(' · ')],
      [t('rl.h.muns'),(det.municipios_operacao||e.municipios).join(', ')],[t('rl.h.mineral'),e.minerais.join(', ')],['CNPJ',e.cnpj+' (raiz)']];
    const linhasT=[];
    for(const a of anos){
      const ls=e.linhas.filter(l=>l.ano===a);const prods=ls.filter(l=>l.producao);
      linhasT.push([a,prods.length?prods.map(l=>`${esc(l.mineral)}: ${num(l.producao.valor)} ${esc(l.producao.unidade)} <small>${esc(l.producao.produto)} · ${esc(t(`rl.origem.${l.producao.origem||'x'}`))}</small>`).join('<br>'):`<span class="rl-mut">${esc(t('rl.emp.semProdAno'))}</span>`,
        en.has(a)?gwh(en.get(a)):'—',prods.filter(l=>l.coeficiente).map(l=>`${num(l.coeficiente.valor,l.coeficiente.valor<10?2:0)} ${esc(l.coeficiente.unidade)}${l.coeficiente.energia_exclusiva===false?' †':''}`).join('<br>')||'—']);
    }
    out.push(bloco('ficha',t('rl.b.ficha'),`<dl class="rl-fatos">${fatos.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`+
      tabela([t('rl.h.ano'),t('rl.h.producao'),t('rl.h.energia'),t('rl.h.coef')],linhasT)+nota(t('rl.emp.nota')),
      fonte(t('rl.emp.fonte'),t('rl.emp.periodoFicha',{a:anos[0],b:anos[anos.length-1]}))));
  }
  // Impacto (parcial: o estudo usa o nome do titular)
  if(D.geo){
    const ap=C.apelidos({nome:e.empresa,grupo:e.grupo,alias:aeE?aeE.alias:[],cnpj:e.cnpj});
    const r=impactoEmpresa(D.geo,ap);
    out.push(blocoImpacto('impacto',r,{status:'parcial',vazio:t('rl.te.vazioEmp'),
      extra:r.n?`<p class="rl-nota"><b>${esc(t('rl.te.nomesCasados'))}</b> ${esc(r.nomes.join(' · '))}</p>`:''}));
  }else out.push(bloco('impacto',t('rl.b.impacto'),vazio(t('rl.falhaBase')),''));
  // Radar: notícias que a aba Empresas já ligou a esta empresa (contexto de Goiás conferido)
  if(D.ae&&aeE){
    const vistos=new Set(),itens=D.ae.noticias.filter(n=>n.e===aeE.i).sort((a,b)=>String(b.d).localeCompare(String(a.d)))
      .filter(n=>{const k=chaveTitulo(n.t);if(vistos.has(k))return false;vistos.add(k);return true});
    out.push(blocoNoticias('radar',itens.slice(0,10),{titulo:t('rl.b.radarEmp'),campos:n=>({url:n.u,titulo:n.t,data:n.d}),vazio:t('rl.news.vazioEmp'),
      nota:itens.length>10?t('rl.news.mais',{n:num(itens.length)}):'',fonte:t('rl.news.fonteEmp'),periodo:t('rl.news.periodoEmp',{d:D.ae.meta.built_on})}));
  }else out.push(bloco('radar',t('rl.b.radarEmp'),vazio(t('rl.falhaBase')),''));
  return {nome:e.empresa,html:out.join('')};
}

/* ---------- Minério ---------- */
function minerio(D,id){
  const m=C.minerio(id);if(!m)return {nome:'',html:vazio(t('rl.itemNaoEncontrado'))};
  const out=[];
  // Nome
  {
    const linhasN=[[t('rl.nm.anm'),m.anm],[t('rl.nm.ccee'),m.ccee],[t('rl.nm.territorio'),m.territorio],[t('rl.nm.noticias'),m.noticias]]
      .map(([b,ns])=>[esc(b),ns.length?ns.map(n=>`<code>${esc(n)}</code>`).join(' '):`<span class="rl-mut">${esc(t('rl.nm.nao'))}</span>`]);
    out.push(bloco('nome',t('rl.b.nome'),`<p class="rl-lead">${esc(t('rl.nm.lead',{n:nomeMin(id)}))}</p>`+tabela([t('rl.h.base'),t('rl.h.nomes')],linhasN),
      fonte(t('rl.nm.fonte'),'')));
  }
  // Produção 2025
  {
    const p=producaoDoMinerio(D.atlas,id);
    out.push(bloco('producao',t('rl.b.producaoMin'),p.length?kpis(p.flatMap(s=>[[qtd(s.sub,s.ton),t('rl.pr.qtdSub',{s:s.sub})],[brl(s.cfem),t('rl.h.cfem')],[num(s.municipios),t('rl.h.muns')]]))+nota(t('rl.pr.nota'))
      :vazio(t('rl.pr.vazioMin',{a:ANO_CFEM})),fonte(t('rl.pr.fonteQtd'),String(ANO_CFEM))));
  }
  // Produção beneficiada
  {
    const b=D.p1?beneficiadaMinerio(D.p1,id):null;
    out.push(bloco('beneficiada',t('rl.b.beneficiada'),b?colunas(b.serie.map(x=>String(x.ano).slice(2)),b.serie.map(x=>x.producao_t),v=>curto(v,0))
      +nota(t('rl.bn.nota',{b:b.base})):vazio(t('rl.bn.vazio')),fonte(t('rl.bn.fonte'),b?`${b.serie[0].ano}–${b.serie[b.serie.length-1].ano}`:''),'parcial'));
  }
  // Municípios
  {
    const ms=municipiosDoMinerio(D.atlas,id);
    out.push(bloco('municipios',t('rl.b.municipios'),ms.length?tabela([t('rl.h.mun'),t('rl.h.qtd'),t('rl.h.cfem'),t('rl.h.titulares')],
      ms.slice(0,15).map(r=>[esc(r.mun),qtd(r.sub,r.ton),brl(r.cfem),num(r.titulares)]))+(ms.length>15?nota(t('rl.mu.mais',{n:ms.length})):'')
      :vazio(t('rl.pr.vazioMin',{a:ANO_CFEM})),fonte(t('rl.pr.fonteQtd'),String(ANO_CFEM))));
  }
  // Impacto
  out.push(D.geo?blocoImpacto('impacto',impactoMinerio(D.geo,id),{vazio:t('rl.te.vazioMin')}):bloco('impacto',t('rl.b.impacto'),vazio(t('rl.falhaBase')),''));
  // Empresas que produzem
  {
    const com=D.empresas?empresasComDados(D.empresas).filter(e=>e.minerais.some(x=>m.anm.includes(x))):[];
    const tit=D.ae?titularesMinerio(D.ae,id):{total:0,lista:[]};
    out.push(bloco('empresas',t('rl.b.empresasMin'),
      `<h3>${esc(t('rl.qa.comDados'))}</h3>`+(com.length?tabela([t('rl.h.empresa'),t('rl.h.operacao'),t('rl.h.muns')],
        com.map(e=>[`<b>${esc(e.empresa)}</b><small>${esc(e.grupo)}</small>`,esc(e.operacao),esc(e.municipios.join(', '))])):vazio(t('rl.qa.semDadosMin')))+
      `<h3>${esc(t('rl.qa.titulares',{a:ANO_CFEM}))}</h3>`+(tit.lista.length?barras(tit.lista.slice(0,10).map(r=>({rotulo:r.nome,valor:r.valor})),brl)
        +nota(t('rl.qa.titNota',{n:num(tit.lista.length),v:brl(tit.total)})):vazio(t('rl.qa.semCfem',{a:ANO_CFEM}))),
      fonte(t('rl.qa.fonte'),t('rl.qa.periodo',{a:ANO_CFEM}))));
  }
  // Energia (extra)
  {
    const en=D.p2?energiaMinerio(D.p2,id):null;
    const corpo=en?linhas(en.anos,[{nome:t('rl.pv.alto'),valores:en.serie.alto,classe:'alto'},{nome:t('rl.pv.ref'),valores:en.serie.referencia,classe:'ref'},
        {nome:t('rl.pv.baixo'),valores:en.serie.baixo,classe:'baixo'}],v=>num(v/1e3,0)+' GWh')+
      tabela([t('rl.h.ano'),t('rl.pv.baixo'),t('rl.pv.ref'),t('rl.pv.alto')],en.anos.map((a,k)=>[a,k]).filter(([a])=>a===en.anos[0]||a%5===0)
        .map(([a,k])=>[a,gwh(en.serie.baixo[k]),gwh(en.serie.referencia[k]),gwh(en.serie.alto[k])]))+nota(t('rl.pv.notaMin'))
      :vazio(t('rl.pv.vazioMin'));
    out.push(bloco('energia',t('rl.b.energiaMin'),corpo,fonte(t('rl.pv.fonte'),D.p2?t('rl.pv.periodo',{a:D.p2.anos[0],b:D.p2.anos[D.p2.anos.length-1],d:D.p2.meta.built_on}):''),'parcial'));
  }
  return {nome:nomeMin(id),html:out.join('')};
}

root.RelBlocos={CALC,estado,municipio,empresa,minerio,nomeMin,esc};
})(typeof self!=='undefined'?self:this);
