# Continuidade do Minera Goiás

## Produto e ambiente

O site https://labfgv.com.br tem identidade própria em azul e branco, landing page pública, login individual e painel protegido. Não utiliza logotipos da FGV. O painel mostra **contagens de registros** das parcelas de carga CCEE em Goiás por mês, município e atividade. Não apresenta essas contagens como consumo, produção mineral ou empresas únicas. A base CCEE inclui atividades não minerais; o filtro permite recortar o ramo. Os dados ainda estão em validação técnica.

- GitHub: mineragoias-rgb/minera-goias, branch de produção `main`.
- VPS: 187.77.3.27, Ubuntu, Nginx, systemd, Python 3.10 e MySQL.
- API: `Squad 3/backend/main.py`, FastAPI, porta interna 18141.
- Interface: HTML/CSS/JS sem build em `public/`; `index.html`, `login.html`, `painel.html`.
- Banco de fontes: MySQL `db_minera_goias`, tabelas `ingest_*`; conta da API somente leitura.
- Contas e sessões: SQLite privado `/srv/minera-goias/shared/auth.sqlite`, persistente entre versões e acessível somente ao serviço. Não é o banco dos dados de pesquisa.

## Publicação automática

A VPS consulta `main` a cada **2 minutos**. Instala dependências, testa a API na porta 18143 e troca `current` somente após sucesso. O importador consulta a versão publicada a cada **5 minutos**. Acrescente o tempo de processamento a esses intervalos. GitHub Actions executa os testes, mas **o deploy atual não espera pelo Actions**; revise e rode os testes antes de enviar para `main`.

```sh
python -m pip install -r deploy/requirements-vps.txt httpx==0.28.1
python -m unittest discover -s tests -p test_web.py -v
python -m unittest discover -s tests -p test_ingestion.py -v
node --check public/painel.js
node --check public/login.js
```

`public/` é a única pasta exposta pelo Nginx. Arquivos de fonte, senhas, sessões, planilhas e configurações não devem ser copiados para ela. Mudanças nos scripts administrativos em `deploy/` e no importador instalado exigem reinstalação administrativa; não são aplicadas pelo deploy da API.

## Autenticação e perfis

`auth.py` mantém hashes scrypt com salt individual. Sessões de oito horas usam tokens aleatórios, armazenados como hash no servidor e cookie Secure, HttpOnly e SameSite=Strict no navegador. Requisições autenticadas que alteram estado exigem token CSRF. Há limite de tentativas por IP (10 em 15 minutos). Não há cadastro público. A troca de senha encerra todas as sessões. A desativação de uma conta também revoga sessões.

- Usuário: consultar painel, catálogo, exportar resumo agregado e mudar sua senha.
- Administrador: as mesmas funções, criar contas e ativar/desativar outras contas.
- Toda conta nova deve alterar a senha inicial antes de consultar dados.
- Contas iniciais: `admin` e `usuario`. Senhas aleatórias são entregues fora do GitHub.
- Recuperação de senha: administrador do servidor usa a ferramenta abaixo. Não há recuperação por e-mail implementada.

```sh
# Execute na VPS. A saída contém senha: entregue em canal privado, nunca em commit/log público.
sudo -u minera-goias /srv/minera-goias/current/.venv/bin/python \
  /srv/minera-goias/current/deploy/manage-users.py --reset usuario
```

`AUTH_DB_PATH` permite armazenamento alternativo. `COOKIE_SECURE=0` serve apenas para testes locais HTTP. Em produção, o padrão é cookie seguro. A API antiga `/api/projetos`, `/api/projecoes`, `/api/fontes` continua pública para compatibilidade; o painel e administração novos exigem sessão. Não publique dados pessoais nesses endpoints antigos.

## Dados e limites

`dashboard.py` consulta a versão atual do MySQL, sem expor CPF/CNPJ ou nomes empresariais no painel. O resumo público contém apenas contagens do acervo. O catálogo autenticado mostra nomes de arquivos, abas e alertas. Séries CCEE limitadas às fontes 2024–2026 presentes no repositório. Adicionar novos anos exige atualizar a validação da API e o seletor. A API lê as linhas de um ano para agregá-las em memória; com crescimento da base, migrar agregações para SQL/materialização e cache invalidado pelo commit.

Fontes corrigidas e originais podem se sobrepor. O acervo não é uma tabela analítica única. O mapeamento validado para `tb_projetos` e `tb_projecoes` ainda está pendente. Não rodar `seed.sql` de demonstração em produção.

## Operação e próximos passos

```sh
systemctl status minera-goias minera-goias-deploy.timer minera-goias-ingestion.timer
journalctl -u minera-goias-deploy.service -n 50 --no-pager
journalctl -u minera-goias-ingestion.service -n 50 --no-pager
readlink /srv/minera-goias/current
```

A instalação tem backup pontual pré-ingestão, não uma política recorrente completa. Configurar backups recorrentes do MySQL e do SQLite de autenticação usando backup consistente, armazenamento fora da VPS e teste de restauração. Outros próximos passos: validar unidades e chaves das bases, integrar os modelos científicos e mapas reais, tornar CI requisito do deploy, adicionar testes de navegador ao CI, auditoria administrativa e MFA se o uso exigir. A interface usa Google Fonts com fallback local; não depende de bibliotecas de gráficos externas.

Consulte `METODOLOGIA.md` para o que cada indicador mede e em que unidade, e `deploy/README.md` e `ingestion/README.md` para publicação e importação. Não altere outros projetos hospedados na VPS. Configurações e senhas permanecem fora do repositório.

## Integração da atualização ANM da equipe

Em 10/09/2026 foram integrados os commits `db532a0` e `48dabce` da equipe. O novo `schema.sql` foi preservado. A API detecta a coluna `processo_anm` para consultar o modelo novo ou o legado instalado na VPS. O deploy não aplica o novo SQL automaticamente. Antes de migrar, revisar diferenças, fazer backup e transformar os dados explicitamente. O endpoint público de projetos não retorna `documento_cnpj_cpf`; ele é usado somente nas junções internas do modelo novo.

## Atlas Leaflet e artefatos Eliel / Rodrigo

Integração de 10/09/2026: seção `Atlas mineral` em `public/atlas.js`, `atlas.css` e `painel.html`, com seis camadas, radar pesquisável, exportação CSV e séries históricas. Leaflet 1.9.4 local, renderização Canvas e criação de polígonos em lotes para não bloquear a interface. A landing mantém o layout e usa linguagem gerencial.

Endpoints autenticados em `Squad 3/backend/atlas.py`; pacote de dados e limitações em `data/atlas/README.md`. Desde 13/09/2026 o atlas é um retrato da base consolidada do Squad 1 (v19), gerado por `scripts/build_atlas_base.py` (municípios, CFEM, quantidade comercializada, séries, processos, projetos da aba 04, ocorrências do RECMIN da aba 06 e os gráficos de `charts`); energia e barragens seguem do retrato `eliel.html`. Novos retratos exigem executar o script, revisar o diff dos dados, rodar `tests/test_atlas.py` e enviar para main. Eles não são reconstruídos pelo importador MySQL. O protótipo Rodrigo forneceu referências de navegação/filtros, sem seus dados fictícios. Os dados do atlas têm origem e períodos explícitos e não são comparados automaticamente com o banco CCEE.

## Panorama (aba do painel)

