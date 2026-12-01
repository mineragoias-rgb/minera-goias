# -*- coding: utf-8 -*-
"""Previsão de demanda energética 2 — projetos vigentes (data/previsao2/previsao2.json).

    python scripts/build_previsao2_base.py

Demanda de energia elétrica da mineração de Goiás de 2026 a 2040 = soma, operação por operação, da produção projetada × coeficiente
energético. Parte da base de produção do Squad 1 (Squad 1/Bases consolidadas/documentacao/base_producao), que já traz, para cada
empresa e mineral, a produção de 2022–2025 (total do AMB dividido pela CFEM) e a energia e o coeficiente de 2024–2025 (CCEE).

Etapa 1 — projetos vigentes (quem produziu em 2025):
  - nível A: as maiores operações, uma a uma, com curva de produção curada em previsao2/premissas_vigentes.json (guidance, vida útil
    e reservas, eventos datados), cada uma com as fontes;
  - nível B: as demais, agrupadas pelo mercado comprador — agro (área plantada), construção (PIB de Goiás) e demais (platô).
Energia: coeficiente de 2025 de cada operação × produção, com ganho de eficiência por cenário; parte fixa + variável onde 2024 e
2025 permitem estimar; nas cimenteiras, só a lavra (a carga da fábrica de cimento fica de fora); metalurgia integrada à mina
(ferroníquel, liga de nióbio) entra marcada. Regras completas em previsao2/premissas_vigentes.json ("regras").

Etapa 2 — projetos novos (scripts/previsao2_novos.py, premissas em previsao2/premissas_novos.json):
  - projetos curados do Radar de Projetos com capacidade e cronograma publicados, pelo peso de maturidade do Squad 2;
  - cauda: processos de Goiás sem produção em 2025, pela probabilidade de começar a produzir do modelo de precursores
    (Squad 1/Precursores de projetos) × a energia esperada de um entrante, medida em quem começou a produzir em 2006–2022.
"totais" continua só com os vigentes; "totais_geral" soma vigentes e novos.

Nomeia empresas: fica atrás da API autenticada (/api/previsao2), nunca em public/.
"""
import csv
import json
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
from statistics import mean

import previsao2_novos  # noqa: E402  (mesma pasta: a etapa 2)

sys.stdout.reconfigure(encoding="utf-8")
REPO = Path(__file__).resolve().parents[1]
BASE = REPO / "Squad 1" / "Bases consolidadas" / "documentacao" / "base_producao"
PREMISSAS = REPO / "previsao2" / "premissas_vigentes.json"
PREMISSAS_NOVOS = REPO / "previsao2" / "premissas_novos.json"
PREVISAO1 = REPO / "public" / "data" / "previsao" / "previsao_v1.json"
# taxa de tendência de cada mineral na previsão 1 (Squad 2): o níquel usa a dele como padrão (premissas_vigentes, tendencia_previsao1)
TAXA_PREVISAO1 = ({m["nome"]: float(m["crescimento_historico"]) for m in json.loads(PREVISAO1.read_text(encoding="utf-8"))["minerais"]
                   if m.get("crescimento_historico") not in (None, "")} if PREVISAO1.exists() else {})
SAIDA = REPO / "data" / "previsao2" / "previsao2.json"
ORDEM_BASE = ("beneficiada", "conteudo_mineral", "ROM")
CENARIOS = ("baixo", "referencia", "alto")
MUDANCA_MIN = 0.20  # variação da produção entre 2024 e 2025 a partir da qual a reta fixo + variável é estimada

P = json.loads(PREMISSAS.read_text(encoding="utf-8"))
ANO0, (ANO_I, ANO_F) = P["ano_base"], P["horizonte"]
ANOS = list(range(ANO0, ANO_F + 1))


def num(v):
    return float(v) if v not in (None, "") else None


# ----------------------------------------------------------------------------------------------- base de produção (2024–2025)
linhas = [r for r in csv.DictReader(open(BASE / "base_producao_empresa_ano.csv", encoding="utf-8-sig"), delimiter=";")
          if r["ano"] in ("2024", "2025") and not r["metodo"].startswith("minério de outro mineral")]
