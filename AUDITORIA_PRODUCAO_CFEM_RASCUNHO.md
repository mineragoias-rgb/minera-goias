# Auditoria — Produção mineral e CFEM (rascunho para revisão)

**Responsável pela entrega:** Rodrigo  
**Escopo:** produção bruta, produção beneficiada, CFEM arrecadada e quantidade comercializada.  
**Base de código examinada:** `main`, HEAD local `38c7546537e377eb20dd88284b4984b66c56d029` (`2026-09-14`, “Panorama: 21 análises novas e mercado cativo separado na energia”).  
**Data da auditoria:** 2026-11-12.  
**Status:** auditoria documental, pacote publicado e CSV AMB local; base física derivada preparada para revisão/inclusão no Git. Reprodução a partir de arquivos versionados ainda pendente.

> Este arquivo é um rascunho de documentação. Nenhum código de produção foi alterado e nenhum commit foi publicado. A cópia de trabalho já continha mudanças em `public/painel.html`, arquivos de `public/cenarios.*` e dados não rastreados/ignorados; foram preservados.

## Resumo executivo

O repositório distingue corretamente os quatro conceitos no desenho do atlas: (i) produção bruta ROM do Anuário Mineral Brasileiro (AMB), em toneladas, (ii) valor de venda da produção beneficiada do AMB, em reais nominais, (iii) CFEM recolhida, em reais, e (iv) quantidade comercializada declarada na CFEM, em toneladas — exceto ouro, apresentado em quilogramas declarados. Os indicadores não são intercambiáveis.

O pacote `data/atlas/atlas.json` permite verificar os totais e a lógica materializada. O CFEM acumulado de 2022–2026 é **R$ 867.578.398,91**, conciliado entre municípios e anos; 2026 é parcial e inclui registros de meses 1–8 no snapshot. A conferência direta do CSV-fonte encontrou **6.950 linhas excedentes em 479 grupos de linhas totalmente idênticas** (17,9% das 38.854 linhas). A soma publicada inclui essas repetições; a conciliação atual é interna ao conjunto, não evidência de unicidade das arrecadações. O gráfico de ROM apresenta as 12 maiores categorias de 2025 e avisa que as barras não devem ser somadas por repetição de coprodutos. A série de produção beneficiada publicada é **valor de venda nominal**, não tonelagem.

**Questões que impedem classificar toda a metodologia como plenamente reproduzida:** a planilha v17 e os CSV brutos encontrados no diretório de trabalho não constam da árvore versionada do HEAD; o painel não mostra a produção beneficiada física (t), embora o AMB e o banco consolidado tenham essa métrica; a quantidade CFEM é um declarado fiscal que não equivale à produção anual; 164 linhas AMB estão sinalizadas por toneladas repetidas em categorias/co-produtos; há 89 quantidades CFEM excluídas e 45 processo-anos com quantidades implausíveis mantidas sinalizadas; e 6.950 repetições exatas no CSV CFEM ainda precisam ser esclarecidas com a ANM antes de se alterar a série.

## Classificação das conclusões

### Conferência contra os pontos da entrega

| Ponto solicitado na orientação | Situação metodológica |
|---|---|
| Diferenciar produção bruta, beneficiada e arrecadação de CFEM | Coberto; quantidade comercializada à CFEM também está separada como indicador próprio. |
| Revisar unidades de medida | Coberto; unidades fonte e fatores explícitos kg/g/ct → t documentados. |
| Conferir períodos/competências | Coberto; período do AMB é ano-base; CFEM usa mês de recolhimento segundo dicionário oficial da ANM. |
| Revisar notas explicativas | Textos recomendados prontos em `METODOLOGIA_PRODUCAO_CFEM_RODRIGO.md`. |
| Entregar indicadores conferidos e painel com definições claras | Parcial: ROM 2025 e base beneficiada foram conferidos; CFEM reconcilia com o arquivo bruto, porém contém repetições exatas sem ID para resolvê-las; quantidade física beneficiada está preparada em CSV, mas não integrada ao painel. |

Para o **escopo de metodologia**, preparei um documento completo de entrega: `METODOLOGIA_PRODUCAO_CFEM_RODRIGO.md`. O ponto que precisa continuar explicitamente marcado como pendente é a confirmação das repetições da CFEM; não há base para chamar o total atual de plenamente validado enquanto isso não for esclarecido. A integração da série beneficiada física ao painel pertence à etapa de implementação da entrega completa.

