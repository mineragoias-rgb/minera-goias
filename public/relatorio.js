/* Página de Relatórios (plano da Frente 9): Estado, Município, Empresa e Minério, com o seletor no topo e o relatório embaixo.

   Lê as mesmas bases que as abas do painel, pelos mesmos endereços e sempre com a sessão — nenhum endpoint novo:
   /api/atlas, /api/empresas, /api/empresas/atlas, /api/territorio/risco.geojson e /api/previsao2 (atrás do login),
   /data/previsao/previsao_v1.json e /data/noticias/latest.json (arquivos públicos). O cálculo acontece no navegador
   (relatorio-blocos.js). O endereço guarda a escolha (#municipio/5200555), então o link abre o mesmo relatório.
   "Salvar como PDF" usa a impressão do navegador, com a folha A4 de relatorio.css. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const C=window.RelCatalogo,B=window.RelBlocos,esc=B.esc;

const FONTES={
  atlas:'/api/atlas',empresas:'/api/empresas',ae:'/api/empresas/atlas',geo:'/api/territorio/risco.geojson',
  p2:'/api/previsao2',p1:'/data/previsao/previsao_v1.json',news:'/data/noticias/latest.json'};
// O que cada relatório lê. A lista do seletor sai da primeira base de cada tipo.
const PRECISA={
  estado:['atlas','empresas','geo','p2','news'],
  municipio:['atlas','empresas','ae','geo','news'],
  empresa:['empresas','ae','geo'],
  minerio:['atlas','empresas','ae','geo','p1','p2']};
const TIPOS=Object.keys(PRECISA);
const PADRAO={municipio:'5200555',empresa:'86902053',minerio:'niquel'}; // Alto Horizonte, Maracá, Níquel

const cache={};
function carregar(chave){
  if(!cache[chave])cache[chave]=fetch(FONTES[chave],{credentials:'same-origin'}).then(r=>{
    if(r.status===401){location.replace('/login.html');throw Error(t('c.sessionEnded'))}
    if(!r.ok)throw Error(t('rl.falhaBase'));
    return r.json();
  }).catch(e=>{delete cache[chave];throw e});
  return cache[chave];
}
// Uma base que falha não derruba o relatório: o bloco dela avisa.
async function bases(lista){
  const res=await Promise.allSettled(lista.map(carregar)),D={},falhas=[];
  lista.forEach((k,i)=>{if(res[i].status==='fulfilled')D[k]=res[i].value;else falhas.push(k)});
  return {D,falhas};
}

let tipo='estado',item='',sessao=null;

function lerEndereco(){
  const [tp,it]=decodeURIComponent(location.hash.replace(/^#/,'')).split('/');
  tipo=TIPOS.includes(tp)?tp:'estado';item=it||'';
}
function gravarEndereco(){
  const h='#'+tipo+(tipo!=='estado'&&item?'/'+encodeURIComponent(item):'');
  if(location.hash!==h)history.replaceState(null,'',h);
}

function marcarTipo(){
  document.querySelectorAll('[data-tipo]').forEach(b=>{const on=b.dataset.tipo===tipo;b.setAttribute('aria-selected',String(on));b.classList.toggle('on',on);b.tabIndex=on?0:-1});
  $('rl-sel-campo').hidden=tipo==='estado';$('rl-sel-estado').hidden=tipo!=='estado';
  $('rl-item-label').textContent=t(`rl.escolha.${tipo}`);
  $('rl-dica').textContent=t(`rl.dica.${tipo}`);
}

// Opções do seletor, sempre a partir das bases: empresa nova com dado entra sozinha.
async function opcoes(){
  const sel=$('rl-item');
  if(tipo==='estado'){sel.innerHTML='';return}
  sel.innerHTML=`<option>${esc(t('rl.carregando'))}</option>`;sel.disabled=true;
  let ops=[];
  if(tipo==='municipio'){
    const a=await carregar('atlas');
    ops=a.municipalities.map(m=>[m.code,m.name]).sort((x,y)=>x[1].localeCompare(y[1],'pt-BR'));
  }else if(tipo==='empresa'){
    const e=await carregar('empresas');
    ops=B.CALC.empresasComDados(e).map(x=>[x.cnpj,`${x.empresa} — ${String(x.grupo).replace(/\s*\(.*$/,'')}`]);
  }else{
    ops=C.MINERIOS.map(m=>[m.id,B.nomeMin(m.id)]);
  }
  if(!ops.some(o=>o[0]===item))item=ops.some(o=>o[0]===PADRAO[tipo])?PADRAO[tipo]:(ops[0]||[''])[0];
  sel.innerHTML=ops.map(([v,l])=>`<option value="${esc(v)}"${v===item?' selected':''}>${esc(l)}</option>`).join('');
  sel.disabled=false;
}

async function gerar(){
  $('rl-erro').textContent='';$('rl-relatorio').hidden=true;$('rl-pdf').disabled=true;$('rl-carregando').hidden=false;
  if(tipo!=='estado')item=$('rl-item').value;
  gravarEndereco();
  try{
    const {D,falhas}=await bases(PRECISA[tipo]);
    let r;
    if(tipo==='estado')r={nome:'Goiás',html:B.estado(D)};
    else if(!D[PRECISA[tipo][0]])throw Error(t('rl.falhaBase'));
    else r=B[tipo](D,item);
    $('rl-cab-tipo').textContent=t(`rl.cab.${tipo}`);
    $('rl-cab-titulo').textContent=r.nome||'—';
    const hoje=new Date().toLocaleDateString(I18N.locale(),{day:'2-digit',month:'long',year:'numeric'});
    $('rl-cab-meta').textContent=t('rl.cab.meta',{d:hoje,u:sessao?sessao.name:''})+(falhas.length?' · '+t('rl.cab.falhas',{n:falhas.length}):'');
    $('rl-blocos').innerHTML=r.html;
    $('rl-relatorio').hidden=false;$('rl-pdf').disabled=false;
    // O título vira o nome do arquivo quando o navegador salva o PDF.
    document.title=`${t('rl.arquivo')} ${t(`rl.tipo.${tipo}`)} - ${r.nome} - ${new Date().toISOString().slice(0,10)}`;
  }catch(e){$('rl-erro').textContent=e.message||t('rl.falhaBase')}
  finally{$('rl-carregando').hidden=true}
}

async function trocarTipo(novo){
  if(novo===tipo)return;
  tipo=novo;item='';marcarTipo();$('rl-relatorio').hidden=true;$('rl-pdf').disabled=true;
  try{await opcoes();gravarEndereco()}catch(e){$('rl-erro').textContent=e.message}
}

document.querySelectorAll('[data-tipo]').forEach(b=>{
  b.onclick=()=>trocarTipo(b.dataset.tipo);
  b.onkeydown=e=>{
    if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
    const k=(TIPOS.indexOf(tipo)+(e.key==='ArrowRight'?1:TIPOS.length-1))%TIPOS.length;
    trocarTipo(TIPOS[k]).then(()=>document.querySelector(`[data-tipo="${TIPOS[k]}"]`).focus());
  };
});
$('rl-form').onsubmit=e=>{e.preventDefault();gerar()};
$('rl-item').onchange=()=>{item=$('rl-item').value;gravarEndereco()};
$('rl-pdf').onclick=()=>window.print();
addEventListener('hashchange',async()=>{const antes=tipo+'/'+item;lerEndereco();if(antes===tipo+'/'+item)return;marcarTipo();await opcoes();gerar()});

(async()=>{
  try{
    const r=await fetch('/api/auth/me',{credentials:'same-origin'});
    if(r.status===401){location.replace('/login.html');return}
    const s=await r.json();sessao=s.user;
    if(sessao&&sessao.must_change){location.replace('/login.html#senha');return}
  }catch{$('rl-erro').textContent=t('c.failed');return}
  lerEndereco();marcarTipo();
  try{await opcoes()}catch(e){$('rl-erro').textContent=e.message;return}
  // Com tipo no endereço (o link da aba Previsão, um relatório compartilhado), o relatório já abre pronto.
  if(location.hash)gerar();
})();
})();