bases_min = defaultdict(set)
for r in linhas:
    bases_min[(r["ano"], r["mineral"])].add(r["base"])
base_de = {k: next(b for b in ORDEM_BASE if b in v) for k, v in bases_min.items()}
fora = lambda r: "fora da média" in (r["energia_nota"] or "")  # noqa: E731
ref = lambda r: r["energia_origem"] in ("observada_ccee", "observada_ccee_separada") and not fora(r)  # noqa: E731

par = {}  # (ano, company_id, mineral) -> registro na base de referência do mineral
for r in linhas:
    if r["base"] != base_de[(r["ano"], r["mineral"])]:
        continue
    par[(r["ano"], r["company_id"], r["mineral"])] = dict(
        empresa=r["empresa"], cnpj=r["cnpj_raiz"], base=r["base"], t=float(r["producao_t"]), e=num(r["energia_mwh"]),
        coef=num(r["coeficiente_mwh_t"]), origem=r["energia_origem"], nota=r["energia_nota"], fora=fora(r), ref=ref(r),
        ccee=num(r["energia_ccee_empresa_mwh"]), cfem=num(r["cfem_brl"]) or 0.0)
media = {}  # (ano, mineral) -> coeficiente médio das empresas de referência (a mesma regra da base de produção)
for (ano, cid, m), x in par.items():
    if x["ref"] and x["coef"]:
        media.setdefault((ano, m), []).append(x["coef"])
media = {k: mean(v) for k, v in media.items()}


def coeficiente(cid, m):
    """Coeficiente da operação em 2025 e de onde ele vem (regra 'coeficiente_reserva' das premissas)."""
    x = par.get((str(ANO0), cid, m))
    if x and x["coef"]:
        return x["coef"], x["origem"]
    y = par.get((str(ANO0 - 1), cid, m))
    # 2024 só vale se o coeficiente foi medido para o mineral ou veio da média: a sobra de um rateio entre minerais não serve
    if y and y["coef"] and not y["fora"] and y["origem"] in ("observada_ccee", "observada_ccee_separada", "estimada_media_mineral"):
        return y["coef"], "coeficiente_da_operacao_2024"
    if (str(ANO0), m) in media:
        return media[(str(ANO0), m)], "media_do_mineral_2025"
    if (str(ANO0 - 1), m) in media:
        return media[(str(ANO0 - 1), m)], "media_do_mineral_2024"
    return None, "sem_coeficiente"


cimenteira = lambda nome: "CIMENT" in nome.upper() or "CEMENT" in nome.upper()  # noqa: E731  (InterCement escreve em inglês)


def indice_serie(ancoras):
    """Índice por ano a partir dos anos-âncora (2025 = 1): reta entre âncoras, constante depois da última."""
    pts = sorted((int(a), float(v)) for a, v in ancoras.items())
    pts = [(ANO0, 1.0)] + [p for p in pts if p[0] > ANO0]
    out = {}
    for ano in ANOS:
        ant = max((p for p in pts if p[0] <= ano), key=lambda p: p[0])
        pos = [p for p in pts if p[0] > ano]
        if pos:
            a, b = ant, min(pos, key=lambda p: p[0])
            out[ano] = a[1] + (b[1] - a[1]) * (ano - a[0]) / (b[0] - a[0])
        else:
            out[ano] = ant[1]
    return out


def eficiencia(cen, ano):
    return (1 - P["cenarios"][cen]["eficiencia_anual"]) ** (ano - ANO0)


def com_ganho(cen, ano, base, atual):
    """Quantidade equivalente em energia: a produção até o nível de 2025 fica com o coeficiente medido; só o que passa dele
    (expansão, mercado que cresce) ganha a eficiência do cenário — o ganho vem com equipamento novo, não com a planta que já roda."""
    return min(atual, base) + max(0.0, atual - base) * eficiencia(cen, ano)


