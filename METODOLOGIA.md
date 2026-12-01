# Metodologia de medição

Este documento fixa **o que o Minera Goiás mede, a partir de qual fonte, em qual unidade e em qual período** — e, com o mesmo cuidado, o que ele ainda não mede. Vale para o painel CCEE, o atlas mineral, o perfil de município, a carga das tabelas de negócio e o radar de notícias.

Atualizado em 06/11/2026. Ao mudar uma regra de cálculo, atualize este arquivo na mesma alteração.

No painel, a aba **Metodologia** (`public/metodologia.js`) resume este documento e os README de `data/` em uma sub-aba por produto — o que mede, fontes e período, cálculo, limites e como refazer. Ao mudar uma regra, atualize as duas.

---

## 1. Cinco princípios que valem para tudo

**Contagem não é consumo, nem produção.** Um registro é uma linha de uma fonte. Quando o painel mostra "8.072 registros", isso é o número de linhas da CCEE no recorte — não é número de empresas, nem de minas, nem de MWh.

**Unidade nunca é convertida por inferência.** A CFEM declara quantidade em sete unidades diferentes (t, m³, kg, l, g, m², ct). Nada é somado entre unidades e nada é convertido sem regra revisada. Ouro aparece em kg; energia em MWh ou GWh; coeficientes em kWh/t.

**Fontes sobrepostas não se somam.** As planilhas corrigidas e as originais descrevem o mesmo fenômeno. O acervo guarda as duas como fontes separadas; somar suas linhas produziria dupla contagem.

**Importar não é validar.** Toda linha carregada nasce com `status_validacao = nao_validado`. A validação técnica é ato humano, registrado em `responsavel_validacao`.

**Quando a fonte não diz, o sistema não inventa.** Sem CNPJ na origem, o titular fica sem documento. Sem detalhamento anual, o município fica sem série. Sem substância cadastrada, o campo guarda o texto cru `DADO NÃO CADASTRADO`.

---

## 2. Unidade de observação, por fonte

| Fonte | Uma linha é… | Volume | Período |
|---|---|---|---|
| CCEE — parcelas de carga | Uma parcela de carga de um agente, em um mês, município e ramo | 8.820 (2024) · 13.680 (2025) · 8.245 (2026) | abr/2024–jul/2026 |
| CFEM — arrecadação | Uma linha publicada por processo, substância, município e mês, sem identificador único de recolhimento | 38.854 | 2022–2026 |
| Cadastro mineiro (shapefile) | Um polígono de um processo minerário | 17.428 polígonos em 16.656 processos | Data de extração não informada |
| Rodadas de disponibilidade | Uma área oferecida em uma rodada | 31.841 no Brasil · **3.632 em Goiás** | Rodadas 1 a 8 |
| Dicionário de substâncias | Uma substância da ANM | 862 | Sem data declarada |
| Produção por empresa (`data/producao`) | Um número de produção publicado por uma fonte, para uma empresa, mineral, período e medida | 78 registros de 10 empresas | 2022–2027 (realizado, guidance, capacidade e meta) |
| Empresas: produção × energia (`data/empresas`) | Uma empresa, um mineral e um ano, com produção anualizada, carga da CCEE anualizada e o coeficiente entre as duas | 38 linhas de 10 empresas | 2022–2026 |
| Projetos minerais (`data/projetos`) | Um projeto nomeado, com empresa, mineral, município, fase, maturidade, capacidade, CAPEX, cronograma e evidência | 37 projetos · 57 evidências | Retrato da pesquisa de 2026-11-06 |
| Atlas (base consolidada do Squad 1, v19) | Retrato gerado da planilha por `scripts/build_atlas_base.py`; energia e barragens seguem do artefato recebido | 246 municípios · 16.656 processos · 3.377 projetos · 1.796 ocorrências · 23 barragens | Ver §3.2 e `data/atlas/README.md` |

O acervo importado hoje soma **189.785 linhas em 14 arquivos**, cada uma rastreável até arquivo, aba, linha de origem e commit.