| Tema | Resultado | Evidência / limite |
|---|---|---|
| Definição de produção bruta | **Confirmado** | AMB, produção ROM; script usa `production_t_rom`; visualização em milhões de toneladas (Mt). `scripts/build_atlas_base.py:224-227`; `public/i18n.js` (`at.s.rom_minerals.note/unit`). |
| Definição de produção beneficiada exibida | **Confirmado com ressalva** | A série do atlas é `valor_venda_beneficiada`, exibida como R$ bilhões nominais; não é quantidade física beneficiada. `scripts/build_atlas_base.py:98-100, 438`; `public/atlas.js:194`; `public/i18n.js` (`at.s.beneficiated.note`). |
| Produção beneficiada em toneladas | **Pendente para o painel** | Existe no fato longo e no consolidado, mas não integra a série independente do atlas. O painel oferece o valor de venda; o resumo do Panorama pode ter métricas físicas em outra tela/artefato. Confirmar escopo antes de afirmar que não existe em qualquer interface. |
| CFEM arrecadada | **Confirmado** | Métrica `cfem_recolhido`, soma em centavos e exibição em R$. Base 2022–2026 parcial; R$ 867.578.398,91. `scripts/build_atlas_base.py:77-93, 298-303, 429-436`; `tests/test_atlas.py:18-23`. |
| Repetições exatas em CFEM | **Issue confirmada no arquivo local; interpretação/retificação pendente** | 6.950 linhas excedentes em 479 grupos totalmente idênticos; 5.599 excedentes só em 2026. Valores atualmente publicados incluem todos. Fonte: `CFEM_Arrecadacao_2022_2026_GO.csv`; detalhes abaixo. |
| Quantidade comercializada | **Confirmado com ressalva** | Declarada para fins de CFEM, ano 2025, agregada por substância × município; somente `unidade_padrao == "t"`, exceto ouro que o frontend multiplica por 1.000 e rotula “kg declarados”. Não mede produção física. `scripts/build_atlas_base.py:95-97, 404-405, 431`; `public/atlas.js:70-78`. |
| Exclusão de unidades não conversíveis | **Confirmado** | Não mistura m³, L, m² e outras unidades com toneladas; exclusão específica de linhas da aba 09b. `METODOLOGIA.md:13, 60-61`; `scripts/build_atlas_base.py:95-97`. |
| Duplicidade/repetição AMB | **Issue de interpretação, documentado** | 164 linhas com tonelagem repetida entre categorias, 74 grupos; potencial soma adicional de 294.862.785 t entre minerais, segundo `relatorio_qualidade.md`. Gráfico ROM usa categorias e avisa explicitamente para não somar coprodutos. Não tratar como duplicata simples removível: a fonte descreve coproduto, teor ou classificação repetida. |
| Repetições exatas no CSV CFEM | **Issue confirmada no arquivo local; natureza das linhas pendente** | 6.950 excedentes em 479 grupos integralmente idênticos; 5.599 em 2026 (meses de recolhimento 1–3). O fato longo e o atlas somam todas as linhas. Sem ID individual de recolhimento não excluir automaticamente. |
| Quantidade ausente / excluída CFEM | **Issue controlada** | 89 linhas removidas apenas das somas de quantidade (81 plausibilidade extrema, 8 valor corrompido em notação científica); CFEM monetária permanece incluída. O mapa pode mostrar zero/sem registro como a mesma cor, limitação assumida na metodologia. |
| CFEM × AMB | **Issue / não reconciliável em geral** | 33 mineral-anos fora do intervalo de plausibilidade 0,05–2×; exemplos extremos incluem Prata 2025 (1.488,36×) e Titânio 2025 (411,39×). Indicadores têm bases e períodos diferentes; não “corrigir” um pelo outro nem assumir que devem fechar. |
| Período CFEM 2026 | **Definição confirmada; metodologia atualizada** | Dicionário oficial ANM define `Ano`/`Mês` como ano/mês em que a CFEM foi recolhida. Snapshot vai de 2022-01 a 2026-08, sendo 2026 parcial por mês de recolhimento; não é competência de produção. `METODOLOGIA.md:124-130` agora registra a definição e a nova pendência de duplicidade. |
| Atualidade do painel | **Confirmado como snapshot** | `meta.status = snapshot_unvalidated`, integração 2026-09-14; não é consulta em tempo real. O corte CFEM no arquivo alcança criação em 04/08/2026 segundo a metodologia. |
| Autenticação do site | **Não verificada** | Não foi possível confirmar visualização autenticada do portal nesta auditoria; conclusão sobre valores exibidos deriva do pacote commitado e frontend. O acesso ao GitHub público não substitui inspeção visual da instância. |