Aba `Panorama` entre o Atlas e o Radar (`public/panorama.js`, `panorama-charts.js`, `panorama-cards1..3.js`, `panorama.css`), servida por `Squad 3/backend/panorama.py` em `/api/panorama`. Refaz os gráficos e tabelas do *Panorama da Mineração de Goiás* com a base consolidada do Squad 1 e os brutos do repositório; o navegador filtra por ano, mês, município, mineral, titular, fase, gasto em pesquisa e ramo da CCEE. O pacote `data/panorama/panorama.json` é gerado por `python scripts/build_panorama_base.py` (limitações e fontes em `data/panorama/README.md`) e conferido por `tests/test_panorama.py`. Energia por município e barragens vêm de `/api/atlas`.

## Base de produção por empresa e agente semanal

Integração de 18/09/2026. `data/producao/producao.json` e `producao.csv` publicam produção mineral **por empresa** — empresa, produção, mineral e unidade —, com o que cada número mede (`medida`), a que recorte se refere (`escopo`), se é realização, guidance, capacidade ou meta (`tipo_valor`), o período, a fonte com endereço e a confiança. 78 registros de dez empresas, as de maior CFEM do estado, de 2022 a 2027: Lundin/Maracá (Chapada), CMOC, Anglo American Níquel, SAMA/Eternit, Mosaic, Hochschild/Amarillo (Mara Rosa), Serra Grande (AngloGold até 12/2025, Aura depois), Serra Verde, CBA e Brasil Minérios.

A curadoria fica em `producao/base_curada.json`; o pacote sai de `python scripts/build_producao_base.py`, que recusa unidade, medida, escopo, fonte ou mineral fora do vocabulário. **Só entra valor declarado pela própria empresa**: estatística de agência não entra, porque o Anuário Mineral mede o contido no minério lavrado do estado e a empresa publica o produto que saiu da planta — a visão por substância continua sendo a do atlas e do panorama. Regras e limites em `data/producao/README.md` e `METODOLOGIA.md` §3.5; `tests/test_producao.py` confere as duas pontas.

**Nenhuma linha da v1 foi conferida no documento de origem.** A coleta saiu de busca na web num ambiente cujo proxy de egresso bloqueia os sites de RI, e todas nascem `nao_validado`. Conferir número a número é a primeira tarefa do agente na VPS, que tem rede aberta.

O agente é `producao/agente.py`, instalado no padrão do radar (`/usr/local/lib/minera-goias-producao/`, banco em `/var/lib/minera-goias-producao/`) e disparado por `minera-goias-producao.timer` **toda segunda-feira às 02:00**. Ele não escreve na base: gera candidatos com a frase de evidência, confronta com a curadoria (`confirma`, `diverge`, `unidade_divergente`, `novo`, `sem_periodo`) e propõe crescimento da própria metodologia — padrão, unidade ou termo de mineral que faltaram, com contagem e exemplos. `auto_promocao` nasce desligada. Mudar `fontes.json` no GitHub não altera a VPS sozinho: exige reinstalação administrativa, como no importador e no radar. O `fontes.json` traz **50 feeds**: setorial brasileira (Brasil Mineral, Revista Mineração, In The Mine, Minérios, NMB, IBRAM, MINDE), Globo (g1 economia, g1 Goiás, O Globo, Valor), econômica (InfoMoney, Money Times, Exame, Seu Dinheiro, Agência Brasil), regional de Goiás, internacional (Mining.com, Mining Weekly, Northern Miner, Mining Technology, International Mining, Kitco) e 23 buscas do Google Notícias — 17 por titular e 6 temáticas, estas últimas para achar produtor que ainda não está na base. Rode `python3 producao/agente.py --check` na primeira instalação: nenhum endereço foi testado contra a rede.

```sh
python -m unittest discover -s tests -p test_producao.py -v
python3 producao/agente.py --db /tmp/producao.sqlite --offline-dir tests/fixtures/producao
```

## Empresas (aba do painel)

Aba `Empresas` entre o Mercado e o Radar (`public/empresas.js`, com o bloco `--- Empresas ---` no fim de `public/style.css`), servida por `Squad 3/backend/empresas.py` em `/api/empresas`. Cruza a base de produção com as parcelas de carga da CCEE em Goiás **pelo CNPJ raiz**, acrescenta as colunas de energia gasta e de coeficiente energético por empresa, mineral e ano, e anualiza pro rata o que as fontes não trazem fechado no ano — sempre ao lado do observado, nunca por cima dele. O pacote `data/empresas/empresas.json` é gerado por `python scripts/build_empresas_base.py` (regras e limites em `data/empresas/README.md` e `METODOLOGIA.md` §3.6) e conferido por `tests/test_empresas.py`.

O endpoint fica **atrás de sessão**, como o atlas e o panorama: a aba nomeia empresas ao lado da carga de energia, e por isso o pacote não vai para `public/`, que o Nginx serve sem sessão. Um teste guarda isso.

Quando a empresa move mais de um mineral, a carga é separada pelo que a própria CCEE declara (`rateio_ccee` na curadoria): a CMOC sai por ramo de atividade — extração e metalurgia são o nióbio, não-metálicos é o fosfato —, o que derrubou o coeficiente de 28.316 para 11.792 kWh/t (2025). Chapada não separa: cobre e ouro são co-produtos da mesma usina, e alocar entre eles seria convenção de inventário, não medição. `notas_energia` guarda o que a empresa publica sobre o próprio consumo com o efeito declarado — a autogeração de 35% do fosfato da CMOC faz a CCEE subestimar aquele negócio.

O painel traz gráfico da carga inteira da empresa (barra clara é o anualizado, escura é o medido), coeficiente em blocos separados por unidade — kWh/t e kWh/oz não se comparam —, a tabela completa com a parcela de cada mineral e exportação em CSV, a série da empresa selecionada e um painel que mostra de onde vem cada número, com o rateio e as notas de energia. Filtros por ano, empresa, mineral e qualidade do dado.

```sh
python scripts/build_producao_base.py && python scripts/build_empresas_base.py
python -m unittest discover -s tests -p test_empresas.py -v
node --check public/empresas.js
```

## Derivados atualizados sozinhos

Quando uma base do Squad 1 muda na `main` (planilha consolidada, `Squad 1/dados`, `Squad 1/Dados brutos`, `Squad 1/P3M`, curadoria de produção) ou muda um gerador, o workflow `.github/workflows/atualizar-derivados.yml` roda `python scripts/atualizar_derivados.py`: refaz, na ordem de dependência, o inventário do P3M e o Mapa mineral (`data/mapa`, que lê do inventário a data, a pasta e a ficha de cada camada), o pacote da aba 12 para o Squad 2, o Panorama, a Produção, as Empresas, a intensidade energética do Squad 2, a carteira de projetos do Mercado e os parâmetros do Simulador; roda os testes dessas saídas e, se algo mudou, faz o commit `chore(derivados): …` na `main`, que a VPS publica. Etapa que falha não altera a própria saída nem deixa rodar as que dependem dela; o resumo da execução diz qual foi e por quê. Mudança só de data de geração ou de quebra de linha não vira commit. Localmente, o mesmo script refaz tudo; `--verificar` só aponta o que está desatualizado. Ficam manuais, porque dependem de arquivo fora do repositório: o atlas (`build_atlas_base.py`) e o download da CCEE (`build_ccee_go.py`). `tests/test_derivados.py` impede que o workflow e o script deixem de descrever a mesma cadeia.