Os volumes da CFEM e do cadastro mineiro são os dos arquivos baixados em 10/09/2026. No dia 1º de cada mês, o robô das bases (`robo/`) baixa de
novo P3M, SIGMINE, Cadastro Mineiro, CFEM e Anuário Mineral. Os números do dia ficam na planilha consolidada (aba 07) e em
`Squad 1/Dados brutos/LEIA-ME.md`.

---

## 3. Como cada indicador é calculado

### 3.1 Painel CCEE (visão geral)

Mede **cobertura do acervo**, não energia.

- **Registros no recorte** — contagem de linhas da CCEE do ano selecionado, filtradas por ramo de atividade quando escolhido.
- **Municípios representados** — contagem de valores distintos de `CIDADE` no recorte.
- **Meses com registros** — contagem de valores distintos de `MES_REFERENCIA`.
- **Cobertura ao longo do ano** e **municípios com mais registros** — as mesmas contagens, agrupadas.

**O que existe e deliberadamente não é usado:** o arquivo traz `CONSUMO_ACL`, `CONSUMO_CATIVO_PARC_LIVRE` e `CONSUMO_TOTAL` em MWh. Somados, dariam 6,84 milhões de MWh em 2024, 11,63 em 2025 e 11,33 em 2026. **O painel não publica esses totais** porque a base mistura 16 ramos de atividade — alimentícios, comércio, serviços — e um recorte "mineral" confiável exige critério de classificação revisado, não o campo autodeclarado `RAMO_ATIVIDADE`. Publicar MWh hoje sugeriria uma medição de consumo mineral que a base ainda não sustenta.

### 3.2 Atlas mineral

Cada camada tem unidade própria e período próprio; elas **não** se comparam entre si.

| Camada | Unidade | Período |
|---|---|---|
| CFEM por município | R$ | Intervalo escolhido entre 2022 e 2026, somando os anos cobertos (2026 parcial: jan.–início de ago.) |
| Quantidade comercializada | t (ou kg, para ouro) | 2025 |
| Energia da cadeia mineral | GWh | 2025 (artefato recebido) |
| Intensidade energética | kWh/t (MWh/kg para ouro) | 2025 (artefato recebido) |
| Polígonos de processos | ha declarados (calculados quando a declaração falta) | Arquivo do SIGMINE de 10/09/2026 |
| Projetos que ainda não produzem (aba 04) | Contagem, por classificação (provável, possível, sinal) | Situação no SIGMINE de 10/09/2026 |
| Ocorrências minerais (aba 06, RECMIN) | Contagem, por importância | RECMIN baixado em 12/09/2026 |
| Barragens | Classificação categórica | Extração sem data (artefato recebido) |

**Escala de cores:** faixas de quantis dos valores positivos. Cinza significa **sem registro ou zero** — e são coisas distintas que a fonte não separa.

**A CFEM anual cobre os 246 municípios.** O período é um intervalo com início e fim escolhidos; o valor de cada município é a soma dos anos dentro dele. Cinza significa que não houve arrecadação no intervalo. O intervalo completo reproduz o acumulado: para os 246 municípios, a soma dos cinco anos é idêntica ao total acumulado, sem uma divergência sequer.

**Gráficos das séries.** Além das séries anuais (CFEM, CFEM de janeiro a julho, energia mensal, produção beneficiada e investimento em pesquisa), o atlas traz sete gráficos calculados da base: CFEM de 2025 por substância; CFEM por substância e ano; concentração da CFEM de 2025 nos maiores municípios e titulares; produção bruta por mineral no ano mais recente do Anuário (as barras não se somam: co-produtos repetem a mesma tonelagem); parcela da produção bruta atribuída a operações (aba 12); projetos por mineral e classificação; ocorrências por substância e importância (uma ocorrência com mais de uma substância conta em cada uma). `tests/test_atlas.py` confere que os gráficos de CFEM somam o total de cada ano e que as contagens batem com as abas 04 e 06.

