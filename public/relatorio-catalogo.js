/* Catálogo dos relatórios: a chave de ligação de cada tipo (plano da Frente 9, seção 4).

   Cada base escreve o mesmo item de um jeito. Aqui fica, sem nenhum número:
   - norm(): o nome sem acento, em minúsculas e sem pontuação — "CATALÃO", "Catalão" e "catalao" viram "catalao";
   - MINERIOS: o catálogo de minérios, com o nome padronizado e o nome que o minério recebe em cada base;
   - APELIDOS_EXTRA: apelidos de empresa que a base da aba Empresas ainda não traz. Os apelidos da própria base
     (campo `alias` de /api/empresas/atlas) entram sozinhos, então empresa nova não precisa passar por aqui.

   Roda no navegador (window.RelCatalogo) e no Node (module.exports), para os testes. */
(function(root){'use strict';

function norm(s){
  return String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,' ').trim();
}

/* Bases e o campo que cada uma usa para o minério:
   anm      → categoria da ANM (atlas.production.subs[].sub, atlas_empresas.dims.min, geojson `categoria`,
               previsao2.por_mineral, previsao_v1.minerais[].nome, empresas.linhas[].mineral)
   ccee     → substância principal do município na camada de energia do atlas (atlas.energy[].sub)
   territorio → nome livre do estudo Mineração e Cerrado (geojson `mineral`)
   noticias → chave do radar de notícias (Squad 3/radar-noticias/feeds.json, `commodities`; latest.json, itens[].substancias)
   A ordem é a da CFEM de 2025 (as 12 maiores substâncias), mais terras raras e lítio, que aparecem muito no radar. */
const MINERIOS=[
 {id:'cobre',pt:'Cobre',en:'Copper',anm:['Cobre'],ccee:['COBRE'],territorio:['Cobre'],noticias:['cobre']},
 {id:'ouro',pt:'Ouro',en:'Gold',anm:['Ouro'],ccee:['OURO','MINÉRIO DE OURO'],territorio:['Ouro'],noticias:['ouro']},
 {id:'fosfato',pt:'Fosfato',en:'Phosphate',anm:['Fosfato'],ccee:['FOSFATO'],territorio:['Fosfato'],noticias:['fosfato']},
 {id:'niquel',pt:'Níquel',en:'Nickel',anm:['Níquel'],ccee:['MINÉRIO DE NÍQUEL'],territorio:['Níquel'],noticias:['niquel']},
 {id:'niobio',pt:'Nióbio',en:'Niobium',anm:['Nióbio'],ccee:['NIÓBIO'],territorio:['Nióbio'],noticias:['niobio']},
 {id:'calcario',pt:'Calcário',en:'Limestone',anm:['Calcário','Calcário Calcítico','Calcário Dolomítico','Calcário Industrial'],
  ccee:['CALCÁRIO','CALCÁRIO CALCÍTICO','CALCÁRIO DOLOMÍTICO'],territorio:['Calcário','Calcário calcítico','Calcário dolomítico','Calcário industrial'],noticias:['calcario']},
 {id:'amianto',pt:'Amianto (crisotila)',en:'Asbestos (chrysotile)',anm:['Amianto'],ccee:['AMIANTO'],territorio:['Amianto'],noticias:['amianto']},
 {id:'brita',pt:'Rochas britadas e cascalho',en:'Crushed rock and gravel',anm:['Rochas (Britadas) e Cascalho'],ccee:['CASCALHO'],territorio:[],noticias:['brita']},
 {id:'dolomito',pt:'Dolomito e magnesita',en:'Dolomite and magnesite',anm:['Dolomito e Magnesita'],ccee:['DOLOMITO'],territorio:['Dolomito'],noticias:['dolomito_magnesita']},
 {id:'agua',pt:'Água mineral',en:'Mineral water',anm:['Água Mineral'],ccee:[],territorio:[],noticias:['agua_mineral']},
 {id:'bauxita',pt:'Bauxita (alumínio)',en:'Bauxite (aluminium)',anm:['Alumínio (Bauxita)'],ccee:['MINÉRIO DE ALUMÍNIO'],territorio:['Bauxita'],noticias:['bauxita']},
 {id:'areia',pt:'Areia',en:'Sand',anm:['Areia'],ccee:['AREIA'],territorio:[],noticias:['areia']},
 {id:'terras_raras',pt:'Terras raras',en:'Rare earths',anm:['Monazita e Terras-Raras'],ccee:[],territorio:['Terras raras'],noticias:['terras_raras']},
 {id:'litio',pt:'Lítio',en:'Lithium',anm:['Lítio'],ccee:[],territorio:['Lítio'],noticias:['litio']}
];
const BASES=['anm','ccee','territorio','noticias'];

// Qualquer nome de qualquer base → id do catálogo (ou null).
const INDICE=new Map();
for(const m of MINERIOS){
  INDICE.set(norm(m.id),m.id);INDICE.set(norm(m.pt),m.id);
  for(const b of BASES)for(const nome of m[b])INDICE.set(norm(nome),m.id);
}
function minerioDe(nome){return INDICE.get(norm(nome))??null}
function minerio(id){return MINERIOS.find(m=>m.id===id)||null}

/* Apelidos que faltam na base, por CNPJ raiz. Só o que o plano pediu (o nome da operação e o do grupo). */
const APELIDOS_EXTRA={
 '86902053':['Lundin','Maracá'],
 '42799486':['Hochschild','Amarillo'],
 '42445403':['Serra Grande'],
 '26108898':['CMOC'],
 '15104599':['SAMA','Eternit'],
 '08842895':['Serra Verde'],
 '61409892':['CBA','Companhia Brasileira de Alumínio']
};
/* Palavras que não identificam empresa nenhuma sozinhas: ficam fora da busca. */
const GENERICOS=new Set(['mineracao','mineracoes','mineradora','ltda','s a','sa','brasil','do brasil','industria','comercio','participacoes','grupo']);

// Todos os nomes de uma empresa, já normalizados e sem os genéricos.
function apelidos(empresa){
  // O grupo traz histórico e controladora entre parênteses ("AngloGold Ashanti plc (até 12/2025) · Aura Minerals Inc.",
  // "Companhia Brasileira de Alumínio (Votorantim)"): vale o nome fora dos parênteses, cada parte do "·" sozinha.
  // "Votorantim" sozinho casaria com a Votorantim Cimentos, que é outra empresa.
  const grupo=String(empresa.grupo||'').replace(/\([^)]*\)/g,'').split('·');
  const nomes=[empresa.nome,...grupo,...(empresa.alias||[]),...(APELIDOS_EXTRA[empresa.cnpj]||[])];
  const out=new Set();
  for(const n of nomes){
    if(!n)continue;
    const k=norm(String(n).replace(/\b(plc|inc|ltd|limited|corporation|group|s\.?a\.?|ltda\.?|s\/a)(?=\W|$)\.?/gi,''));
    if(k.length>=3&&!GENERICOS.has(k))out.add(k);
  }
  return [...out];
}
// O texto cita algum dos apelidos? Palavra inteira, para "CBA" não casar com "jacobina".
function cita(texto,lista){
  const t=' '+norm(texto)+' ';
  return lista.find(a=>t.includes(' '+a+' '))||null;
}

const api={norm,MINERIOS,BASES,minerioDe,minerio,APELIDOS_EXTRA,apelidos,cita};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RelCatalogo=api;
})(typeof self!=='undefined'?self:this);
