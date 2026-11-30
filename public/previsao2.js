/* Previsão de demanda energética 2 — projetos vigentes. Demand = Σ operations (projected production × energy coefficient).
   Everything comes from /api/previsao2 (authenticated: it names companies), built by scripts/build_previsao2_base.py from the
   Squad 1 production base and the curated curves in previsao2/premissas_vigentes.json; nothing is recomputed here.
   Four sub-tabs: forecast, operations, assumptions and methodology. Charts follow the Previsão de demanda tab (previsao.js). */
(()=>{'use strict';
const el=id=>document.getElementById(id);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CEN=['baixo','referencia','alto'];
const COR_CEN={baixo:'#d7a43a',referencia:'#0f6fb0',alto:'#b03a55'};
const COR_P1='#57768b';
const COR_SEG=['#0f6fb0','#c2681b','#0d9488','#b03a55','#8250c4','#d7a43a','#3f8f3f','#a0522d'];
const COR_OUTROS='#9fb3c2';
const FONT=12,CHAR=FONT*.58,TOP_SEG=7;
let d=null,loaded=false,aba='previsao',cenario='referencia',quebra='mineral',opSel=null;

const fmt=(v,c=0)=>v==null||!Number.isFinite(v)?'—':I18N.num(v,{maximumFractionDigits:c,minimumFractionDigits:c});
const twh=v=>fmt(v/1e6,2);
const gwh=v=>fmt(v/1e3,1);
const ano=v=>I18N.num(v,{useGrouping:false});
// Chaves por extenso: o teste de tradução procura cada uma.
const nomeCen=c=>({baixo:t('p2.cen.baixo'),referencia:t('p2.cen.referencia'),alto:t('p2.cen.alto')}[c]||c);
const nomeGrupo=g=>({agro:t('p2.g.agro'),construcao:t('p2.g.construcao'),demais:t('p2.g.demais')}[g]||g);
const nomeModelo=m=>({proporcional:t('p2.mod.proporcional'),fixo_variavel:t('p2.mod.fixo_variavel'),segue_minerio:t('p2.mod.segue_minerio')}[m]||m);
const tip=(...p)=>p.filter(x=>x!=null&&x!=='').map(E).join('&#10;');
const largura=id=>Math.max(280,Math.round((el(id).clientWidth||860)));
const totalDe=(c,a)=>d.totais[c].find(r=>r.ano===a);
const niceStep=v=>{if(!(v>0))return 1;const p=Math.pow(10,Math.floor(Math.log10(v))),n=v/p;return(n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*p};
const legenda=items=>`<div class="pn-legend">${items.map(([n,c,dash])=>`<span><i style="background:${c}${dash?';height:3px;vertical-align:3px':''}"></i>${E(n)}</span>`).join('')}</div>`;

/* ---------- tooltip, scoped to this tab ---------- */
function tooltip(){
 const box=document.createElement('div');box.className='pn-tip';box.setAttribute('role','tooltip');box.hidden=true;document.body.append(box);
 const alvo=e=>e.target&&e.target.closest?e.target.closest('#previsao2-view [data-tip]'):null;
 const show=(n,x,y)=>{box.innerHTML=n.getAttribute('data-tip');box.hidden=false;const r=box.getBoundingClientRect();
  let l=x+14,tp=y+16;if(l+r.width>innerWidth-8)l=x-r.width-14;if(tp+r.height>innerHeight-8)tp=y-r.height-12;
  box.style.left=Math.max(8,l)+'px';box.style.top=Math.max(8,tp)+'px'};
 document.addEventListener('mousemove',e=>{const n=alvo(e);if(n)show(n,e.clientX,e.clientY);else if(!box.hidden)box.hidden=true});
 document.addEventListener('click',e=>{const n=alvo(e);if(n)show(n,e.clientX,e.clientY)},true);
 addEventListener('scroll',()=>{box.hidden=true},true)}

/* ---------- charts (inline SVG, one y axis each) ---------- */
function eixoY(max){const passo=niceStep(max/4),topo=Math.ceil(max/passo)*passo||1,ticks=[];for(let v=0;v<=topo+1e-9;v+=passo)ticks.push(v);return{topo,ticks}}
function linhas(w,series,o){
 const H=o.altura||600,L=58,R=16,T=14,B=30,xs=[...new Set(series.flatMap(s=>s.pontos.map(p=>p.x)))].sort((a,b)=>a-b);
 const ey=eixoY(Math.max(...series.flatMap(s=>s.pontos.map(p=>p.y)),1e-9)*1.06),x0=xs[0],x1=xs[xs.length-1];
 const X=v=>L+(w-L-R)*(x1===x0?0.5:(v-x0)/(x1-x0)),Y=v=>T+(H-T-B)*(1-v/ey.topo);
 let s=`<svg width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" font-size="${FONT}" role="img" aria-label="${E(o.aria)}">`;
 for(const v of ey.ticks)s+=`<line x1="${L}" x2="${w-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e8eef2"/><text x="${L-8}" y="${Y(v)+4}" text-anchor="end" fill="#637787">${E(o.fy(v))}</text>`;
 const passo=Math.max(1,Math.ceil(xs.length/Math.max(2,Math.floor((w-L-R)/(4*CHAR+14)))));
 xs.forEach((v,i)=>{const fim=xs.length-1;if(i===fim||(i%passo===0&&fim-i>=passo))s+=`<text x="${X(v)}" y="${H-10}" text-anchor="middle" fill="#637787">${E(ano(v))}</text>`});
 for(const se of series){if(!se.pontos.length)continue;
  s+=`<path d="M${se.pontos.map(p=>X(p.x)+','+Y(p.y)).join('L')}" fill="none" stroke="${se.cor}" stroke-width="${se.largura||2}" stroke-linejoin="round"${se.tracejado?' stroke-dasharray="6 4"':''}/>`;
  const ult=se.pontos[se.pontos.length-1];s+=`<circle cx="${X(ult.x)}" cy="${Y(ult.y)}" r="3.5" fill="${se.cor}" stroke="#fff" stroke-width="2"/>`}
 const meia=(w-L-R)/Math.max(1,xs.length-1)/2;
 for(const v of xs){const lt=o.tipAno(v);if(lt)s+=`<rect x="${X(v)-meia}" y="${T}" width="${meia*2}" height="${H-T-B}" fill="transparent" data-tip="${tip(...lt)}" class="pv-hit"/>`}
 return s+'</svg>'}
function colunas(w,anosL,segs,o){
 const H=600,L=58,R=12,T=14,B=30,tot=anosL.map(a=>segs.reduce((s,g)=>s+(g.valores[a]||0),0));
 const ey=eixoY(Math.max(...tot,1e-9)*1.06),Y=v=>T+(H-T-B)*(1-v/ey.topo),passoX=(w-L-R)/anosL.length,bw=Math.max(6,Math.min(34,passoX*.62));
 let s=`<svg width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" font-size="${FONT}" role="img" aria-label="${E(o.aria)}">`;
 for(const v of ey.ticks)s+=`<line x1="${L}" x2="${w-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e8eef2"/><text x="${L-8}" y="${Y(v)+4}" text-anchor="end" fill="#637787">${E(o.fy(v))}</text>`;
 const passo=Math.max(1,Math.ceil((4*CHAR+10)/passoX));
 anosL.forEach((a,i)=>{const cx=L+passoX*(i+.5);let acc=0;
  segs.forEach((g,j)=>{const v=g.valores[a]||0;if(v<=0)return;const y0=Y(acc),y1=Y(acc+v);acc+=v;const h=Math.max(0,y0-y1-(j?1:0));
   s+=`<rect x="${cx-bw/2}" y="${y1}" width="${bw}" height="${h}" fill="${g.cor}" data-tip="${tip(g.nome+' · '+ano(a),o.fv(v),t('p2.tip.share',{v:fmt(v/tot[i]*100,0)}),t('p2.tip.total',{v:o.fv(tot[i])}))}"/>`});
  if(i===anosL.length-1||(i%passo===0&&anosL.length-1-i>=passo))s+=`<text x="${cx}" y="${H-10}" text-anchor="middle" fill="#637787">${E(ano(a))}</text>`});
 return s+'</svg>'}
function tabela(cab,ls,num){
 return `<table class="pn-table"><thead><tr>${cab.map((h,i)=>`<th${num&&num.includes(i)?' class="num"':''}>${E(h)}</th>`).join('')}</tr></thead><tbody>`
  +ls.map(l=>`<tr${l.attrs||''}>${(l.cells||l).map((c,i)=>`<td${num&&num.includes(i)?' class="num"':''}>${c}</td>`).join('')}</tr>`).join('')+'</tbody></table>'}
function csv(nome,cab,ls){
 const q=v=>{v=String(v??'');return /[",;\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const blob=new Blob(['﻿'+[cab,...ls].map(l=>l.map(q).join(',')).join('\n')],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=nome;document.body.append(a);a.click();
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},0)}

/* ---------- sub-tab 1: forecast ---------- */
function metricas(){
 const a0=d.anos[0],a1=d.anos[d.anos.length-1],r0=totalDe('referencia',a0),r1=totalDe('referencia',a1);
 const b1=totalDe('baixo',a1),h1=totalDe('alto',a1),cagr=Math.pow(r1.energia_mwh/r0.energia_mwh,1/(a1-a0))-1;
 const m=(rot,val,det)=>`<div class="metric"><span>${E(rot)}</span><strong>${E(val)}</strong><small>${E(det)}</small></div>`;
 el('p2-metrics').innerHTML=
  m(t('p2.k.base',{a:ano(a0)}),twh(r0.energia_mwh)+' TWh',t('p2.k.baseSub',{m:fmt(r0.metalurgia_mwh/r0.energia_mwh*100,0)}))
  +m(t('p2.k.fim',{a:ano(a1)}),twh(r1.energia_mwh)+' TWh',t('p2.k.fimSub',{lo:twh(b1.energia_mwh),hi:twh(h1.energia_mwh)}))
  +m(t('p2.k.cagr'),(cagr>=0?'+':'')+fmt(cagr*100,2)+'% '+t('p2.k.aa'),t('p2.k.cagrSub',{a:ano(a0),b:ano(a1)}))
  +m(t('p2.k.ops'),fmt(d.nivel_a.length)+' + '+fmt(d.nivel_b.reduce((s,g)=>s+g.empresas,0)),t('p2.k.opsSub',{n:fmt(d.nivel_a.length)}))}
function graficoTotal(){
 const A=d.anos,w=largura('p2-total'),p1=d.comparacao_previsao1&&d.comparacao_previsao1.total.referencia||{};
 const series=CEN.map(c=>({nome:nomeCen(c),cor:COR_CEN[c],largura:c===cenario?3:2,pontos:A.map(a=>({x:a,y:totalDe(c,a).energia_mwh/1e6}))}));
 const pp=A.filter(a=>p1[String(a)]!=null).map(a=>({x:a,y:p1[String(a)]/1e6}));
 if(pp.length)series.push({nome:t('p2.c.p1'),cor:COR_P1,tracejado:true,pontos:pp});
 el('p2-total').innerHTML=linhas(w,series,{aria:t('p2.c.totalT'),fy:v=>fmt(v,1),
  tipAno:a=>[ano(a),...CEN.map(c=>`${nomeCen(c)}: ${twh(totalDe(c,a).energia_mwh)} TWh`),p1[String(a)]!=null?`${t('p2.c.p1')}: ${twh(p1[String(a)])} TWh`:null]})
  +legenda([...CEN.map(c=>[nomeCen(c),COR_CEN[c]]),...(pp.length?[[t('p2.c.p1'),COR_P1,true]]:[])])}
function segmentos(){
 const A=d.anos;
 if(quebra==='operacao'){
  const segs=d.nivel_a.map(o=>({nome:o.nome+(o.metalurgia?' ⚙':''),valores:Object.fromEntries(o.serie[cenario].map(p=>[p.ano,p.energia_mwh]))}));
  const b={};for(const g of d.nivel_b)for(const p of g.serie[cenario])b[p.ano]=(b[p.ano]||0)+p.energia_mwh;
  segs.sort((x,y)=>(y.valores[A[0]]||0)-(x.valores[A[0]]||0));
  const top=segs.slice(0,TOP_SEG).map((g,i)=>({...g,cor:COR_SEG[i]})),resto={};
  for(const g of segs.slice(TOP_SEG))for(const a of A)resto[a]=(resto[a]||0)+(g.valores[a]||0);
  for(const a of A)resto[a]=(resto[a]||0)+(b[a]||0);
  return [...top,{nome:t('p2.c.outrasOps'),cor:COR_OUTROS,valores:resto}]}
 const pm=d.por_mineral[cenario],ms=Object.keys(pm).sort((x,y)=>pm[y][0]-pm[x][0]);
 const top=ms.slice(0,TOP_SEG).map((m,i)=>({nome:m,cor:COR_SEG[i],valores:Object.fromEntries(A.map((a,j)=>[a,pm[m][j]]))}));
 const resto={};for(const m of ms.slice(TOP_SEG))A.forEach((a,j)=>{resto[a]=(resto[a]||0)+pm[m][j]});
 return [...top,{nome:t('p2.c.outrosMin'),cor:COR_OUTROS,valores:resto}]}
function graficoComposicao(){
 el('p2-compT').textContent=t(quebra==='operacao'?'p2.c.compOpT':'p2.c.compMinT',{c:nomeCen(cenario)});
 const segs=segmentos();
 el('p2-comp').innerHTML=colunas(largura('p2-comp'),d.anos,segs,{aria:el('p2-compT').textContent,fy:v=>fmt(v/1e6,1),fv:v=>gwh(v)+' GWh'})
  +legenda(segs.map(g=>[g.nome,g.cor]))}
function tabelaAnos(){
 el('p2-anos').innerHTML=tabela([t('p2.h.ano'),...CEN.map(nomeCen),t('p2.h.metalurgia'),t('p2.h.nivelA'),t('p2.h.nivelB')],
  d.anos.map(a=>[ano(a),...CEN.map(c=>twh(totalDe(c,a).energia_mwh)),twh(totalDe(cenario,a).metalurgia_mwh),twh(totalDe(cenario,a).nivel_a_mwh),twh(totalDe(cenario,a).nivel_b_mwh)]),[1,2,3,4,5,6])
  +`<p class="mk-note">${E(t('p2.t.anosNota',{c:nomeCen(cenario)}))}</p>`}
function tabelaComparacao(){
 const c=d.comparacao_previsao1;if(!c){el('p2-comparacao').innerHTML='';return}
 const r2=a=>{const r=totalDe('referencia',a);return r?twh(r.energia_mwh)+' TWh':'—'},r1=a=>c.total.referencia[String(a)]!=null?twh(c.total.referencia[String(a)])+' TWh':'—';
 el('p2-comparacao').innerHTML=tabela([t('p2.h.item'),t('p2.h.p1'),t('p2.h.p2')],[
  [E(t('p2.cmp.minerais')),E(String(c.minerais_previsao1.length)+' · '+c.minerais_previsao1.join(', ')),E(t('p2.cmp.mineraisP2',{n:fmt(Object.values(d.por_mineral.referencia).filter(v=>v[0]>0).length)}))],
  [E(t('p2.cmp.base2025')),E(twh(c.energia_2025_previsao1_mwh)+' TWh'),E(twh(d.conciliacao_2025.modelo_2025_mwh)+' TWh')],
  [E(t('p2.cmp.bauxita')),E(fmt(c.bauxita_previsao1_coef_mwh_t,2)+' MWh/t'),E(fmt(c.bauxita_previsao2_coef_mwh_t*1000,1)+' kWh/t')],
  ...[2027,2030,2035,2040].map(a=>[E(t('p2.cmp.ano',{a:ano(a)})),E(r1(a)),E(r2(a))])])
  +`<p class="mk-note">${E(t('p2.cmp.nota'))}</p>`}
function exportar(){
 const cab=['ano','cenario','nivel','operacao_ou_grupo','empresa','mineral','metalurgia','producao_t','energia_mwh'],ls=[];
 for(const c of CEN){for(const o of d.nivel_a)for(const p of o.serie[c])ls.push([p.ano,c,'A',o.nome,o.empresa,o.mineral,o.metalurgia?'sim':'nao',p.producao_t,p.energia_mwh]);
  for(const g of d.nivel_b)for(const p of g.serie[c])ls.push([p.ano,c,'B',g.grupo,'',g.mineral,'nao',p.producao_t,p.energia_mwh])}
 csv('minera-goias-previsao2-vigentes.csv',cab,ls)}
function desenharPrevisao(){metricas();el('p2-nota').textContent=t('p2.nota');graficoTotal();graficoComposicao();tabelaAnos();tabelaComparacao()}

/* ---------- sub-tab 2: operations ---------- */
const serieDe=(o,c,a)=>o.serie[c].find(p=>p.ano===a);
function tabelaOps(){
 const A=[2025,2030,2035,2040];
 el('p2-ops').innerHTML=tabela([t('p2.h.operacao'),t('p2.h.empresa'),t('p2.h.curva'),...A.map(a=>t('p2.h.gwhAno',{a:ano(a)})),t('p2.h.modelo')],
  d.nivel_a.map(o=>({attrs:` data-op="${E(o.id)}" class="${o.id===opSel?'on':''}" style="cursor:pointer"`,
   cells:[E(o.nome)+(o.metalurgia?` <span class="pill" title="${E(t('p2.metalTip'))}">${E(t('p2.metal'))}</span>`:''),E(o.empresa),E(o.curva),
    ...A.map(a=>E(gwh(serieDe(o,cenario,a).energia_mwh))),E(nomeModelo(o.energia_modelo))]})),[3,4,5,6])
  +`<p class="mk-note">${E(t('p2.op.cenNota',{c:nomeCen(cenario)}))}</p>`;
 el('p2-ops').querySelectorAll('tr[data-op]').forEach(r=>r.onclick=()=>{opSel=r.dataset.op;tabelaOps();ficha()})}
function ficha(){
 const o=d.nivel_a.find(x=>x.id===opSel);el('p2-ficha').hidden=!o;if(!o)return;
 el('p2-ficha-t').textContent=o.nome;el('p2-ficha-s').textContent=o.empresa+' · '+o.minerais.join(', ')+' · '+o.curva;
 const mk=(campo,div,fy)=>CEN.map(c=>({nome:nomeCen(c),cor:COR_CEN[c],largura:c===cenario?3:2,pontos:o.serie[c].map(p=>({x:p.ano,y:p[campo]/div}))}));
 el('p2-ficha-prod').innerHTML=linhas(largura('p2-ficha-prod'),mk('indice',1),{altura:480,aria:t('p2.op.prodT'),fy:v=>fmt(v,2),
  tipAno:a=>[ano(a),...CEN.map(c=>{const p=serieDe(o,c,a);return `${nomeCen(c)}: ${fmt(p.indice,3)} · ${fmt(p.producao_t,p.producao_t<10?3:0)} t`})]})+legenda(CEN.map(c=>[nomeCen(c),COR_CEN[c]]));
 el('p2-ficha-en').innerHTML=linhas(largura('p2-ficha-en'),mk('energia_mwh',1e3),{altura:480,aria:t('p2.op.enT'),fy:v=>fmt(v,0),
  tipAno:a=>[ano(a),...CEN.map(c=>`${nomeCen(c)}: ${gwh(serieDe(o,c,a).energia_mwh)} GWh`)]});
 const b=o.base_2025,dl=(k,v)=>`<dt>${E(k)}</dt><dd>${v}</dd>`;
 el('p2-ficha-corpo').innerHTML=`<p>${E(o.justificativa)}</p><dl class="mp-dl">`
  +dl(t('p2.f.base2025'),E(`${fmt(b.producao_t,b.producao_t<10?3:0)} t (${b.base}) · ${gwh(b.energia_mwh)} GWh · ${b.coeficiente_mwh_t>=1?fmt(b.coeficiente_mwh_t,2)+' MWh/t':fmt(b.coeficiente_mwh_t*1000,1)+' kWh/t'}`))
  +(o.base_publicada?dl(t('p2.f.publicada'),E(`${fmt(o.base_publicada.valor_2025,0)} ${o.base_publicada.unidade}`)):'')
  +dl(t('p2.f.modelo'),E(nomeModelo(o.energia_modelo)+(o.energia_modelo==='fixo_variavel'?' — '+t('p2.f.fixoVar',{a:gwh(o.energia_fixa_mwh),b:fmt(o.energia_variavel_mwh_t,1)}):'')))
  +dl(t('p2.f.metalurgia'),E(o.metalurgia?t('p2.sim'):t('p2.nao')))+'</dl>'
  +`<h3 class="mk-sub">${E(t('p2.f.fontes'))}</h3><ul class="pv-fontes">`+o.fontes.map(f=>`<li>${/^https?:/.test(f.url)?`<a href="${E(f.url)}" target="_blank" rel="noopener noreferrer">${E(f.nome)}</a>`:`${E(f.nome)} <code>${E(f.url)}</code>`}</li>`).join('')+'</ul>'}
function tabelaGrupos(){
 el('p2-grupos').innerHTML=tabela([t('p2.h.grupo'),t('p2.h.mineral'),t('p2.h.empresas'),t('p2.h.prod2025'),t('p2.h.gwh2025'),t('p2.h.obs'),t('p2.h.gwhAno',{a:ano(2040)}),t('p2.h.semCoef'),t('p2.h.cimento')],
  d.nivel_b.map(g=>[E(nomeGrupo(g.grupo)),E(g.mineral),fmt(g.empresas),fmt(g.producao_2025_t),gwh(g.energia_2025_mwh),
   g.energia_2025_mwh?fmt(g.energia_observada_2025_mwh/g.energia_2025_mwh*100,0)+'%':'—',gwh(g.serie[cenario].find(p=>p.ano===2040).energia_mwh),
   g.producao_sem_coeficiente_t?fmt(g.producao_sem_coeficiente_t):'—',g.carga_cimento_excluida_mwh>500?gwh(g.carga_cimento_excluida_mwh):'—']),[2,3,4,5,6,7,8])
  +`<p class="mk-note">${E(t('p2.op.bNota'))}</p>`}
function desenharOperacoes(){tabelaOps();ficha();tabelaGrupos()}

/* ---------- sub-tab 3: assumptions ---------- */
function desenharPremissas(){
 const pr=d.premissas,par=[['eficiencia_anual','p2.pr.eficiencia',v=>fmt(v*100,1)+'% '+t('p2.k.aa')],['agro_anual','p2.pr.agro',v=>fmt(v*100,2)+'% '+t('p2.k.aa')],
  ['construcao_anual','p2.pr.construcao',v=>fmt(v*100,1)+'% '+t('p2.k.aa')],['demais','p2.pr.demais',v=>'× '+fmt(v,2)]];
 el('p2-pr-cen').innerHTML=tabela([t('p2.h.parametro'),...CEN.map(nomeCen),t('p2.h.fonte')],
  par.map(([k,rot,f])=>[E(t(rot)),...CEN.map(c=>E(f(pr.cenarios[c][k]))),E(pr.fontes_premissas[k]||'')]),[1,2,3]);
 const ancoras=o=>CEN.map(c=>{const pts=o.serie[c].filter((p,i,arr)=>i===0||Math.abs(p.indice-arr[i-1].indice)>1e-9);
  return E(pts.map(p=>`${ano(p.ano)}: ${fmt(p.indice,2)}`).join(' · '))});
 el('p2-pr-curvas').innerHTML=tabela([t('p2.h.operacao'),...CEN.map(nomeCen)],d.nivel_a.map(o=>[E(o.nome),...ancoras(o)]));
 el('p2-pr-regras').innerHTML=Object.values(pr.regras).map(r=>`<li>${E(r)}</li>`).join('')}

/* ---------- sub-tab 4: methodology ---------- */
const REFERENCIAS=[
 ['PERM Goiás 2022–2042 — Caderno 4, Relatório 2: Projeções da produção mineral (UEG/SIC, 2023)','https://files.cercomp.ufg.br/weby/up/1364/o/Relat%C3%B3rio_4.2_-_Proje%C3%A7%C3%B5es_da_produ%C3%A7%C3%A3o_mineral_e_avalia%C3%A7%C3%A3o_das.pdf'],
 ['PNM 2050 — Plano Nacional de Mineração (MME)','https://www.gov.br/mme/pt-br/assuntos/secretarias/geologia-mineracao-e-transformacao-mineral/pnm-2050/pnm-2050-1/pnm-2050-digital-a.pdf'],
 ['Mohr & Evans — projeção mina a mina (UTS)','https://opus.lib.uts.edu.au/bitstream/10453/15252/1/2010002707.pdf'],
 ['Meinert, Robinson & Nassar (USGS) — Mineral Resources: Reserves, Peak Production and the Future (2016)','https://dx.doi.org/10.3390/resources5010014'],
 ['IEA — Global Critical Minerals Outlook 2025','https://www.iea.org/reports/global-critical-minerals-outlook-2025'],
 ['EPE/MME — Caderno de Demanda de Eletricidade, PDE 2032','https://www.gov.br/mme/pt-br/assuntos/noticias/copy_of_CadernodeDemandadeEletricidadePDE2032.pdf'],
 ['Banque de France — elasticidade da oferta mineral ao preço, mina a mina (2025)','https://www.banque-france.fr/en/publications-and-statistics/publications/critical-minerals-estimating-price-elasticity-supply-using-mine-level-data']];
function desenharMetodo(){
 el('p2-m-passos').innerHTML=['p2.m.p1','p2.m.p2','p2.m.p3','p2.m.p4','p2.m.p5','p2.m.p6'].map(k=>`<li>${E(t(k))}</li>`).join('');
 el('p2-m-ref').innerHTML=REFERENCIAS.map(([n,u])=>`<li><a href="${E(u)}" target="_blank" rel="noopener noreferrer">${E(n)}</a></li>`).join('');
 el('p2-m-lim').innerHTML=['p2.m.l1','p2.m.l2','p2.m.l3','p2.m.l4','p2.m.l5'].map(k=>`<li>${E(t(k))}</li>`).join('')}

/* ---------- wiring ---------- */
function mostrarAba(nova){aba=nova;
 document.querySelectorAll('#p2-tabs [data-p2]').forEach(b=>{const on=b.dataset.p2===aba;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))});
 ['previsao','operacoes','premissas','metodo'].forEach(k=>{el('p2-aba-'+k).hidden=k!==aba});desenhar()}
function desenhar(){if(!d)return;
 if(aba==='previsao')desenharPrevisao();else if(aba==='operacoes')desenharOperacoes();else if(aba==='premissas')desenharPremissas();else desenharMetodo()}
async function load(){
 el('p2-error').textContent='';
 try{
  d=await api('/previsao2');tooltip();
  el('p2-cen').innerHTML=CEN.map(c=>`<option value="${c}">${E(nomeCen(c))}</option>`).join('');el('p2-cen').value=cenario;
  el('p2-quebra').innerHTML=`<option value="mineral">${E(t('p2.f.porMineral'))}</option><option value="operacao">${E(t('p2.f.porOperacao'))}</option>`;
  el('p2-cen').onchange=()=>{cenario=el('p2-cen').value;desenhar()};el('p2-quebra').onchange=()=>{quebra=el('p2-quebra').value;desenhar()};
  el('p2-export').onclick=exportar;
  document.querySelectorAll('#p2-tabs [data-p2]').forEach(b=>b.onclick=()=>mostrarAba(b.dataset.p2));
  el('p2-fontes').textContent=t('p2.fontes',{d:d.meta.built_on});
  el('p2-content').hidden=false;mostrarAba(aba);
  let timer;addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(el('previsao2-view').offsetParent)desenhar()},250)});
 }catch(e){el('p2-error').textContent=e.message;console.error(e)}
 finally{el('p2-loading').hidden=true}}
window.showPrevisao2=()=>{if(loaded){desenhar();return}loaded=true;load()};
})();