**Reconciliação feita:** a soma dos acumulados municipais bate com o total dos cinco anos em R$ 867.578.398,91.

### 3.3 Perfil do município

- **Processos minerários** — processos do SIGMINE que tocam o município (base consolidada).
- **CFEM acumulada** — CFEM da base consolidada, 2022 a 2026 (2026 parcial).
- **Participação no estado** — CFEM acumulada do município ÷ soma dos 246 municípios, em %.
- **Energia · 2025** — MWh do artefato convertidos para GWh (divisão por 1.000, única operação aritmética aplicada).
- **Substâncias declaradas · 2025** — quantidade comercializada (t), CFEM e titulares distintos por substância, da base consolidada, sem as quantidades excluídas na aba 09b.
- **Projetos (ANM)** e **Ocorrências (RECMIN)** — contagem dos pontos das abas 04 e 06 com o município.
- **Evolução ao longo do tempo** — CFEM por ano para qualquer um dos 246 municípios; 2026 aparece como parcial.

### 3.4 Carga das tabelas de negócio (`load_anm.py`)

- **Substância** resolvida contra o dicionário da ANM por nome normalizado (maiúsculas, sem acento). Todos os nomes reais resolvem; 381 processos trazem `DADO NÃO CADASTRADO` na origem e ficam sem `mineral_id`.
- **Titular** chaveado pelo nome normalizado, porque nenhuma fonte atual fornece documento utilizável.
- **Área do processo** preenchida **somente** quando há um único polígono. Com mais de um, a área fica por polígono e nenhum total é declarado: polígonos podem se sobrepor e a soma criaria superfície inexistente.
- **Polígono** tem chave própria. O identificador do shapefile se repete entre processos e até dentro de um mesmo processo, então é atributo de origem.

### 3.5 Produção por empresa (`data/producao`)

Mede **o que a empresa publicou**, não o que a mina produziu — e a diferença entre as duas coisas é o assunto desta seção.

Cada linha é um número de uma fonte, com quatro qualificadores obrigatórios, porque sem eles o número não é comparável com nenhum outro:

- **`medida`** — `minerio_rom`, `contido`, `metal_em_concentrado`, `produto_acabado`, `embarque`, `venda`, `capacidade` ou `meta`. Níquel contido em ferroníquel e níquel contido no minério lavrado são grandezas diferentes da mesma mina.
- **`escopo`** — `operacao_goias`, `consolidado_brasil` ou `consolidado_global`. Os 4,2 Mt de rocha fosfática da Mosaic e o 1,21 Mt de fertilizantes da CMOC são do Brasil, não de Goiás, e por isso não entram em nenhum total do estado.
- **`tipo_valor`** — `realizado`, `guidance`, `capacidade` ou `meta`. Guidance carrega faixa (`valor`–`valor_max`) e nunca aparece como realização.
- **`periodo`** — ano, semestre ou trimestre, lido da própria publicação.

**Produção, embarque e venda são três números.** No 1S25 a CMOC produziu 5.231 t de nióbio e vendeu 5.462 t: a diferença saiu de estoque. Somar ou substituir um pelo outro inventa produção que não houve.

**Nada é convertido e nada é somado.** Onça troy, tonelada e quilo convivem sem fator; `kt`, `Mt` e `koz` são lidos como prefixo da mesma grandeza, que é definição e não conversão. Trimestres publicados não somam para formar o ano: a empresa revisa número no fechamento.

**Toda linha nasce `nao_validado`.** Nenhuma foi conferida no documento original: a coleta da v1 saiu de busca na web, num ambiente cujo proxy de egresso bloqueia os sites de RI, e `fonte_url` é o endereço que a busca atribuiu ao número. Conferir cada um é a primeira tarefa do agente semanal.