# ------------------------------------------------------------------------------------------------------- nível A (curados)
ops25 = {(cid, m): x for (ano, cid, m), x in par.items() if ano == str(ANO0)}
usados, nivel_a = set(), []
FONTES = P["fontes"]
for op in P["operacoes"]:
    pares = [(cid, m) for (cid, m), x in ops25.items() if x["cnpj"] == op["cnpj_raiz"] and m in op["minerais"]]
    if not pares:
        raise SystemExit(f"{op['id']}: nenhuma linha de 2025 na base de produção para {op['cnpj_raiz']} {op['minerais']}")
    usados.update(pares)
    princ = max(pares, key=lambda k: ops25[k]["e"] or 0.0)  # o mineral que carrega a energia
    x25 = ops25[princ]
    x24 = par.get((str(ANO0 - 1),) + princ)
    e25 = sum(ops25[k]["e"] or 0.0 for k in pares)
    modelo, a_fixo, b_var = "proporcional", 0.0, None
    if op.get("energia_segue_minerio"):
        modelo, e25 = "segue_minerio", x25["ccee"] or e25  # carga inteira da empresa (o ouro do concentrado de Chapada incluso)
    elif x24 and x24["e"] and x25["e"] and abs(x25["t"] / x24["t"] - 1) > MUDANCA_MIN:
        b = (x24["e"] - x25["e"]) / (x24["t"] - x25["t"])
        a = x25["e"] - b * x25["t"]
        if a >= 0 and b >= 0:
            modelo, a_fixo, b_var = "fixo_variavel", a, b
    if b_var is None and modelo == "proporcional":
        b_var = e25 / x25["t"] if x25["t"] else 0.0
    serie = {}
    for cen in CENARIOS:
        idx = indice_serie(op["indice"][cen])
        if op.get("tendencia_previsao1"):  # padrão desde 01/12/2026: a taxa da previsão 1 do Squad 2 (a curva curada vira sensibilidade)
            idx = {ano: (1 + TAXA_PREVISAO1[op["minerais"][0]]) ** (ano - ANO0) for ano in ANOS}
        idx_e = indice_serie(op["energia_segue_minerio"]["indice"][cen]) if modelo == "segue_minerio" else None
        pts = []
        for ano in ANOS:
            t = x25["t"] * idx[ano]
            if ano == ANO0:
                e = e25
            elif modelo == "segue_minerio":
                e = e25 * com_ganho(cen, ano, 1.0, idx_e[ano]) if idx[ano] > 0 else 0.0
            elif modelo == "fixo_variavel":
                e = (a_fixo + b_var * com_ganho(cen, ano, x25["t"], t)) if idx[ano] > 0 else 0.0
            else:
                e = b_var * com_ganho(cen, ano, x25["t"], t)
            pts.append(dict(ano=ano, indice=round(idx[ano], 4), producao_t=round(t, 3), energia_mwh=round(e, 1)))
        serie[cen] = pts
    nivel_a.append(dict(
        id=op["id"], nome=op["nome"], empresa=x25["empresa"], cnpj_raiz=op["cnpj_raiz"], minerais=op["minerais"], mineral=princ[1],
        metalurgia=op["metalurgia"], curva=op["curva"], justificativa=op["justificativa"],
        fontes=[dict(id=f, nome=FONTES[f]["nome"], url=FONTES[f]["url"]) for f in op["fontes"]],
        base_2025=dict(base=x25["base"], producao_t=round(x25["t"], 3), energia_mwh=round(e25, 1),
                       coeficiente_mwh_t=round(e25 / x25["t"], 6) if x25["t"] else None, origem=x25["origem"]),
        base_publicada=op.get("indice_base_publicada"),
        energia_modelo=modelo, energia_fixa_mwh=round(a_fixo, 1) if modelo == "fixo_variavel" else None,
        energia_variavel_mwh_t=round(b_var, 6) if b_var is not None else None, serie=serie))

