# -*- coding: utf-8 -*-
"""Previsão de demanda energética 2 — etapa 2: projetos novos (prováveis e possíveis). Chamado por build_previsao2_base.py.

Duas partes, regras completas em previsao2/premissas_novos.json ("regras"):
  - projetos curados: os grandes do Radar de Projetos com capacidade e cronograma publicados, cada um com o peso da sua maturidade
    (tabela do Squad 2) e a energia de uma operação vigente parecida;
  - cauda: os demais processos de Goiás sem produção em 2025, pela probabilidade de começar a produzir do modelo de precursores
    (Squad 1/Precursores de projetos) × a energia esperada de um entrante, medida em quem começou a produzir em 2006–2022.
Só a biblioteca padrão: roda na mesma esteira dos derivados.
"""
import ast
import csv
import gzip
import json
import re
import unicodedata
from collections import defaultdict
from statistics import mean

CEN2SQ2 = {"baixo": "conservador", "referencia": "referencia", "alto": "expansao"}
ANOS_ML = (2026, 2030)          # o modelo diz quando entra só até aqui (P em até 3 e em até 5 anos, a partir do fim de 2025)
COORTES = (2006, 2022)          # entrantes do passado usados como análogos (primeiro ano com CFEM)
ULTIMO_ANO_CFEM = 2025          # 2026 ainda é ano parcial
MIN_ENTRANTES = 8               # abaixo disso o perfil do mineral usa o do grupo de oferta
GRUPO_OFERTA = "demais"
CATEGORIAS = ("provaveis", "possiveis")
# categoria do projeto novo: possível só o que o Radar chama de POSSÍVEL; expansão, construção, definido e provável são prováveis.
# Na cauda, a classe do modelo: provável (P em 5 anos ≥ 25%) é provável; possível e baixa são possíveis.
categoria_mat = lambda m: "possiveis" if m == "POSSÍVEL" else "provaveis"  # noqa: E731
categoria_ml = lambda classe: "provaveis" if classe == "provável" else "possiveis"  # noqa: E731
FATIA_GRANDE = 0.10             # entrante que passou de 10% da CFEM de Goiás do mineral é projeto grande: entra pela curadoria, não como análogo


def _norm(s):
    s = "".join(c for c in unicodedata.normalize("NFD", str(s or "")) if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", s.upper()).strip()


def _canon(ds):
    m = re.match(r"(\d+)\.?(\d*)/(\d{4})", str(ds))
    return f"{int(m.group(1) + m.group(2)):06d}/{m.group(3)}" if m else str(ds)


def mapa_minerais(script_base1):
    """Substância (CFEM, Cadastro Mineiro) -> mineral da base de produção, pelo mesmo dicionário da base 1 do Squad 1.

    Lê MIN_DEF e RAW2KEY do script como literais (ast), sem executar o pipeline da base."""
    defs = {}
    for n in ast.parse(script_base1.read_text(encoding="utf-8")).body:
        if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name) and n.targets[0].id in ("MIN_DEF", "RAW2KEY"):
            defs[n.targets[0].id] = ast.literal_eval(n.value)
    md, raw = defs["MIN_DEF"], defs["RAW2KEY"]

    def nome(chave):
        if not chave or chave not in md:
            return None
        pai = md[chave][2]
        return md[pai][0] if pai and pai in md else md[chave][0]
    return {k: nome(v) for k, v in raw.items()}


def _ler_gz(caminho):
    with gzip.open(caminho, "rt", encoding="utf-8", newline="") as f:
        yield from csv.DictReader(f, delimiter=";")