## Definições e regras de cálculo verificadas

### 1. Produção bruta (ROM)

- **Conceito no painel:** tonelagem de minério movimentado antes do beneficiamento, conforme a série AMB em `09_cons_mineral_ano.production_t_rom`.
- **Agregação do gráfico:** filtra `uf == "GO"` e valor positivo, seleciona o ano máximo disponível, ordena por tonelagem e retém as 12 categorias principais; converte t para Mt por divisão por 1.000.000 (`scripts/build_atlas_base.py:224-227`).
- **Valor exibido no pacote atual:** ano 2025; Ouro 22,6594 Mt, Cobre 19,9345 Mt, Calcário 14,3078 Mt, Rochas (Britadas) e Cascalho 13,6636 Mt, Fosfato 11,0974 Mt, Nióbio 8,9865 Mt, Areia 5,6134 Mt, Bário 5,6000 Mt, Amianto 4,0977 Mt, Níquel 2,6939 Mt, Alumínio (Bauxita) 1,8684 Mt e Argilas 0,7652 Mt (`data/atlas/atlas.json`, `charts.rom_minerals`).
- **Alerta:** categorias não são necessariamente parcelas disjuntas. O relatório de qualidade identifica repetições de tonelagem entre minerais/categorias. A soma das barras não é total estadual e o rótulo/nota do gráfico comunica isso.
- **Conferência direta do CSV AMB:** 426 observações GO entre 2010–2025, sem quantidade em branco. SHA-256 local: `6FCA5E529BEE0B1E7A6822802BA2E19CB6B8109F83707913E4254086EF4A2894`. Em 2025 há 28 minerais/categorias; soma aritmética entre todas as categorias = 113.664.514,74 t, sem interpretação como total físico único. As 12 maiores linhas-fonte, ordenadas por tonelagem e convertidas para Mt, coincidem com o gráfico `charts.rom_minerals` do atlas (verificação programática: `dashboard2025Top12MatchesSource = true`). A duplicação de tonelagem positiva entre categorias encontrada por igualdade exata no CSV ocorre em 2023: Nióbio e Bário, 5.526.825,44 t cada; é a repetição descrita no relatório de qualidade, não duplicação de linhas idênticas.

### 2. Produção beneficiada

- **Conceito publicado no atlas:** valor de venda da produção beneficiada do AMB, Goiás, `valor_venda_beneficiada`, agregado por ano e substância no fato longo e depois por ano no pacote (`scripts/build_atlas_base.py:98-100, 438`).
- **Unidade exibida:** R$ bilhões nominais. O frontend divide `venda_rs` por 1 bilhão; a nota informa que não há correção monetária (`public/atlas.js:194`; `public/i18n.js`, `at.s.beneficiated.note/unit`).
- **Cobertura no pacote:** 2010–2025. Exemplos: 2010 R$ 2.823.902.658,66; 2024 R$ 10.133.564.225,60; 2025 R$ 10.836.916.999,99. O valor de venda não equivale à massa beneficiada.
- **Lacuna de comunicação:** a tarefa “produção beneficiada” pode ser entendida como quantidade física. O frontend do atlas seleciona “Valor da produção beneficiada” em R$; deve haver rótulo explícito se a entrega de Rodrigo requer tonelagem beneficiada. O pacote conserva valores físicos, mas não os publica nesta série do atlas.

#### Série física encontrada no arquivo original do AMB