## Robô de atualização das bases (P3M, ANM, IBGE e SGB)

Primeira versão, de 23/10/2026, em `robo/` (detalhes em `robo/LEIA-ME.md`). O workflow `.github/workflows/robo-bases.yml` roda uma
vez por mês, no dia 1º às 06:17 de Brasília, ou à mão em Actions. Ele baixa:

- as camadas do P3M que o mapa usa, pela URL de cada uma no inventário;
- da ANM: SIGMINE, Cadastro Mineiro, CFEM, Anuário Mineral, investimento em pesquisa (DIPEM) e rodadas de disponibilidade
  (SOPLE);
- do IBGE: população e PIB pelo SIDRA. As malhas só são conferidas: o robô avisa quando sai o ano seguinte;
- do SGB: RECMIN, pelo WFS.

Fase 2 (24/10/2026): `robo/explorar.py` (workflow `robo-explorar.yml`, manual, só lê) achou as URLs que faltavam.

- Achou DIPEM, SOPLE, `SIGBM/Barragens.csv`, os recursos da ANEEL e do ONS, e a consulta do SIDRA que reproduz os arquivos byte
  a byte.
- A CCEE bloqueia os servidores do GitHub (HTTP 403, também como navegador). Fica à mão, ou para a VPS.
- O SIGBM está disponível, mas ligar o arquivo ao atlas é mudança no site.
- `robo/brutos.py` guarda o registro comum de `datas_de_acesso.json` e do LEIA-ME de `Dados brutos`; `robo/diretos.py`
  cuida de SIDRA, RECMIN e malhas.
- O pipeline roda quando muda qualquer base da planilha.
- Os textos do catálogo 07 sobre SIDRA, RECMIN e DIPEM saem dos arquivos.

Para cada arquivo:

1. **Checagem de forma** contra o arquivo que o site usa: colunas, codificação, separador e tipos nos CSV; geometria, sistema de
   coordenadas, caixa e campos nos shapefiles, com os campos que `scripts/mapa_camadas.json` lê obrigatórios; queda grande de
   registros; página de erro no lugar do arquivo. O que não passa é barrado e o arquivo atual fica.
2. **Mesmo tratamento de antes**, conferido contra o repositório:
   - P3M: recorte por Goiás; das 155 camadas de um zip só, 154 saem idênticas byte a byte e 1 com a mesma geometria;
   - ANM: CFEM com UF = GO; Cadastro Mineiro pela regra do pipeline, com as mesmas contagens de `recorte_goias.json`.
3. **Grava só o que mudou**, com a data em `datas_de_acesso.json` ou no inventário do P3M, e o sha256 e o tamanho no LEIA-ME de
   `Dados brutos`.

Quando a ANM muda, o workflow também:

- roda o pipeline do Squad 1, que refaz a v19 no lugar. A aba 14b não pode ganhar ALERTA novo; a exceção esperada no GitHub está
  em `robo/fontes.json`;
- refaz o atlas e o Radar de Projetos;
- roda `scripts/atualizar_derivados.py` e os testes, e publica na `main`.

Fonte barrada ou que não baixou deixa o job vermelho, e o resumo da execução diz qual foi e por quê. Só ela fica de fora:
numa camada do mapa feita de vários zips, a chave repetida ou vazia barra só os zips daquela camada. O que foi barrado sobe
como artefato da execução (`robo-bases`). Uma queda de linhas conferida na fonte passa com `aceitar_queda` no Run workflow.

Sem rede, `python robo/robo_bases.py --checar` diz se os arquivos do repositório estão no padrão do site, e `tests/test_robo.py`
roda o robô contra um portal falso.

Testes sem publicar de 23/10/2026: o GitHub baixou da ANM e do SGB. A cadeia inteira passou:

- pipeline;
- aba 14b sem alerta novo;
- atlas;
- derivados;
- testes do site.

Entrariam no site:

- o SIGMINE (+244 processos);
- 7 arquivos do Cadastro Mineiro;
- o Anuário Mineral;
- a CFEM.

As 53 camadas do P3M vieram iguais às do repositório.

A CFEM passou a vir com vírgula e aspas, e o robô a converte para o formato antigo (`robo/formato_csv.py`). Nessa conversão,
2022–2024 ficaram com a mesma soma. O CNPJ completo que a ANM passou a publicar foi mantido, e os textos da planilha sobre o
CPF_CNPJ saem do arquivo (`qualidade_cfem.py`).

Ficaram barrados quatro arquivos do Cadastro Mineiro, que encolheram na própria ANM (ver `robo/LEIA-ME.md`, Limites).

**Primeira publicação: 24/10/2026.** Foram três commits do robô: 2376b6f (dados brutos), 60dd978 (planilha, atlas e Radar) e
579ce0b (derivados). Entraram:

- a CFEM convertida, com 41.079 linhas e CNPJ completo;
- o SIGMINE, com 17.644 registros;
- 8 arquivos do Cadastro Mineiro;
- o Anuário Mineral.

O P3M veio igual. Os quatro arquivos do Cadastro seguem barrados. O de Alvará de Pesquisa continuou encolhendo na ANM entre 23 e
24/10 (81.479 → 78.220 linhas no arquivo nacional). A partir daqui, o robô roda no dia 1º de cada mês.

## Carteira de projetos (seção da aba Mercado)

Integração de 08/10/2026. O quadro `Carteira de projetos em Goiás`, na aba `Mercado` logo abaixo de "Operações e alvos", publica o levantamento
do aluno Lucas Maia (Squad 1): 15 projetos classificados nas sete etiquetas de maturidade da planilha (OPERAÇÃO > EXPANSÃO > CONSTRUÇÃO >
DEFINIDO > PROVÁVEL > POSSÍVEL > SINAL), as notícias que sustentam a classificação e a nota metodológica. A planilha versionada fica em
`Squad 1/Dados brutos/Aluno Lucas Maia/projetos_minerais_goias.xlsx`; o pacote `public/data/mercado/projetos_go_v1.json` sai de
`python scripts/build_projetos_go.py`, que copia o texto como está (`NA` vira `null`) e recusa a planilha quando ela foge do próprio vocabulário.
Como o resto do Mercado, são fontes públicas e o pacote é estático em `public/`. Capacidade e produção ficam na unidade original e não se somam;
CAPEX de anos diferentes também não. Em 08/10/2026 os links de nove projetos e três notícias passaram a apontar para o documento citado (conferido título, data e conteúdo); os demais citam fonte genérica ou documento não localizado e seguem na página da empresa.
Ao atualizar a planilha, rode o gerador: `tests/test_mercado.py` compara o hash da planilha com o do pacote.


## Mapa Mineral de Goiás — checkpoint final (etapas 1 a 5, 22/10/2026)

Nova aba inspirada no visualizador P3M do SGB, recorte Goiás. Há cinco etapas: diagnóstico, dados, interface, validação e envio à `main`.
As cinco etapas estão feitas. A entrega é o commit `feat(mapa): adiciona mapa mineral interativo de Goiás` na `main`.

- **Aba e rota.**
  - Botão "Mapa mineral" logo abaixo de "Atlas e panorama" (`data-view="mapa"`), seção `#mapa-view` em `public/painel.html`.
  - `public/painel.js` chama `window.showMapa`.
  - A mesma sessão de leitor das outras abas. Os dados vêm de `GET /api/mapa/*` e de `/api/atlas`, e o 401 volta ao login como no resto do painel.