**Só entra o que a empresa declarou.** Release de resultados, relatório anual, ou o que imprensa e agregadores de mercado reproduzem dessas publicações. Estatística de agência não entra, e `agencia_oficial` não existe no vocabulário de `fonte_tipo`: a curadoria que o declarar é recusada na geração. O motivo é de medida, não de confiança — em 2025, para Goiás, o Anuário Mineral registra 35.487,71 t de Ni contido no minério lavrado enquanto a Anglo American publica 39.700 t de níquel contido no ferroníquel; 51.937,85 t de Cu contido contra 43.974 t de metal pago no concentrado de Chapada; 62.626,53 t de Nb₂O₅ contido contra 10.348 t de produto de nióbio da CMOC. Entre uma coluna e outra estão a recuperação metalúrgica e a estequiometria do óxido. Publicar as duas lado a lado sugeriria que uma corrige a outra, e nenhuma corrige: a visão do estado por substância continua sendo a do Anuário, no atlas e no panorama.

**O agente semanal (`producao/agente.py`) não escreve na base.** Ele lê fontes públicas, extrai candidatos com a frase de evidência, confronta com a curadoria (`confirma`, `diverge`, `unidade_divergente`, `novo`, `sem_periodo`) e propõe crescimento da própria metodologia — padrão, unidade ou termo de mineral que faltaram. Promoção automática existe e nasce desligada. Quem promove candidato a registro assina em `responsavel_validacao`.

### 3.6 Empresas: produção, energia e coeficiente (`data/empresas`)

Mede **a razão entre dois números publicados**, cada um com sua cobertura declarada. É a primeira intensidade energética deste projeto calculada por empresa, e não por município — o §4 registrava essa lacuna.

**A ligação é o CNPJ raiz, não o nome.** A tabela `ccee` do panorama traz o CNPJ raiz do agente e a base de produção o do titular; nove das dez empresas casam. A CBA fica de fora porque sua unidade de bauxita em Barro Alto não aparece com carga própria sob o CNPJ raiz da companhia.

**Anualização é pro rata e sai declarada.** A CCEE do repositório cobre nove meses de 2024 (abril a dezembro; a CCEE não publica antes), os doze de 2025 e sete de 2026; a produção nem sempre vem publicada como ano. Cada linha traz o observado e o anualizado lado a lado — `observado ÷ meses observados × 12` — com a qualidade da estimativa: `observado_completo` (doze meses), `estimado_alto` (nove a onze), `estimado_medio` (seis a oito) e `estimado_baixo` (menos de seis). O coeficiente herda a qualidade **do lado mais fraco**.

**Períodos parciais não se sobrepõem.** Um S1 já contém Q1 e Q2, e somar os três daria um ano e meio dentro de um ano. Linha de planta isolada (Barro Alto e Codemin separados) também não entra no total da empresa.

**O coeficiente é `energia (kWh) ÷ produção`, na unidade que a empresa publica** — kWh/t ou kWh/oz. Nada é convertido, e os dois grupos aparecem separados no painel porque não se comparam. Só entra produção realizada, do recorte de Goiás, no nível da empresa: embarque, venda, capacidade, meta e consolidado do Brasil ficam fora do numerador.

**A carga de uma empresa com vários minerais é separada pelo que a CCEE já declara — ramo de atividade e município —, nunca por proporção arbitrada.** A CMOC declara a carga em três ramos: extração de minerais metálicos e metalurgia são o nióbio (mina e planta de ferronióbio); minerais não-metálicos é o fosfato. Como nióbio é substância metálica e fosfato não é, o ramo separa os dois negócios sem rateio inventado — em 2025 o nióbio ficou com 42% da carga, e o coeficiente caiu de 28.316 para 11.792 kWh/t. As regras têm de **particionar** a carga: cada parcela cai em exatamente um mineral, sem sobra nem sobreposição, e um teste guarda isso.

**Quando nem município nem ramo separam, nada é rateado.** É o caso de Chapada: cobre e ouro saem do mesmo minério, da mesma usina, no mesmo município e sob o mesmo ramo. Alocar entre co-produtos exigiria convenção de inventário — por receita, por valor do metal contido —, que é escolha e não medição. O coeficiente de cada metal sai com `energia_exclusiva=false` e carrega a energia inteira da operação.