Conferi diretamente o arquivo local `Squad 1/Dados brutos/ANM - Anuário Mineral Brasileiro (AMB)/Producao_Beneficiada.csv`. O cabeçalho define `Quantidade Produção` e `Unidade de Medida - Produção` separadamente de `Quantidade Venda`, sua unidade e `Valor Venda (R$)`. Para Goiás, há 324 observações de 2010 a 2025 e nenhuma quantidade de produção em branco. Em 2025 há 22 linhas de mineral: 19 com unidade t, 2 com kg e 1 com ct. Portanto, **há dado físico beneficiado e o requisito pode ser atendido**; o portal atual usa apenas o campo de valor de venda para essa série.

| Mineral (AMB) | Quantidade produzida beneficiada em 2025 | Unidade-fonte |
|---|---:|---|
| Alumínio (Bauxita) | 1.478.868,18 | t |
| Cobre | 202.502,52 | t |
| Ferro | 16.045,50 | t |
| Manganês | 28.500,00 | t |
| Monazita e Terras-Raras | 325,77 | t |
| Nióbio | 3.280.804,60 | t |
| Níquel | 156.885,63 | t |
| Titânio | 43,00 | t |
| Amianto | 179.184,30 | t |
| Areia | 595.052,49 | t |
| Areias Industriais | 497,40 | t |
| Argilas | 13.971,22 | t |
| Bário | 0,00 | t |
| Calcário | 11.717.504,42 | t |
| Dolomito e Magnesita | 663.055,87 | t |
| Feldspato, Leucita e Nefelina-Sienito | 37.101,59 | t |
| Fosfato | 2.511.254,38 | t |
| Rochas (Britadas) e Cascalho | 14.556.324,47 | t |
| Vermiculita e Perlita | 38.934,58 | t |
| Ouro | 3.400,00819 | kg |
| Prata | 43,00 | kg |
| Diamante | 41,41 | ct |

**Não somar a coluna de toneladas por mineral como “produção beneficiada total do estado”.** A soma aritmética das 19 linhas em t dá 35.476.855,92 t, mas o relatório de qualidade da base v17 identifica tonelagens repetidas entre minerais/categorias do AMB (coprodutos e classificações), inclusive em produção beneficiada. O total agregado não está validado como massa única. Ouro/prata estão em kg e diamante em ct e devem permanecer separados ou ser convertidos apenas com regra explicitamente documentada. A base reporta as quantidades físicas por substância e ano, que são a forma segura de exibição.

**Reprodução direta feita:** filtrando `UF == GO` e `Ano base == 2025` no CSV, agrupei por substância sem conversão de unidade. As 22 linhas e os valores acima foram conferidos no arquivo-fonte; os exemplos do AMB correspondem à informação publicada pelo pacote/relatório sobre 3,4 t de ouro beneficiado no estado quando expressa como aproximadamente 3.400 kg. Esta verificação foi feita na cópia local do CSV, não em uma cópia presente no Git HEAD. SHA-256 do arquivo local: `027CDE9A3BEC8D016F67BF5CDEBFCFEAF4EFAEFB1DC7A0F4254D67725E324616`.

Preparei também `data/production/beneficiated_go_2010_2025.csv` e o respectivo `data/production/README.md`. O recorte contém 324 linhas (2010–2025), com campos separados para produção física, venda e valor nominal; mantém unidades da fonte e não soma substâncias. A origem em Windows-1252 foi decodificada corretamente. SHA-256 do CSV preparado: `3304567846C81EDBBFB47C62EEC59CDE11DF2FAAE7E462F11D4203D0BA16DBA5`. O artefato está pronto para revisão e posterior inclusão, mas ainda é arquivo local não commitado; o CSV bruto de origem não foi adicionado.

### 3. CFEM arrecadada

