/* Previsão de demanda energética 2 — operating projects plus new ones. Demand = Σ operations (projected production × energy
   coefficient) + new projects (curated Radar projects weighted by maturity + the long tail scored by the precursor model).
   Everything comes from /api/previsao2 (authenticated: it names companies), built by scripts/build_previsao2_base.py and
   scripts/previsao2_novos.py from the Squad 1 production base, previsao2/premissas_*.json and Squad 1/Precursores de projetos;
   nothing is recomputed here. Five sub-tabs: forecast, operations, new projects, assumptions and methodology. Charts follow the
   Previsão de demanda tab (previsao.js). */
(()=>{'use strict';
const el=id=>document.getElementById(id);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CEN=['baixo','referencia','alto'];
const COR_CEN={baixo:'#d7a43a',referencia:'#0f6fb0',alto:'#b03a55'};
const COR_P1='#57768b';
const COR_SEG=['#0f6fb0','#c2681b','#0d9488','#b03a55','#8250c4','#d7a43a','#3f8f3f','#a0522d'];
const COR_OUTROS='#9fb3c2';
const COR_NOVOS={curados:'#1f7a4d',cauda:'#8cc9a1'};
const COR_CAMADA={vigentes:{linha:'#0f6fb0',area:'#d3e4f1'},provaveis:{linha:'#1f7a4d',area:'#8fd0aa'},possiveis:{linha:'#b7791f',area:'#f2d49b'}};
const COR_PROJ=['#1f7a4d','#2b6cb0','#9c4221','#6b46c1','#b7791f'];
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
const vigDe=(c,a)=>d.totais[c].find(r=>r.ano===a);
// Uma projeção só: em cada cenário, vigentes + prováveis + possíveis (o detalhe dos novos fica na sub-aba Projetos novos).
const comNovos=()=>!!d.totais_geral;
const totalDe=(c,a)=>(comNovos()?d.totais_geral:d.totais)[c].find(r=>r.ano===a);
const novoDe=(c,a)=>d.novos.totais[c].find(r=>r.ano===a);
const nomeMat=m=>({'EXPANSÃO':t('p2.mat.expansao'),'PROVÁVEL':t('p2.mat.provavel'),'POSSÍVEL':t('p2.mat.possivel'),'SINAL':t('p2.mat.sinal'),'OPERAÇÃO':t('p2.mat.operacao'),
 'CONSTRUÇÃO':t('p2.mat.construcao'),'DEFINIDO':t('p2.mat.definido')}[m]||m);
const nomeMotivo=m=>({soma:t('p2.mot.soma'),mercado:t('p2.mot.mercado'),titular_contado:t('p2.mot.titular'),amianto:t('p2.mot.amianto'),sem_coeficiente:t('p2.mot.semCoef'),sem_mineral:t('p2.mot.semMineral')}[m]||m);
const nomeAco=m=>({ja_vigente:t('p2.aco.jaVigente'),mercado:t('p2.aco.mercado'),sem_capacidade:t('p2.aco.semCapacidade')}[m]||m);
const nomeGml=g=>({metal_critico:t('p2.mlg.metal'),calcario:t('p2.mlg.calcario'),agregado:t('p2.mlg.agregado'),agua:t('p2.mlg.agua'),outro:t('p2.mlg.outro')}[g]||g);
const nomeClasse=c=>({'provável':t('p2.cl.provavel'),'possível':t('p2.cl.possivel'),'baixa':t('p2.cl.baixa')}[c]||c);
const pct=(v,c=0)=>v==null?'—':fmt(v*100,c)+'%';
const qtd=v=>fmt(v,v<10?2:0);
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
function eixoY(max,min){min=min>0?min:0;const passo=niceStep((max-min)/(min?5:4)),lo=min?Math.floor(min/passo)*passo:0,topo=Math.ceil(max/passo)*passo||1,ticks=[];
 for(let v=lo;v<=topo+1e-9;v+=passo)ticks.push(+v.toFixed(10));return{lo,topo,ticks}}
function linhas(w,series,o){
 const H=o.altura||600,L=58,R=16,T=14,B=30,xs=[...new Set(series.flatMap(s=>s.pontos.map(p=>p.x)))].sort((a,b)=>a-b);
 const areas=o.areas||[],topoAreas=xs.map(x=>areas.reduce((s,ar)=>s+(ar.valores[x]||0),0));
 // o.zoom: o eixo vertical começa perto do menor valor das linhas (as áreas ficam cortadas embaixo, e a aba avisa)
 const ys=series.flatMap(s=>s.pontos.map(p=>p.y)),maxY=Math.max(...ys,...topoAreas,1e-9),minY=Math.min(...ys);
 const ey=o.zoom?eixoY(maxY+(maxY-minY)*.08,Math.max(0,minY-(maxY-minY)*.25)):eixoY(maxY*1.06),x0=xs[0],x1=xs[xs.length-1];
 const X=v=>L+(w-L-R)*(x1===x0?0.5:(v-x0)/(x1-x0)),Y=v=>T+(H-T-B)*(1-(Math.max(v,ey.lo)-ey.lo)/(ey.topo-ey.lo));
 let s=`<svg width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" font-size="${FONT}" role="img" aria-label="${E(o.aria)}">`;
 for(const v of ey.ticks)s+=`<line x1="${L}" x2="${w-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e8eef2"/><text x="${L-8}" y="${Y(v)+4}" text-anchor="end" fill="#637787">${E(o.fy(v))}</text>`;
 const passo=Math.max(1,Math.ceil(xs.length/Math.max(2,Math.floor((w-L-R)/(4*CHAR+14)))));
 xs.forEach((v,i)=>{const fim=xs.length-1;if(i===fim||(i%passo===0&&fim-i>=passo))s+=`<text x="${X(v)}" y="${H-10}" text-anchor="middle" fill="#637787">${E(ano(v))}</text>`});
 // as áreas cobrem só os anos em que têm valor (o consumo medido pode começar antes da projeção)
 const xa=xs.filter(x=>areas.some(ar=>ar.valores[x]!=null)),base=xa.map(()=>0);
 for(const ar of areas){const topo=xa.map((x,i)=>base[i]+(ar.valores[x]||0));
  s+=`<path d="M${xa.map((x,i)=>X(x)+','+Y(topo[i])).join('L')}L${xa.map((x,i)=>X(x)+','+Y(base[i])).reverse().join('L')}Z" fill="${ar.cor}" stroke="none"/>`;
  xa.forEach((x,i)=>{base[i]=topo[i]})}
 for(const se of series){if(!se.pontos.length)continue;
  s+=`<path d="M${se.pontos.map(p=>X(p.x)+','+Y(p.y)).join('L')}" fill="none" stroke="${se.cor}" stroke-width="${se.largura||2}" stroke-linejoin="round"${se.tracejado?' stroke-dasharray="6 4"':''}/>`;
  if(se.marcadores)for(const p of se.pontos)s+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="5" fill="${p.parcial?'#fff':se.cor}" stroke="${se.cor}" stroke-width="2.5"/>`;
  else{const ult=se.pontos[se.pontos.length-1];s+=`<circle cx="${X(ult.x)}" cy="${Y(ult.y)}" r="3.5" fill="${se.cor}" stroke="#fff" stroke-width="2"/>`}}
 const meia=(w-L-R)/Math.max(1,xs.length-1)/2;
 for(const v of xs){const lt=o.tipAno(v);if(lt)s+=`<rect x="${X(v)-meia}" y="${T}" width="${meia*2}" height="${H-T-B}" fill="transparent" data-tip="${tip(...lt)}" class="pv-hit"/>`}
 for(const r of o.rotulos||[])s+=`<text x="${X(r.x)}" y="${Y(r.y)-9}" text-anchor="${r.x===x0?'start':r.x===x1?'end':'middle'}" font-weight="600" fill="#24384a">${E(r.texto)}</text>`;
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
 const a0=d.anos[0],a1=d.anos[d.anos.length-1],r0=totalDe(cenario,a0),r1=totalDe(cenario,a1);
 const b1=totalDe('baixo',a1),h1=totalDe('alto',a1),cagr=Math.pow(r1.energia_mwh/r0.energia_mwh,1/(a1-a0))-1;
 const m=(rot,val,det)=>`<div class="metric"><span>${E(rot)}</span><strong>${E(val)}</strong><small>${E(det)}</small></div>`;
 el('p2-metrics').innerHTML=
  m(t('p2.k.base',{a:ano(a0)}),twh(r0.energia_mwh)+' TWh',t('p2.k.baseSub',{m:fmt(vigDe(cenario,a0).metalurgia_mwh/r0.energia_mwh*100,0)}))
  +m(t('p2.k.fimCen',{a:ano(a1),c:nomeCen(cenario)}),twh(r1.energia_mwh)+' TWh',t('p2.k.fimSub',{lo:twh(b1.energia_mwh),hi:twh(h1.energia_mwh)}))
  +m(t('p2.k.cagr'),(cagr>=0?'+':'')+fmt(cagr*100,2)+'% '+t('p2.k.aa'),t('p2.k.cagrSubCen',{a:ano(a0),b:ano(a1),c:nomeCen(cenario)}))
  +(comNovos()?m(t('p2.k.projecao'),fmt(d.nivel_a.length+d.nivel_b.reduce((s,g)=>s+g.empresas,0))+' + '+fmt(d.novos.projetos.length),
     t('p2.k.projecaoSub',{n:fmt(d.novos.projetos.length),p:fmt((d.novos.cauda.por_motivo.soma||{processos:0}).processos)}))
   :m(t('p2.k.ops'),fmt(d.nivel_a.length)+' + '+fmt(d.nivel_b.reduce((s,g)=>s+g.empresas,0)),t('p2.k.opsSub',{n:fmt(d.nivel_a.length)})))}
function graficoTotal(){
 // linhas empilhadas no cenário escolhido: vigentes embaixo, prováveis e possíveis por cima; a linha de cima é o total
 const A=d.anos,w=largura('p2-total'),cn=nomeCen(cenario);
 const camadas=[{id:'vigentes',nome:t('p2.c.vigentes'),cor:COR_CAMADA.vigentes}];
 if(comNovos())camadas.push({id:'provaveis',nome:t('p2.c.provaveis'),cor:COR_CAMADA.provaveis},{id:'possiveis',nome:t('p2.c.possiveis'),cor:COR_CAMADA.possiveis});
 const valor=(id,a)=>comNovos()?totalDe(cenario,a)[id+'_mwh']:vigDe(cenario,a).energia_mwh;
 const areas=camadas.map(k=>({cor:k.cor.area,valores:Object.fromEntries(A.map(a=>[a,valor(k.id,a)/1e6]))}));
 let acc=A.map(()=>0);
 const series=camadas.map(k=>{acc=acc.map((v,i)=>v+valor(k.id,A[i])/1e6);return {nome:k.nome,cor:k.cor.linha,largura:2.5,pontos:A.map((a,i)=>({x:a,y:acc[i]}))}});
 el('p2-totalT').textContent=t('p2.c.empilhadoT',{c:cn});
 const obs=d.consumo_observado?d.consumo_observado.serie:[];
 const sn=d.sensibilidade_niquel&&el('p2-sens').checked?d.sensibilidade_niquel.serie[cenario]:null;
 if(sn)series.push({nome:t('p2.c.sensNi',{p:fmt(d.sensibilidade_niquel.taxa_anual*100,1)}),cor:'#6b46c1',tracejado:true,largura:2.5,pontos:sn.map(p=>({x:p.ano,y:p.energia_mwh/1e6}))});
 if(obs.length)series.push({nome:t('p2.c.medido'),cor:'#24384a',largura:2.5,marcadores:true,pontos:obs.map(p=>({x:p.ano,y:p.energia_mwh/1e6,parcial:p.meses<12}))});
 const zoom=!el('p2-zero').checked,topo=series[camadas.length-1].pontos,pico=topo.reduce((x,y)=>y.y>x.y?y:x);
 const rot=[topo[0],pico,topo[topo.length-1]].filter((p,k,arr)=>arr.findIndex(q=>q.x===p.x)===k).map(p=>({x:p.x,y:p.y,texto:`${ano(p.x)}: ${fmt(p.y,2)} TWh`}));
 el('p2-total').innerHTML=linhas(w,series,{aria:el('p2-totalT').textContent,fy:v=>fmt(v,zoom?2:1),areas,zoom,rotulos:rot,
  tipAno:a=>[`${ano(a)}${a>=A[0]?' · '+cn:''}`,...(a<A[0]?[]:[...camadas.map(k=>`${k.nome}: ${twh(valor(k.id,a))} TWh`),`${t('p2.c.total')}: ${twh(totalDe(cenario,a).energia_mwh)} TWh`,
   sn?`${t('p2.c.sensNiCurto')}: ${twh(sn.find(p=>p.ano===a).energia_mwh)} TWh`:null]),
   ...obs.filter(p=>p.ano===a).map(p=>p.meses<12?t('p2.c.medidoParcial',{v:twh(p.energia_mwh),n:p.meses,o:twh(p.observado_mwh)}):`${t('p2.c.medido')}: ${twh(p.energia_mwh)} TWh`)]})
  +legenda([...camadas.map(k=>[k.nome,k.cor.linha]),...(obs.length?[[t('p2.c.medido'),'#24384a',true]]:[]),...(sn?[[series[series.length-1].nome,'#6b46c1',true]]:[])])
  +(obs.length?`<p class="mk-note">${E(t('p2.c.medidoNota'))} ${E(d.consumo_observado.escopo)}</p>`:'')
  +(sn?`<p class="mk-note">${E(t('p2.c.sensNiNota',{a:twh(sn.find(p=>p.ano===2030).energia_mwh),b:twh(sn.find(p=>p.ano===2040).energia_mwh),c:twh(totalDe(cenario,2040).energia_mwh)}))} ${E(d.sensibilidade_niquel.nota)}</p>`:'')
  +(zoom?`<p class="mk-note">${E(t('p2.c.eixoNota'))}</p>`:'')}
function segmentos(){return segProjecao()}
function segProjecao(){
 const A=d.anos;
 if(quebra==='operacao'){
  const segs=d.nivel_a.map(o=>({nome:o.nome+(o.metalurgia?' ⚙':''),valores:Object.fromEntries(o.serie[cenario].map(p=>[p.ano,p.energia_mwh]))}));
  if(d.novos){for(const pr of d.novos.projetos)segs.push({nome:pr.nome,valores:Object.fromEntries(pr.serie[cenario].map(p=>[p.ano,p.energia_mwh]))});
   segs.push({nome:t('p2.c.caudaOp'),valores:Object.fromEntries(d.novos.cauda.serie[cenario].map(p=>[p.ano,p.energia_mwh]))});
   if(d.novos.reposicao)segs.push({nome:t('p2.c.reposicao'),valores:Object.fromEntries(d.novos.reposicao.serie[cenario].map(p=>[p.ano,p.energia_mwh]))})}
  const b={};for(const g of d.nivel_b)for(const p of g.serie[cenario])b[p.ano]=(b[p.ano]||0)+p.energia_mwh;
  const peso=g=>Math.max(...A.map(a=>g.valores[a]||0));segs.sort((x,y)=>peso(y)-peso(x));
  const top=segs.slice(0,TOP_SEG).map((g,i)=>({...g,cor:COR_SEG[i]})),resto={};
  for(const g of segs.slice(TOP_SEG))for(const a of A)resto[a]=(resto[a]||0)+(g.valores[a]||0);
  for(const a of A)resto[a]=(resto[a]||0)+(b[a]||0);
  return [...top,{nome:t('p2.c.outrasOps'),cor:COR_OUTROS,valores:resto}]}
 const pm=(d.por_mineral_geral||d.por_mineral)[cenario],ms=Object.keys(pm).sort((x,y)=>Math.max(...pm[y])-Math.max(...pm[x]));
 const top=ms.slice(0,TOP_SEG).map((m,i)=>({nome:m,cor:COR_SEG[i],valores:Object.fromEntries(A.map((a,j)=>[a,pm[m][j]]))}));
 const resto={};for(const m of ms.slice(TOP_SEG))A.forEach((a,j)=>{resto[a]=(resto[a]||0)+pm[m][j]});
 return [...top,{nome:t('p2.c.outrosMin'),cor:COR_OUTROS,valores:resto}]}
function graficoComposicao(){
 el('p2-compT').textContent=t(quebra==='operacao'?'p2.c.compOpT':'p2.c.compMinT',{c:nomeCen(cenario)});
 const segs=segmentos();
 el('p2-comp').innerHTML=colunas(largura('p2-comp'),d.anos,segs,{aria:el('p2-compT').textContent,fy:v=>fmt(v/1e6,1),fv:v=>gwh(v)+' GWh'})
  +legenda(segs.map(g=>[g.nome,g.cor]))}
function tabelaAnos(){
 if(comNovos()){
  el('p2-anos').innerHTML=tabela([t('p2.h.ano'),...CEN.map(nomeCen),t('p2.h.metalurgia'),t('p2.h.nivelA'),t('p2.h.nivelB'),t('p2.h.novos')],
   d.anos.map(a=>{const v=vigDe(cenario,a),g=totalDe(cenario,a);return [ano(a),...CEN.map(c=>twh(totalDe(c,a).energia_mwh)),twh(v.metalurgia_mwh),twh(v.nivel_a_mwh),twh(v.nivel_b_mwh),twh(g.novos_mwh)]}),[1,2,3,4,5,6,7])
   +`<p class="mk-note">${E(t('p2.t.anosNotaUnica',{c:nomeCen(cenario)}))}</p>`;return}
 el('p2-anos').innerHTML=tabela([t('p2.h.ano'),...CEN.map(nomeCen),t('p2.h.metalurgia'),t('p2.h.nivelA'),t('p2.h.nivelB')],
  d.anos.map(a=>[ano(a),...CEN.map(c=>twh(vigDe(c,a).energia_mwh)),twh(vigDe(cenario,a).metalurgia_mwh),twh(vigDe(cenario,a).nivel_a_mwh),twh(vigDe(cenario,a).nivel_b_mwh)]),[1,2,3,4,5,6])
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
 const cab=['ano','cenario','categoria','nivel','operacao_ou_grupo','empresa','mineral','metalurgia','producao_t','energia_mwh'],ls=[];
 for(const c of CEN){for(const o of d.nivel_a)for(const p of o.serie[c])ls.push([p.ano,c,'vigente','A',o.nome,o.empresa,o.mineral,o.metalurgia?'sim':'nao',p.producao_t,p.energia_mwh]);
  for(const g of d.nivel_b)for(const p of g.serie[c])ls.push([p.ano,c,'vigente','B',g.grupo,'',g.mineral,'nao',p.producao_t,p.energia_mwh]);
  if(d.novos){for(const pr of d.novos.projetos)for(const p of pr.serie[c])ls.push([p.ano,c,pr.categoria==='possiveis'?'possivel':'provavel','novo_curado',pr.nome,pr.empresa,pr.mineral,'nao',p.producao,p.energia_mwh]);
   for(const p of d.novos.cauda.serie[c]){ls.push([p.ano,c,'provavel','novo_cauda','cauda (modelo de precursores)','','','nao','',p.provaveis_mwh]);
    ls.push([p.ano,c,'possivel','novo_cauda','cauda (modelo de precursores)','','','nao','',p.possiveis_mwh])}}}
 csv('minera-goias-previsao2.csv',cab,ls)}
function desenharPrevisao(){metricas();el('p2-nota').textContent=t(comNovos()?'p2.notaUnica':'p2.nota');graficoTotal();graficoComposicao();tabelaAnos();tabelaComparacao()}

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

/* ---------- sub-tab 3: new projects (curated Radar projects + the precursor-model tail) ---------- */
const serieNova=(pr,c,a)=>pr.serie[c].find(p=>p.ano===a);
function nvMetricas(){
 const nv=d.novos,ca=nv.cauda,m=(rot,val,det)=>`<div class="metric"><span>${E(rot)}</span><strong>${E(val)}</strong><small>${E(det)}</small></div>`;
 const k=a=>novoDe(cenario,a),soma=ca.por_motivo.soma||{inicios_ate_2030:0,processos:0};
 el('p2-nv-metrics').innerHTML=[2030,2040].map(a=>m(t('p2.nv.k.ano',{a:ano(a),c:nomeCen(cenario)}),gwh(k(a).energia_mwh)+' GWh',t('p2.nv.k.anoSubRep',{c:gwh(k(a).curados_mwh),m:gwh(k(a).cauda_mwh),r:gwh(k(a).reposicao_mwh||0)}))).join('')
  +m(t('p2.nv.k.proj'),fmt(nv.projetos.length),t('p2.nv.k.projSub',{n:fmt(nv.acompanhados.length)}))
  +m(t('p2.nv.k.inicios'),fmt(ca.inicios_ate_2030,0),t('p2.nv.k.iniciosSub',{n:fmt(soma.inicios_ate_2030,1),p:fmt(ca.processos_pontuados)}));
 el('p2-nv-nota').textContent=t('p2.nv.nota')}
function nvGrafico(){
 const A=d.anos.filter(a=>a>d.anos[0]),nv=d.novos;
 el('p2-nv-compT').textContent=t('p2.nv.compT',{c:nomeCen(cenario)});
 const segs=nv.projetos.map((pr,i)=>({nome:pr.nome,cor:COR_PROJ[i%COR_PROJ.length],valores:Object.fromEntries(pr.serie[cenario].map(p=>[p.ano,p.energia_mwh]))}));
 segs.push({nome:t('p2.c.cauda'),cor:COR_NOVOS.cauda,valores:Object.fromEntries(nv.cauda.serie[cenario].map(p=>[p.ano,p.energia_mwh]))});
 if(nv.reposicao)segs.push({nome:t('p2.c.reposicao'),cor:'#c9b37a',valores:Object.fromEntries(nv.reposicao.serie[cenario].map(p=>[p.ano,p.energia_mwh]))});
 el('p2-nv-comp').innerHTML=colunas(largura('p2-nv-comp'),A,segs,{aria:el('p2-nv-compT').textContent,fy:v=>fmt(v/1e3,0),fv:v=>gwh(v)+' GWh'})+legenda(segs.map(g=>[g.nome,g.cor]))}
const textoEnergia=e=>e.regra==='coeficiente_da_operacao'?t('p2.nv.e.coef',{op:e.operacao,v:fmt(e.coeficiente_mwh_por_unidade,2),u:e.unidade})
 :e.regra==='fixo_variavel_da_operacao'?t('p2.nv.e.fv',{op:e.operacao,a:gwh(e.fixo_mwh),b:fmt(e.variavel_mwh_t,2)}):t('p2.nv.e.media',{v:fmt(e.coeficiente_mwh_t,0)});
const textoMl=x=>x?t('p2.nv.ml',{p:pct(x.p5_max,1),n:fmt(x.processos),cl:nomeClasse(x.classe)}):t('p2.nv.mlSem');
function nvProjetos(){
 const A=[2030,2035,2040];
 el('p2-nv-proj').innerHTML=tabela([t('p2.h.projeto'),t('p2.h.empresa'),t('p2.h.maturidade'),t('p2.h.pesos'),t('p2.h.periodo'),t('p2.h.capacidade'),t('p2.h.gwhPleno'),
   ...A.map(a=>t('p2.h.gwhAno',{a:ano(a)})),t('p2.h.modeloMl')],
  d.novos.projetos.map(pr=>[E(pr.nome),E(pr.empresa),E(nomeMat(pr.maturidade)),E(CEN.map(c=>fmt(pr.pesos[c],2)).join(' / ')),E(ano(pr.inicio)+'–'+ano(pr.fim)),
   E(qtd(pr.capacidade)+' '+pr.unidade),gwh(pr.energia_plena_mwh),...A.map(a=>gwh(serieNova(pr,cenario,a).energia_mwh)),E(textoMl(pr.ml))]),[6,7,8,9])
  +`<p class="mk-note">${E(t('p2.nv.projNota',{c:nomeCen(cenario)}))}</p>`;
 el('p2-nv-fichas').innerHTML=d.novos.projetos.map(pr=>`<details class="pv-det"><summary>${E(pr.nome)}</summary><p>${E(pr.justificativa)}</p>`
  +(pr.coproduto?`<p>${E(t('p2.nv.coproduto',{v:pr.coproduto}))}</p>`:'')+`<p>${E(textoEnergia(pr.energia))}</p>`
  +`<ul class="pv-fontes">${pr.fontes.map(f=>`<li>${/^https?:/.test(f.url)?`<a href="${E(f.url)}" target="_blank" rel="noopener noreferrer">${E(f.nome)}</a>`:`${E(f.nome)} <code>${E(f.url)}</code>`}</li>`).join('')}</ul></details>`).join('')}
function nvAcompanhados(){
 el('p2-nv-aco').innerHTML=tabela([t('p2.h.projeto'),t('p2.h.empresa'),t('p2.h.mineral'),t('p2.h.maturidade'),t('p2.h.porque'),t('p2.h.modeloMl')],
  d.novos.acompanhados.map(x=>[E(x.nome),E(x.empresa),E(x.mineral),E(nomeMat(x.maturidade)),E(nomeAco(x.motivo)+' — '+x.nota),E(textoMl(x.ml))]))}
function nvCauda(){
 const ca=d.novos.cauda,mo=ca.modelo,m=(rot,val,det)=>`<div class="metric"><span>${E(rot)}</span><strong>${E(val)}</strong><small>${E(det)}</small></div>`;
 el('p2-nv-ml').innerHTML=m(t('p2.nv.k.auc'),fmt(mo.auc_3_anos,3),t('p2.nv.k.aucSub',{r:fmt(mo.auc_regra_3_anos,3),c:fmt(mo.auc_5_anos,3)}))
  +m(t('p2.nv.k.top5'),pct(mo.top5_3_anos),t('p2.nv.k.top5Sub',{r:pct(mo.top5_regra_3_anos)}))
  +m(t('p2.nv.k.fatores'),fmt(ca.fatores.baixo,2)+' – '+fmt(ca.fatores.alto,2),t('p2.nv.k.fatoresSub'))
  +m(t('p2.nv.k.entrantes'),fmt(ca.entrantes_historicos),t('p2.nv.k.entrantesSub'));
 const ord=['soma','mercado','titular_contado','sem_coeficiente','sem_mineral','amianto'];
 el('p2-nv-motivos').innerHTML=tabela([t('p2.h.motivo'),t('p2.h.processos'),t('p2.h.ate2028'),t('p2.h.ate2030')],
  ord.filter(k=>ca.por_motivo[k]).map(k=>[E(nomeMotivo(k)),fmt(ca.por_motivo[k].processos),fmt(ca.por_motivo[k].inicios_ate_2028,1),fmt(ca.por_motivo[k].inicios_ate_2030,1)]),[1,2,3])
  +`<p class="mk-note">${E(t('p2.nv.motivosNota'))}</p>`;
 el('p2-nv-min').innerHTML=tabela([t('p2.h.mineral'),t('p2.h.processos'),t('p2.h.ate2030'),t('p2.h.entrantes'),t('p2.h.mwhEntrante'),t('p2.h.gwhAno',{a:ano(2030)}),t('p2.h.gwhAno',{a:ano(2040)})],
  ca.por_mineral.map(x=>[E(x.mineral),fmt(x.processos),fmt(x.inicios_ate_2030,1),E(fmt(x.entrantes_historicos)+' · '+(x.perfil_origem==='mineral'?t('p2.po.mineral'):t('p2.po.grupo'))),
   fmt(x.energia_por_entrante_ano3_mwh,0),gwh(x.energia_mwh[cenario]['2030']),gwh(x.energia_mwh[cenario]['2040'])]),[1,2,4,5,6])
  +`<p class="mk-note">${E(t('p2.nv.minNota',{c:nomeCen(cenario)}))}</p>`;
 el('p2-nv-mun').innerHTML=tabela([t('p2.h.municipio'),t('p2.h.processos'),t('p2.h.iniOferta'),t('p2.h.iniOutros')],
  ca.municipios.map(x=>[E(x.municipio),fmt(x.processos),fmt(x.inicios_oferta_ate_2030,1),fmt(x.inicios_outros_ate_2030,1)]),[1,2,3]);
 el('p2-nv-grupos').innerHTML=tabela([t('p2.h.grupoMl'),t('p2.h.processos'),t('p2.h.ate2028'),t('p2.h.ate2030')],
  Object.entries(ca.por_grupo_ml).map(([g,x])=>[E(nomeGml(g)),fmt(x.processos),fmt(x.inicios_ate_2028,1),fmt(x.inicios_ate_2030,1)]),[1,2,3]);
 el('p2-nv-top').innerHTML=tabela([t('p2.h.processo'),t('p2.h.substancia'),t('p2.h.municipio'),t('p2.h.p3'),t('p2.h.p5'),t('p2.h.classe')],
  ca.processos_destaque.map(x=>[`<code>${E(x.processo)}</code>`,E(x.substancia),E(x.municipio),pct(x.p3,1),pct(x.p5,1),E(nomeClasse(x.classe))]),[3,4])}
const nomeVar=v=>({n_eventos_2a:t('p2.var.n_eventos_2a'),area:t('p2.var.area'),tem_lic_amb:t('p2.var.tem_lic_amb'),idade:t('p2.var.idade'),
 dist_mina_ativa_km:t('p2.var.dist_mina_ativa_km'),titular_portfolio:t('p2.var.titular_portfolio'),tem_licen_aut:t('p2.var.tem_licen_aut'),
 tem_guia_req:t('p2.var.tem_guia_req'),tem_edital:t('p2.var.tem_edital'),mun_minas_ativas:t('p2.var.mun_minas_ativas'),tem_concessao:t('p2.var.tem_concessao'),
 tem_req_licen:t('p2.var.tem_req_licen'),titular_produz:t('p2.var.titular_produz'),tem_inicio_pesq:t('p2.var.tem_inicio_pesq'),
 anos_desde_inicio_pesq:t('p2.var.anos_desde_inicio_pesq'),anos_desde_req_licen:t('p2.var.anos_desde_req_licen'),mercado_grupo_cresc3a:t('p2.var.mercado_grupo_cresc3a'),
 titular_pf:t('p2.var.titular_pf'),g_metal_critico:t('p2.var.g_metal_critico'),tem_guia_aut:t('p2.var.tem_guia_aut')}[v]||v);
function nvLeitura(){
 const nv=d.novos,A=[2030,2035,2040],ger=(c,a)=>d.totais_geral[c].find(r=>r.ano===a);
 el('p2-nv-cen').innerHTML=tabela([t('p2.h.cenario'),...A.map(a=>t('p2.h.gwhAno',{a:ano(a)})),t('p2.h.totalCom',{a:ano(2030)}),t('p2.h.totalCom',{a:ano(2040)})],
  CEN.map(c=>[E(nomeCen(c)),...A.map(a=>gwh(novoDe(c,a).energia_mwh)),twh(ger(c,2030).energia_mwh),twh(ger(c,2040).energia_mwh)]),[1,2,3,4,5])
  +`<p class="mk-note">${E(t('p2.nv.cenNota',{a:twh(vigDe('referencia',2030).energia_mwh),b:twh(vigDe('referencia',2040).energia_mwh)}))}</p>`;
 const pico=nv.totais[cenario].reduce((x,y)=>y.energia_mwh>x.energia_mwh?y:x),a=pico.ano;
 el('p2-nv-origemT').textContent=t('p2.nv.origemT',{a:ano(a),c:nomeCen(cenario),v:gwh(pico.energia_mwh)});
 const itens=nv.projetos.map(pr=>({v:serieNova(pr,cenario,a).energia_mwh,txt:t('p2.nv.origemProj',{n:pr.nome,v:gwh(serieNova(pr,cenario,a).energia_mwh),w:fmt(pr.pesos[cenario],2),m:nomeMat(pr.maturidade)})}))
  .filter(x=>x.v>0);
 const soma=nv.cauda.por_motivo.soma||{inicios_ate_2030:0},ouro=nv.cauda.por_mineral.find(x=>x.mineral==='Ouro');
 if(pico.reposicao_mwh>0)itens.push({v:pico.reposicao_mwh,txt:t('p2.nv.origemRep',{v:gwh(pico.reposicao_mwh)})});
 itens.push({v:pico.cauda_mwh,txt:t('p2.nv.origemCauda',{v:gwh(pico.cauda_mwh),n:fmt(soma.inicios_ate_2030,0),o:ouro?gwh(ouro.energia_mwh[cenario]['2030']):'—'})});
 const fora=nv.projetos.filter(pr=>!(serieNova(pr,cenario,a).energia_mwh>0)).map(pr=>pr.nome);
 el('p2-nv-origem').innerHTML=itens.sort((x,y)=>y.v-x.v).map(x=>`<li>${E(x.txt)}</li>`).join('')
  +(fora.length?`<li>${E(t('p2.nv.origemFora',{n:fora.join(', ')}))}</li>`:'')}
function nvModelo(){
 const mo=d.novos.cauda.modelo;
 el('p2-nv-imp').innerHTML=tabela([t('p2.h.variavel'),t('p2.h.quedaAp')],
  (mo.importancia||[]).map(x=>[`${E(nomeVar(x.variavel))} <code>${E(x.variavel)}</code>`,fmt(x.queda_ap,3)]),[1]);
 const y3=mo.por_ano_teste||[],y5=mo.por_ano_teste_5_anos||[],anos=[...new Set([...y3,...y5].map(x=>x.t))].sort();
 const cel=(lista,t_)=>{const x=lista.find(z=>z.t===t_);return x?[fmt(x.previsto,0),fmt(x.observado),pct(x.razao)]:['—','—','—']};
 el('p2-nv-cal').innerHTML=tabela([t('p2.h.anoT'),t('p2.h.prev3'),t('p2.h.obs3'),t('p2.h.razao3'),t('p2.h.prev5'),t('p2.h.obs5'),t('p2.h.razao5')],
  anos.map(t_=>[ano(t_),...cel(y3,t_),...cel(y5,t_)]),[1,2,3,4,5,6]);
 const faixa=l=>{const r=l.map(x=>x.razao).filter(v=>v!=null);return r.length?[pct(Math.min(...r)),pct(Math.max(...r))]:['—','—']};
 const [a3,b3]=faixa(y3),[a5,b5]=faixa(y5);
 el('p2-nv-cal').innerHTML+=`<p class="mk-note">${E(t('p2.nv.calNota',{a:a3,b:b3,c:a5,d:b5,f:fmt(d.novos.cauda.fatores.baixo,2),g:fmt(d.novos.cauda.fatores.alto,2)}))}</p>`}
function desenharNovos(){if(!d.novos)return;nvMetricas();nvLeitura();nvGrafico();nvProjetos();nvAcompanhados();nvCauda();nvModelo()}

/* ---------- sub-tab 4: assumptions ---------- */
function desenharPremissas(){
 const pr=d.premissas,par=[['eficiencia_anual','p2.pr.eficiencia',v=>fmt(v*100,1)+'% '+t('p2.k.aa')],['agro_anual','p2.pr.agro',v=>fmt(v*100,2)+'% '+t('p2.k.aa')],
  ['construcao_anual','p2.pr.construcao',v=>fmt(v*100,1)+'% '+t('p2.k.aa')],['demais','p2.pr.demais',v=>'× '+fmt(v,2)]];
 el('p2-pr-cen').innerHTML=tabela([t('p2.h.parametro'),...CEN.map(nomeCen),t('p2.h.fonte')],
  par.map(([k,rot,f])=>[E(t(rot)),...CEN.map(c=>E(f(pr.cenarios[c][k]))),E(pr.fontes_premissas[k]||'')]),[1,2,3]);
 const ancoras=o=>CEN.map(c=>{const pts=o.serie[c].filter((p,i,arr)=>i===0||Math.abs(p.indice-arr[i-1].indice)>1e-9);
  return E(pts.map(p=>`${ano(p.ano)}: ${fmt(p.indice,2)}`).join(' · '))});
 el('p2-pr-curvas').innerHTML=tabela([t('p2.h.operacao'),...CEN.map(nomeCen)],d.nivel_a.map(o=>[E(o.nome),...ancoras(o)]));
 el('p2-pr-regras').innerHTML=Object.values(pr.regras).map(r=>`<li>${E(r)}</li>`).join('');
 const MAT=[['p2.mat.operacao','p2.cl.operacao'],['p2.mat.expansao','p2.cl.expansao'],['p2.mat.construcao','p2.cl.construcao'],['p2.mat.definido','p2.cl.definido'],
  ['p2.mat.provavel','p2.cl.provavelD'],['p2.mat.possivel','p2.cl.possivelD'],['p2.mat.sinal','p2.cl.sinal']];
 el('p2-pr-mat').innerHTML=tabela([t('p2.h.maturidade'),t('p2.cl.exige')],MAT.map(([n,dsc])=>[`<b>${E(t(n))}</b>`,E(t(dsc))]));
 el('p2-pr-anm').innerHTML=['p2.cl.anm1','p2.cl.anm2','p2.cl.anm3','p2.cl.anm4'].map(k=>`<li>${E(t(k))}</li>`).join('');
 el('p2-pr-uso').innerHTML=['p2.cl.uso1','p2.cl.uso2','p2.cl.uso3','p2.cl.uso4'].map(k=>`<li>${E(t(k))}</li>`).join('');
 if(!d.novos)return;
 const pm=d.novos.pesos_maturidade;
 el('p2-pr-pesos').innerHTML=tabela([t('p2.h.maturidade'),...CEN.map(nomeCen)],Object.keys(pm).map(k=>[E(nomeMat(k)),...CEN.map(c=>fmt(pm[k][c],2))]),[1,2,3]);
 el('p2-pr-novos').innerHTML=Object.values(d.novos.regras).map(r=>`<li>${E(r)}</li>`).join('')}

/* ---------- sub-tab 5: methodology ---------- */
const REFERENCIAS=[
 ['PERM Goiás 2022–2042 — Caderno 4, Relatório 2: Projeções da produção mineral (UEG/SIC, 2023)','https://files.cercomp.ufg.br/weby/up/1364/o/Relat%C3%B3rio_4.2_-_Proje%C3%A7%C3%B5es_da_produ%C3%A7%C3%A3o_mineral_e_avalia%C3%A7%C3%A3o_das.pdf'],
 ['PNM 2050 — Plano Nacional de Mineração (MME)','https://www.gov.br/mme/pt-br/assuntos/secretarias/geologia-mineracao-e-transformacao-mineral/pnm-2050/pnm-2050-1/pnm-2050-digital-a.pdf'],
 ['Mohr & Evans — projeção mina a mina (UTS)','https://opus.lib.uts.edu.au/bitstream/10453/15252/1/2010002707.pdf'],
 ['Meinert, Robinson & Nassar (USGS) — Mineral Resources: Reserves, Peak Production and the Future (2016)','https://dx.doi.org/10.3390/resources5010014'],
 ['IEA — Global Critical Minerals Outlook 2025','https://www.iea.org/reports/global-critical-minerals-outlook-2025'],
 ['EPE/MME — Caderno de Demanda de Eletricidade, PDE 2032','https://www.gov.br/mme/pt-br/assuntos/noticias/copy_of_CadernodeDemandadeEletricidadePDE2032.pdf'],
 ['Banque de France — elasticidade da oferta mineral ao preço, mina a mina (2025)','https://www.banque-france.fr/en/publications-and-statistics/publications/critical-minerals-estimating-price-elasticity-supply-using-mine-level-data']];
function desenharMetodo(){
 el('p2-m-passos').innerHTML=['p2.m.p1','p2.m.p2','p2.m.p3','p2.m.p4','p2.m.p5','p2.m.p6','p2.m.p7','p2.m.p8','p2.m.p9','p2.m.p10','p2.m.p11'].map(k=>`<li>${E(t(k))}</li>`).join('');
 el('p2-m-ref').innerHTML=REFERENCIAS.map(([n,u])=>`<li><a href="${E(u)}" target="_blank" rel="noopener noreferrer">${E(n)}</a></li>`).join('');
 el('p2-m-lim').innerHTML=['p2.m.l1','p2.m.l2','p2.m.l3','p2.m.l4','p2.m.l5','p2.m.l6','p2.m.l7'].map(k=>`<li>${E(t(k))}</li>`).join('')}

/* ---------- wiring ---------- */
function mostrarAba(nova){aba=nova;
 document.querySelectorAll('#p2-tabs [data-p2]').forEach(b=>{const on=b.dataset.p2===aba;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))});
 ['previsao','operacoes','novos','premissas','metodo'].forEach(k=>{el('p2-aba-'+k).hidden=k!==aba});desenhar()}
function desenhar(){if(!d)return;
 if(aba==='previsao')desenharPrevisao();else if(aba==='operacoes')desenharOperacoes();else if(aba==='novos')desenharNovos();
 else if(aba==='premissas')desenharPremissas();else desenharMetodo()}
async function load(){
 el('p2-error').textContent='';
 try{
  d=await api('/previsao2');tooltip();
  el('p2-cen').innerHTML=CEN.map(c=>`<option value="${c}">${E(nomeCen(c))}</option>`).join('');el('p2-cen').value=cenario;
  el('p2-quebra').innerHTML=`<option value="mineral">${E(t('p2.f.porMineral'))}</option><option value="operacao">${E(t('p2.f.porOperacao'))}</option>`;
  if(!d.novos)document.querySelector('#p2-tabs [data-p2="novos"]').hidden=true;
  el('p2-cen').onchange=()=>{cenario=el('p2-cen').value;desenhar()};
  el('p2-zero').onchange=()=>desenhar();el('p2-sens').onchange=()=>desenhar();
  if(!d.sensibilidade_niquel)el('p2-sens').closest('div').hidden=true;el('p2-quebra').onchange=()=>{quebra=el('p2-quebra').value;desenhar()};
  el('p2-export').onclick=exportar;
  document.querySelectorAll('#p2-tabs [data-p2]').forEach(b=>b.onclick=()=>mostrarAba(b.dataset.p2));
  el('p2-fontes').textContent=t('p2.fontes',{d:d.meta.built_on});
  el('p2-content').hidden=false;mostrarAba(aba);
  let timer;addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(el('previsao2-view').offsetParent)desenhar()},250)});
 }catch(e){el('p2-error').textContent=e.message;console.error(e)}
 finally{el('p2-loading').hidden=true}}
window.showPrevisao2=()=>{if(loaded){desenhar();return}loaded=true;load()};
})();