- **Arquivos.**
  - Etapa 3: `public/mapa.js` (aba), `public/mapa.css` (tudo sob `#mapa-view`), `public/painel.html`, `public/painel.js`, `public/i18n.js`
    (chaves `mp.*` em PT e EN), `public/mapa-dados.js`, `scripts/mapa_camadas.json`, `scripts/build_mapa_base.py`, `data/mapa/`,
    `tests/test_mapa.py`, `tests/mapa-dados.test.js`, `tests/test_i18n.py` e `tests/test_panorama.py` (ordem do menu com `mapa`),
    `.github/workflows/validate-web.yml`.
  - Da etapa 2: `Squad 3/backend/mapa.py`, `Squad 3/backend/main.py` e `scripts/build_projetos_minerais_goias.py`.
  - Detalhes dos dados em `data/mapa/README.md`.
- **O que a aba faz.**
  - Cabeçalho compacto: recorte fixo Goiás, filtros ativos em chips com "Limpar filtros" e o retrato da camada em análise.
  - Painel lateral recolhível (gaveta no celular) com duas abas.
    - **Camadas:** 44 camadas. No topo, fora dos grupos, o limite de Goiás e os municípios, e logo abaixo o "Fundo liso", que tira
      o mapa-base (sem vegetação, ruas e cidades; Goiás em branco sobre cinza-claro; a escolha fica guardada no navegador). Depois
      as 39 do P3M, nos grupos que são as 8 pastas temáticas do Squad 1, na ordem das pastas e sem o número no nome (Geologia a
      Infraestrutura; o grupo sai da pasta do zip no inventário `Squad 1/P3M/inventario_p3m.csv`); o Radar de Projetos
      ("Levantamento da equipe"); por último as outras 4 que a aba reaproveita do Atlas ("Também na aba Atlas e panorama":
      processos, barragens, projetos ANM e ocorrências, cada uma com a pasta da camada equivalente do P3M). O seletor da camada em
      análise segue a mesma ordem, com Municípios no topo; as áreas de "Atividade mineira" ficam no plano de cima.
    - **Inventário do P3M (22/10/2026):** o retrato de cada camada é o dia exato do download (`data_download`: 21/10 ou 19/10/2026),
      no lugar do antigo "out/2026"; o painel "i" mostra a pasta, a classificação no site P3M (categoria › tema › subtema e as
      outras), o órgão, o resumo, a última atualização no SGB quando ele publica (com a fonte) e a ficha de metadados. O link do
      inventário no GitHub está no painel "i", na linha de fontes, no CSV, no GeoJSON, no LEIAME do shapefile e na seção Fontes da
      página inicial. Camadas novas: poços do SIAGAS (sem proprietário, perfurador e endereço), levantamentos aerogeofísicos,
      amostras geoquímicas do SGB, recursos minerais do SIG estadual (símbolos químicos lidos por `apelidos`), índice dos
      mapeamentos geológicos (com link para o RIGEO) e usinas de etanol. As 105 camadas do inventário que ficaram fora, com o
      motivo, estão em `data/mapa/README.md`. A etapa `mapa` de `scripts/atualizar_derivados.py` refaz `data/mapa` depois do
      inventário (pyshp 3.1.6 e shapely 2.2.0 fixos no workflow, para o GEOS simplificar igual).
    - **Tela cheia:** o botão no canto do mapa, abaixo de "Voltar para Goiás", põe camadas, filtros, mapa e detalhes em tela cheia
      (API do navegador; no iPhone, uma camada fixa sobre a página). Fica no mapa porque o painel de detalhes cobre a direita da
      barra de cima. Esc ou o botão saem. Cada camada tem ligar e desligar, legenda, opacidade,
      aproximar para a extensão, fonte, retrato e período de referência, notas, campos omitidos, estado de carregamento e falha com
      "tentar de novo".
    - **Download por camada (como no P3M):** o ícone ↓ da camada, ou o link do painel "i", baixa a camada inteira, sem os filtros,
      como shapefile num .zip (.shp, .shx, .dbf em UTF-8, .cpg, .prj SIRGAS 2000 e LEIAME com fonte, retrato, campos e avisos).
      O arquivo é montado no navegador a partir dos mesmos dados e colunas das exportações (`public/mapa-shp.js`); pessoa física
      segue sem nome. Texto acima de 254 bytes, limite do .dbf, é cortado e contado no LEIAME. Partes que não desenham nada
      (anel sem área, linha de 1 ponto) ficam fora e contam como "sem geometria". Se montar o .zip passar de 4 s (rede lenta), a
      linha da camada oferece "baixar o .zip ↓", porque o navegador já não trata o download como pedido pelo usuário.
    - **Estilo da legenda:** na legenda do mapa e no painel "i" cada cor é um seletor, com a opacidade da camada e "Restaurar cor e
      opacidade originais". Vale enquanto a página está aberta e não muda os arquivos baixados.
    - **Filtros:**
      - valem para todas as camadas: município e mineral (múltiplos), empresa ou titular e processo ou identificador (sem acento,
        `860.337/2020` = `860337/2020`);
      - valem só para a camada em análise: situação e período.
      - Cada filtro diz a que camadas se aplica.
  - Mapa único, sem instâncias duplicadas: Leaflet com zoom, escala, legenda, "Voltar para Goiás" e mapa-base OpenStreetMap ou fundo liso.
    - Goiás fica destacado, com o entorno esmaecido.
    - "Ir para município" só aproxima, não filtra.
    - Áreas pequenas da ANM aparecem como ponto em escala estadual.
    - Abre com o limite, os municípios e as minas ativas; o resto carrega quando é ligado.
  - Clique numa feição: destaque e painel de detalhes com unidades, retrato, fonte, "Não informado" e lista para escolher entre
    feições sobrepostas. O processo mostra os projetos do Radar que o citam; o município mostra a CFEM por ano (2026 parcial).
  - Tabela da camada em análise:
    - pesquisa, ordenação e páginas de 50 linhas;
    - contagem de registros e dos que têm localização;
    - linha selecionada destacada no mapa, sem virar filtro;
    - "Só a área visível do mapa" é uma opção explícita;
    - CSV e GeoJSON levam o conjunto filtrado inteiro e informam os registros sem geometria.
    - Anéis que se tocam depois da simplificação não somem mais da exportação: antes, 860752/2021, 860975/2024 e 864052/2023 saíam
      com geometria vazia no GeoJSON (22/10/2026).
  - Indicadores e gráficos do mesmo recorte: processos e titulares PJ distintos, municípios com registros e CFEM recolhida no período
    escolhido (o padrão é 2025).
    - Cada gráfico diz a medida (quantidade de processos, R$ correntes…).
    - Título minerário vem rotulado como "não comprova operação".
    - O Radar entra no mapa pelos polígonos dos processos, sem coordenada inventada.
- **Dados acrescentados nesta etapa.**
  - Camada `limite_goias`.
  - Papéis de filtro por camada (`papeis`).
  - Municípios IBGE derivados dos nomes, com apelidos explícitos no catálogo.
  - Tabela `processos_complemento`, que substitui `processos_titulares`: titular PJ, municípios e mineral. Na etapa 4, municípios e
    mineral passaram a vir da aba 03 da base consolidada; ver abaixo.
  - Mineral do Radar na categoria da ANM.