- **Unidade de observação descrita:** um recolhimento por processo, substância, município e mês (`METODOLOGIA.md:24-29`).
- **Regra:** soma de `valor_tratado` da métrica `cfem_recolhido`, convertida para centavos e acumulada por município/ano, ano e substância/ano. A soma por centavos reduz erro de arredondamento (`scripts/build_atlas_base.py:77-93`).
- **Total conciliado no snapshot:** R$ 867.578.398,91, 2022–2026 parcial, reconciliado com o total municipal e com a aba de validação da base consolidada (`tests/test_atlas.py:18-23`; `METODOLOGIA.md:68, 126`).
- **Valores anuais brutos do pacote:** 2022 R$ 176.327.340,17 (6.552 linhas); 2023 R$ 161.644.783,89 (6.860); 2024 R$ 183.775.760,08 (7.415); 2025 R$ 229.924.046,03 (8.458); 2026 R$ 115.906.468,74 (9.569). Esses números incluem linhas repetidas do CSV-fonte identificadas nesta auditoria. O corte 2026 inclui meses 1 a 8 segundo `meta.periods.cfem`, portanto não é comparável como ano fechado.
- **Período oficial:** o dicionário da ANM define `Ano` e `Mês` como quando a CFEM foi recolhida. Assim, `2026-01` a `2026-08` indica meses de recolhimento no arquivo, não competência de produção. Isso resolve a hipótese antiga de deslocamento temporal levantada em `METODOLOGIA.md:126-128`.
- **Nota de cautela:** registros de CFEM não necessariamente equivalem à produção do mesmo mês/ano: a variável fonte é quantidade comercializada, e o período é o de recolhimento. Não interpretar crescimento da arrecadação como variação física de produção sem fonte complementar.

### 4. Quantidade comercializada declarada para CFEM

- **Regra no gerador:** ano 2025; métrica `quantidade_comercializada_cfem`; somente unidades padrão `t`; exclui `status_validacao == quantidade_excluida_da_soma_09b`. Quantidades e CFEM são agrupadas por substância e município (`scripts/build_atlas_base.py:95-97, 404-405`).
- **Regra de unidade do ouro no frontend:** dados em t são multiplicados por 1.000 e exibidos como “kg declarados” para Ouro / Minério de Ouro; demais valores aparecem como “t comercializadas” (`public/atlas.js:70-78`).
- **Escopo e ressalvas:** painel informa quantidade declarada à CFEM, não produção física por empresa. Linhas em m³, litros, m² e outras unidades ficam fora do total em toneladas; não converter sem regra específica. Ouro apresenta divergência material: a nota do pacote informa que processos de Mara Rosa declaram 9,7 t em 2025, frente a 3,4 t de ouro beneficiado (metal) em Goiás segundo AMB; o mapa preserva o valor declarado, rotulado em kg, e não corrige a origem (`data/atlas/README.md`).
- **Campo de titulares:** conta `company_id` distintos. A metodologia observa que processos sem titular identificado podem colapsar em uma entidade não identificada; não interpretar como contagem completa de empresas.

## Faltantes, sobreposições e reconciliação

1. **CFEM monetária:** o pacote concilia em R$ 867.578.398,91 entre municípios e anos. Esta soma reproduz todas as linhas brutas recebidas, inclusive as repetições exatas descritas abaixo. Se cada linha excedente fosse de fato duplicação, o cenário de deduplicação exata seria R$ 864.972.007,93 (redução candidata de R$ 2.606.390,98); **não aplicar essa correção sem confirmar o significado das linhas com a ANM**. Os testes atuais verificam consistência interna do pacote, não unicidade das linhas-fonte (`tests/test_atlas.py:18-29`).
2. **CFEM parcial:** `cfem_comparable` é janeiro–julho de cada ano, enquanto o total de 2026 no snapshot alcança agosto. O teste verifica que o comparável não excede o anual (`tests/test_atlas.py:47-49`), mas essa condição não confirma o mês de referência.
3. **AMB:** o relatório de qualidade diz que todas as células da fonte entram uma vez no fato longo e que os consolidados reconciliam com o fato (6.680 comparações na aba 09). Isso demonstra consistência interna da transformação documentada, não independência da fonte nem ausência de sobreposição semântica entre categorias.
4. **Repetições exatas no CSV de CFEM (verificação nova):** parseei o arquivo original com separador `;` e codificação Windows-1252. SHA-256 do CSV local: `BC86B23E7347ADCF03609E889B237984BA952C7799CCAE3850E11D7A8E3DB339`. Das 38.854 linhas, 31.904 são únicas por linha inteira e há 479 grupos repetidos, totalizando 6.950 linhas excedentes. Por ano:

   | Ano | Linhas fonte | Linhas excedentes em grupos idênticos | R$ contido nas excedentes | Quantidade excedente por unidade (sem conversão) |
   |---:|---:|---:|---:|---|
   | 2022 | 6.552 | 28 | 159.075,28 | 2.374,86 t; 500 m³ |
   | 2023 | 6.860 | 34 | 132.130,85 | 4.941,05 t; 662,97 g |
   | 2024 | 7.415 | 63 | 2.150.181,91 | 188.207,88 t; 7.051,39 m³; 286.344,14 g; 270.000 kg; 77,6 l |
   | 2025 | 8.458 | 1.226 | 24.601,96 | 132.968,93 t; 88.087 m³ |
   | 2026 | 9.569 | 5.599 | 140.400,98 | 1.695.873,74 t; 484.262,38 m³; 97.979.503,25 kg; 27.018.000 l; 3.305,1 g |

   Exemplo forte para investigação: o registro de 2026-02, processo 860243, ARGILA, 140,4 t e R$ 11,84, mesma `DataCriacao` 05/02/2026 09:59, aparece 80 vezes. Em 2025-12, processo 861103 / AREIA, 21 t e R$ 10,97 aparece 36 vezes. As 5.599 excedentes de 2026 estão todas nos meses de recolhimento 1–3 (jan.: 1.233; fev.: 1.791; mar.: 2.575). O CSV não contém identificador de recolhimento para distinguir transações legítimas idênticas; logo a evidência confirma repetição exata, mas não autoriza excluir automaticamente. O fato longo e o atlas atual somam todas as linhas; a reconciliação vigente reproduz o bruto.