# ------------------------------------------------------------------------------------------------------- nível B (grupos)
G = P["grupos"]


def grupo_de(nome, m):
    if cimenteira(nome):
        return "construcao"
    if m in G["agro"]:
        return "agro"
    if m in G["construcao"]:
        return "construcao"
    return "demais"


def indice_grupo(g, cen, ano):
    c = P["cenarios"][cen]
    if ano == ANO0:
        return 1.0
    if g == "agro":
        return (1 + c["agro_anual"]) ** (ano - ANO0)
    if g == "construcao":
        return (1 + c["construcao_anual"]) ** (ano - ANO0)
    return c["demais"]


grupos = defaultdict(lambda: dict(empresas=0, t=0.0, e=0.0, e_obs=0.0, sem_e_t=0.0, cimento_excluido=0.0, origens=defaultdict(int),
                                  serie={c: defaultdict(lambda: [0.0, 0.0]) for c in CENARIOS}))
cimento_excluido = estimado_sem_base = 0.0
for (cid, m), x in sorted(ops25.items()):
    if (cid, m) in usados:
        continue
    g = grupo_de(x["empresa"], m)
    k = (g, m, x["base"])
    G_ = grupos[k]
    G_["empresas"] += 1
    G_["t"] += x["t"]
    if cimenteira(x["empresa"]):
        # só a lavra: coeficiente médio do mineral (empresas de lavra); a carga da fábrica de cimento sai da conta
        coef = media.get((str(ANO0), m)) or media.get((str(ANO0 - 1), m))
        e_real = x["e"] or 0.0
        e25 = coef * x["t"] if coef else 0.0
        cimento_excluido += e_real - e25
        G_["cimento_excluido"] += e_real - e25
        origem = "lavra_coeficiente_medio_do_mineral"
    elif x["e"] is not None:
        e25, coef, origem = x["e"], x["e"] / x["t"] if x["t"] else 0.0, x["origem"]
        if origem.startswith("observada"):
            G_["e_obs"] += e25
    else:
        coef, origem = coeficiente(cid, m)
        e25 = coef * x["t"] if coef else 0.0
        estimado_sem_base += e25
        if not coef:
            G_["sem_e_t"] += x["t"]
    G_["e"] += e25
    G_["origens"][origem] += 1
    for cen in CENARIOS:
        for ano in ANOS:
            i = indice_grupo(g, cen, ano)
            G_["serie"][cen][ano][0] += x["t"] * i
            G_["serie"][cen][ano][1] += e25 * (com_ganho(cen, ano, 1.0, i) if ano > ANO0 else 1.0)

nivel_b = []
for (g, m, b), v in sorted(grupos.items(), key=lambda kv: -kv[1]["e"]):
    nivel_b.append(dict(grupo=g, mineral=m, base=b, empresas=v["empresas"], producao_2025_t=round(v["t"], 3), energia_2025_mwh=round(v["e"], 1),
                        energia_observada_2025_mwh=round(v["e_obs"], 1), producao_sem_coeficiente_t=round(v["sem_e_t"], 3),
                        carga_cimento_excluida_mwh=round(v["cimento_excluido"], 1), origens=dict(v["origens"]),
                        serie={c: [dict(ano=a, producao_t=round(v["serie"][c][a][0], 3), energia_mwh=round(v["serie"][c][a][1], 1)) for a in ANOS]
                               for c in CENARIOS}))

