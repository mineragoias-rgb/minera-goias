/* Radar panel: projection map — a signal radar of what is being developed.
   What is said (the collector's news) is read against what is official (the Squad 1 Radar maturity, which comes
   from the ANM register): each headline is placed on a stage of the ladder by its trigger words, and a project
   whose news already speaks of a later stage than the official one is flagged as an advance signal, the first
   hint of what may become official. Headlines with a trigger that name no Radar project are kept as signals
   outside the register. The signal index measures intensity (volume, recency, stage and source), never
   probability. The base map uses only the portal's own layers (municipalities shaded by CFEM, Goiás outline,
   rivers); no OpenStreetMap tiles. The optional satellite background comes from Esri.

   The rules (stage, noise, linking a headline to a project, index) are a pure core with no browser dependency,
   exported for node: tests/radar-projecao.test.js measures them against a hand-labelled sample. */
(raiz=>{'use strict';

// ===================== núcleo (sem navegador) =====================
const chave=s=>' '+String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
const tem=(tt,frase)=>tt.includes(' '+frase.trim()+' ');
// The headline without the outlet that Google News appends ("Headline - Outlet"); the same headline repeated by
// several outlets counts once.
const manchete=i=>chave(String(i.title).split(' - ').slice(0,-1).join(' - ')||i.title);

// Official ladder: the Radar maturity, from a research signal to an operating mine.
const MAT=[{k:'OPERAÇÃO',id:'op',cor:'#07345c',r:6,nivel:5},{k:'EXPANSÃO',id:'ex',cor:'#007ab8',r:6,nivel:4},
 {k:'PROVÁVEL',id:'pr',cor:'#0d9488',r:4.5,nivel:3},{k:'POSSÍVEL',id:'po',cor:'#c2681b',r:3.5,nivel:2},{k:'SINAL',id:'si',cor:'#8a9aa8',r:2.5,nivel:1}];
const matDe=k=>MAT.find(m=>m.k===k)||MAT[MAT.length-1];

// Said ladder: the latest stage a headline speaks of, found by trigger words (no accents, lower case).
// Checked from the top: a headline about first shipments that also says "investment" is an operation signal.
const INVEST='invest(e|em|imentos?|ir|ira|irao|iu|iram|ments?|s|ed|ing)';
const DEGRAUS=[
 [5,new RegExp('\\b(inicia\\w* (a |as |os |o )?(producao|operac\\w*|exporta\\w*|embarques?|vendas?|envios?|remessas?)|retoma\\w* (as |a )?(operac\\w*|producao)|'
  +'reativ\\w* (as |a )?(operac\\w*|producao|mina)|volta (do|da) (complexo|mina|operac\\w*|producao)|volta\\w* (a |com )?(operar|produzir|operac\\w*|producao)|comeca\\w* a (produzir|operar|exportar|vender)|'
  +'primeir[oa]s? (embarques?|lingotes?|carregamentos?|producao|remessas?)|(embarques?|remessas?) comerci\\w*|entra\\w* em operacao|'
  +'first (production|shipments?|concentrate)|begins? (production|shipments?|commercial)|commercial (production|shipments?)|starts? production|'
  +'restart\\w*|resum\\w* (operations|production))\\b')],
 [4,new RegExp('\\b(obras?|construcao|implantacao|comissionamento|moinho|construction|commissioning|ramp up|'
  +'(ampliac\\w*|ampliar|amplia|expansao|expande|expandir|expansion|expand\\w*)( \\w+){0,4} (producao|produtiva|capacidade|planta|usina|fabrica|operac\\w*|extracao|lavra|production|capacity|plant|output))\\b')],
 [3,new RegExp('\\b(licenca (previa|de instalacao|de operacao|ambiental)|licenciamento|outorga\\w*|portaria de lavra|concessao de lavra|'
  +'aprova\\w* (o |a |um |uma )?(investimento|projeto|licenca|plano|financiamento)|financia\\w*|decisao de investimento|permits?|licen[cs]e[sd]?|'
  +'approv\\w*|financing|investment decision|final investment|fid|offtake|contrato de (compra|fornecimento|venda))\\b')],
 [2,new RegExp('\\b(estudo de (pre )?viabilidade|viabilidade|pea|pfs|dfs|feasibility|scoping|preliminary economic|'+INVEST+'|aporte|'
  +'anuncia\\w* (us|r|investimento|aporte|financiamento)|acordo|memorando|parceria|agreement|partnership|joint venture|contratos?|'
  +'aquisic\\w*|adquir\\w*|acquisition|acquires?|assume\\w*|compra|vend[ae]\\w*|sale)\\b')],
 [1,new RegExp('\\b(descobert\\w*|descobre|sondage\\w*|sondas?|perfurac\\w*|furos?|acha\\w*|recursos? (minera\\w*|inferid\\w*|indicad\\w*|medid\\w*)|alvos?|'
  +'area mineralizada|identifica\\w*|amostra\\w*|teor(es)?|discovery|drill\\w*|resources?|exploration|explorer|pesquisa (mineral|de)|'
  +'requerimento de pesquisa|alvara de pesquisa|avaliacao inicial)\\b')]];
// Headlines about law and politics, enforcement, or jobs and social programmes are not a project moving, unless
// they speak of construction or operation ("450 jobs when operations start" still counts).
const POLITICA=/\b((busca|atrair|atracao|impulsionar|destravar|estrategias?)( \w+)? investimentos?|lei|leis|decreto|regulament\w*|politica|marco (legal|regulatorio)|assembleia|alego|senado|camara|deputad\w*|vereador\w*|governador|eleitora\w*|eleic\w*|candidat\w*|secretaria|boulos|caiado|ministr\w*|soberania|debate\w*|seminario|audiencia|barra\w*|anula\w*|rever|reverter|regular|contesta\w*|acusa\w*)\b/;
const FISCAL=/\b(stf|cade|investiga\w*|justica|tribuna(l|is)|ilega\w*|irregula\w*|multa\w*|mpf|aciona\w*|dano ambiental|contamina\w*|fiscaliza\w*|interdi\w*|paralisac\w*|protesto\w*|denuncia\w*|crimes?|policia|apreend\w*|garimpo|drenagem acida|risco)\b/;
const SOCIAL=/\b(vagas?|aprendiz\w*|estagio\w*|empregos?|escolas?|educac\w*|conservac\w*|reconhecimento|premi\w*|doac\w*|patrocin\w*|voluntari\w*|lideranca|femininas?|mulheres|cultura\w*|leitura|transparencia|emissoes|gases)\b/;
// Agreements between governments (Goiás and the US, a memorandum with Japan) and their political fallout are policy,
// not a company moving, even with a deal word in the headline.
const ACORDO_DE_GOVERNO=new RegExp('\\b((goias|estado|governo|governos|uniao|caiado)( \\w+){0,4} (fecha|firma|assina|defende|vai assinar)\\w* (um |o )?(acordo|memorando|parceria)|'
 +'(acordo|memorando|parceria|cooperacao)( \\w+){0,5} (com|entre) (o |os |a )?(governo|eua|estados unidos|japao|china|uniao|india|goias)|'
 +'(eua|estados unidos|japao) e goias|goias (e|com) (eua|estados unidos|japao)|anulac\\w*|inconstitucional|psol|pgr)\\b');
// A headline about another state or country does not light a project in Goiás through a shared word.
const OUTRO_ESTADO=/\b(em|de|do|no|na|da) (mg|minas gerais|bahia|para|mato grosso|tocantins|sao paulo|piaui|maranhao|amazonas|rondonia)\b/;
const OUTRO_PAIS=/\b(em|de|do|no|na|da) (chile|peru|argentina|australia|canada|mexico|colombia|africa|china)\b/;
// A closed deal is a fact even when the headline also mentions a law ("concludes the acquisition before the law...").
const NEGOCIO_FECHADO=/\b(conclu\w*|fecha\w*|assina\w*) (a |o )?(aquisicao|compra|venda|acordo|contrato)\b/;
function degrauDe(tt){
 let g=0;for(const [n,rx] of DEGRAUS)if(rx.test(tt)){g=n;break}
 if(g<=4&&(FISCAL.test(tt)||ACORDO_DE_GOVERNO.test(tt)))return 0;
 if(NEGOCIO_FECHADO.test(tt))return Math.max(g,2);
 if(g<=4&&POLITICA.test(tt))return 0;
 return g<=3&&SOCIAL.test(tt)?0:g}
// A headline outside the register only counts if it is about mining at all.
const MINERACAO=/\b(mina|minas|minera\w*|lavra|jazidas?|minerio\w*|terras raras|extracao mineral|mining|miners?|rare earths?)\b/;
// Minerals a headline may name, with the Radar fields that carry them.
const MINERAIS=[[/\b(terras raras|rare earths?)\b/,/\b(terras raras|monazita)\b/],[/\b(cobre|copper)\b/,/\bcobre\b/],[/\b(niquel|nickel|ferroniquel)\b/,/\b(niquel|ferroniquel)\b/],
 [/\b(niobio|niobium)\b/,/\bniobio\b/],[/\b(fosfato|phosphate)\b/,/\bfosfato\b/],[/\b(ouro|gold)\b/,/\bouro\b/],[/\b(amianto|crisotila)\b/,/\b(amianto|crisotila)\b/],
 [/\b(bauxita|bauxite)\b/,/\bbauxita\b/],[/\b(vermiculita)\b/,/\bvermiculita\b/],[/\b(calcario|cimento)\b/,/\b(calcario|cimento)\b/],[/\b(esmeraldas?)\b/,/\besmeraldas?\b/],
 [/\b(uranio|uranium)\b/,/\buranio\b/],[/\b(litio|lithium)\b/,/\blitio\b/]];

// Names a headline uses for each curated project: company, project, current owner. Lower case, no accents.
// '@' = the name also belongs to a group with operations outside Goiás, so it only counts in a regional item.
const APELIDOS={
 'GO-0001':['esmeraldas de campos verdes'],'GO-0003':['terra goyana','bautek'],
 'GO-0004':['@cmoc'],'GO-0005':['@cmoc','mina boa vista'],'GO-0031':['@cmoc'],'GO-0006':['@mosaic'],
 'GO-0007':['@votorantim cimentos','edealina'],'GO-0008':['@intercement','cezarina'],
 'GO-0009':['@companhia brasileira de aluminio'],'GO-0037':['companhia niquel tocantins'],
 'GO-0010':['mina chapada','mina de chapada','lundin','maraca'],'GO-0018':['sauva','lundin'],'GO-0023':['suruca'],
 'GO-0011':['cana brava','sama mineracoes'],'GO-0012':['mara rosa','@hochschild'],
 'GO-0013':['serra verde','pela ema'],'GO-0019':['serra verde'],
 'GO-0014':['brasil minerios'],'GO-0021':['brasil minerios'],'GO-0015':['mineracao serra grande','@aura minerals'],
 'GO-0016':['@anglo american','@mmg','ferroniquel'],'GO-0017':['codemin','@anglo american','@mmg'],
 'GO-0020':['pilar gold','pgdm'],'GO-0022':['aclara','projeto carina','modulo carina'],
 'GO-0024':['amorinopolis'],'GO-0034':['jazida de rio preto'],'GO-0025':['santa fe de goias'],'GO-0026':['morro do engenho'],
 'GO-0032':['bom jardim de goias'],'GO-0027':['magnum mining','projeto azimuth'],'GO-0028':['rare earths americas','projeto homer'],
 'GO-0029':['appia','projeto pch'],'GO-0030':['ozaurum'],'GO-0033':['atlas critical minerals','jupiter gold'],
 'GO-0035':['faina goldfields','orinoco gold'],'GO-0036':['stockworks']};

// Words that never identify a company on their own: legal forms, sector words, places and common nouns.
const GENERICAS=new Set(chave(`ltda ltd sa me epp eireli cia companhia comercio com ind industria industrial industrias mineracao mineracoes
 mineradora mineradoras minerais mineral minerios mineiro mineira participacoes empreendimentos servicos servico construcoes construcao
 transportes transporte agropecuaria agricola agro holding grupo brasil brasileira nacional do da de dos das e em goias goiana goiano
 central centro oeste norte sul leste extracao extrativa pedreira pedreiras areal areia areias brita britas britagem calcario calcarios cal
 cimento rochas rocha granitos granito marmores cooperativa coop titular titulares individual individuais nome publicado publicados pessoa
 fisica fisicas recuperacao judicial resources recursos metals mining minerals corp corporation inc company limited gold ouro terra terras
 raras rare earths materiais material construcoes engenharia comercial importacao exportacao representacoes sociedade associados irmaos
 filhos nova novo grande alto alta santa santo sao vale serra rio minerarios ativos`).trim().split(' '));

// Builds the function that links a headline to Radar projects: curated names, company names (any project, regional
// items only), municipality names, and the mineral when only one group operates it in Goiás. frequencia(frase) =
// {total, fora}: headlines of the whole collection that contain the phrase, and how many of them are not about Goiás.
// A company name is only distinctive if it is rare and never shows up in news from elsewhere ("Washington", "Toronto").
function ligador(projetos,municipios,frequencia){
 const curados=projetos.filter(p=>APELIDOS[p.id]).map(p=>({p,al:APELIDOS[p.id].map(a=>({regional:a[0]==='@',txt:chave(a.replace(/^@/,'')).trim()}))}));
 const nomesMun=new Set(municipios.map(m=>chave(m.name).trim()));
 const auto=[];
 for(const p of projetos){
  if(APELIDOS[p.id]||/nome nao publicado|pessoa fisica|titulares individuais/.test(chave(p.empresa)))continue;
  const toks=chave(p.empresa).trim().split(' ').filter(w=>w.length>=4&&!/^\d+$/.test(w)&&!GENERICAS.has(w));
  const frases=new Set();
  if(toks[0]&&toks[0].length>=6&&!nomesMun.has(toks[0]))frases.add(toks[0]);
  if(toks.length>=2)frases.add(toks.slice(0,3).join(' '));
  for(const f of frases){const q=frequencia(f);if(q.total<=15&&q.fora===0)auto.push({p,txt:f})}}
 // Municipalities whose name is also the state or a common word in other states' news are left out.
 const muns=municipios.map(m=>({m,txt:chave(m.name).trim()})).filter(x=>x.txt.length>=5&&x.txt!=='goias'&&frequencia(x.txt).total<=60);
 const doMun=code=>projetos.filter(p=>(p.municipios_codigos||[]).includes(code));
 const mineraisDe=tt=>MINERAIS.filter(([rx])=>rx.test(tt)).map(([,campo])=>campo);
 const doMineral=(ps,campos)=>campos.length?ps.filter(p=>campos.some(c=>c.test(chave(`${p.mineral} ${p.mineral_categoria} ${p.projeto}`)))):ps;
 const umaEmpresa=ps=>ps.length&&new Set(ps.map(p=>p.empresa)).size===1?ps:null;
 return function ligar(item){
  // Only the headline counts: the outlet after the last " - " ("CBN Goiânia", "Diário do Município Anápolis") is not news.
  const tt=manchete(item),g=degrauDe(tt),fora=OUTRO_PAIS.test(tt)||(OUTRO_ESTADO.test(tt)&&!/\b(goias|goiano|goiana)\b/.test(tt)),reg=!!item.regional&&!fora;
  let ps=curados.filter(c=>c.al.some(a=>(!a.regional||reg)&&tem(tt,a.txt))).map(c=>c.p);
  if(ps.length)return {ids:ps.map(p=>p.id),via:'nome',degrau:g};
  if(!reg)return {ids:[],via:null,degrau:fora?0:g};
  ps=[...new Set(auto.filter(a=>tem(tt,a.txt)).map(a=>a.p))];
  if(ps.length)return {ids:ps.map(p=>p.id),via:'empresa',degrau:g};
  const campos=mineraisDe(tt);
  const mun=(muns.find(x=>tem(tt,x.txt))||{}).m||(item.regiao_termo&&municipios.find(m=>chave(m.name).trim()===chave(item.termoNome||'').trim()))||null;
  if(mun){
   const locais=doMun(mun.code),cur=locais.filter(p=>APELIDOS[p.id]),fortes=locais.filter(p=>p.nivel>=4);
   const escolha=umaEmpresa(doMineral(cur.length?cur:fortes,campos));
   if(escolha&&(g>0||/\b(mina|minas|mineradora\w*|empresa|companhia|operac\w*|lavra)\b/.test(tt)))return {ids:escolha.map(p=>p.id),via:'municipio',degrau:g,mun:mun.code};
   return {ids:[],via:null,degrau:g,mun:mun.code}}
  if(g>=2&&campos.length===1){
   const escolha=umaEmpresa(doMineral(projetos.filter(p=>p.nivel>=4),campos));
   if(escolha)return {ids:escolha.map(p=>p.id),via:'mineral',degrau:g}}
  return {ids:[],via:null,degrau:g}}}

// Said vs official: an advance signal when the news already speaks of a later stage than the register,
// or of an expansion at a mine that already operates.
function avaliar(nivel,itens){
 const dito=Math.max(0,...itens.map(i=>i._g));
 return {dito,status:dito>nivel||(nivel===5&&dito===4)?'avanco':dito>0?'linha':'mencao'}}

// Intensity of a set of headlines: stage weight x source weight x link weight x recency (~3 weeks), squashed to 0-100.
const PESO_DEGRAU=[0.6,1,1.2,1.5,1.8,2],PESO_VIA={nome:1,empresa:1,municipio:0.85,mineral:0.7};
const OFICIAL_FONTE=/\b(anm|agencia nacional de mineracao|mme|ministerio|agencia brasil|gov br|governo de goias)\b/;
function indice(itens,ref){
 let s=0;
 for(const i of itens){
  const idade=Math.max(0,(ref-Date.parse(i.published_at||i.first_seen))/864e5);
  const fonte=OFICIAL_FONTE.test(chave(i.fonte))?1.5:i.escopo==='setorial'?1.2:1;
  s+=PESO_DEGRAU[i._g]*fonte*(PESO_VIA[i._via]||1)*Math.exp(-idade/30)}
 return Math.round(100*(1-Math.exp(-s/4)))}


const nucleo={chave,degrauDe,ligador,avaliar,indice,manchete,MINERACAO,MAT,APELIDOS};
if(typeof module==='object'&&module.exports)module.exports=nucleo;
if(!raiz)return;

// ===================== painel =====================
const el=id=>document.getElementById(id),n=v=>I18N.num(v);
const STATUS=[{k:'avanco',cor:'#d6334a'},{k:'linha',cor:'#007ab8'},{k:'mencao',cor:'#8a9aa8'},{k:'fora',cor:'#c2681b'}];
const statusDe=k=>STATUS.find(s=>s.k===k);
const ESRI='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const CFEM_CORES=['#eef4f8','#d3e5ef','#a9cde0','#6fb0cf','#3a8bbb'];
const S={mats:new Set(MAT.map(m=>m.k)),status:new Set(STATUS.map(s=>s.k)),janela:90,fundo:'liso',sel:null,aberto:false};
let started=false,map=null,D=null,camadas={},satelite=null,NEWS=new Map(),MESES=new Set(),REF=Date.now(),ligar=null;
const dataDe=i=>Date.parse(i.published_at||i.first_seen);

function centro(rings){let a=0,b=0,c=0;for(const r of rings)for(const p of r){a+=p[0];b+=p[1];c++}return c?[a/c,b/c]:null}

async function carregarMeses(meses){
 const faltam=meses.filter(m=>!MESES.has(m));
 await Promise.allSettled(faltam.map(async mes=>{
  const r=await fetch(`/data/noticias/meses/${encodeURIComponent(mes)}.json`,{cache:'no-cache'});
  if(!r.ok)throw Error(mes);
  for(const i of (await r.json()).itens||[])if(i.link&&!NEWS.has(i.link))NEWS.set(i.link,i);
  MESES.add(mes)}))}
function mesesDaJanela(dias){
 const out=[],d=new Date(REF);d.setUTCDate(1);
 const fim=REF-dias*864e5;
 while(true){out.push(d.toISOString().slice(0,7));if(d.getTime()<fim)break;d.setUTCMonth(d.getUTCMonth()-1)}
 return out}
// How often a phrase shows up across the loaded headlines, to tell a distinctive company name from a common word.
function montarLigador(){
 const titulos=[...NEWS.values()].map(i=>[chave(i.title),!i.regional]),memo=new Map();
 const freq=f=>{if(!memo.has(f)){let total=0,fora=0;for(const [tt,f2] of titulos)if(tem(tt,f)){total++;if(f2)fora++}memo.set(f,{total,fora})}return memo.get(f)};
 ligar=ligador(D.projetos,D.muns,freq)}

async function carregar(){
 const [tab,proc,atlas,ultimas]=await Promise.all([MapaDados.tabela('radar_projetos'),loadProcesses(),MapaDados.atlas(),
  fetch('/data/noticias/latest.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null)]);
 if(ultimas&&ultimas.atualizado_em)REF=Date.parse(ultimas.atualizado_em)||REF;
 const porProc=new Map(proc.records.map(r=>[MapaDados.chaveId(r.id),r]));
 const muns=atlas.municipalities.map(m=>({code:m.code,name:m.name,rings:m.rings,c:centro(m.rings)}));
 const munPorCod=new Map(muns.map(m=>[m.code,m])),munPorNome=new Map(muns.map(m=>[chave(m.name),m]));
 const cfemAno=Math.max(...atlas.cfem.anos.filter(a=>a<=new Date(REF).getUTCFullYear()-1));
 for(const l of atlas.cfem.linhas){const m=munPorNome.get(chave(l['Município']));if(m)m.cfem=l[cfemAno]}
 const projetos=tab.linhas.map(p=>{
  const recs=(p.processos||[]).map(k=>porProc.get(MapaDados.chaveId(k))).filter(Boolean);
  const cs=recs.map(r=>centro(r.rings)).filter(Boolean);
  let pos=cs.length?[cs.reduce((a,c)=>a+c[0],0)/cs.length,cs.reduce((a,c)=>a+c[1],0)/cs.length]:null;
  const mun=(p.municipios_codigos||[]).map(c=>munPorCod.get(c)).find(Boolean);
  if(!pos&&mun)pos=mun.c;
  // Current ANM phase of each claim (SIGMINE snapshot of the atlas): what to check an advance signal against.
  const fases={};for(const r of recs)fases[r.phase]=(fases[r.phase]||0)+1;
  return {...p,pos,mun,viaMun:!cs.length&&!!pos,nivel:matDe(p.maturidade).nivel,fases}});
 const termos=ultimas&&ultimas.municipios?ultimas.municipios:{};
 D={projetos,muns,termos,cfemAno,fonte:tab.fonte,porId:new Map(projetos.map(p=>[p.id,p]))};
 await carregarMeses(mesesDaJanela(S.janela));montarLigador()}

function sinais(){
 const ini=REF-S.janela*864e5,porProj=new Map(),porMun=new Map(),estado=[],vistos=new Set();
 const itens=[...NEWS.values()].filter(i=>{const d=dataDe(i);return d>=ini&&d<=REF+864e5}).sort((a,b)=>dataDe(b)-dataDe(a));
 for(const i of itens){
  const m=manchete(i);if(vistos.has(m))continue;vistos.add(m);
  const r=ligar({...i,termoNome:D.termos[i.regiao_termo]});
  i._g=r.degrau;i._via=r.via;
  const ps=r.ids.map(id=>D.porId.get(id)).filter(p=>p&&p.pos);
  for(const p of ps)(porProj.get(p.id)||porProj.set(p.id,[]).get(p.id)).push(i);
  if(ps.length||!i.regional||!i._g||!MINERACAO.test(chave(i.title)))continue;
  if(r.mun)(porMun.get(r.mun)||porMun.set(r.mun,[]).get(r.mun)).push(i);else estado.push(i)}
 return {porProj,porMun,estado}}

// ---------- mapa ----------
function quebras(vals){const v=vals.filter(x=>x>0).sort((a,b)=>a-b);if(!v.length)return [];
 return [0.2,0.4,0.6,0.8].map(q=>v[Math.min(v.length-1,Math.floor(q*v.length))])}
function corCfem(v,q){if(!(v>0))return '#f7fafc';let k=0;while(k<q.length&&v>q[k])k++;return CFEM_CORES[k]}
const moeda=v=>v>=1e6?'R$ '+n(+(v/1e6).toFixed(1))+' mi':v>=1e3?'R$ '+n(Math.round(v/1e3))+' mil':'R$ '+n(Math.round(v||0));

function montarMapa(){
 map=L.map('rp-map',{preferCanvas:true,zoomSnap:0.25,minZoom:5,maxZoom:14,scrollWheelZoom:false,attributionControl:true});
 map.attributionControl.setPrefix(false);
 ['base','limite','rios','pontos','sinais'].forEach((p,i)=>map.createPane('rp-'+p).style.zIndex=350+i*20);
 map.getPane('rp-sinais').style.zIndex=640;
 map.getContainer().addEventListener('click',()=>map.scrollWheelZoom.enable(),{once:true});
 const q=quebras(D.muns.map(m=>m.cfem));D.q=q;
 camadas.muns=L.layerGroup(D.muns.map(m=>L.polygon(m.rings,{pane:'rp-base',weight:0.5,color:'#b9cad6',fillColor:corCfem(m.cfem,q),fillOpacity:1})
  .bindTooltip(`<b>${esc(m.name)}</b><br>${esc(t('rp.cfemTip',{ano:D.cfemAno}))}: ${esc(m.cfem>0?moeda(m.cfem):t('rp.semCfem'))}`,{sticky:true,className:'rp-tip'}))).addTo(map);
 MapaDados.camada('limite_goias').then(c=>{camadas.limite=L.layerGroup(c.partes.map(p=>L.polygon(p,{pane:'rp-limite',color:'#07345c',weight:2,fill:false,interactive:false}))).addTo(map)}).catch(()=>{});
 MapaDados.camada('rios').then(c=>{camadas.rios=L.layerGroup(c.partes.map(p=>L.polyline(p,{pane:'rp-rios',color:'#3d7fd9',weight:1,opacity:0.75,interactive:false})));if(el('rp-rios').checked)camadas.rios.addTo(map)}).catch(()=>{});
 camadas.pontos=L.layerGroup().addTo(map);camadas.sinais=L.layerGroup().addTo(map);
 map.on('zoomend moveend',arrumarRotulos);
 legenda();centralizar()}

function centralizar(){
 const b=L.latLngBounds(D.muns.flatMap(m=>m.rings[0]));
 const lado=getComputedStyle(el('rp-side')).position==='absolute'?el('rp-side').offsetWidth+24:16;
 map.fitBounds(b,{paddingTopLeft:[16,16],paddingBottomRight:[lado,16]})}

function fundo(){
 const sat=S.fundo==='satelite';
 if(sat&&!satelite)satelite=L.tileLayer(ESRI,{maxZoom:18,attribution:'Imagem © Esri, Maxar, Earthstar Geographics'});
 if(sat)satelite.addTo(map);else if(satelite)satelite.remove();
 camadas.muns.eachLayer(l=>l.setStyle({fillOpacity:sat?0:1,color:sat?'rgba(255,255,255,.55)':'#b9cad6'}));
 el('rp-legenda-cfem').hidden=sat}

const pulso=(pos,z,cor,extra,titulo)=>L.marker(pos,{pane:'rp-sinais',keyboard:true,title:titulo,
 icon:L.divIcon({className:'rp-pulse-wrap',html:`<span class="rp-pulse${extra}" style="--c:${cor}"></span>`,iconSize:[z,z],iconAnchor:[z/2,z/2]})});
const tamanho=ix=>Math.round(22+ix*0.42);

// Every pulse carries its name; on screen, names that would overlap a more important one are hidden (the pulse keeps
// its name as the hover title). Importance: advance signals first, then the higher index.
function arrumarRotulos(){
 if(!D||!D.rotulos)return;
 const vistos=[],bate=b=>vistos.some(v=>b.left<v.right+4&&b.right>v.left-4&&b.top<v.bottom+2&&b.bottom>v.top-2);
 // A name that collides first tries the other side of its pulse; only if both sides collide is it hidden.
 const lado=(tt,r,dir)=>{tt.options.direction=dir;tt.options.offset=L.point(dir===r.dir?r.offset:[-r.offset[0],r.offset[1]]);tt.update()};
 for(const r of D.rotulos){
  const tt=r.marcador.getTooltip(),e=tt&&tt.getElement();if(!e)continue;
  e.classList.remove('rp-oculto');lado(tt,r,r.dir);
  let b=e.getBoundingClientRect();
  if(bate(b)){lado(tt,r,r.dir==='right'?'left':'right');b=e.getBoundingClientRect()}
  if(bate(b)){lado(tt,r,r.dir);e.classList.add('rp-oculto')}else vistos.push(b)}}

function desenhar(){
 const sg=sinais();D.sg=sg;
 camadas.pontos.clearLayers();camadas.sinais.clearLayers();
 const vis=D.projetos.filter(p=>p.pos&&S.mats.has(p.maturidade));
 for(const m of [...MAT].reverse())for(const p of vis.filter(x=>x.maturidade===m.k)){
  const sel=p.id===S.sel;
  L.circleMarker(p.pos,{pane:'rp-pontos',radius:sel?m.r+3:m.r,color:sel?'#062844':'#fff',weight:sel?2:0.8,fillColor:m.cor,fillOpacity:m.k==='SINAL'?0.75:0.95})
   .bindTooltip(`<b>${esc(p.projeto)}</b><br>${esc(p.mineral||'—')} · ${esc(p.municipio||'—')} · ${esc(p.maturidade)}`,{className:'rp-tip',direction:'top'})
   .on('click',()=>abrir(p.id)).addTo(camadas.pontos)}
 // Projects named by the same news in the same place (a mine and its expansion) share one pulse.
 const grupos=[];
 for(const [id,itens] of sg.porProj){
  const p=D.porId.get(id);if(!p||!S.mats.has(p.maturidade))continue;
  const links=new Set(itens.map(i=>i.link));
  let g=grupos.find(g=>[...g.itens.keys()].some(l=>links.has(l))
   &&g.ps.some(q=>Math.hypot(q.pos[0]-p.pos[0],q.pos[1]-p.pos[1])<0.12||(q.empresa===p.empresa&&q.municipio===p.municipio)));
  if(!g)grupos.push(g={ps:[],itens:new Map()});
  g.ps.push(p);for(const i of itens)g.itens.set(i.link,i)}
 for(const g of grupos){
  g.ps.sort((a,b)=>b.nivel-a.nivel);
  g.pos=(g.ps.find(p=>!p.viaMun)||g.ps[0]).pos;
  g.lista=[...g.itens.values()].sort((x,y)=>dataDe(y)-dataDe(x));
  g.av=g.ps.map(p=>({p,...avaliar(p.nivel,g.lista)}));
  g.status=['avanco','linha','mencao'].find(s=>g.av.some(a=>a.status===s));
  g.dito=Math.max(...g.av.map(a=>a.dito));
  g.indice=indice(g.lista,REF);
  g.nome=curto(g.ps[0])+(g.ps.length>1?' +'+(g.ps.length-1):'');
  g.rotulo=NOME_CURTO[g.ps[0].id]||g.nome}
 D.grupos=grupos.filter(g=>S.status.has(g.status)).sort((a,b)=>b.indice-a.indice);
 D.rotulos=[];
 D.grupos.forEach((g,gi)=>{
  const z=tamanho(g.indice);
  const mk=pulso(g.pos,z,statusDe(g.status).cor,g.status==='avanco'?' forte':'',g.ps.map(p=>p.projeto).join(' · '))
   .bindTooltip(`${esc(g.rotulo)} <span class="rp-n">${n(g.indice)}</span>`,{permanent:true,direction:'right',offset:[z/2-4,0],className:'rp-label '+g.status})
   .on('click',()=>abrirGrupo(gi)).addTo(camadas.sinais);
  D.rotulos.push({marcador:mk,prio:(g.status==='avanco'?1000:0)+g.indice,dir:'right',offset:[z/2-4,0]})});
 D.fora=[];
 if(S.status.has('fora'))for(const [code,itens] of sg.porMun){
  const m=D.muns.find(x=>x.code===code);if(!m)continue;
  const ix=indice(itens,REF);D.fora.push({m,itens,indice:ix});
  const z=tamanho(ix);
  const mk=pulso(m.c,z,statusDe('fora').cor,' mun',m.name)
   .bindTooltip(`${esc(m.name)} <span class="rp-n">${n(ix)}</span>`,{permanent:true,direction:'left',offset:[-z/2+4,0],className:'rp-label fora'})
   .on('click',()=>abrirMun(code)).addTo(camadas.sinais);
  D.rotulos.push({marcador:mk,prio:ix,dir:'left',offset:[-z/2+4,0]})}
 D.rotulos.sort((a,b)=>b.prio-a.prio);
 setTimeout(arrumarRotulos,0);
 chips();lista()}

// The headline that best explains a signal: the highest stage announced, the most recent among those.
const destaque=itens=>itens.reduce((a,i)=>i._g>a._g||(i._g===a._g&&dataDe(i)>dataDe(a))?i:a,itens[0]);
// In a card, the news that explain the signal come first: highest stage, then the most recent.
const porRelevancia=itens=>[...itens].sort((a,b)=>(b._g||0)-(a._g||0)||dataDe(b)-dataDe(a));
// Short names for the map labels of the curated projects, so they fit side by side on a projected screen.
const NOME_CURTO={'GO-0013':'Serra Verde','GO-0019':'Serra Verde','GO-0010':'Chapada','GO-0018':'Chapada','GO-0023':'Suruca','GO-0022':'Carina',
 'GO-0020':'Pilar','GO-0016':'Anglo · Barro Alto','GO-0017':'Anglo · Codemin','GO-0030':'OzAurum · Catalão','GO-0028':'Homer','GO-0005':'CMOC · nióbio',
 'GO-0004':'CMOC · fosfato','GO-0031':'CMOC · Catalão','GO-0006':'Mosaic · Catalão','GO-0015':'Serra Grande','GO-0012':'Mara Rosa','GO-0011':'Cana Brava',
 'GO-0029':'PCH · Appia','GO-0027':'Azimuth','GO-0033':'Atlas Critical','GO-0007':'Edealina','GO-0008':'Cezarina','GO-0009':'CBA · bauxita',
 'GO-0014':'Brasil Minérios','GO-0021':'Brasil Minérios'};
const curto=p=>{const s=String(p.projeto).replace(/\s*\(.*?\)\s*/g,' ').split(/ — | - /)[0].trim();return s.length>34?s.slice(0,32)+'…':s};
const degrauNome=g=>t('rp.g.'+(g||0));
const oficialNome=nivel=>t('rp.m.'+MAT.find(m=>m.nivel===nivel).id);

// ---------- controles ----------
function chips(){
 const ct=k=>D.projetos.filter(p=>p.pos&&p.maturidade===k).length;
 el('rp-mats').innerHTML=MAT.map(m=>`<button type="button" class="rp-chip" data-mat="${esc(m.k)}" aria-pressed="${S.mats.has(m.k)}">`
  +`<span class="rp-dot" style="background:${m.cor}"></span>${esc(t('rp.m.'+m.id))} <span class="rp-ct">${n(ct(m.k))}</span></button>`).join('');
 el('rp-mats').querySelectorAll('button').forEach(b=>b.onclick=()=>{const k=b.dataset.mat;S.mats.has(k)?S.mats.delete(k):S.mats.add(k);desenhar()});
 el('rp-status-f').innerHTML=STATUS.map(s=>`<button type="button" class="rp-chip" data-st="${s.k}" aria-pressed="${S.status.has(s.k)}">`
  +`<span class="rp-ring" style="--c:${s.cor}"></span>${esc(t('rp.st.'+s.k))}</button>`).join('');
 el('rp-status-f').querySelectorAll('button').forEach(b=>b.onclick=()=>{const k=b.dataset.st;S.status.has(k)?S.status.delete(k):S.status.add(k);S.aberto=false;desenhar()})}

function legenda(){
 const q=D.q,faixas=[0,...q];
 el('rp-legenda-cfem').innerHTML=`<span class="rp-lt">${esc(t('rp.legCfem',{ano:D.cfemAno}))}</span>`
  +faixas.map((v,i)=>`<span class="rp-li"><span class="rp-sw" style="background:${CFEM_CORES[i]}"></span>${i===0?esc(t('rp.ate'))+' '+moeda(q[0]||0):esc(t('rp.acima'))+' '+moeda(v)}</span>`).join('');
 el('rp-legenda-sinal').innerHTML=`<span class="rp-lt">${esc(t('rp.legSinal'))}</span>`
  +STATUS.map(s=>`<span class="rp-li"><span class="rp-ring" style="--c:${s.cor}"></span>${esc(t('rp.st.'+s.k))}</span>`).join('')
  +`<span class="rp-li muted">${esc(t('rp.legTamanho'))}</span>`}

const quando=i=>{const d=new Date(i.published_at||i.first_seen);return isNaN(d)?'':d.toLocaleDateString(I18N.locale(),{day:'2-digit',month:'short',year:'numeric'})};
const linkSeguro=u=>/^https?:\/\//i.test(u||'')?u:'#';
const noticia=i=>`<li><span class="rp-deg g${i._g||0}">${esc(degrauNome(i._g))}</span>`
 +`<a href="${esc(linkSeguro(i.link))}" target="_blank" rel="noopener noreferrer">${esc(i.title)}</a>`
 +`<span>${esc(quando(i))} · ${esc(i.fonte||'')}${i._via&&i._via!=='nome'?' · '+esc(t('rp.via.'+i._via)):''}</span></li>`;
const ditoOficial=(dito,nivel)=>`<span class="rp-do">${esc(t('rp.dito'))}: <b>${esc(degrauNome(dito))}</b> · ${esc(t('rp.oficial'))}: <b>${esc(oficialNome(nivel))}</b></span>`;

function lista(){
 if(S.aberto)return;
 const ordem={avanco:0,linha:1,mencao:2};
 const gs=[...D.grupos.keys()].sort((a,b)=>ordem[D.grupos[a].status]-ordem[D.grupos[b].status]||D.grupos[b].indice-D.grupos[a].indice);
 const fora=[...D.fora].sort((a,b)=>b.indice-a.indice);
 const nAv=D.grupos.filter(g=>g.status==='avanco').length;
 el('rp-side').innerHTML=`<div class="eyebrow">${esc(t('rp.sideEyebrow',{dias:S.janela}))}</div>`
  +`<h3>${esc(t('rp.sideTitle',{n:n(gs.length+fora.length),av:n(nAv)}))}</h3>`
  +(gs.length||fora.length?`<ol class="rp-sig">`
   +gs.map(gi=>{const g=D.grupos[gi],a=g.av.find(x=>x.status===g.status)||g.av[0];return `<li><button type="button" data-tipo="g" data-id="${gi}">`
    +`<span class="rp-ring" style="--c:${statusDe(g.status).cor}"></span><b>${esc(g.nome)}</b><span class="rp-ix">${n(g.indice)}</span>`
    +`<small>${ditoOficial(g.dito,a.p.nivel)}</small><small>${esc(destaque(g.lista).title)}</small></button></li>`}).join('')
   +fora.map(f=>`<li><button type="button" data-tipo="m" data-id="${esc(f.m.code)}">`
    +`<span class="rp-ring" style="--c:${statusDe('fora').cor}"></span><b>${esc(f.m.name)}</b><span class="rp-ix">${n(f.indice)}</span>`
    +`<small>${esc(t('rp.st.fora'))} · ${esc(degrauNome(Math.max(...f.itens.map(i=>i._g))))}</small><small>${esc(destaque(f.itens).title)}</small></button></li>`).join('')
   +`</ol>`:`<p class="small muted">${esc(t('rp.semSinais'))}</p>`)
  +(S.status.has('fora')&&D.sg.estado.length?`<details class="rp-estado"><summary>${esc(t('rp.estado',{n:n(D.sg.estado.length)}))}</summary><ul class="rp-news">${D.sg.estado.slice(0,20).map(noticia).join('')}</ul></details>`:'')
  +`<p class="rp-nota">${esc(t('rp.notaIndice'))}</p>`;
 el('rp-side').querySelectorAll('.rp-sig button').forEach(b=>b.onclick=()=>b.dataset.tipo==='g'?abrirGrupo(+b.dataset.id,true):abrirMun(b.dataset.id,true))}

function painel(html){S.aberto=true;el('rp-side').innerHTML=`<button type="button" class="rp-voltar" id="rp-voltar">${esc(t('rp.voltar'))}</button>`+html;
 el('rp-voltar').onclick=()=>{S.aberto=false;S.sel=null;desenhar()}}

// The projection box: what the news says, what the register says, and what that suggests comes next.
function projecao(dito,nivel,status,ix){
 return `<div class="rp-proj ${status}"><div class="rp-proj-top"><span class="rp-ring" style="--c:${statusDe(status).cor}"></span>`
  +`<b>${esc(t('rp.st.'+status))}</b><span class="rp-ix">${esc(t('rp.indice'))} ${n(ix)}</span></div>`
  +ditoOficial(dito,nivel)+`<p>${esc(t('rp.leitura.'+status))}</p></div>`}
const fasesAnm=p=>{const f=Object.entries(p.fases||{}).sort((a,b)=>b[1]-a[1]);
 return f.length?f.map(([fase,c])=>`${n(c)} × ${fase}`).join(' · '):''};

function abrirGrupo(gi,voar){
 const g=D.grupos[gi];if(!g)return;
 if(g.ps.length===1)return abrir(g.ps[0].id,voar);
 const {pos,lista,av,status,dito,indice:ix}=g;
 S.sel=null;S.aberto=false;desenhar();
 painel(`<div class="eyebrow">${esc(t('rp.mesmoLocal'))}</div><h3>${esc(av[0].p.municipio||'')}</h3>`
  +projecao(dito,(av.find(x=>x.status===status)||av[0]).p.nivel,status,ix)
  +`<ol class="rp-sig">${av.map(a=>`<li><button type="button" data-id="${esc(a.p.id)}"><span class="rp-ring" style="--c:${statusDe(a.status).cor}"></span>`
   +`<b>${esc(a.p.projeto)}</b><span class="rp-ct">${esc(a.p.maturidade)}</span></button></li>`).join('')}</ol>`
  +`<h4>${esc(t('rp.noticiasJanela',{n:n(lista.length),dias:S.janela}))}</h4><ul class="rp-news">${porRelevancia(lista).slice(0,12).map(noticia).join('')}</ul>`);
 el('rp-side').querySelectorAll('.rp-sig button').forEach(b=>b.onclick=()=>abrir(b.dataset.id));
 if(voar)map.flyTo(pos,Math.max(map.getZoom(),9),{duration:0.8})}

function abrir(id,voar){
 const p=D.porId.get(id);if(!p)return;
 S.sel=id;S.aberto=false;desenhar();
 const it=D.sg.porProj.get(id)||[],m=matDe(p.maturidade),{dito,status}=avaliar(p.nivel,it);
 const kv=(k,v)=>v?`<dt>${esc(t(k))}</dt><dd>${esc(v)}</dd>`:'';
 painel(`<div class="eyebrow">${esc(p.id)}</div><h3>${esc(p.projeto)}</h3>`
  +`<p class="rp-badge" style="--c:${m.cor}">${esc(p.maturidade)}</p>`
  +(it.length?projecao(dito,p.nivel,status,indice(it,REF)):'')
  +`<dl class="rp-kv">${kv('rp.k.empresa',p.empresa)}${kv('rp.k.mineral',p.mineral)}${kv('rp.k.municipio',p.municipio)}${kv('rp.k.fase',p.fase)}`
  +`${kv('rp.k.status',p.status)}${kv('rp.k.capex',p.capex?`${p.capex} ${p.moeda_capex||''}`:'')}${kv('rp.k.previsao',p.previsao)}`
  +`${kv('rp.k.info',p.data_informacao)}${kv('rp.k.fasesAnm',fasesAnm(p))}</dl>`
  +(p.viaMun?`<p class="small muted">${esc(t('rp.viaMun'))}</p>`:'')
  +`<h4>${esc(t('rp.noticiasJanela',{n:n(it.length),dias:S.janela}))}</h4>`
  +(it.length?`<ul class="rp-news">${porRelevancia(it).slice(0,12).map(noticia).join('')}</ul>`:`<p class="small muted">${esc(t('rp.semNoticia'))}</p>`)
  +(/^https?:\/\//.test(p.link||'')?`<p class="small"><a href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">${esc(t('rp.fonte'))}</a></p>`:''));
 if(voar)map.flyTo(p.pos,Math.max(map.getZoom(),9),{duration:0.8})}

function abrirMun(code,voar){
 const m=D.muns.find(x=>x.code===code);if(!m)return;
 S.sel=null;S.aberto=false;desenhar();
 const it=D.sg.porMun.get(code)||[],ps=D.projetos.filter(p=>(p.municipios_codigos||[]).includes(code));
 const cont=MAT.map(x=>[x,ps.filter(p=>p.maturidade===x.k).length]).filter(x=>x[1]);
 painel(`<div class="eyebrow">${esc(t('rp.st.fora'))}</div><h3>${esc(m.name)}</h3>`
  +`<p class="small">${esc(t('rp.leitura.fora'))}</p>`
  +`<p class="small">${esc(t('rp.cfemTip',{ano:D.cfemAno}))}: <b>${esc(m.cfem>0?moeda(m.cfem):t('rp.semCfem'))}</b></p>`
  +(cont.length?`<p class="small">${esc(t('rp.noCadastro'))}: ${cont.map(([x,c])=>`<span class="rp-dot" style="background:${x.cor}"></span>${esc(t('rp.m.'+x.id))} ${n(c)}`).join(' · ')}</p>`:'')
  +`<h4>${esc(t('rp.noticiasJanela',{n:n(it.length),dias:S.janela}))}</h4><ul class="rp-news">${porRelevancia(it).slice(0,12).map(noticia).join('')}</ul>`);
 if(voar)map.flyTo(m.c,Math.max(map.getZoom(),8),{duration:0.8})}

function ligarControles(){
 el('rp-janela').onchange=async e=>{S.janela=+e.target.value;el('rp-status').textContent=t('rp.carregando');
  await carregarMeses(mesesDaJanela(S.janela));montarLigador();el('rp-status').textContent='';S.aberto=false;desenhar()};
 el('rp-fundo').onchange=e=>{S.fundo=e.target.value;fundo()};
 el('rp-rios').onchange=e=>{if(camadas.rios)e.target.checked?camadas.rios.addTo(map):camadas.rios.remove()};
 el('rp-centro').onclick=centralizar;
 // Projection mode always covers the window (CSS); real full screen is asked on top when the browser allows it.
 const projetar=on=>{const b=el('rp-box');b.classList.toggle('rp-full',on);document.body.classList.toggle('rp-travado',on);
  el('rp-projetar').textContent=t(on?'rp.sairProjecao':'rp.projetar');
  if(on&&b.requestFullscreen&&!document.fullscreenElement)b.requestFullscreen().catch(()=>{});
  if(!on&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  setTimeout(()=>{map.invalidateSize();centralizar()},150)};
 el('rp-projetar').onclick=()=>projetar(!el('rp-box').classList.contains('rp-full'));
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&el('rp-box').classList.contains('rp-full'))projetar(false)});
 document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;
  if(S.aberto){S.aberto=false;S.sel=null;desenhar()}else if(el('rp-box').classList.contains('rp-full'))projetar(false)});
 let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>map&&map.invalidateSize(),150)})}

async function iniciar(){
 el('rp-erro').textContent='';
 try{
  await carregar();
  el('rp-carregando').hidden=true;el('rp-box').hidden=false;
  montarMapa();ligarControles();desenhar();
  el('rp-fonte').textContent=t('rp.fonteLinha',{fonte:D.fonte,ano:D.cfemAno});
 }catch(e){el('rp-carregando').hidden=true;el('rp-erro').textContent=e.message}}

// Chain onto the Radar tab: the panel calls window.showRadar() each time the tab opens.
const anterior=raiz.showRadar;
raiz.showRadar=()=>{if(anterior)anterior();
 if(!started){started=true;iniciar()}else if(map)setTimeout(()=>map.invalidateSize(),50)};
})(typeof window!=='undefined'?window:null);