**O que a empresa publica sobre a própria energia entra como nota, com o efeito declarado.** A CMOC gera internamente 35% da eletricidade do fosfato em Catalão e Ouvidor, parcela que não passa pela CCEE e faz a carga *subestimar* o consumo real daquele negócio. Barro Alto opera dois fornos elétricos de 83 MW: os 166 MW de placa dão ~1,45 TWh/ano em regime contínuo, a mesma ordem da carga anualizada da unidade — uma conferência independente. A Lundin publica energia só consolidada, sem abrir por operação, e isso está registrado como não localizado.

As ordens de grandeza conferem com o processo de cada operação: ~45.000 kWh/t de níquel contido (ferroníquel em forno elétrico), ~8.350 kWh/t de cobre em concentrado, ~320 kWh/t de crisotila. O nióbio da CMOC, depois de separado por ramo, fica em ~11.900 kWh/t, compatível com ferronióbio; antes do rateio, carregando a energia do fosfato junto, dava ~27.800.

### 3.7 Projetos minerais de Goiás (`data/projetos`)

Mede **o grau de comprovação econômica de um projeto**, não a etapa administrativa em que ele está. Por isso `Fase` e `Maturidade` são colunas separadas: uma pesquisa mineral com sondagem financiada e cronograma de implantação é `PROVÁVEL`; a mesma fase sem nada disso é `POSSÍVEL`.

**Sete maturidades, nesta hierarquia:** `OPERAÇÃO > EXPANSÃO > CONSTRUÇÃO > DEFINIDO > PROVÁVEL > POSSÍVEL > SINAL`. `OPERAÇÃO` exige produção comercial — Pilar de Goiás reiniciou a lavra subterrânea em outubro de 2026 mas ainda não fez o primeiro vazamento de ouro, e por isso está em `CONSTRUÇÃO`. `DEFINIDO` exige viabilidade concluída, decisão de investimento, financiamento ou licença de instalação — o Carina tem PFS e reservas em NI 43-101, mas nenhum comunicado de decisão final foi localizado, e por isso é `PROVÁVEL`.

**NA é declaração, não lacuna.** Significa que a informação não foi encontrada em fonte pública; não é zero nem ausência do atributo. O gerador recusa campo vazio, CAPEX sem moeda ou ano, e capacidade sem unidade.

**Linguagem especulativa não vira fato.** "A expansão poderia dobrar a produção" permanece como texto em observações, não como capacidade anunciada. "Um fundo chinês tem interesse em aportar R$ 1 bilhão" entrou como `SINAL` em linha própria, não como CAPEX do projeto.

**Divergência entre fontes é registrada, não resolvida em silêncio.** O CAPEX do Carina aparece em quatro valores conforme a fonte e a data; ficou o atribuído à própria empresa, com os outros três nas observações. O prazo do fim do amianto em Minaçu tem duas leituras da mesma decisão do STF, e as duas estão na base.

**Deduplicação é por empreendimento.** Saúva está separado de Chapada por ter cava e decisão de investimento próprias; Barro Alto está separado de Codemin por serem plantas em municípios diferentes, ainda que a produção seja publicada em conjunto.

**Esta base não é o pipeline cadastral.** O universo de processos com título minerário está no atlas — 3.377 processos da aba 04 do Squad 1. Aqui está o que virou projeto com nome, empresa e cronograma. As duas não se somam.

**Limitação da coleta:** nenhum documento foi aberto e lido na origem, porque o proxy de egresso do ambiente de coleta bloqueia o acesso direto a páginas. Não houve leitura de EIA/RIMA, de relatório NI 43-101, de formulário da CVM nem de processo de licenciamento. A cobertura, portanto, não é exaustiva, e `projetos/README.md` lista o que ficou de fora.

### 3.8 Catálogo das bases de dados (`data/catalogo`)