5. **Duplicações/repetição AMB:** `relatorio_qualidade.md` reporta 164 linhas em 74 grupos com tonelagem AMB repetida no fato longo; exemplos em GO: ROM 2023, 5.526.825,44 t aparecendo em Nióbio + Bário; produção beneficiada 2011, 395 t em Rochas Ornamentais + Rochas Ornamentais - Outras. A leitura dos dois CSVs confirmou as duas categorias em cada par. Os valores não devem ser somados entre categorias sem análise da classificação AMB.
6. **Quantidade CFEM:** 89 quantidades saem da soma (81 por valor unitário extremamente improvável; 8 por notação científica/corrupção). O CSV bruto tem sete linhas sem quantidade comercializada (três em 2022, três em 2023, uma em 2024), mas com valor monetário presente. São alertas de qualidade, não zeros observados. Os valores de CFEM monetária dessas linhas permanecem na arrecadação.
7. **Plausibilidade CFEM versus AMB:** 33 mineral-anos extrapolam a faixa de triagem de 0,05–2×; é uma sinalização comparativa, não prova automática de erro. A quantidade comercializada não substitui o AMB.
8. **Ausência/zero no mapa:** documentação reconhece que a escala cinza representa “sem registro ou zero”; a fonte não distingue essas situações (`METODOLOGIA.md:64`). Não usar a ausência visual como prova de produção ou arrecadação nula.

## Evidência de implementação e interface

- `scripts/build_atlas_base.py:77-100`: ingestão da CFEM e venda beneficiada, filtros de quantidade.
- `scripts/build_atlas_base.py:224-239`: geração de ROM por mineral e cobertura/atribuição por operação.
- `scripts/build_atlas_base.py:383-438`: validações e materialização do pacote.
- `public/painel.html:165-177, 258, 308-315`: camadas e séries oferecidas, incluindo “Quantidade comercializada por mineral”, “Produção beneficiada · R$ bilhões” e comparável CFEM jan.–jul.
- `public/atlas.js:70-78, 112-137, 194-205`: cálculo da unidade de ouro, linhas municipais, tabela de substâncias e divisão das séries monetárias.
- `public/i18n.js`: notas e rótulos de ROM/coprodutos, venda nominal beneficiada, ouro e quantidade comercializada.
- `tests/test_atlas.py:18-23, 47-56, 77-82`: consistência municipal/anual, períodos, presença da série beneficiada e somas da CFEM por substância.
- `METODOLOGIA.md:13, 24-29, 54-82, 110-128, 168`: princípios de unidade, cobertura e limitações.
- `data/atlas/README.md`: proveniência do snapshot, exclusões e alerta do ouro.
- `Squad 1/Bases consolidadas/documentacao/relatorio_qualidade.md:8-12, 98-106, 169-208`: faltantes, anomalias e contagens de reconciliação da base v17.

## Limite de verificação e integridade do repositório