# ------------------------------------------------------------------------------------------------------- totais e conciliação
totais, por_mineral = {}, {}
for cen in CENARIOS:
    tot = {a: dict(ano=a, energia_mwh=0.0, nivel_a_mwh=0.0, nivel_b_mwh=0.0, metalurgia_mwh=0.0) for a in ANOS}
    pm = defaultdict(lambda: [0.0] * len(ANOS))
    for op in nivel_a:
        for i, p in enumerate(op["serie"][cen]):
            tot[p["ano"]]["nivel_a_mwh"] += p["energia_mwh"]
            if op["metalurgia"]:
                tot[p["ano"]]["metalurgia_mwh"] += p["energia_mwh"]
            pm[op["mineral"]][i] += p["energia_mwh"]
    for gr in nivel_b:
        for i, p in enumerate(gr["serie"][cen]):
            tot[p["ano"]]["nivel_b_mwh"] += p["energia_mwh"]
            pm[gr["mineral"]][i] += p["energia_mwh"]
    for t in tot.values():
        t["energia_mwh"] = t["nivel_a_mwh"] + t["nivel_b_mwh"]
    totais[cen] = [{k: (round(v, 1) if isinstance(v, float) else v) for k, v in t.items()} for t in tot.values()]
    por_mineral[cen] = {m: [round(v, 1) for v in s] for m, s in sorted(pm.items(), key=lambda kv: -kv[1][0])}

base_total_25 = sum(x["e"] or 0.0 for x in ops25.values())
chapada = next(o for o in nivel_a if o["energia_modelo"] == "segue_minerio")
chap_par = sum(ops25[k]["e"] or 0.0 for k in ops25 if ops25[k]["cnpj"] == chapada["cnpj_raiz"])
conciliacao = dict(
    base_producao_2025_mwh=round(base_total_25, 1),
    carga_de_fabrica_de_cimento_excluida_mwh=round(-cimento_excluido, 1),
    ouro_do_concentrado_de_chapada_mwh=round(chapada["base_2025"]["energia_mwh"] - chap_par, 1),
    operacoes_sem_energia_na_base_estimadas_mwh=round(estimado_sem_base, 1),
    modelo_2025_mwh=round(totais["referencia"][0]["energia_mwh"], 1))
soma = sum(v for k, v in conciliacao.items() if k != "modelo_2025_mwh")
assert abs(soma - conciliacao["modelo_2025_mwh"]) < 5, (soma, conciliacao)

prev1 = json.loads(PREVISAO1.read_text(encoding="utf-8")) if PREVISAO1.exists() else None
comparacao = None
if prev1:
    comparacao = dict(fonte="public/data/previsao/previsao_v1.json (aba Previsão de demanda, Squad 2)",
                      minerais_previsao1=[m["nome"] for m in prev1["minerais"]],
                      total={c: {str(r["ano"]): r["energia_mwh"] for r in prev1["total"] if r["cenario"] == c1}
                             for c, c1 in (("baixo", "conservador"), ("referencia", "referencia"), ("alto", "expansao"))},
                      energia_2025_previsao1_mwh=round(sum(m["coeficiente"]["mwh_t"] * next((s["producao_t"] for s in m["historico"]["serie"] if s["ano"] == ANO0), 0)
                                                           for m in prev1["minerais"]), 1),
                      bauxita_previsao1_coef_mwh_t=next((m["coeficiente"]["mwh_t"] for m in prev1["minerais"] if "Bauxita" in m["nome"]), None),
                      bauxita_previsao2_coef_mwh_t=round(media.get((str(ANO0), "Alumínio (Bauxita)")) or media.get((str(ANO0 - 1), "Alumínio (Bauxita)")) or 0, 6))

# ------------------------------------------------------------------------------------- etapa 2: projetos novos (scripts/previsao2_novos.py)
PN = json.loads(PREMISSAS_NOVOS.read_text(encoding="utf-8"))
novos = previsao2_novos.calcular(P, PN, REPO, nivel_a, media, por_mineral, ANOS, eficiencia, CENARIOS, ANO0)
# Reposição (projetos ainda não identificados): no histórico, a energia implícita na produção ficou em ~3 TWh de 2016 a 2025 —
# o que entrou compensou o que saiu. A partir de RP["inicio"], repõe-se a fração RP["fator"][cenário] do que falta para os
# vigentes + projetos novos voltarem ao nível de 2025; entra como possível, com o ganho de eficiência de produção nova.
RP = PN["reposicao"]
reposicao = {}
for cen in CENARIOS:
    e25 = totais[cen][0]["energia_mwh"]
    reposicao[cen] = [round(RP["fator"][cen] * max(0.0, e25 - v["energia_mwh"] - n["energia_mwh"]) * eficiencia(cen, v["ano"]), 1)
                      if v["ano"] >= RP["inicio"] else 0.0 for v, n in zip(totais[cen], novos["totais"][cen])]
    for i, n in enumerate(novos["totais"][cen]):
        r = reposicao[cen][i]
        n["reposicao_mwh"] = r
        n["possiveis_mwh"] = round(n["possiveis_mwh"] + r, 1)
        n["energia_mwh"] = round(n["energia_mwh"] + r, 1)
    novos["por_mineral"][cen][RP["rotulo"]] = reposicao[cen]
