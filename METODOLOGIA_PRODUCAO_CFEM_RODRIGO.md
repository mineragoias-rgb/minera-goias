# Produção mineral e CFEM em Goiás — metodologia e auditoria

**Responsável pela apresentação:** Rodrigo  
**Versão:** 1.3 — revisão didática e metodológica, 12 nov. 2026  
**Escopo:** distinguir produção bruta (ROM), produção beneficiada, quantidade comercializada declarada para fins de CFEM e arrecadação; registrar unidades, períodos, agregações, limites e notas de leitura.  
**Base examinada:** arquivos e scripts locais do MINERA Goiás, incluindo o snapshot ANM de arrecadação até ago. 2026. Verificar a data de atualização antes de reutilizar os valores.

## 1. Resumo para apresentação

Quatro indicadores respondem a perguntas diferentes:

1. **Produção bruta/ROM:** quanto minério foi registrado antes do beneficiamento?
2. **Produção beneficiada:** quanto produto foi registrado após o processamento?
3. **Quantidade comercializada declarada à CFEM:** qual quantidade consta nos registros usados para apurar a compensação?
4. **CFEM arrecadada:** quanto foi recolhido em dinheiro?

Essas medidas não são equivalentes. Produção, venda declarada e recolhimento podem ocorrer em períodos distintos; também podem ter unidades, coberturas e regras de agregação diferentes. Não se deve somá-las entre si nem usar uma como substituta automática da outra.

## 2. Do minério ao produto: explicação didática

**Lavra** é a extração do material da jazida. **ROM** (*run of mine*) é o minério tal como sai da mina, antes do beneficiamento. ROM mede massa de material, não massa de metal puro.

O **beneficiamento** pode incluir britagem, moagem, classificação, concentração/separação, desaguamento e acabamento. A rota depende do minério e do produto desejado; nem toda operação usa todas as etapas. O produto beneficiado é uma etapa posterior à extração e pode ter massa diferente do ROM.

**Exemplo didático hipotético, não observado em uma mina específica:** de 100 t de ROM resultam 40 t de concentrado e 60 t em outros fluxos do processo. Essa diferença, sozinha, não mede rejeito, perda nem recuperação. Para isso é necessário um balanço de massa da operação.

- **Estéril:** material removido para acessar o minério, sem aproveitamento econômico na operação considerada.
- **Rejeito:** material que sobra de uma etapa de tratamento e não integra o produto daquela rota.
- **Perda:** parcela de material/produto não recuperada no processo.

As bases auditadas aqui não quantificam estéril, rejeito ou recuperação metalúrgica. Não estimar essas grandezas subtraindo mecanicamente produção beneficiada de ROM.

## 3. Definições, fontes e cobertura

| Indicador | Definição operacional nesta entrega | Fonte/campo conferido | Cobertura e unidade |
|---|---|---|---|
| Produção bruta (ROM) | Quantidade de minério ROM reportada por categoria | ANM/AMB, `Producao_Bruta.csv`, `Quantidade Produção - Minério ROM (t)` | Goiás, 2010–2025; t; gráficos em Mt |
| Produção beneficiada física | Quantidade do produto após beneficiamento | ANM/AMB, `Producao_Beneficiada.csv`, `Quantidade Produção` e `Unidade de Medida - Produção` | Goiás, 2010–2025; unidade original por mineral |
| Valor de venda beneficiada | Valor monetário associado à venda reportada da produção beneficiada | `Producao_Beneficiada.csv`, `Valor Venda (R$)` | R$ nominais, sem deflação |
| Quantidade comercializada declarada à CFEM | Quantidade informada nos registros da arrecadação, na unidade reportada | ANM, `QuantidadeComercializada` e `UnidadeDeMedida` | A fonte contém t, kg, g, ct, m³, L e m²; camada municipal do atlas auditada para 2025 |
| CFEM arrecadada | Valor registrado como recolhido | ANM, `CFEM_Arrecadacao_2022_2026_GO.csv`, `ValorRecolhido` | Snapshot: jan. 2022–ago. 2026; R$; 2026 parcial |

