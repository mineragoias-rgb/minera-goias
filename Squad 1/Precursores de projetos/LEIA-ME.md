# Precursores do início da produção mineral em Goiás

Squad 1 / Estudante 1 — 29/11/2026. Pergunta: o que, no histórico de um processo minerário de Goiás, indica que ele vai começar
a produzir nos próximos anos? A resposta alimenta a etapa 2 da aba **Previsão de demanda energética 2** (projetos prováveis e
possíveis), em `scripts/previsao2_novos.py`.

## O que tem aqui

| Arquivo | O que é |
|---|---|
| `scripts/recorte_go.py` | Recorta Goiás dos microdados do Cadastro Mineiro (SCM) e da CFEM histórica da ANM e grava `dados/`. |
| `scripts/painel.py` | Monta o painel processo × ano (2006–2025) com as variáveis e o rótulo; grava `painel.pkl` na pasta temporária (≈ 240 MB, fora do repositório). |
| `scripts/modelo.py` | Valida o modelo fora do tempo, recalibra e pontua os processos de 2025. |
| `dados/*.csv.gz` | Recorte de Goiás: processos, eventos (só código e data), substâncias, municípios, titulares (só raiz do CNPJ ou `PF`) e CFEM por processo, ano e substância. |
| `dados/dicionarios/` | Tabelas de códigos do SCM (evento, substância, tipo de requerimento, fase, município), como a ANM publica (cp1252). |
| `validacao.md` | Desempenho fora do tempo, calibração, inícios por ano do teste e importância das variáveis. |
| `metricas.json` | Os mesmos números, lidos pela previsão 2 e pelos testes. |
| `probabilidades_2025.csv.gz` | Cada processo de Goiás ainda sem produção no fim de 2025: P(começar a produzir em até 3 e em até 5 anos), recalibradas, com as variáveis principais. |

Nenhum arquivo traz nome ou CPF de pessoa física: o titular sai como a raiz do CNPJ (empresa) ou `PF`. A CFEM entra agregada por
processo, ano e substância, sem a coluna do pagador.

## Fontes

- **Cadastro Mineiro (SCM)**, microdados da ANM: <https://dadosabertos.anm.gov.br/SCM/microdados/microdados-scm.zip> (~180 MB).
- **CFEM**, arrecadação desde 2003, ANM: <https://dadosabertos.anm.gov.br/CFEM/CFEM_Arrecadacao.csv> (~310 MB).
- **SIGMINE** de Goiás (polígonos dos processos), já versionado em `Squad 1/Dados brutos`: dá a distância de cada processo à mina ativa mais próxima.
- **MapBiomas** (desmatamento e a classe de mineração) ficou **de fora**: o bucket público passou a responder 403 na coleta de
  29/11/2026. O acesso não foi contornado; fica pendente.

Os dois arquivos brutos da ANM (≈ 490 MB) não vão para o git. Baixados em 29/11/2026 com o User-Agent do robô do projeto.

## Como reproduzir

```
python -E -P "Squad 1/Precursores de projetos/scripts/recorte_go.py" <pasta com microdados-scm.zip e CFEM_Arrecadacao.csv>
python -E -P "Squad 1/Precursores de projetos/scripts/painel.py"
python -E -P "Squad 1/Precursores de projetos/scripts/modelo.py"
python scripts/build_previsao2_base.py
```

Precisa de pandas, numpy e scikit-learn (`painel.py` e `modelo.py`); `recorte_go.py` e a previsão 2 só usam a biblioteca padrão.
O painel leva ≈ 25 minutos e o modelo outros tantos; a previsão 2 lê só os arquivos desta pasta e roda em segundos na esteira dos derivados.

## Como o modelo funciona

**Rótulo.** Primeiro ano em que o processo recolhe CFEM. Para cada ano *t* de 2006 a 2025, cada processo de Goiás "em risco" no
fim de *t* (protocolado até *t*, ainda sem CFEM, não encerrado) vira uma linha; o rótulo é começar a recolher em *t*+1..*t*+3
(`y3`) ou em *t*+1..*t*+5 (`y5`).

**Variáveis** (tudo medido com o que se sabia até 31/12 de *t*):
- etapas alcançadas no SCM, por categoria de evento: alvará de pesquisa, início de pesquisa, relatório final (positivo,
  negativo, aprovado), requerimento de lavra, PAE, licença ambiental (LP/LI/LO), guia de utilização (requerida e autorizada),
  concessão de lavra, licenciamento, PLG, cessão, sigilo, edital/leilão, TAH pago e problemas de TAH, exigências, encerramento;