- **Conferido.**
  - Testes web do CI rodados localmente em Python 3.10, mais `node tests/mapa-dados.test.js`.
  - Roteiro no Chromium (desktop 1440 px e celular 390 px), sem erro de página:
    - filtros com "ou" e "e";
    - escopo de cada filtro;
    - identificador com pontos e titular sem acento;
    - paginação, área visível e período da CFEM;
    - Radar, opacidade e extensão;
    - troca de aba sem mapa duplicado;
    - painel recolhido e gaveta no celular;
    - CSV de 15 linhas e GeoJSON de 15 polígonos para Catalão + fosfato.
  - A CFEM de 2025 na aba (R$ 229.924.046) e a de 2022–2025 (R$ 751.671.930) batem com o Atlas.
- **Validação (etapa 4).**
  - Referência independente: os valores esperados foram calculados direto de `data/mapa`, `data/atlas` e dos zips do P3M, sem o código
    do gerador nem o da aba. O script ficou fora do repositório; o teste que restou é o de consistência município × Atlas.
  - Roteiro no Chromium com 61 asserções, todas aprovadas: visão inicial, Catalão, fosfato, Catalão e fosfato, união de municípios,
    limpar filtros, visibilidade, opacidade, pan e zoom, área visível, seleção pela tabela e pelo mapa, sobreposição, vazio, CSV e
    GeoJSON além da 1ª página, Radar sem geometria, período, CFEM parcial, valor ausente, teclado, falhas simuladas, camada pesada,
    sair e voltar, outras abas e celular.
  - Corrigido na validação:
    - **Municípios dos processos:** a contagem do filtro diferia do Atlas em 152 municípios (Catalão: 285 contra 289). O complemento
      passou a usar `municipios_intersectados` e `mineral_ids` da aba 03, e agora filtro, perfil do município e Atlas dão o mesmo
      número.
    - **Codificação estragada na fonte:** 953 nomes reparados. Dois nomes de pessoa ("…INÃ¡CIA…", "PATRÃ\x8dCIA…") passavam por empresa
      pelo "CIA" isolado. Agora saem sem nome, e há um teste contra texto estragado. A planilha do Radar não tinha esses nomes.
    - **Rótulos:** a contagem passou a dizer o que é contado (`entidade` no catálogo), sem chamar processo de mina.
    - **Busca por identificador:** "GO-0001" casava também com "GO-0010…". Agora a comparação é por chave (`chaveId`/`casaId`, com
      teste).
    - **Exportação:** o CSV e o GeoJSON levavam a área em 6 casas ("147,229996"); agora usam as casas declaradas.
    - **Telas:** mensagem própria quando os gráficos ficam vazios; a mensagem de exportação some quando o recorte muda.
    - **Carga:** `atlas.json` (2,1 MB) é baixado uma vez e compartilhado por Atlas, Panorama e Mapa (`window.loadAtlas`).
  - Medido no navegador local:
    - aba pronta em cerca de 0,3 s, só com catálogo, municípios, limite e minas ativas (342 KB);
    - processos: 4 tarefas longas, a maior de 296 ms;
    - sair e voltar não repete requisição nem cria outro mapa.
  - Checagens do repositório: as suítes do `validate-web` em Python 3.10, `node --check`, `tests/mapa-dados.test.js` e
    `tests/simulador.test.js`. O gerador foi conferido em Python 3.11. `ruff` (F, E9) e `eslint` (no-undef) sem achados no código novo.
  - Não executado:
    - nginx real (não instalado aqui); a configuração em `deploy/labfgv.com.br.conf` serve `public/` e repassa `/api/` como nas outras abas;
    - mapa-base OpenStreetMap e fontes do Google (barrados pelo proxy deste ambiente);
    - aba Radar: `/api/radar` depende de MySQL, ausente aqui.
- **Limitações que continuam.**
  - Compressão: desde 22/10/2026 a API manda em gzip os dados do mapa e do atlas (`Squad 3/backend/compressed.py`), porque o nginx da
    VPS só comprime HTML e não acompanha o deploy (`deploy/README.md`). Na rede, 9,3 MB viram 4,2 MB. `mapa.js`, os CSS e `i18n.js`
    seguem sem compressão até alguém com root na VPS incluir `gzip_types` no nginx. `processos` (1,7 MB na rede) e `litoestratigrafia`
    (720 KB) continuam carregando só quando a camada é ligada.
  - A consulta de feição no mapa é por clique ou toque; pelo teclado, o caminho é a tabela.
  - Os números das guias (quantidade e prazo) continuam como texto da ANM, e não são somados.
- **Fora, e o motivo** (sem mudança desde a etapa 2).
  - Produção por mina ou por município: não existe nas fontes, e quantidade da CFEM não é produção.
  - Classe de mineral crítico ou estratégico: não há taxonomia documentada.
  - Geofísica: os dados só existem como imagem; o mapa mostra a área coberta pelos levantamentos aerogeofísicos.
  - SIGEF, cobertura do solo, hidrografia, afloramentos e litologia estadual: volume (lista completa em `data/mapa/README.md`).

## Previsão de demanda (aba do painel)

Aba `Previsão de demanda` entre o Mapa mineral e o Mercado (`public/previsao.js`, `previsao.css`, seção `previsao-view` em `painel.html`), com três sub-abas: **Previsão** (demanda total e por mineral de 2027 a 2040 nos três cenários, faixas baixa/alta e CSV), **Dados utilizados** (produção histórica do Squad 1, intensidade energética com a rastreabilidade da CCEE e catálogo de fontes) e **Metodologia** (passos, equações, hipóteses, regra por mineral, backtest, faixas e limitações). Lê só o arquivo estático `public/data/previsao/previsao_v1.json`, gerado por `python scripts/build_previsao_base.py` a partir dos outputs de `Squad 2/modello_reale` e conferido por `tests/test_previsao.py` (inclusive contra os totais do Simulador). A etapa `previsao` de `scripts/atualizar_derivados.py` refaz o pacote quando a base consolidada ou os coeficientes mudam. Desde 10/11/2026 o modelo tem uma camada de projetos (`Squad 2/modello_reale/src/projects.py`): a curadoria do Radar de Projetos dá a maturidade, `parameters/project_pipeline.csv` quantifica o incremento de cada projeto e `parameters/project_maturity_weights.csv` dá o peso por cenário. Para incluir um projeto novo, acrescente a linha no pipeline com a fonte e rode o gerador.

## Projetos minerais e aba Base de dados

Integração de 06/11/2026, em duas partes.

**Base de projetos.** `Squad 1/entregas/projetos_minerais_goias.xlsx` reúne 37 projetos minerais de Goiás e 57 evidências, em três abas — PROJETOS (31 colunas), NOTÍCIAS (16 colunas, ligadas pelo ID do projeto) e METODOLOGIA. Cada aba abre com nome da base, origem e última atualização. A curadoria fica em `projetos/base_curada.json`; o XLSX e `data/projetos/projetos.json` saem de `python scripts/build_projetos_base.py`, que recusa maturidade fora das sete categorias, projeto sem evidência, evidência órfã, ID repetido, campo vazio e CAPEX sem moeda. Regras e limites em `projetos/README.md` e `METODOLOGIA.md` §3.7.