Responde a três perguntas por base — **nome, origem e última atualização** — e serve a aba `Base de dados` do painel, com 17 bases catalogadas.

**Nenhuma data é digitada.** A de um pacote gerado vem do `built_on` que o próprio pacote grava; a de um arquivo bruto vem da data do último commit que o tocou. Volume e período são contados abrindo o arquivo. Assim o catálogo não envelhece sozinho enquanto as bases mudam: se uma base sumir, a linha some com ela, e o teste acusa quando o catálogo deixa de bater com o pacote que descreve.

Cada base declara também **o que não mede** — a CCEE não mede consumo da mineração, a CFEM não mede produção, o Anuário não mede produção por empresa, a base de produção não é auditada. É a mesma disciplina das seções acima, reunida num lugar só.

### 3.9 Comércio exterior dos minerais (`data/comex`)

Mede **despacho aduaneiro**: valor FOB em dólares e peso líquido em quilos, por NCM e por mês, com Goiás como UF da operação. Fonte: Comex Stat (MDIC/SECEX), pela API pública.

**Despacho não é produção, e a base nunca diz que é.** Uma mina pode lavrar num ano e embarcar no outro. O peso é do **produto embarcado**, não do metal contido — ferro-níquel não é níquel, concentrado de cobre não é cobre. O `US$/kg` é **preço implícito** (valor declarado ÷ peso declarado), que se move com teor, forma e contrato, e não é cotação. O Comex Stat **não publica quem exportou**: a ligação com uma operação vem do município e das outras bases do projeto, nunca da aduana.

**Ano aberto nunca se compara com ano cheio.** Cada linha anual carrega `ano_completo`, que só é verdadeiro quando a fonte já publicou dezembro daquele ano. A tela marca o ano aberto em toda comparação, porque confrontá-lo com um ano fechado superestima a queda.

**Classificação federal de mineral crítico: `NA`.** O texto oficial (Resolução SGM/MME nº 2, de 18/06/2021, e a Política Nacional de Minerais Críticos e Estratégicos) não pôde ser lido do ambiente em que a base foi montada — o DOU e o Planalto recusam cliente automatizado. Resumos de busca davam listas que não batiam entre si. A base **não atribui classificação legal que não leu**. O recorte crítico é o do próprio projeto: o mineral entra como crítico quando o marco estadual, como a aba Mercado o registra, nomeia uma operação daquele mineral em Goiás — e o gerador **recusa a base** se esse vínculo sumir da fonte citada.

**Duas armadilhas da fonte, documentadas porque custaram número errado antes de serem vistas:**

- **Período que cruza anos devolve só o acumulado, calado.** Pedir de `2019-01` a `2026-10` faz a API responder, para *todo* ano, apenas janeiro–outubro. A NCM 26030010 em 2024 volta com US$ 378,6 mi nesse formato e US$ 500,3 mi quando 2024 é pedido sozinho; a diferença é novembro e dezembro. A coleta faz um pedido por ano, e um teste fecha destinos contra o total do ano para impedir a volta da armadilha.
- **O detalhe `economicBlock` dobra a soma**, porque um país pertence a mais de um bloco e a mesma venda volta uma vez por bloco (US$ 1.000,6 mi contra US$ 500,3 mi, no mesmo recorte). Não se usa.

**Granularidade do município é o capítulo da NCM, não o mineral.** A API recusa `ncm` como detalhe em `/cities`. O capítulo 72 reúne ferro-níquel e ferro-nióbio; eles só se separam porque saem de municípios diferentes, e essa separação é leitura do município, não medida da fonte.

**O que fica deliberadamente de fora:** capítulo 31 (adubos — produto industrial, e Goiás importa potássio em volume maior que todo o seu comércio mineral), NCM 26169000 (não nomeia o mineral), platina/paládio/ródio (Goiás não os lavra), compostos de ouro farmacêuticos e sucata.