O AMB descreve séries de produção por ano-base. Já o dicionário de arrecadação da ANM define `Ano` e `Mês` como o ano e o mês **do recolhimento**. Portanto, o período da CFEM não é automaticamente o período em que o minério foi produzido. A localização na tabela de arrecadação se refere ao local de extração, conforme o dicionário da ANM.

## 4. O que significa arrecadação de CFEM

CFEM significa **Compensação Financeira pela Exploração de Recursos Minerais**. É uma compensação financeira devida por fatos geradores previstos nas regras da CFEM. Entre eles estão a primeira saída por venda, o consumo do bem mineral, a primeira aquisição de produto de lavra garimpeira (PLG) e a arrematação em hasta pública. A base de cálculo depende da operação: em termos gerais, considera receita da venda com os ajustes permitidos, receita/base de referência no consumo, regra de preço parâmetro na exportação, valor de arrematação ou valor da primeira aquisição em PLG. Alíquotas variam por substância. Não é uma taxa uniforme por tonelada.

**Limite do arquivo usado:** o CSV auditado contém `Tipo_PF_PJ`, que identifica pessoa física/jurídica, e não o tipo de operação. Não há nele um campo que permita separar cada valor por venda, consumo, exportação, PLG ou hasta pública. Também não se classifica, a partir desse arquivo, pagamento corrente, parcelado ou recuperação de débito. A ANM informa que a PGRM entrou em operação em **7 de julho de 2026** e permite registrar o tipo de operação (como venda, consumo ou exportação) e a base individualizada. Isso não preenche retroativamente o campo ausente no snapshot usado nesta auditoria, que vai até agosto de 2026. Para atualizar a análise, é preciso obter e conferir os dados detalhados da PGRM. [PGRM — ANM](https://www.gov.br/anm/pt-br/assuntos/arrecadacao/plataforma-de-gestao-de-recursos-minerais-pgrm).

**Arrecadação não é distribuição.** A soma por local de extração não é o montante transferido ao Governo de Goiás nem a um município específico. A distribuição é uma etapa posterior, divulgada em dados próprios da ANM. A página institucional descreve a partilha geral de 10% para a União, 15% para o estado produtor, 60% para o município produtor e 15% para municípios afetados, observados os critérios aplicáveis.

## 5. Unidades e regras de conversão

1. **ROM:** fonte em toneladas; para o gráfico, `t ÷ 1.000.000 = Mt`.
2. **Beneficiada:** manter quantidade e unidade original por mineral. Não somar t, kg e ct na mesma coluna nem converter sem regra explícita.
3. **Valores monetários:** apresentar em R$. O valor de venda da produção beneficiada é nominal, sem deflator; CFEM é valor recolhido, não valor de venda.
4. **Quantidade CFEM:** as regras da base consolidada padronizam massas em toneladas: `t × 1`, `kg × 0,001`, `g × 0,000001`, `ct × 0,0000002` (1 ct = 0,2 g). Volume (m³, L) e área (m²) ficam separados; não presumir densidade.
5. **Ouro no atlas:** exibição em kg declarados é conversão de unidade e não transforma quantidade comercializada em medida de produção física.
6. **Ausente não é zero:** vazio, não aplicável e zero informado devem ser tratados separadamente.

As conversões usadas na base estão no script `Squad 1/Bases consolidadas/base_consolidada_work/scripts/build_fato_08.py` (`PARA_T`, `unidade_padrao`).

## 6. Agregação, temporalidade e reconciliação

### 6.1 Produção bruta (ROM)

O painel filtra Goiás, seleciona o ano mais recente disponível no AMB (2025), considera quantidades positivas e apresenta as principais categorias em Mt. A leitura do CSV encontrou 426 registros de Goiás entre 2010 e 2025. O gráfico de 2025 confere com as categorias individuais selecionadas na fonte.

**Não somar as categorias para declarar um total estadual validado.** Categorias e coprodutos podem compartilhar tonelagens. Exemplo observado no arquivo: em 2023, Nióbio e Bário registram 5.526.825,44 t cada. Isso é evidência de possível sobreposição, não prova isolada de duplicação de registro.

### 6.2 Produção beneficiada

O derivado `data/production/beneficiated_go_2010_2025.csv` contém 324 linhas de Goiás, 2010–2025, uma linha por ano e mineral no recorte; não foram encontradas quantidades produzidas vazias e as chaves ano + mineral são únicas. Quantidades, unidade produzida, quantidade vendida, unidade vendida e valor de venda estão em campos separados.

Não agregar minerais automaticamente como total estadual. Em 2011, Rochas Ornamentais e Rochas Ornamentais - Outras aparecem com 395 t cada. O painel publicado mostra valor de venda beneficiada; a quantidade beneficiada física foi preparada em CSV e ainda não está integrada à série física do painel.

### 6.3 CFEM arrecadada

O snapshot tem 38.854 linhas e total bruto de R$ 867.578.398,91; a soma por ano/município reconcilia aritmeticamente com a soma da fonte. Essa reconciliação confirma a transformação/soma, mas não confirma unicidade dos recolhimentos.

**Pendência de qualidade:** 31.904 linhas são distintas integralmente; as 6.950 linhas excedentes formam 479 grupos idênticos em todos os campos (17,89% do total de linhas; 5.599 excedentes em 2026). O CSV não oferece identificador individual de recolhimento para separar repetição de transações legítimas idênticas. O total e os gráficos mantêm todas as linhas; não deduplicar automaticamente e não descrever o total como livre de duplicidade. Solicitar confirmação da ANM e avaliar dados detalhados da PGRM, principalmente para o período posterior à entrada da plataforma.

### 6.4 Quantidade comercializada declarada à CFEM

O indicador deve ser rotulado como **quantidade comercializada declarada à CFEM**, não como “produção por empresa”. A camada municipal do atlas é de 2025; mistura de unidades exige separação ou conversão apenas por regras explícitas. O processamento consolidado exclui quantidades sinalizadas como inválidas/suspeitas das somas físicas, mas mantém seus valores recolhidos nas somas monetárias. Volumes e áreas não entram em soma de toneladas.

Na base v17, 89 quantidades são excluídas da soma (81 alertas de plausibilidade extrema e 8 casos de corrupção/notação científica), e 45 processo-anos ficam sinalizados para revisão. A divergência entre ouro declarado à CFEM e produção do AMB serve como alerta para investigação, não como justificativa para ajustar automaticamente uma das fontes.

## 7. Números destacados nos gráficos

Os valores abaixo são os destaques arredondados para leitura; a auditoria preserva precisão original.

### Produção bruta ROM — 2025

Oito categorias individuais, em Mt: Ouro 22,6594; Cobre 19,9345; Calcário 14,3078; Rochas (Britadas) e Cascalho 13,6636; Fosfato 11,0974; Nióbio 8,9865; Areia 5,6134; Bário 5,6000. O ouro representa material ROM registrado sob a categoria “Ouro”, não ouro puro. O gráfico não cria barra “Outros”, pois não há base validada para somar categorias potencialmente sobrepostas.

### Produção beneficiada física — 2025

Nas 19 categorias em toneladas: Rochas (Britadas) e Cascalho 14.556.324,47 t; Calcário 11.717.504,42 t; Nióbio 3.280.804,60 t; Fosfato 2.511.254,38 t; Alumínio (Bauxita) 1.478.868,18 t. “Outros” é subtotal mecânico das 14 categorias restantes em t (1.932.099,87 t), não um total estadual validado. À parte: Ouro 3.400,00819 kg, Prata 43 kg e Diamante 41,41 ct. Não somar essas unidades às toneladas.

### CFEM arrecadada — valores brutos por ano de recolhimento

R$ milhões: 2022 176,327; 2023 161,645; 2024 183,776; 2025 229,924; 2026 115,906. 2026 cobre janeiro a agosto e é parcial. O total bruto do snapshot (R$ 867.578.398,91) inclui todas as linhas, inclusive os excedentes idênticos ainda sem esclarecimento. Não interpretar os valores como arrecadação validada sem ressalva de qualidade.

## 8. Textos curtos para notas do painel

- **ROM:** “Produção ROM do AMB, em toneladas. Barras por categoria; não some categorias, pois coprodutos podem compartilhar tonelagens. Ouro é material ROM registrado na categoria, não ouro puro.”
- **Beneficiada:** “Quantidade física após beneficiamento, com unidade original por mineral. O valor de venda em R$ é uma série monetária separada e nominal.”
- **Quantidade CFEM:** “Quantidade declarada nos registros da ANM para fins de CFEM; não equivale automaticamente à produção física. Unidades não compatíveis são mantidas separadas.”
- **Arrecadação CFEM:** “Valor em R$ por mês/ano de recolhimento, não de produção. 2026 parcial até agosto no snapshot. Linhas idênticas estão sob validação; o total bruto inclui todas as linhas.”
- **Cobertura do mapa:** quando a fonte não diferencia ausência de registro de zero, usar “sem registro/zero” e não inferir ausência de atividade.

## 9. Situação dos requisitos e próximos passos

| Requisito | Situação | Evidência/ação necessária |
|---|---|---|
| Diferenciar ROM, beneficiada, quantidade declarada e arrecadação | **Confirmado/documentado** | Definições e campos descritos acima e no deck. |
| Conferir unidade, período e conversão | **Confirmado com limites** | Campos e regras identificados; conferir versão da fonte antes de atualizar. |
| Evitar agregações potencialmente sobrepostas | **Regra documentada; validação pendente** | Não publicar soma estadual de categorias ROM/beneficiada sem checagem da ANM/AMB. |
| Qualificar total e série de CFEM | **Issue/pending** | 6.950 linhas excedentes em grupos idênticos; pedir validação e obter detalhamento PGRM. |
| Explicar fato gerador e modalidade/operação da CFEM | **Definição confirmada; classificação do CSV pendente** | O arquivo auditado não possui `TipoOperacao`; obter exportação detalhada da PGRM para desagregar. |
| Integrar tonelagem beneficiada ao painel | **Pendente** | O CSV derivado está pronto, mas a série física não foi integrada ao dashboard. |
| Atualizar notas explicativas | **Pronto para revisão de Rodrigo** | Usar os textos recomendados da seção 8 e revisar após confirmação da ANM. |

## 10. Fontes e reprodução

**Arquivos e código do projeto:** `data/production/beneficiated_go_2010_2025.csv`; `scripts/audit_production_cfem.mjs`; `METODOLOGIA.md` (seção 6); `AUDITORIA_PRODUCAO_CFEM_RASCUNHO.md`; `Squad 1/Bases consolidadas/base_consolidada_work/scripts/build_fato_08.py`. Arquivos brutos locais e respectivos hashes estão documentados no relatório de auditoria; conferir o snapshot antes de refazer os números.

**Fontes oficiais:** [Dicionário de Dados CFEM — ANM](https://app.anm.gov.br/dadosabertos/arrecadacao/Dicion%C3%A1rio%20de%20Dados%20-%20CFEM.pdf); [Perguntas frequentes sobre CFEM — ANM](https://www.gov.br/anm/pt-br/acesso-a-informacao/perguntas-frequentes/contribuicao-financeira-pela-exploracao-mineral-2013-cfem/); [PGRM — ANM](https://www.gov.br/anm/pt-br/assuntos/arrecadacao/plataforma-de-gestao-de-recursos-minerais-pgrm); [CFEM e distribuição — ANM](https://www.gov.br/anm/pt-br/assuntos/economia-mineral/arrecadacao/cfem).

**Reprodução local:** no repositório, executar `node scripts/audit_production_cfem.mjs` para reproduzir as verificações que o script documenta. Comparar os resultados com este relatório e com os hashes do snapshot; o script não resolve a questão substantiva de as linhas repetidas corresponderem a recolhimentos distintos. Não editar a série de origem nem deduplicar sem resposta documentada da ANM.

---

**Status do material:** metodologia e notas organizadas para apresentação; a validação de unicidade da arrecadação, a classificação por tipo de operação e a integração da série física beneficiada no painel continuam pendentes. Este documento não altera produção nem publica commit.