O status inicial do checkout já continha alterações locais não relacionadas: `public/painel.html` modificado, `public/cenarios.css`, `public/cenarios.html`, `public/cenarios.js` não rastreados, além de dados de benchmark. Esses itens foram deixados intactos.

O `HEAD` informado pela cópia local é `38c7546` e o `git status` indicava `main...origin/main`; não houve `fetch` nem leitura autenticada da aplicação. O diretório contém localmente a planilha `Squad 1/Bases consolidadas/documentacao/prototipo_bases_consolidadas_v17.xlsx` e os CSV brutos AMB/CFEM, porém `git ls-tree -r HEAD` não lista esses arquivos. A série beneficiada acima foi reproduzida diretamente do CSV local, mas não pode ser reproduzida por terceiros apenas clonando esse HEAD. O pacote `atlas.json` contém hash SHA-256 da planilha e totais derivados; `data/atlas/README.md` também descreve o artefato e limitações.

## Metodologia reproduzível proposta para a entrega

1. Congelar o commit e registrar SHA-256 dos arquivos da fonte e do pacote gerado.
2. Manter quatro fatos separados: ROM (t por mineral/ano), beneficiada (t por mineral/ano), valor de venda beneficiado (R$ nominal por mineral/ano) e CFEM (R$ e quantidade declarada por unidade/processo/mês). Não unir moedas e massas nem supor igualdade temporal.
3. Para CFEM, validar chave de observação e retificações antes de deduplicar. Preservar linhas de origem, unidade original e status; apresentar massa por unidade, sem conversão implícita.
4. Para AMB, preservar a classificação original; identificar grupos de tonelagem repetida por UF/ano/base e substância; não remover coprodutos automaticamente. Reportar categorias individuais e rotular explicitamente que não somam um total físico único.
5. Reconciliar cada agregado com o fato longo e a fonte, registrando contagens e diferenças em quantidade absoluta e relativa. Separar “consistência interna” de “validação externa”.
6. Exibir cobertura temporal junto à série. Tratar 2026 como parcial por mês de recolhimento. O dicionário oficial da ANM define `Ano` e `Mês` da arrecadação como o período em que a CFEM foi recolhida, não a competência da produção.
7. Disponibilizar no painel tanto quantidade física beneficiada (se exigida na entrega) quanto valor nominal, com unidades explícitas e sem juntar as duas séries.

### Verificação automatizada disponível

Foi adicionado `scripts/audit_production_cfem.mjs`, auditor somente de leitura em Node.js, sem dependências externas. Na cópia de trabalho que contém os CSVs-fonte locais, executar:

```sh
node scripts/audit_production_cfem.mjs
```

O script informa hashes dos insumos, cobertura e faltantes, totais de CFEM por ano, grupos de linhas integralmente idênticas e o impacto candidato de deduplicá-los; conta linhas e repetições por unidade para produção beneficiada e ROM; e compara as 12 maiores linhas ROM de 2025 com as barras do atlas. Confere ainda a quantidade e as chaves do CSV derivado `data/production/beneficiated_go_2010_2025.csv`. Os CSVs brutos de ANM não estão na árvore rastreada do `main`, então o script precisa deles localmente nos caminhos `Squad 1/Dados brutos/...`.

Saída verificada nesta auditoria: CFEM, 38.854 linhas, 31.904 linhas distintas integralmente, 479 grupos duplicados e 6.950 linhas excedentes; valores anuais brutos conciliam com o atlas em todos os anos, confirmando que o pacote soma todas as linhas. AMB beneficiada, 324 linhas e nenhuma quantidade vazia; ROM, 426 linhas e nenhuma quantidade vazia; top 12 ROM 2025 coincidente com o atlas. CSV derivado, 324 linhas e 324 chaves únicas ano+mineral para 2010–2025.