def calcular(P, PN, REPO, nivel_a, media, por_mineral, anos, eficiencia, cenarios, ano0):
    """Devolve o bloco 'novos' do previsao2.json e as séries anuais de energia dos novos por cenário."""
    pasta = REPO / "Squad 1" / "Precursores de projetos"
    met = json.loads((pasta / "metricas.json").read_text(encoding="utf-8"))
    sub2min = mapa_minerais(REPO / "Squad 1" / "Bases consolidadas" / "base_consolidada_work" / "scripts" / "build_base1_mineral_ano.py")
    mineral_de = lambda s: sub2min.get(_norm(s))  # noqa: E731
    pesos = {r["maturidade"]: {c: float(r[CEN2SQ2[c]]) for c in cenarios}
             for r in csv.DictReader(open(REPO / "Squad 2" / "modello_reale" / "parameters" / "project_maturity_weights.csv", encoding="utf-8-sig"))}
    G = P["grupos"]
    # rochas para revestimento e brita são construção também quando a ANM as classifica como "Rochas Ornamentais - Outras"
    grupo_prev = lambda m: ("agro" if m in G["agro"] else "construcao" if m in G["construcao"] or m.startswith("Rochas")  # noqa: E731
                            else GRUPO_OFERTA)
    # tamanho do mercado de cada mineral em energia: o maior ano dos vigentes em 2025–2030 (referência), para não medir pelo ano de
    # rampa (a Serra Verde produziu 326 t em 2025 e chega a 6.450 t em 2028)
    E25 = {m: max(v[:6]) for m, v in por_mineral["referencia"].items()}
    op = {o["id"]: o for o in nivel_a}
    fontes_todas = {**P["fontes"], **PN["fontes"]}

    # titulares cujo plano já está contado: curva própria no nível A, projeto curado ou acompanhado
    excl_titular = {o["cnpj_raiz"] for o in P["operacoes"]} | {x["cnpj_raiz"] for x in PN["projetos"] + PN["acompanhados"] if x.get("cnpj_raiz")}

    # ------------------------------------------------------------------------------------- probabilidades de 2025 (modelo)
    cand = []
    for r in _ler_gz(pasta / "probabilidades_2025.csv.gz"):
        cand.append(dict(processo=r["processo"], grupo_ml=r["grupo"], substancia=r["substancia"], municipio=r["municipio"],
                         titular=r["titular_cnpj_raiz"], p3=float(r["p_inicio_3_anos"]), p5=float(r["p_inicio_5_anos"]), classe=r["classe_modelo"],
                         mineral=mineral_de(r["substancia"])))

    def nota_ml(cnpj=None, processos=None):
        ps = [c for c in cand if (cnpj and c["titular"] == cnpj) or (processos and c["processo"] in processos)]
        if not ps:
            return None
        top = max(ps, key=lambda c: c["p5"])
        return dict(processos=len(ps), p5_max=round(top["p5"], 4), p3_max=round(max(c["p3"] for c in ps), 4), classe=top["classe"],
                    processo_top=top["processo"], inicios_esperados_ate_2030=round(sum(c["p5"] for c in ps), 2))

    # ------------------------------------------------------------------------------------------------- projetos curados
    def energia_curado(pr, t, ano):
        if t <= 0:
            return 0.0
        e = pr["energia"]
        if e["regra"] == "coeficiente_da_operacao":
            o = op[e["operacao"]]
            coef = o["base_2025"]["energia_mwh"] / e["producao_publicada_2025"]
            return coef * t
        if e["regra"] == "fixo_variavel_da_operacao":
            o = op[e["operacao"]]
            return (o["energia_fixa_mwh"] or 0.0) + o["energia_variavel_mwh_t"] * t
        if e["regra"] == "media_do_mineral":
            return (media.get((str(ano0), pr["mineral"])) or media[(str(ano0 - 1), pr["mineral"])]) * t
        raise SystemExit(f"{pr['id']}: regra de energia desconhecida {e['regra']}")

    def coef_texto(pr):
        e = pr["energia"]
        if e["regra"] == "coeficiente_da_operacao":
            o = op[e["operacao"]]
            return dict(regra=e["regra"], operacao=o["nome"], coeficiente_mwh_por_unidade=round(o["base_2025"]["energia_mwh"] / e["producao_publicada_2025"], 4),
                        unidade=e["unidade_publicada"])
        if e["regra"] == "fixo_variavel_da_operacao":
            o = op[e["operacao"]]
            return dict(regra=e["regra"], operacao=o["nome"], fixo_mwh=o["energia_fixa_mwh"], variavel_mwh_t=o["energia_variavel_mwh_t"])
        return dict(regra=e["regra"], coeficiente_mwh_t=round(media.get((str(ano0), pr["mineral"])) or media[(str(ano0 - 1), pr["mineral"])], 1))

    projetos = []
    curados = {c: [0.0] * len(anos) for c in cenarios}
    por_cat = {c: {k: [0.0] * len(anos) for k in CATEGORIAS} for c in cenarios}  # curados + cauda, por categoria
    por_min = {c: defaultdict(lambda: [0.0] * len(anos)) for c in cenarios}       # curados + cauda, por mineral (entra na projeção única)
    for pr in PN["projetos"]:
        prod = {int(a): float(v) for a, v in pr["producao"]["anos"].items()}
        w = pesos[pr["maturidade"]]
        bruto = {a: energia_curado(pr, prod.get(a, 0.0), a) for a in anos}  # sem peso nem eficiência
        serie = {}
        for c in cenarios:
            pts = []
            for i, a in enumerate(anos):
                e = bruto[a] * w[c] * (eficiencia(c, a) if a > ano0 else 1.0)
                curados[c][i] += e
                por_min[c][pr["mineral"]][i] += e
                por_cat[c][categoria_mat(pr["maturidade"])][i] += e
                pts.append(dict(ano=a, producao=round(prod.get(a, 0.0), 4), energia_mwh=round(e, 1)))
            serie[c] = pts
        projetos.append(dict(
            id=pr["id"], nome=pr["nome"], radar=pr["radar"], empresa=pr["empresa"], cnpj_raiz=pr["cnpj_raiz"], mineral=pr["mineral"],
            maturidade=pr["maturidade"], categoria=categoria_mat(pr["maturidade"]), pesos=w, unidade=pr["producao"]["unidade"], coproduto=pr.get("coproduto"),
            inicio=min(prod), fim=max(prod), capacidade=max(prod.values()), energia_plena_mwh=round(max(bruto.values()), 1),
            energia=coef_texto(pr), justificativa=pr["justificativa"], ml=nota_ml(cnpj=pr["cnpj_raiz"]),
            fontes=[dict(id=f, nome=fontes_todas[f]["nome"], url=fontes_todas[f]["url"]) for f in pr["fontes"]], serie=serie))
    acompanhados = [dict(id=x["id"], nome=x["nome"], empresa=x["empresa"], mineral=x["mineral"], maturidade=x["maturidade"],
                         peso_referencia=pesos.get(x["maturidade"], {}).get("referencia"), motivo=x["motivo"], nota=x["nota"],
                         ml=nota_ml(cnpj=x.get("cnpj_raiz"), processos=x.get("processos"))) for x in PN["acompanhados"]]

    # ------------------------------------------------------------------- cauda: energia esperada de um entrante, pelo passado
    cfem = defaultdict(lambda: defaultdict(float))   # processo -> (mineral, ano) -> R$
    total = defaultdict(float)                        # (mineral, ano) -> R$ de Goiás
    for r in _ler_gz(pasta / "dados" / "cfem_go.csv.gz"):
        a, v, m = int(r["ano"]), float(r["valor"]), mineral_de(r["substancia"])
        if a > ULTIMO_ANO_CFEM or v <= 0 or m is None:
            continue
        cfem[r["processo"]][(m, a)] += v
        total[(m, a)] += v
    ultimo_titular = {}
    for r in _ler_gz(pasta / "dados" / "titulares.csv.gz"):
        p = _canon(r["DSProcesso"])
        if p not in ultimo_titular or (r["DTInicioVigencia"] or "") >= ultimo_titular[p][0]:
            ultimo_titular[p] = (r["DTInicioVigencia"] or "", r["titular"])
    vida = anos[-1] - ANOS_ML[0] + 1  # anos de vida que cabem no horizonte (15: quem entra em 2026 chega a 2040)
    fatias = defaultdict(lambda: defaultdict(list))   # mineral -> k -> [fatia do entrante na CFEM do mineral no ano k de vida]
    n_entrantes, n_grandes = defaultdict(int), defaultdict(int)
    for p, d in cfem.items():
        ini = min(a for (_, a) in d)
        if not COORTES[0] <= ini <= COORTES[1] or ultimo_titular.get(p, ("", ""))[1] in excl_titular:
            continue
        por_m = defaultdict(float)
        for (m, a), v in d.items():
            por_m[m] += v
        m = max(por_m, key=por_m.get)
        if grupo_prev(m) != GRUPO_OFERTA or not E25.get(m) or m == "Amianto":
            continue
        fat = [d.get((m, a), 0.0) / total[(m, a)] if total.get((m, a)) else 0.0 for a in range(ini, min(ini + vida, ULTIMO_ANO_CFEM + 1))]
        if max(fat) > FATIA_GRANDE:
            n_grandes[m] += 1
            continue
        n_entrantes[m] += 1
        for k, f in enumerate(fat, 1):
            fatias[m][k].append(f)

    def perfil_de(listas):
        """Fatia esperada por ano de vida (média com abandono = 0); depois do último ano com amostra suficiente, fica constante."""
        out, ult = [], 0.0
        for k in range(1, vida + 1):
            xs = listas.get(k, [])
            if len(xs) >= MIN_ENTRANTES:
                ult = mean(xs)
            out.append(ult)
        return out
    grupo_listas = defaultdict(list)
    for m, ks in fatias.items():
        for k, xs in ks.items():
            grupo_listas[k].extend(xs)
    perfil_grupo = perfil_de(grupo_listas)  # fatia (sem unidade): vale para qualquer mineral de oferta, vezes a energia dele
    perfis = {m: (perfil_de(ks), "mineral") if n_entrantes[m] >= MIN_ENTRANTES else (perfil_grupo, "grupo") for m, ks in fatias.items()}

    # -------------------------------------------------------------------------- cauda: quem entra e quando (2026–2030)
    motivo = lambda c: ("amianto" if c["mineral"] == "Amianto" else "titular_contado" if c["titular"] in excl_titular  # noqa: E731
                        else "sem_mineral" if c["mineral"] is None and c["grupo_ml"] not in ("agregado", "calcario")
                        else "mercado" if c["mineral"] is None or grupo_prev(c["mineral"]) != GRUPO_OFERTA
                        else "sem_coeficiente" if not E25.get(c["mineral"]) else "soma")
    entradas = defaultdict(lambda: defaultdict(float))  # mineral -> ano -> inícios esperados
    entradas_cat = defaultdict(lambda: defaultdict(float))  # (mineral, categoria) -> ano -> inícios esperados
    contagem = defaultdict(lambda: dict(processos=0, ate_2028=0.0, ate_2030=0.0))
    for c in cand:
        c["motivo"] = motivo(c)
        k = contagem[c["motivo"]]
        k["processos"] += 1
        k["ate_2028"] += c["p3"]
        k["ate_2030"] += c["p5"]
        if c["motivo"] != "soma":
            continue
        p3, p5 = min(c["p3"], 0.999999), min(max(c["p5"], c["p3"]), 0.999999)
        h1 = 1 - (1 - p3) ** (1 / 3)
        q = (p5 - p3) / (1 - p3)
        h2 = 1 - (1 - q) ** 0.5
        q_ano = {a: (1 - h1) ** j * h1 for j, a in enumerate(range(2026, 2029))}
        q_ano[2029] = (1 - p3) * h2
        q_ano[2030] = (1 - p3) * (1 - h2) * h2
        for a, v in q_ano.items():
            entradas[c["mineral"]][a] += v
            entradas_cat[(c["mineral"], categoria_ml(c["classe"]))][a] += v

    # os dois modelos: o de 5 anos previu acima do observado no teste (razão 0,61–0,74), e o cenário baixo leva isso em conta
    razoes = [x["razao"] for a in ("y3", "y5") for x in met[a]["por_ano"] if x.get("razao")]
    fator = dict(baixo=round(min(razoes), 3), referencia=1.0, alto=round(max(razoes), 3))
    cauda_serie = {c: [0.0] * len(anos) for c in cenarios}
    cauda_cat = {c: {k: [0.0] * len(anos) for k in CATEGORIAS} for c in cenarios}
    cauda_entradas = {c: defaultdict(float) for c in cenarios}
    por_mineral_cauda = []
    for m, ent in sorted(entradas.items(), key=lambda kv: -sum(kv[1].values())):
        fat, origem = perfis.get(m, (perfil_grupo, "grupo"))
        perfil = [f * E25[m] for f in fat]  # MWh de um entrante por ano de vida
        e_m = defaultdict(float)
        for cat in CATEGORIAS:
            ent_c = entradas_cat.get((m, cat))
            if not ent_c:
                continue
            media_fluxo = mean(ent_c[a] for a in range(ANOS_ML[0], ANOS_ML[1] + 1))
            for c in cenarios:
                fluxo = {a: (ent_c[a] if a <= ANOS_ML[1] else (0.0 if c == "baixo" else media_fluxo)) * fator[c] for a in anos if a > ano0}
                for a, n in fluxo.items():
                    cauda_entradas[c][a] += n
                for i, a in enumerate(anos):
                    e = sum(n * perfil[a - s] for s, n in fluxo.items() if s <= a) * (eficiencia(c, a) if a > ano0 else 1.0)
                    cauda_serie[c][i] += e
                    cauda_cat[c][cat][i] += e
                    por_cat[c][cat][i] += e
                    e_m[(c, a)] += e
                    por_min[c][m][i] += e
        por_mineral_cauda.append(dict(
            mineral=m, processos=sum(1 for c in cand if c["motivo"] == "soma" and c["mineral"] == m),
            inicios_ate_2028=round(sum(ent[a] for a in (2026, 2027, 2028)), 2), inicios_ate_2030=round(sum(ent[a] for a in range(2026, 2031)), 2),
            perfil_origem=origem, entrantes_historicos=n_entrantes.get(m, 0), entrantes_grandes_excluidos=n_grandes.get(m, 0),
            fatia_ano3=round(fat[2], 5), energia_mineral_mwh=round(E25[m], 1), energia_por_entrante_ano3_mwh=round(perfil[2], 1),
            energia_por_entrante_ano10_mwh=round(perfil[9], 1),
            energia_mwh={c: {str(a): round(e_m[(c, a)], 1) for a in (2030, 2035, 2040)} for c in cenarios}))

    # municípios e processos de destaque (só número do processo, substância e município — sem titular)
    mun = defaultdict(lambda: [0.0, 0.0, 0])
    for c in cand:
        x = mun[c["municipio"] or "—"]
        x[0 if c["motivo"] == "soma" else 1] += c["p5"]
        x[2] += 1
    municipios = [dict(municipio=k, inicios_oferta_ate_2030=round(v[0], 2), inicios_outros_ate_2030=round(v[1], 2), processos=v[2])
                  for k, v in sorted(mun.items(), key=lambda kv: -(kv[1][0] + kv[1][1]))[:15]]
    top = [dict(processo=c["processo"], substancia=c["substancia"], mineral=c["mineral"], municipio=c["municipio"], p3=c["p3"], p5=c["p5"],
                classe=c["classe"], motivo=c["motivo"]) for c in sorted(cand, key=lambda c: -c["p5"]) if c["motivo"] == "soma"][:30]
    por_grupo_ml = defaultdict(lambda: dict(processos=0, ate_2028=0.0, ate_2030=0.0))
    for c in cand:
        g = por_grupo_ml[c["grupo_ml"]]
        g["processos"] += 1
        g["ate_2028"] += c["p3"]
        g["ate_2030"] += c["p5"]

    y3, y5 = met["y3"], met["y5"]
    cauda = dict(
        modelo=dict(auc_3_anos=y3["modelo_calibrado"]["auc"], top5_3_anos=y3["modelo_calibrado"]["top5"], ap_3_anos=y3["modelo_calibrado"]["ap"],
                    auc_regra_3_anos=y3["regra_etapa"]["auc"], top5_regra_3_anos=y3["regra_etapa"]["top5"],
                    auc_5_anos=y5["modelo_calibrado"]["auc"], top5_5_anos=y5["modelo_calibrado"]["top5"],
                    por_ano_teste=y3["por_ano"], por_ano_teste_5_anos=y5["por_ano"], importancia=y3.get("importancia", [])[:10], fonte=fontes_todas["PRECURSORES"]),
        fatores=fator, processos_pontuados=len(cand),
        inicios_ate_2028=round(sum(c["p3"] for c in cand), 1), inicios_ate_2030=round(sum(c["p5"] for c in cand), 1),
        por_motivo={k: dict(processos=v["processos"], inicios_ate_2028=round(v["ate_2028"], 1), inicios_ate_2030=round(v["ate_2030"], 1)) for k, v in contagem.items()},
        por_grupo_ml={k: dict(processos=v["processos"], inicios_ate_2028=round(v["ate_2028"], 1), inicios_ate_2030=round(v["ate_2030"], 1))
                      for k, v in sorted(por_grupo_ml.items(), key=lambda kv: -kv[1]["ate_2030"])},
        por_mineral=por_mineral_cauda, municipios=municipios, processos_destaque=top,
        entradas={c: [dict(ano=a, inicios=round(cauda_entradas[c][a], 2)) for a in anos if a > ano0] for c in cenarios},
        perfil_grupo_fatia=[round(v, 5) for v in perfil_grupo], entrantes_historicos=sum(n_entrantes.values()),
        entrantes_grandes_excluidos=sum(n_grandes.values()), limite_fatia_grande=FATIA_GRANDE,
        serie={c: [dict(ano=a, energia_mwh=round(v, 1), provaveis_mwh=round(cauda_cat[c]["provaveis"][i], 1),
                         possiveis_mwh=round(cauda_cat[c]["possiveis"][i], 1)) for i, (a, v) in enumerate(zip(anos, cauda_serie[c]))] for c in cenarios})

    totais = {c: [dict(ano=a, curados_mwh=round(curados[c][i], 1), cauda_mwh=round(cauda_serie[c][i], 1),
                       provaveis_mwh=round(por_cat[c]["provaveis"][i], 1), possiveis_mwh=round(por_cat[c]["possiveis"][i], 1),
                       energia_mwh=round(curados[c][i] + cauda_serie[c][i], 1)) for i, a in enumerate(anos)] for c in cenarios}
    por_mineral_novos = {c: {m: [round(v, 1) for v in s] for m, s in sorted(por_min[c].items())} for c in cenarios}
    return dict(regras=PN["regras"], pesos_maturidade=pesos, projetos=projetos, acompanhados=acompanhados, cauda=cauda, totais=totais,
                por_mineral=por_mineral_novos)