**Divergência esperada com a CFEM.** A CFEM mede quantidade comercializada **declarada para arrecadação**; o Comex mede **despacho**. São declarações a órgãos diferentes, com finalidade diferente. Divergir é o comportamento correto das duas, e somá-las seria erro.

### 3.10 Radar de notícias (protótipo)

Mede **o que a imprensa está dizendo**, não preço.

- Uma frase que cite uma substância **e** traga palavra de direção vira um sinal, guardando a frase como evidência.
- `score = (altas − baixas) ÷ total de sinais`, por substância e semana ISO.
- Veredito só com **3 ou mais matérias distintas**; abaixo disso fica `evidencia_insuficiente`, por mais extremo que seja o score.
- Preço citado no texto é extraído com moeda, unidade e escala — e permanece um **preço citado**, não cotação de mercado.

---

## 4. O que ainda não é medido

Declarar isto é parte da metodologia.

- **Consumo de energia da mineração em MWh.** Depende de um critério revisado para separar carga mineral das demais na base CCEE (§3.1).
- **Intensidade energética medida na planta.** Os coeficientes do atlas são razões municipais — energia do município ÷ produção do município. Desde 18/09/2026, `data/empresas` calcula a razão **por empresa** (§3.6), o que é um passo mais perto da operação, mas ainda não é medição de planta: a carga é do agente da CCEE e pode incluir consumo administrativo, não inclui autoprodução, e quando a mesma carga move mais de um mineral ela não é rateada.
- **Projeções.** `tb_projecoes` está vazia. O motor da Squad 2 roda sobre dados sintéticos identificados como `estimated_demo` e não alimenta o portal.
- **Série de energia no perfil municipal.** A base CCEE do banco é mensal e cobre todos os municípios; ligá-la ao perfil municipal é o caminho natural, e ainda não foi feito.
- **Produção mineral física por empresa, medida e auditada.** A CFEM dá quantidade comercializada declarada para fins de arrecadação, que não equivale a produção. Desde 18/09/2026 há a base `data/producao`, que publica o que as próprias empresas declaram (§3.5) — mas ela é **o que foi publicado**, não o que foi medido: nenhuma linha foi conferida no documento de origem, a cobertura é de dez empresas em 78 registros e a série de cada operação tem densidade e buracos declarados. Não serve para fechar balanço de massa nem para calibrar intensidade energética por planta sem validação humana registro a registro.

---

## 5. Precisão e incerteza declaradas

- **Geometrias do atlas:** municípios da malha IBGE 2025 simplificados como cobertura (tolerância de 0,003°); processos do SIGMINE simplificados (~45 m) e quantizados em UInt16. Projetos são o ponto representativo dos seus processos (73 caem fora de Goiás porque os processos cruzam a divisa); ocorrências usam a coordenada do RECMIN, 83% posicionada em carta 1:250.000. Servem para localizar e comparar; **não são limites cadastrais**.
- **Identificadores em notação científica:** no arquivo da CFEM baixado em 10/09/2026, 34.212 dos 38.854 registros traziam CPF/CNPJ como número em notação científica. Na publicação de outubro de 2026, a ANM passou a trazer o CNPJ completo. A planilha consolidada informa, a cada atualização, quantas linhas do arquivo em uso ainda vêm em notação científica (aba 07 e aba 02b). Dígitos perdidos na origem não são recuperados por aproximação — são sinalizados como alerta.
- **CPF de pessoa física** vem mascarado da ANM (`***370285**`). CNPJ de pessoa jurídica vem íntegro, e é dado público.
- **Fórmulas de planilha** não são recalculadas: 2.358 células da base consolidada estão sem valor em cache e aparecem como alerta, não como zero.
- **Barragens** trazem classificação de risco, dano potencial e nível de emergência como categorias de uma extração sem data. **Não servem para avaliar condição atual.**

---

## 6. Período e qualidade da CFEM