Definição temporal confirmada no [Dicionário de Dados CFEM da ANM](https://app.anm.gov.br/dadosabertos/arrecadacao/Dicion%C3%A1rio%20de%20Dados%20-%20CFEM.pdf): `Ano` e `Mês` da tabela de arrecadação são o ano e o mês em que a CFEM foi recolhida; quantidade comercializada é informada na unidade da substância e `ValorRecolhido` está em reais. A nota metodológica do repositório foi atualizada para registrar isso e a pendência de linhas repetidas.

## Próximas ações exatas para Rodrigo

1. **Integrar a produção beneficiada física por mineral e ano** na entrega ou painel usando `data/production/beneficiated_go_2010_2025.csv`; separar t, kg e ct e manter valor de venda em série distinta.
2. **Evitar totalização estadual automática:** manter a série por mineral até validar coprodutos/repetições. Não apresentar 35.476.855,92 t como total estadual validado.
3. **Confirmar as repetições CFEM com a ANM** usando o CSV-fonte, hash e exemplos de processo/data antes de descartar ou corrigir linhas. Preservar a extração como evidência e só recalcular a série após regra confirmada.
4. **Resolver a proveniência para reprodução pública:** disponibilizar os arquivos-fonte autorizados ou pacote auditável com hashes, pois os brutos não constam do `main`.
5. **Validar os alertas restantes com a base v17:** conferir as 89 quantidades excluídas, 45 processo-anos sinalizados e 164 repetições AMB; conservar as justificativas e evitar ajustes manuais sem trilha.
6. **Fechar a nota da entrega:** quantidade CFEM é quantidade comercializada declarada, não produção; explicar ouro em kg e discrepância; ROM por mineral não é aditiva; beneficiada em R$ é valor de venda nominal.
7. **Revisar e incluir no Git** `data/production/beneficiated_go_2010_2025.csv`, seu README, o script de auditoria e este relatório; não adicionar o CSV bruto desnecessariamente.
8. **Após esclarecer as repetições, atualizar o painel CFEM** para refletir a regra confirmada, mantendo a rastreabilidade do valor bruto e da correção aplicada.

## Progresso

Inspecionados README, `METODOLOGIA.md`, `HANDOFF.md`, construtor do atlas, pacote JSON, textos/rotulagem do frontend, testes, documentação do atlas, relatório de qualidade e CSVs-fonte de ROM, produção beneficiada e CFEM. Foi criado e executado `scripts/audit_production_cfem.mjs`, com resultados resumidos acima. A semântica de `Ano`/`Mês` foi confirmada no dicionário oficial da ANM e documentada em `METODOLOGIA.md`. Preparados a base beneficiada 2010–2025, seu README, o documento metodológico específico de Rodrigo e este relatório. Nenhum teste de projeto foi executado, código de produção não foi alterado e nenhum commit foi publicado.

## Aditamento — revisão didática de 12/11/2026

A metodologia de Rodrigo foi reorganizada em `METODOLOGIA_PRODUCAO_CFEM_RODRIGO.md` v1.3 e a apresentação revisada em `deliverables/Producao_mineral_CFEM_Rodrigo_revisado.pptx` (12 slides). O texto passa a explicar lavra, ROM, beneficiamento, outros fluxos e a diferença entre produção física, quantidade declarada, valor de venda e CFEM. Foi acrescentada a explicação dos fatos geradores da CFEM e da distinção entre arrecadação e distribuição.

**Classificação atualizada:** a definição dos fatos geradores e bases gerais é confirmada nas páginas oficiais da ANM; a separação dos recolhimentos por tipo de operação permanece pendente neste CSV, porque seu esquema não contém campo de operação. `Tipo_PF_PJ` é tipo de titular, não tipo de arrecadação. A ANM informa que a PGRM, iniciada em 2026, registra o tipo de operação e a base individualizada; a série aqui auditada não contém esse detalhamento. A ação específica é obter o extrato detalhado da PGRM, comparar a cobertura pós-implantação com o CSV usado e documentar se há caminho de retificação/histórico antes de recategorizar valores.

Na cópia da apresentação para entrega, o texto de CFEM foi expandido e o contraste do gráfico de arrecadação foi ajustado. Também foi sincronizado o cache de um valor do gráfico ROM com a precisão exata da planilha incorporada; o valor exibido após arredondamento é o mesmo. A renderização de 12 slides foi conferida. A validação automática dos gráficos encontrou inicialmente essa diferença de representação decimal, corrigida no cache. A conferência não substitui abertura final no PowerPoint nem validação de proveniência ANM.

Nenhum arquivo de Downloads foi sobrescrito. Nenhum código de produção foi alterado e nenhum commit foi publicado.
