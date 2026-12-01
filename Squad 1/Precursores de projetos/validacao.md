# Modelo de precursores do início da produção mineral em Goiás — validação

Gerado por `scripts/modelo.py`. Rótulo: primeiro ano com CFEM recolhida pelo processo. Cada linha do painel é um processo de Goiás ainda sem produção no fim do ano *t*, com o que se sabia até então; o modelo estima a chance de ele começar a produzir nos anos seguintes.

Validação **fora do tempo**: treino, calibração e teste em blocos de anos diferentes e nessa ordem.

## Começar a produzir em até 3 anos

Treino: *t* ≤ 2013. Calibração: *t* = 2014–2016. Teste: *t* = 2017–2022 (146,340 linhas, 1226 inícios, taxa 0.84%).

| Modelo | AUC | AP | Brier | Os 1% mais prováveis captam | Os 5% captam |
|---|---:|---:|---:|---:|---:|
| Regra: etapa mais avançada | 0.886 | 0.071 | — | 14% | 33% |
| Gradient boosting | 0.942 | 0.187 | 0.0087 | 29% | 65% |
| Gradient boosting recalibrado | 0.940 | 0.171 | 0.0075 | 28% | 64% |

Por grupo de substância (modelo recalibrado):

| Grupo | Inícios no teste | AUC | Os 5% captam |
|---|---:|---:|---:|
| metal_critico | 126 | 0.953 | 68% |
| calcario | 56 | 0.937 | 62% |
| agregado | 915 | 0.918 | 47% |
| agua | 98 | 0.818 | 16% |
| outro | 31 | 0.908 | 71% |

Calibração (faixas de probabilidade prevista):

| Prevista (média) | Observada | Linhas |
|---:|---:|---:|
| 0.02% | 0.02% | 89,657 |
| 0.22% | 0.26% | 27,457 |
| 0.80% | 1.00% | 15,384 |
| 2.56% | 2.93% | 6,680 |
| 9.90% | 8.10% | 6,058 |
| 34.61% | 26.72% | 1,104 |

Inícios por ano do teste (soma das probabilidades recalibradas × inícios observados):

| Ano *t* | Previstos | Observados | Observados ÷ previstos |
|---:|---:|---:|---:|
| 2017 | 248.3 | 230 | 0.93 |
| 2018 | 241.5 | 207 | 0.86 |
| 2019 | 231.1 | 187 | 0.81 |
| 2020 | 183.1 | 184 | 1.00 |
| 2021 | 209.0 | 204 | 0.98 |
| 2022 | 239.9 | 214 | 0.89 |

Importância (queda da AP no teste quando a variável é embaralhada):

| Variável | Queda da AP |
|---|---:|
| `n_eventos_2a` | +0.0787 |
| `area` | +0.0658 |
| `tem_lic_amb` | +0.0400 |
| `idade` | +0.0369 |
| `dist_mina_ativa_km` | +0.0326 |
| `titular_portfolio` | +0.0198 |
| `tem_licen_aut` | +0.0191 |
| `tem_guia_req` | +0.0131 |
| `tem_edital` | +0.0100 |
| `mun_minas_ativas` | +0.0082 |
| `tem_concessao` | +0.0078 |
| `tem_req_licen` | +0.0052 |
| `titular_produz` | +0.0051 |
| `tem_inicio_pesq` | +0.0049 |
| `anos_desde_inicio_pesq` | +0.0043 |
| `anos_desde_req_licen` | +0.0033 |
| `mercado_grupo_cresc3a` | +0.0032 |
| `titular_pf` | +0.0025 |
| `g_metal_critico` | +0.0022 |
| `tem_guia_aut` | +0.0022 |

## Começar a produzir em até 5 anos

Treino: *t* ≤ 2011. Calibração: *t* = 2012–2014. Teste: *t* = 2015–2020 (138,779 linhas, 1787 inícios, taxa 1.29%).

| Modelo | AUC | AP | Brier | Os 1% mais prováveis captam | Os 5% captam |
|---|---:|---:|---:|---:|---:|
| Regra: etapa mais avançada | 0.878 | 0.110 | — | 14% | 36% |
| Gradient boosting | 0.941 | 0.230 | 0.0126 | 25% | 60% |
| Gradient boosting recalibrado | 0.941 | 0.218 | 0.0118 | 25% | 60% |

Por grupo de substância (modelo recalibrado):

| Grupo | Inícios no teste | AUC | Os 5% captam |
|---|---:|---:|---:|
| metal_critico | 202 | 0.951 | 75% |
| calcario | 90 | 0.939 | 58% |
| agregado | 1263 | 0.918 | 43% |
| agua | 190 | 0.874 | 13% |
| outro | 42 | 0.863 | 55% |

Calibração (faixas de probabilidade prevista):

| Prevista (média) | Observada | Linhas |
|---:|---:|---:|
| 0.01% | 0.03% | 78,649 |
| 0.17% | 0.33% | 32,932 |
| 1.61% | 1.82% | 13,713 |
| 8.60% | 5.34% | 7,437 |
| 23.33% | 12.64% | 4,906 |
| 52.75% | 34.24% | 1,142 |

Inícios por ano do teste (soma das probabilidades recalibradas × inícios observados):

| Ano *t* | Previstos | Observados | Observados ÷ previstos |
|---:|---:|---:|---:|
| 2015 | 425.9 | 316 | 0.74 |
| 2016 | 438.3 | 314 | 0.72 |
| 2017 | 453.3 | 322 | 0.71 |
| 2018 | 457.2 | 283 | 0.62 |
| 2019 | 457.5 | 278 | 0.61 |
| 2020 | 436.6 | 274 | 0.63 |

## Pontuação de 2025

28,445 processos de Goiás ainda sem produção. Inícios esperados (soma das probabilidades): **220 até 2028** e **436 até 2030**.

| Grupo | Processos | Até 2028 | Até 2030 |
|---|---:|---:|---:|
| metal_critico | 16,474 | 26.5 | 57.8 |
| calcario | 1,640 | 7.7 | 16.5 |
| agregado | 7,762 | 177.2 | 346.0 |
| agua | 756 | 5.0 | 7.7 |
| outro | 1,813 | 3.9 | 7.9 |

Classe do modelo: provável = P(5 anos) ≥ 25%; possível = 5% a 25%; baixa = abaixo de 5%.