**Período confirmado.** O dicionário oficial da ANM define `Ano` e `Mês` da tabela de arrecadação como o ano e o mês em que a CFEM foi recolhida; `QuantidadeComercializada` é informada na unidade da substância e `ValorRecolhido` em reais. Fonte: [Dicionário de Dados CFEM da ANM](https://app.anm.gov.br/dadosabertos/arrecadacao/Dicion%C3%A1rio%20de%20Dados%20-%20CFEM.pdf). Logo, os 9.569 registros de 2026 no snapshot cobrem meses de recolhimento 1–8, não competências de produção. A menção antiga a dúvida sobre competência foi resolvida; `DataCriacao` não deve ser usada para substituir o período do recolhimento.

**Repetições exatas pendentes de validação.** Na cópia local do arquivo `CFEM_Arrecadacao_2022_2026_GO.csv` (SHA-256 `BC86B23E7347ADCF03609E889B237984BA952C7799CCAE3850E11D7A8E3DB339`), a auditoria encontrou 38.854 linhas, 31.904 linhas distintas e 6.950 linhas excedentes em 479 grupos que são idênticos em todos os campos (17,89%). Em 2026 há 5.599 excedentes, todos nos meses de recolhimento 1–3. Exemplo: processo 860243, ARGILA, 140,4 t e R$ 11,84, com a mesma `DataCriacao` 05/02/2026 09:59, aparece 80 vezes. O arquivo não traz ID de recolhimento para distinguir duplicação de transações legítimas idênticas. **Os totais publicados atualmente incluem todas as linhas; não deduplicar nem corrigir até confirmar a regra da ANM.** O total de R$ 867.578.398,91 reconcilia com o arquivo bruto, mas essa conciliação não prova unicidade das linhas.

Para reproduzir a verificação, na cópia de trabalho que contém os CSVs-fonte locais, executar `node scripts/audit_production_cfem.mjs`. O script é somente de leitura; os arquivos de origem não estão versionados no `main`.

---

## 7. Reprodutibilidade

Toda medição do portal pode ser refeita a partir do repositório:

```sh
# Acervo: reconstrói as tabelas de origem a partir dos arquivos
python3 ingestion/import_repository.py --root . --sqlite /tmp/acervo.sqlite --report /tmp/acervo.json

# Tabelas de negócio: carga direta das fontes da ANM, sem tocar no MySQL
python3 "Squad 3/database/load_anm.py" --root . --sqlite /tmp/negocio.sqlite

# Atlas: gera o pacote a partir da base consolidada do Squad 1 (planilha, GeoPackage e dados/ locais do Squad 1)
python3 scripts/build_atlas_base.py --base "<pasta do projeto do Squad 1>"

# Radar: executa sem rede, sobre as fixtures
python3 news/radar.py --db /tmp/radar.sqlite --offline-dir tests/fixtures/news
```

Cada arquivo importado guarda hash do conteúdo, commit de origem e versão das regras de leitura. Uma alteração cria versão nova e preserva a anterior; um arquivo removido é desativado sem apagar o histórico.

---

## 8. Como mudar esta metodologia

Uma regra de cálculo só muda junto com três coisas: o código que a implementa, o teste que a fixa e este documento. Os testes que hoje travam decisões metodológicas:

| Decisão | Teste |
|---|---|
| Nenhum polígono se perde pela chave do processo | `tests/test_load_anm.py` |
| Área não é somada quando polígonos podem se sobrepor | `tests/test_load_anm.py` |
| Documento de titular não é inventado | `tests/test_load_anm.py` |
| Nome de pessoa não sai no endpoint público | `tests/test_load_anm.py` · `tests/test_web.py` |
| Semana sem matérias suficientes não recebe veredito | `tests/test_news.py` |
| Preço citado preserva moeda, unidade e escala | `tests/test_news.py` |
| Demos e mocks ficam fora da carga | `tests/test_ingestion.py` |
| Versão anterior sobrevive a uma importação que falha | `tests/test_ingestion.py` |
| Gráficos do atlas somam a CFEM de cada ano; projetos e ocorrências batem com as abas 04 e 06 | `tests/test_atlas.py` |