A base cobre operação, expansão, construção, projeto definido, provável, possível e sinal — de Chapada e CMOC à reativação de Pilar de Goiás, ao Saúva da Lundin, ao Carina da Aclara em Nova Roma, ao Sertão da P.A. Gold em Faina e aos alvos de terras raras da Alvo e da Appia em Iporá. **Nenhum documento foi lido na origem**: a coleta saiu de busca na web num ambiente cujo proxy bloqueia os sites, e a cobertura não é exaustiva — o README lista o que ficou de fora e o caminho para fechar.

**Aba Base de dados.** Entre o Radar e a administração (`public/bases.js`, bloco `--- Base de dados ---` no fim de `public/style.css`), servida por `Squad 3/backend/catalogo.py` em `/api/catalogo`. Cataloga as bases que o sistema usa (17 hoje), agrupadas por família, cada cartão abrindo com **nome, origem e última atualização** e trazendo período, volume, onde vive, o que mede e o que não mede. O pacote `data/catalogo/catalogo.json` é gerado por `python scripts/build_catalogo_painel.py`, que lê o `built_on` dos pacotes e a data do último commit dos arquivos brutos — nenhuma data é digitada. Como as demais bases que nomeiam empresas, fica atrás de sessão e não vai para `public/`.

```sh
python scripts/build_projetos_base.py && python scripts/build_catalogo_painel.py
python -m unittest discover -s tests -p test_projetos.py -v
node --check public/bases.js
```

## Comércio exterior (aba do painel)

Integração de 19/11/2026. Lê o **Comex Stat (MDIC/SECEX)** pela API pública e o liga ao vocabulário mineral que as outras bases já usam: 12 minerais, 18 NCMs, 870 linhas mensais de 2019 a outubro de 2026, com destino por país e município de origem por capítulo da NCM.

`comex/coleta.py` baixa o bruto (só biblioteca padrão, como o agente de produção); `comex/base_curada.json` guarda o vínculo NCM ↔ mineral; `scripts/build_comex_base.py` gera `data/comex/comex.json` e `.csv`. A aba fica abaixo de Empresas (`public/comex.js`, bloco `--- Comércio exterior ---` no fim de `public/style.css`), servida por `Squad 3/backend/comex.py` em `/api/comex`, atrás de sessão como as demais. Regras e limites em `data/comex/README.md` e `METODOLOGIA.md` §3.9.

**Três coisas que quem mexer nisso precisa saber antes de mexer:**

1. **Período que cruza anos devolve só o acumulado, calado.** Pedir de `2019-01` a `2026-10` faz a API responder, para *todo* ano, apenas janeiro–outubro. A NCM 26030010 em 2024 volta com US$ 378,6 mi nesse formato e US$ 500,3 mi quando 2024 é pedido sozinho. Por isso a coleta faz **um pedido por ano**, e `test_os_destinos_somam_a_exportacao_do_ano` existe para impedir a volta da armadilha.
2. **`economicBlock` dobra a soma** — um país está em mais de um bloco e a venda volta repetida. Não se usa esse detalhe.
3. **O código da UF não é o do IBGE.** Goiás é **53** no Comex Stat; 52 é Mato Grosso.

**Sobre "crítico".** A classificação federal está como `NA` e aparece assim na tela. O texto oficial (Resolução SGM/MME nº 2, de 18/06/2021, e a Política Nacional de Minerais Críticos e Estratégicos) não abriu deste ambiente: `in.gov.br` e `planalto.gov.br` foram liberados na rede da sessão e ainda assim devolvem resposta vazia a cliente automatizado, e o WebFetch roda fora dessa liberação. A base não atribui classificação legal que não leu. O recorte crítico é o do projeto — o mineral entra quando o marco estadual, como a aba Mercado o registra, nomeia uma operação daquele mineral em Goiás —, e o gerador **recusa a base** se esse vínculo sumir. Quem conseguir ler o texto oficial acrescenta o campo; ele não substitui o recorte.

**Dados da CVM.** Continuam fora do projeto, e o levantamento de 19/11/2026 diz por quê: das dez empresas da base de produção, só a **Companhia Brasileira de Alumínio** (CVM 25984, categoria A) é registrada; a **SAMA** tem registro **cancelado** (CVM 13196) e quem reporta é a controladora **Eternit S.A.** (CVM 5762). Anglo, AngloGold/Serra Grande, CMOC, Amarillo/Hochschild, Maracá/Lundin, Serra Verde e Mosaic P&K **não são emissoras na CVM** — listam-se em Toronto, Londres, Hong Kong ou são fechadas. Há ainda a **Aura Almas Mineração** (CVM 26590, categoria B), do grupo que comprou Crixás em dezembro de 2025. O portal `dados.cvm.gov.br` **responde deste ambiente** e tem CAD, FCA, FRE, DFP, ITR, IPE e VLMO em CSV e ZIP por ano; conferido em 19/11/2026: 68 comunicados da Eternit, 69 da CBA e 8 da Aura Almas em 2026.

```sh
python3 comex/coleta.py --check     # até que mês a fonte publicou
python3 comex/coleta.py && python3 scripts/build_comex_base.py && python3 scripts/build_catalogo_painel.py
python3 -m unittest tests.test_comex -v
node --check public/comex.js
```

## Aba Empresas consolidada (Explorar · Dossiê · Análises · Comparar)

Consolidação de 26/11/2026: a aba anterior (`bb87b53`: mapa das empresas, produção por empresa AMB × CFEM, produção declarada e energia,
arrecadação/títulos/consumo) e o Atlas Empresarial viraram uma experiência só, com **uma seleção de empresa para a aba inteira** (CNPJ raiz).

- **Explorar** (`public/empresas-atlas.js`): lista lateral (busca de empresa, CNPJ, município, mineral ou processo; filtros recolhidos com
  etiquetas removíveis; lista do recorte inteiro em lotes de 50, ordenada por CFEM, relevância, processos, área, carga CCEE ou nome) ao lado
  de **um mapa em três modos** numa camada Canvas única (`pintarMapa` → `pintarEmpresas` / `pintarProcessos` /
  `pintarProjetos`): Empresas (ponto por empresa no processo de referência `empresas[].pt`, tamanho pela métrica, cor pela fase mais avançada),
  Processos (pontos finos, polígonos ANM ao aproximar) e Projetos (centroide do processo citado ou referência do município; sem localização,
  só na lista). Nenhum símbolo é posição exata de mina.
- **Dossiê**: perfil, território e processos, economia e energia (resumo executivo com estimada e declarada lado a lado, sem somar),
  projetos, notícias, histórico; "Aprofundar" leva à análise com a empresa no escopo.
- **Análises** (`public/empresas.js` → `window.EmpresasAnalises`; `public/panorama.js`, instância `epn-`): produção estimada (bloco
  `estimada` de `data/empresas/empresas.json`), produção declarada e energia (`linhas`), arrecadação/títulos/consumo (Panorama, filtro exato
  por CNPJ raiz). Escopo "empresa selecionada" × "todas as empresas"; empresa sem dado → "Dados não disponíveis para esta empresa", nunca o
  agregado no lugar (`tests/js/analises_escopo.js`).