- atividade: número de eventos nos dois últimos anos e no total, idade do processo, área;
- titular: tamanho da carteira em Goiás e se já produz em outro processo;
- vizinhança: minas ativas no município e distância à mina ativa mais próxima (centroides do SIGMINE);
- substância (grupo) e o crescimento do mercado do grupo.

**Modelo.** Gradient boosting (scikit-learn `HistGradientBoostingClassifier`), comparado a uma regressão logística e a uma regra
simples ("a etapa mais avançada alcançada"). Validação **fora do tempo**: treino, calibração e teste em blocos de anos diferentes,
nessa ordem. O modelo bruto era confiante demais no topo, então as probabilidades passam por uma regressão isotônica ajustada
num bloco de anos posterior ao do treino. Os modelos finais (2025) treinam até 2019 (`y3`) e 2017 (`y5`) e calibram nos três anos
seguintes; P(5 anos) nunca fica abaixo de P(3 anos).

## Resultados

Rodada de 30/11/2026; números completos em `validacao.md`.

| Teste fora do tempo | Regra: etapa mais avançada | Modelo recalibrado |
|---|---:|---:|
| Começar em até 3 anos (teste *t* = 2017–2022, 1.226 inícios): AUC | 0,886 | 0,940 |
| Os 5% mais prováveis captam (3 anos) | 33% | 64% |
| Começar em até 5 anos (teste *t* = 2015–2020, 1.787 inícios): AUC | 0,878 | 0,941 |
| Os 5% mais prováveis captam (5 anos) | 37% | 60% |

- **O que mais pesa** (queda da AP quando a variável é embaralhada): atividade nos dois últimos anos, área, licença ambiental,
  idade do processo, distância à mina ativa mais próxima, carteira do titular, licenciamento autorizado, guia requerida e edital.
- **Calibração por ano de teste:** no de 3 anos, os inícios observados ficaram entre 81% e 100% dos previstos; no de 5 anos, entre
  61% e 74% (o modelo de 5 anos previu acima do observado). A faixa dos cenários da cauda usa essas razões (0,61 a 1,00).
- **Pontuação de 2025:** 28.445 processos sem produção; 220 inícios esperados até 2028 e 436 até 2030, dos quais 346 em agregados,
  58 em metais e críticos e 17 em calcário. Classes: 457 prováveis (P(5 anos) ≥ 25%), 1.411 possíveis (5% a 25%), o resto baixa.

## Como a previsão 2 usa isto

`scripts/previsao2_novos.py`, com as regras em `previsao2/premissas_novos.json`:
1. **Quem entra na cauda:** processos sem produção de minerais de oferta (metais, críticos, fosfato, gemas…). Ficam de fora o
   amianto, os titulares que já têm curva própria (nível A) ou projeto curado, e os minerais de mercado — calcário agrícola,
   agregados, argila —, porque a curva desses grupos nos vigentes já segue a demanda.
2. **Quando:** P(3 anos) e P(5 anos) viram uma chance por ano (risco constante em 2026–2028 e outro em 2029–2030). Depois de
   2030, o fluxo anual de entradas da referência fica igual à média de 2026–2030; no cenário baixo não há entradas depois de
   2030; baixo e alto multiplicam as entradas pela menor e pela maior razão observados ÷ previstos dos anos de teste.
3. **Quanto:** cada entrada produz como quem começou a produzir em 2006–2022 (titulares fora do nível A e dos curados): a fatia
   média do entrante na CFEM de Goiás do mineral, ano a ano de vida, vezes a energia do mineral nos vigentes da previsão 2 (o maior ano de 2025–2030).
4. Os **projetos grandes** (Saúva, Carina, Pilar, Suruca) entram um a um, pelo peso de maturidade do Squad 2; a nota do modelo
   aparece ao lado de cada um como conferência.

## Limites

- O modelo diz *quando* um processo tende a começar a produzir, não *quanto*. O tamanho vem da média do passado.
- O rótulo é a CFEM: produção sem recolhimento (informal ou isenta) não aparece como início.
- Expansões de quem já produz não são "inícios" (o processo já tem CFEM); por isso os projetos grandes são curados à parte.
- A distância à mina ativa usa o SIGMINE de hoje para todos os anos (o histórico de polígonos não foi reconstruído).
- MapBiomas ficou de fora (acesso bloqueado na coleta).