novos["reposicao"] = dict(regra=PN["regras"]["reposicao"], inicio=RP["inicio"], fator=RP["fator"], rotulo=RP["rotulo"],
                          fonte=RP["fonte"], serie={c: [dict(ano=a, energia_mwh=v) for a, v in zip(ANOS, reposicao[c])] for c in CENARIOS})
# projeção única: cada mineral com vigentes + projetos novos (curados pelo mineral do projeto, cauda pelo mineral do processo)
por_mineral_geral = {}
for cen in CENARIOS:
    soma = {m: list(v) for m, v in por_mineral[cen].items()}
    for m, v in novos["por_mineral"][cen].items():
        base = soma.setdefault(m, [0.0] * len(ANOS))
        soma[m] = [round(x + y, 1) for x, y in zip(base, v)]
    por_mineral_geral[cen] = dict(sorted(soma.items(), key=lambda kv: -kv[1][0]))
totais_geral = {c: [dict(ano=v["ano"], vigentes_mwh=v["energia_mwh"], provaveis_mwh=n["provaveis_mwh"], possiveis_mwh=n["possiveis_mwh"],
                         novos_mwh=n["energia_mwh"], curados_mwh=n["curados_mwh"], cauda_mwh=n["cauda_mwh"], reposicao_mwh=n["reposicao_mwh"],
                         energia_mwh=round(v["energia_mwh"] + n["energia_mwh"], 1)) for v, n in zip(totais[c], novos["totais"][c])] for c in CENARIOS}

# ------------------------------------------------------------------ consumo medido (CCEE) das empresas da projeção, para o gráfico
# Mesmo recorte da projeção: as empresas da base de produção com carga na CCEE em 2025, pelo CNPJ raiz, sem as cimenteiras (a
# projeção conta só a lavra delas, estimada). Mês a mês, com o ano anualizado quando incompleto (2024 começa em abril; 2026 vai até
# o último mês publicado).
CCEE_DIR = REPO / "Squad 1" / "dados" / "CCEE"
raizes_proj = {r["cnpj_raiz"] for r in csv.DictReader(open(BASE / "base_producao_empresa_ano.csv", encoding="utf-8-sig"), delimiter=";")
               if r["ano"] == str(ANO0) and r["energia_ccee_empresa_mwh"] and r["cnpj_raiz"] and not cimenteira(r["empresa"])}
mensal = defaultdict(float)
for arq in sorted(CCEE_DIR.glob("parcela_carga_consumo_*_GO.csv")):
    for r in csv.DictReader(open(arq, encoding="utf-8-sig"), delimiter=";"):
        if r["CNPJ_CARGA"][:8] in raizes_proj:
            mensal[int(r["MES_REFERENCIA"])] += float(r["CONSUMO_TOTAL"] or 0)
