# Produção beneficiada — Goiás

## Arquivo

`beneficiated_go_2010_2025.csv` contém uma linha por ano e mineral do Anuário Mineral Brasileiro, filtrado para a UF `GO`, de 2010 a 2025. É um recorte auditável da fonte para integração futura ao painel.

| Campo | Significado |
|---|---|
| `year` | Ano-base publicado pelo AMB |
| `uf` | Unidade da Federação (`GO`) |
| `substance_class` | Classe mineral publicada na fonte |
| `mineral` | Substância mineral publicada na fonte |
| `beneficiated_production_quantity` | Quantidade de produção beneficiada, sem arredondamento adicional |
| `beneficiated_production_unit` | Unidade original da quantidade beneficiada (por exemplo, `t`, `kg`, `ct`) |
| `sale_quantity` | Quantidade vendida, campo distinto da produção beneficiada |
| `sale_unit` | Unidade original da quantidade vendida |
| `sale_value_brl` | Valor de venda nominal em reais, distinto da quantidade física |

Valores numéricos usam ponto decimal e não têm separador de milhar. Campos numéricos vazios na origem permanecem vazios. Não houve conversão nem agregação entre unidades.

## Fonte e transformação

- **Fonte:** Agência Nacional de Mineração (ANM), CSV de produção beneficiada do Anuário Mineral Brasileiro, coluna `Quantidade Produção` e unidade correspondente.
- **Arquivo de entrada usado localmente:** `Squad 1/Dados brutos/ANM - Anuário Mineral Brasileiro (AMB)/Producao_Beneficiada.csv`.
- **Regra:** decodificar a fonte em Windows-1252, selecionar `UF = GO`, preservar uma linha por ano/substância e manter separadas quantidade produzida, quantidade vendida e valor de venda. O CSV de entrada não acompanha este repositório no `main`; este arquivo contém o recorte derivado.
- **SHA-256 da fonte local usada:** `027CDE9A3BEC8D016F67BF5CDEBFCFEAF4EFAEFB1DC7A0F4254D67725E324616`.
- **SHA-256 deste CSV derivado:** `3304567846C81EDBBFB47C62EEC59CDE11DF2FAAE7E462F11D4203D0BA16DBA5`.
- **Cobertura verificada:** 324 linhas, 2010–2025; sem chaves repetidas de ano + mineral no recorte.

## Cuidados de interpretação

- `beneficiated_production_quantity` é produção física beneficiada do AMB. Não é a quantidade comercializada declarada à CFEM.
- Quantidade vendida e valor de venda são variáveis independentes da quantidade produzida; não substituí-las pela coluna de produção.
- Não somar cegamente os minerais para criar um total estadual: o relatório de qualidade da base v17 identifica valores repetidos entre substâncias/categorias, inclusive em produção beneficiada. As linhas são adequadas para série por mineral; total físico agregado requer validação de coprodutos.
- Manter `t`, `kg` e `ct` separados. Ouro e prata aparecem em kg; diamante, em ct. Qualquer conversão deve ser explícita e testada.
- Os valores são nominais e não foram corrigidos pela inflação.

## Amostra de 2025

| Mineral | Produção beneficiada | Unidade |
|---|---:|---|
| Calcário | 11717504.421399998 | t |
| Rochas (Britadas) e Cascalho | 14556324.468600001 | t |
| Ouro | 3400.00819 | kg |
| Prata | 43 | kg |
| Diamante | 41.409999999999997 | ct |

O arquivo mantém a precisão publicada na exportação-fonte. Casas decimais longas não devem ser interpretadas como precisão analítica equivalente; arredonde apenas para apresentação e preserve o valor de origem no dado auditável.
