// Mede as regras do radar de sinais (public/radar-projecao.js) contra 265 manchetes marcadas à mão
// (tests/fixtures/radar_sinais_*.json): ligação ao projeto certo, nenhum projeto goiano aceso por notícia de fora de
// Goiás e o degrau anunciado. Os mínimos ficam abaixo do medido em 19/11/2026, para que uma mudança nas regras que
// piore a leitura derrube o CI. Rode com: node tests/radar-projecao.test.js [--detalhe]
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
const raiz=path.resolve(__dirname,'..');
const ler=p=>JSON.parse(fs.readFileSync(path.join(raiz,p),'utf8'));
const N=require(path.join(raiz,'public/radar-projecao.js'));

const tabela=ler('data/mapa/tabelas/radar_projetos.json');
const projetos=tabela.linhas.map(p=>({...p,nivel:N.MAT.find(m=>m.k===p.maturidade).nivel}));
const municipios=ler('data/atlas/atlas.json').municipalities.map(m=>({code:m.code,name:m.name}));
const latest=ler('public/data/noticias/latest.json');
// Frequência das frases no acervo inteiro de manchetes, como o painel faz com as que carregou.
const dir=path.join(raiz,'public/data/noticias/meses');
const titulos=fs.readdirSync(dir).filter(f=>f.endsWith('.json')).flatMap(f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')).itens.map(i=>[N.chave(i.title),!i.regional]));
const memo=new Map();
const freq=f=>{if(!memo.has(f)){let total=0,fora=0;for(const [tt,f2] of titulos)if(tt.includes(' '+f+' ')){total++;if(f2)fora++}memo.set(f,{total,fora})}return memo.get(f)};
const ligar=N.ligador(projetos,municipios,freq);

// Três amostras marcadas à mão: a de desenvolvimento e duas de validação (medidas antes de corrigir as regras com elas:
// 91,7% e 96,0% de ligação, 81,7% e 86,0% de degrau). Todas entram no teste para que nenhuma regressão passe.
const pct=(a,b)=>(100*a/b).toFixed(1)+'%';
for(const nome of ['radar_sinais_amostra','radar_sinais_validacao','radar_sinais_validacao2']){
 const amostra=ler(`tests/fixtures/${nome}.json`).itens;
 const erros=[];let lig=0,ligTot=0,fp=0,fpTot=0,deg=0,degTot=0;
 for(const it of amostra){
  const r=ligar({...it,termoNome:latest.municipios[it.regiao_termo]});
  const ok=it.gab_projetos,pred=r.ids;
  if(it.gab_degraus===null){fpTot++;if(pred.length){fp++;erros.push(['falso positivo',it.title,pred])}continue}
  ligTot++;
  const dentro=pred.every(id=>ok.includes(id));
  const certo=ok.length===0?pred.length===0:it.gab_ligacao_opcional?dentro:pred.length>0&&dentro;
  if(certo)lig++;else erros.push(['ligação',it.title,`previu ${JSON.stringify(pred)} (${r.via}), gabarito ${JSON.stringify(ok)}`]);
  degTot++;
  if(it.gab_degraus.includes(r.degrau))deg++;else erros.push(['degrau',it.title,`previu ${r.degrau}, gabarito ${JSON.stringify(it.gab_degraus)}`]);
 }
 console.log(`${nome}: ligação ${lig}/${ligTot} (${pct(lig,ligTot)}) · degrau ${deg}/${degTot} (${pct(deg,degTot)}) · falsos positivos fora de Goiás ${fp}/${fpTot}`);
 if(process.argv.includes('--detalhe'))for(const e of erros)console.log(' -',e[0],'|',e[1].slice(0,110),'|',e[2]);
 assert.strictEqual(fp,0,`${nome}: notícia de fora de Goiás acendeu projeto goiano`);
 // Margem para o acervo de notícias que muda todo dia (a frequência dos nomes de empresa depende dele).
 assert.ok(lig/ligTot>=0.95,`${nome}: ligação abaixo do mínimo`);
 assert.ok(deg/degTot>=0.93,`${nome}: degrau abaixo do mínimo`);
}

// Casos que não podem voltar a errar.
const caso=(titulo,extra={})=>ligar({title:titulo,regional:1,...extra});
assert.deepStrictEqual(caso('Assembleia de Goiás debate impactos da mineração na Chapada dos Veadeiros').ids,[],'Chapada dos Veadeiros não é a Mina Chapada');
assert.strictEqual(caso('Lei de exploração de terras raras em Goiás é aprovada').degrau,0,'lei aprovada não é licença de projeto');
assert.strictEqual(caso('Lundin Mining abre vagas para a Mina Chapada').degrau,0,'vagas não são avanço');
assert.strictEqual(caso('Pilar Gold retoma operações em Goiás e mira aumento da produção').degrau,5);
assert.ok(caso('Mineradora canadense aprova investimento de US$ 110 milhões em Goiás para ampliar extração de cobre').ids.includes('GO-0010'),'cobre em Goiás = Chapada');
assert.deepStrictEqual(caso('Cobre do meu pai chega a Goiânia com apresentações gratuitas').ids,[],'peça de teatro não é mina');
console.log('ok');