por_ano = defaultdict(list)
for m, v in sorted(mensal.items()):
    por_ano[m // 100].append(v)
consumo_observado = dict(
    escopo=(f"Carga na CCEE das {len(raizes_proj)} empresas da projeção com carga própria em {ANO0} (CNPJ raiz), sem as fábricas de cimento; "
            "ano incompleto anualizado pela média dos meses observados."),
    fonte="Squad 1/dados/CCEE/parcela_carga_consumo_*_GO.csv",
    serie=[dict(ano=a, energia_mwh=round(sum(v) / len(v) * 12, 1), observado_mwh=round(sum(v), 1), meses=len(v)) for a, v in sorted(por_ano.items())],
    mensal=[dict(mes=m, energia_mwh=round(v, 1)) for m, v in sorted(mensal.items())])

# ------------------------------------------------------------------ sensibilidade: níquel no ritmo da tendência do Squad 2
# A previsão 1 (Squad 2) projeta o níquel pela taxa composta histórica de 2010–2025 (+3,3% a.a., que inclui a entrada de Barro
# Alto em 2011). Aqui ela substitui a curva curada do níquel em cada cenário, sobre a base medida; o resto não muda. A reposição
# é refeita, porque o níquel a mais diminui o que falta para voltar ao nível de 2025.
sensibilidade_niquel = None
op_ni = next((o for o in nivel_a if o["id"] == "VIG_NIQUEL_BARRO_ALTO"), None)
ni_p1 = next((m for m in (prev1 or {}).get("minerais", []) if m["nome"] == "Níquel"), None)
if op_ni and ni_p1 and op_ni["energia_modelo"] == "proporcional":
    op_ni_p = next(o for o in P["operacoes"] if o["id"] == "VIG_NIQUEL_BARRO_ALTO")
    indice_curado = {cen: indice_serie(op_ni_p["indice"][cen]) for cen in CENARIOS}
    g = float(ni_p1["crescimento_historico"])
    t25, b = op_ni["base_2025"]["producao_t"], op_ni["energia_variavel_mwh_t"]
    serie_s = {}
    for cen in CENARIOS:
        e25 = totais[cen][0]["energia_mwh"]
        pts = []
        for i, (v, n, p) in enumerate(zip(totais[cen], novos["totais"][cen], op_ni["serie"][cen])):
            a = v["ano"]
            t_s = t25 * indice_curado[cen][a]  # a alternativa é a curva curada (platô de Barro Alto)
            delta = (b * com_ganho(cen, a, t25, t_s) - p["energia_mwh"]) if a > ANO0 else 0.0
            sem_rep = v["energia_mwh"] + n["energia_mwh"] - n["reposicao_mwh"] + delta
            rep = RP["fator"][cen] * max(0.0, e25 - sem_rep) * eficiencia(cen, a) if a >= RP["inicio"] else 0.0
            pts.append(dict(ano=a, energia_mwh=round(sem_rep + rep, 1), niquel_mwh=round(p["energia_mwh"] + delta, 1),
                            niquel_t=round(t_s, 1), diferenca_mwh=round(sem_rep + rep - totais_geral[cen][i]["energia_mwh"], 1)))
        serie_s[cen] = pts
    sensibilidade_niquel = dict(
        taxa_anual=round(g, 6), fonte="public/data/previsao/previsao_v1.json — Níquel, crescimento_historico (" + str(ni_p1.get("janela_tendencia")) + ", "
        + str(ni_p1.get("metodo_tendencia")) + ")",
        nota=("Desde 01/12/2026, a projeção usa para o níquel a taxa da previsão 1 do Squad 2 (+3,3% a.a., composta de 2010–2025). "
              "A sensibilidade mostra a curva curada anterior: Barro Alto no platô de 2025 (no baixo, Codemin sai em 2031). A taxa do "
              "Squad 2 inclui a entrada de Barro Alto em 2011; de 2015 a 2025 o níquel cresceu 1,3% a.a. e desde 2020 cai."),
        serie=serie_s)

pacote = dict(
    meta=dict(versao="2", built_on=date.today().isoformat(), gerado_por="scripts/build_previsao2_base.py", etapa="projetos vigentes e projetos novos",
              ano_base=ANO0, horizonte=[ANO_I, ANO_F], cenarios=list(CENARIOS),
              fontes_dados=["Squad 1/Bases consolidadas/documentacao/base_producao/base_producao_empresa_ano.csv",
                            "previsao2/premissas_vigentes.json", "previsao2/premissas_novos.json",
                            "Squad 1/Precursores de projetos/probabilidades_2025.csv.gz", "Squad 1/Precursores de projetos/metricas.json",
                            "Squad 1/Precursores de projetos/dados/cfem_go.csv.gz", "Squad 2/modello_reale/parameters/project_maturity_weights.csv"],
              nota=("Energia elétrica que a mineração de Goiás puxa da rede (CCEE), com a metalurgia integrada à mina e sem as fábricas de cimento. "
                    "Não inclui autoprodução (a CMOC gera parte da própria eletricidade).")),
    premissas=dict(cenarios=P["cenarios"], fontes_premissas=P["premissas_fontes"], regras=P["regras"], grupos=G),
    nivel_a=nivel_a, nivel_b=nivel_b, totais=totais, por_mineral=por_mineral, anos=ANOS, conciliacao_2025=conciliacao,
    comparacao_previsao1=comparacao, novos=novos, totais_geral=totais_geral, por_mineral_geral=por_mineral_geral,
    sensibilidade_niquel=sensibilidade_niquel, consumo_observado=consumo_observado)
SAIDA.parent.mkdir(parents=True, exist_ok=True)
SAIDA.write_text(json.dumps(pacote, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

# ------------------------------------------------------------------------------------------------------------- resumo
print(f"nível A: {len(nivel_a)} operações · nível B: {len(nivel_b)} grupos mineral × mercado ({sum(g['empresas'] for g in nivel_b)} empresa-mineral)")
print("conciliação 2025 (MWh):", conciliacao)
for cen in CENARIOS:
    t = {r["ano"]: r for r in totais[cen]}
    print(f"{cen:10s} " + "  ".join(f"{a}: {t[a]['energia_mwh'] / 1e6:5.2f} TWh" for a in (2025, 2026, 2030, 2035, 2040))
          + f"  (metalurgia 2040: {t[2040]['metalurgia_mwh'] / 1e6:.2f} TWh)")
for op in nivel_a:
    r = {p["ano"]: p for p in op["serie"]["referencia"]}
    print(f"  {op['id']:24s} {op['energia_modelo']:14s} 2025 {r[2025]['energia_mwh'] / 1e3:7.1f} GWh  2030 {r[2030]['energia_mwh'] / 1e3:7.1f}  2040 {r[2040]['energia_mwh'] / 1e3:7.1f}")
if comparacao:
    print(f"previsão 1 (referência): 2027 {comparacao['total']['referencia'].get('2027', 0) / 1e6:.2f} TWh, 2040 {comparacao['total']['referencia'].get('2040', 0) / 1e6:.2f} TWh; "
          f"2025 implícito {comparacao['energia_2025_previsao1_mwh'] / 1e6:.2f} TWh")
ca = novos["cauda"]
print(f"etapa 2 — cauda: {ca['processos_pontuados']:,} processos pontuados, inícios esperados até 2030 {ca['inicios_ate_2030']:.0f} "
      f"(somam energia: {ca['por_motivo'].get('soma', {}).get('inicios_ate_2030', 0):.1f}); fatores baixo/alto {ca['fatores']['baixo']} / {ca['fatores']['alto']}")
for pr in novos["projetos"]:
    print(f"  {pr['id']:12s} {pr['maturidade']:9s} pesos {pr['pesos']}  plena {pr['energia_plena_mwh'] / 1e3:6.1f} GWh  ML {pr['ml']}")
for cen in CENARIOS:
    t = {r["ano"]: r for r in totais_geral[cen]}
    print(f"{cen:10s} com novos " + "  ".join(f"{a}: {t[a]['energia_mwh'] / 1e6:5.2f} TWh (prováveis {t[a]['provaveis_mwh'] / 1e3:4.0f} GWh, "
                                              f"possíveis {t[a]['possiveis_mwh'] / 1e3:4.0f} GWh)" for a in (2030, 2035, 2040)))
print(f"SALVO: {SAIDA} ({SAIDA.stat().st_size / 1e3:.0f} kB)")