- **Comparar**: até três empresas (a quarta não entra nem tira ninguém: aviso com "Abrir Comparar"), da empresa inteira, por grupos
  (identificação, território, CFEM, carga CCEE, estimada, declarada, coeficiente, projetos). Produção declarada só na mesma chave
  (`EmpresasExportar.gruposDeclarada`: período, mineral, produto, medida, unidade, escopo, tipo de valor e nível), só realizada em Goiás e
  anual; o resto (guidance, capacidade, meta, embarque, venda, consolidado, trimestre) fica num quadro "fora da tabela" com o motivo. O maior
  da linha só se destaca entre valores comparáveis (um registro por empresa; na CCEE, os mesmos meses). Grupos longos mostram "N de X" com
  "Mostrar todas".
- **Interface (refinamento de UX de 26/11/2026)**: a aba segue a composição do mapa de `bb87b53` — lista à esquerda (~27%), mapa à direita,
  tudo na primeira dobra em 1440 × 900. Faixa de quatro números numa linha; modos e "Camadas" sobre o mapa (alto, à esquerda), legenda compacta
  e recolhível (baixo, à esquerda; "Símbolos e como ler" guarda o resto), zoom e enquadramentos no canto inferior direito; **cartão da seleção**
  (alto, à direita) com onde atua, minerais, CFEM, processos, dados disponíveis e "Abrir o dossiê". Ranking completo e **Pareto 80%** abrem
  sob demanda abaixo do mapa (`ranking()`). Dossiê com cabeçalho de relatório (identificação, municípios, minerais, processos por fase,
  quatro números com período, situação dos dados). Análises estimada e declarada em **três níveis**: síntese (frase + faixa + ressalva),
  exploração (filtros e gráficos) e detalhamento em abas (tabela, cobertura, publicado, coeficientes, método e fontes). Abaixo de 1000 px a
  lista vira gaveta (`gaveta()`), a busca sobe para o alto da aba (`posicionarBusca()`) e o cartão fica na base do mapa. Nada de `<header>`
  dentro da aba: o painel tem estilo global para esse elemento.
- **Exportações** (auditoria final de 26/11/2026; `public/empresas-exportar.js`, sem DOM, carregado antes de `empresas-atlas.js`): Excel
  (.xlsx feito sem biblioteca: números como número, CNPJ e textos como texto, nunca fórmula; abas de dados, "Colunas" e "Metadados"), CSV para
  o Excel brasileiro (BOM, `;`, decimal `,`, cabeçalho na 1ª linha, texto que começa por `= + - @` com apóstrofo) e JSON. Recorte do Explorar:
  contagens `_no_recorte` seguem os filtros e `_empresa_total` são da empresa inteira; cada linha leva período, filtros e data do pacote;
  CCEE de quem não é agente sai vazia. Comparação: formato longo com todos os registros (`na_tabela`, motivo, escopo, tipo de valor, meses,
  fonte). Dossiê também em Excel (uma aba por assunto). No pandas: `read_csv(f, sep=';', decimal=',', dtype={'cnpj_raiz': str})`.
- **Análises → dossiê (ajustes finais de 26/11/2026)**: o nome de uma empresa nas tabelas e barras das análises (estimada, declarada) e no
  quadro de titulares do Panorama da aba abre o dossiê dela num clique (`abrirDaAnalise`). Só com CNPJ raiz de 8 dígitos presente no índice
  (`EmpresasAnalises.definirLigacao`); pessoa física, linhas do estado e eixos (ano, mineral, base) ficam texto, e barras são agrupadas
  pela chave (CNPJ), nunca pelo nome. A análise não muda: escopo, filtros, página e rolagem ficam no `history.state` da entrada da
  análise; Voltar (ou o atalho "Voltar à análise", só no dossiê aberto assim) a devolve igual. Uma entrada nova no histórico por clique.
- **Linguagem pública**: nada de nome de equipe, caminho, script ou pipeline em texto, título, link ou exportação. O rastreamento técnico
  do Atlas fica em `data/empresas/atlas_empresas_proveniencia.json` (não servido); `build_empresas_base.py` tem os textos públicos em
  constantes e `--so-textos` para reaplicá-los sem as entradas do Squad 1. Projetos: `fonte` = tipo do registro (Radar, Carteira,
  Levantamento), `fonte_nome` = quem publicou (o que o registro documenta), e o link diz o destino (`destinoLink`).
- **Cartografia (26/11/2026)**: empresa × direito ANM × município × operação.
  - Só a camada do modo responde ao clique (`acertar` filtra por `TIPO_DO_MODO`): o realce dos processos da empresa no modo Empresas e o
    quadrado da operação declarada são desenho, sem alvo.
  - Um cartão só (`resumoSel` → `cartaoEmpresa` / `cartaoProcesso` / `cartaoMunicipio`), pelo foco (`focoAtual`). Empresa (CNPJ raiz),
    processo (`S.destaque`, número ANM) e município (filtro `ea-mun`, código IBGE) são estados separados: o município é recorte, os outros
    disputam só o foco.
  - Processo exato (`selecionarProcesso`); sobrepostos numa lista inteira com filtro (`popupLista`); "Ver processo no dossiê"
    (`abrirProcessoNoDossie`) abre o Território na página do processo, e "Voltar ao mapa" devolve processo, modo e enquadramento
    (guardados no `history.state`).
  - Município pelo código IBGE (`selecionarMunicipio`), pela ferramenta em Camadas, pela busca e pelo dossiê. Ao selecionar: contorno
    destacado em `pintarMapa` (par-ímpar: multipartes e enclaves), etiqueta "Catalão · GO ×" (`etiquetaMunicipio`) e recorte pelo vínculo
    processo–município (`procsFiltrados`), nunca pelo centroide. O município não entra no histórico (é filtro).
  - Prévia do município no dossiê (`htmlPrevia`): SVG com o contorno e só os processos da empresa vinculados ao município; ponto só com o
    centroide dentro; cache por empresa × município; 650 ms de mouse parado ou foco do teclado; o toque navega direto.
- **Auditoria crítica (27/11/2026)**: o que cada número e cada município significa.
  - Municípios pela origem do vínculo (`munsPorOrigem`): operação documentada (`detalhes[].municipios_operacao`), direitos vigentes,
    só disponibilidade e só CFEM. Nunca um rótulo só. Cabeçalho, Perfil, Território, prévia, cartões, comparação e exportações usam a mesma
    divisão.
  - `rotuloStatus` apresenta a situação do Panorama; "Operação ativa" vira "Lavra com CFEM recente · indício de atividade, não
    confirmação". O pacote de dados não muda.
  - Clique direto no município (`alvoMunicipio` ligado por padrão; Camadas só suspende). No recorte municipal, `pontosDasEmpresas` põe o
    ponto de cada empresa num direito dela com o centroide dentro do município; quem não tem fica sem ponto, com "sem ponto aqui" na lista.
  - `desenharSelecao` enquadra pelo município. "Ver atuação em todo o estado" (`S.verEstadual`) é pedido explícito.
  - Polígonos pela caixa (`caixasPoligonos`); `totaisMunicipio` separa a CFEM do recorte da do município.
  - Território com filtro (`procsTerritorio`, refaz só a tabela) e municípios clicáveis com a mesma prévia do cabeçalho e do Perfil
    (integração de 27/11/2026: sem a classe `ea-sem-previa`; a tabela refeita ou rolada fecha a prévia aberta).
  - Município no endereço: `#empresas/explorar[/cnpj]/mun/<IBGE>`; trocar o município substitui a entrada atual do histórico.
- **Histórico**: a URL é o estado (`#empresas[/área][/cnpj]`; no Explorar com seleção, `#empresas/explorar/<cnpj>`; o link curto
  `#empresas/<cnpj>` abre o dossiê). Cada área é uma entrada; Voltar/Avançar leem a URL (`aplicarHash`), inclusive na entrada inicial sem
  `history.state`.
- **Dados**: `python scripts/build_empresas_base.py` (precisa de `Squad 1/Bases consolidadas/documentacao/base_producao`) e depois
  `python scripts/build_atlas_empresas.py` (lê `empresas.json`). `--verificar` confere os hashes das entradas. Regras em `data/empresas/README.md`.
- **Correção**: a CFEM da produção estimada com "Todas as bases" saía em dobro (ROM e beneficiada repetem a CFEM); agora uma vez por
  empresa, mineral e ano. Barras de produção não somam toneladas de bases diferentes.
- **Legado**: `public/empresas-mapa.js` e `.css` saíram da página (removidos). `data/empresas/mapa_empresas.json`,
  `scripts/build_mapa_empresas.py` e `/api/empresas/mapa` continuam, sem uso pela aba: a aba Base de dados documenta e oferece o
  pacote para download, e a cadeia de derivados o refaz. Retirá-los é decisão da equipe, junto com essas duas.
- **Testes**: `tests/test_atlas_empresas.py` (inclui `ConsolidacaoTests`, `RefinamentoUxTests`, `ExportacaoTests`, `AuditoriaConsultoriaTests`, `AjustesFinaisTests`, `CartografiaTests` e `AuditoriaCriticaTests`, esta contra o oráculo das fontes `tests/oraculo_empresas.py`;
  `tests/js/exportacao.js` grava CSV/XLSX com casos difíceis para o Python ler; `tests/js/analises_ligacao.js` confere os atalhos; `tests/js/cartografia.js` roda a URL da ANM e o ponto no contorno sobre os dados reais), `tests/test_empresas.py`, `tests/test_i18n.py` e o roteiro de
  navegador `tests/e2e_atlas_empresas.py` (contra um servidor no ar; contas em `ATLAS_E2E_USUARIO`/`ATLAS_E2E_SENHA`; a seção 19 lê os
  arquivos baixados; a 20, a navegação análise → dossiê → análise e a varredura de linguagem em PT e EN) `tests/e2e_cartografia_empresas.py` (os 17 testes de aceitação da cartografia) `tests/e2e_auditoria_critica_empresas.py` (significado contra as fontes) e `tests/e2e_previas_municipais_empresas.py` (prévias municipais
  no cabeçalho, no Perfil e na tabela do Território, com Maracá, CMOC e Nexa; mesa, teclado, toque e EN).
- **Atualização do `atlas_empresas.json` (rotina controlada, manual)**. O gerador não está na cadeia automática
  (`scripts/atualizar_derivados.py`) nem na coleta diária de notícias (`coletar-noticias.yml`): as duas são compartilhadas com
  outras abas, e uma etapa nova nelas é decisão da equipe. Entradas: Panorama, `processos_complemento.json`, `data/atlas/processes.json`,
  minas ativas, `empresas.json`, `producao.json`, projetos (três bases), curadoria, CFEM do Squad 1 e o acervo de notícias
  (`public/data/noticias/meses/`). Por isso o pacote fica desatualizado a cada `chore(noticias)` diário e a cada `chore(derivados)`.
  - Conferir: `python scripts/build_atlas_empresas.py --verificar` imprime `atualizado` (código 0) ou `DESATUALIZADO` (código 1),
    comparando o SHA-256 de cada entrada; `test_atlas_empresas.MetaTests.test_o_gerador_e_idempotente` falha enquanto estiver desatualizado.
  - Refazer (depois de cada `chore(derivados)` e pelo menos uma vez por semana, por causa das notícias): `git pull`;
    `python scripts/build_atlas_empresas.py`; `python -m unittest discover -s tests -p "test_*empresas*.py"`; commit só de
    `data/empresas/atlas_empresas.json` e `atlas_empresas_proveniencia.json`; push. O deploy cria a versão nova e reinicia a API
    (o JSON fica em memória); localmente, reinicie à mão.

```sh
python scripts/build_atlas_empresas.py --verificar
python -m unittest discover -s tests -p "test_*empresas*.py" -v
python -m unittest discover -s tests -p test_i18n.py -v
node --check public/empresas-atlas.js && node --check public/empresas.js && node --check public/empresas-exportar.js && node --check public/panorama.js
node tests/js/analises_escopo.js > /dev/null
node tests/js/cartografia.js > /dev/null
node tests/js/municipios_origem.js > /dev/null
```

## Relatórios (Frente 9)

Implementação de 30/11/2026 do planejamento dos quatro relatórios. Página separada `public/relatorio.html`, aberta pelo item
**Relatórios** do menu lateral (`#relatorios-nav` em `painel.html`/`painel.js`) e pelo botão "Relatório em PDF" das duas abas de
Previsão (`/relatorio.html#estado`). Quatro tipos: **Estado** (previsão, CFEM, produção, empresas, impacto ambiental, radar),
**Município** (quem atua, minérios, CFEM, impacto, radar, energia), **Empresa** (só as que têm produção e energia cruzadas: ficha,
impacto, notícias) e **Minério** (nome em cada base, quantidade, produção beneficiada, municípios, impacto, empresas, energia
projetada). O endereço guarda a escolha (`#municipio/5200555`, `#empresa/86902053`, `#minerio/niquel`). "Salvar como PDF" usa a
impressão do navegador com a folha A4 de `relatorio.css`.

- **Sem endpoint novo.** Lê `/api/atlas`, `/api/empresas`, `/api/empresas/atlas`, `/api/territorio/risco.geojson` e
  `/api/previsao2` (atrás da sessão) e os dois arquivos que já eram públicos (`/data/previsao/previsao_v1.json`,
  `/data/noticias/latest.json`). A página confere `/api/auth/me` antes de tudo.
- **Arquivos.** `relatorio.js` (seletor, carga das bases, endereço, PDF), `relatorio-blocos.js` (contas puras em `CALC`, que rodam no
  Node, e o desenho de cada bloco), `relatorio-catalogo.js` (chaves de ligação: nome normalizado, catálogo de minérios com o nome em
  cada base, apelidos de empresa). Os apelidos da própria base (`alias` de `atlas_empresas.json`) entram sozinhos; o catálogo só
  completa. Textos em `i18n.js`, chaves `rl.*`.
- **Decisões aplicadas** (as sugestões do plano): "cvm" do Município = **CFEM** (a CVM segue fora, ver "Dados da CVM" acima);
  página separada; catálogo com as 12 substâncias de maior CFEM + terras raras e lítio; lista de empresas lida da base.
- **Limites declarados nos próprios blocos.** Radar do município: notícias recentes do radar e as que a aba Empresas ligou a empresas,
  que citam o município. Impacto da empresa: só projetos cujo titular casa com o nome ou um apelido (o relatório lista quais). Série
  beneficiada: os 5 minérios da previsão 1. Energia por minério: os minérios da previsão 2.
- **Testes.** `tests/test_relatorios.py` (no `validate-web.yml` e no robô): acesso só pela API, catálogo contra cada base, somas do
  Estado contra Atlas e Empresas, chaves de tradução montadas no código. `test_i18n.py` varre os três scripts.
