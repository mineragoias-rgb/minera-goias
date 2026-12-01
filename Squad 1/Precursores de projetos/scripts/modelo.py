# -*- coding: utf-8 -*-
"""Modelo de precursores do início da produção mineral em Goiás: validação fora do tempo, recalibração e pontuação de 2025.

    python -E -P modelo.py

Lê o painel de painel.py (<tempdir>/minera_precursores/painel.pkl). Grava em ../:
  validacao.md               — desempenho fora do tempo (treino, calibração e teste em anos diferentes), calibração e importância
  metricas.json              — os mesmos números, para testes e para a aba
  probabilidades_2025.csv.gz — cada processo de Goiás ainda sem produção em 2025: P(começar a produzir em até 3 e em até 5 anos),
                               calibradas, com as variáveis principais; titular só pela raiz do CNPJ ou "PF".

Rótulo: primeiro ano com CFEM recolhida pelo processo (ANM, 2003 em diante). Modelo: gradient boosting (scikit-learn), recalibrado
por regressão isotônica num bloco de anos posterior ao do treino.
"""
import json
import sys
import tempfile
import unicodedata
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.inspection import permutation_importance
from sklearn.isotonic import IsotonicRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

sys.stdout.reconfigure(encoding="utf-8")
AQUI = Path(__file__).resolve().parents[1]
DADOS = AQUI / "dados"
P = Path(tempfile.gettempdir()) / "minera_precursores"
df = pd.read_pickle(P / "painel.pkl")
grupo_txt = df["grupo"].copy()
df = pd.get_dummies(df, columns=["grupo"], prefix="g", dtype=int)
NAO = {"p", "t", "y3", "y5", "inicio"}
X_COLS = [c for c in df.columns if c not in NAO]
dist_original = df["dist_mina_ativa_km"].copy()
df["dist_mina_ativa_km"] = df["dist_mina_ativa_km"].fillna(999)
for c in ("area", "dist_mina_ativa_km", "titular_portfolio", "n_eventos_tot", "mun_minas_ativas"):
    df[c] = np.log1p(df[c].clip(lower=0))
GB = dict(max_depth=5, learning_rate=0.05, max_iter=400, l2_regularization=1.0, random_state=0)


def X(d):
    return d[X_COLS].values.astype(float)


def topk(y, p, frac):
    o = np.argsort(-p)[: max(1, int(len(p) * frac))]
    return float(y[o].sum() / max(1, y.sum()))


def etapa(d):  # regra de comparação: a etapa mais avançada alcançada
    return (d["tem_concessao"] * 6 + d["tem_guia_aut"] * 6 + d["tem_licen_aut"] * 6 + d["tem_plg"] * 5 + d["tem_req_lavra"] * 4
            + d["tem_lic_amb"] * 3 + d["tem_rel_aprovado"] * 3 + d["tem_rel_positivo"] * 2 + d["tem_req_licen"] * 2 + d["tem_rel_final"]
            + d["tem_alvara"] * 0.5 + d["idade"] * 1e-3).values


def metr(y, p):
    # a regra da etapa é uma pontuação, não probabilidade: sem Brier para ela
    brier = round(float(brier_score_loss(y, p)), 5) if 0 <= p.min() and p.max() <= 1 else None
    return dict(auc=round(float(roc_auc_score(y, p)), 4), ap=round(float(average_precision_score(y, p)), 4), brier=brier,
                top1=round(topk(y, p, .01), 3), top5=round(topk(y, p, .05), 3), base=round(float(y.mean()), 5), n=int(len(y)), inicios=int(y.sum()))


def calibrado(alvo, tr_max, cal_anos):
    """Modelo treinado até tr_max e regressão isotônica ajustada nas previsões dos anos cal_anos (fora do treino)."""
    tr, ca = df[df["t"] <= tr_max], df[df["t"].isin(cal_anos)]
    gb = HistGradientBoostingClassifier(**GB).fit(X(tr), tr[alvo].values)
    iso = IsotonicRegression(out_of_bounds="clip", y_min=0, y_max=1).fit(gb.predict_proba(X(ca))[:, 1], ca[alvo].values)
    return gb, iso


GRUPOS = ("metal_critico", "calcario", "agregado", "agua", "outro")
metricas, md = {}, []
md += ["# Modelo de precursores do início da produção mineral em Goiás — validação", "",
       "Gerado por `scripts/modelo.py`. Rótulo: primeiro ano com CFEM recolhida pelo processo. Cada linha do painel é um processo de Goiás "
       "ainda sem produção no fim do ano *t*, com o que se sabia até então; o modelo estima a chance de ele começar a produzir nos anos seguintes.",
       "", "Validação **fora do tempo**: treino, calibração e teste em blocos de anos diferentes e nessa ordem.", ""]
for alvo, tr_max, cal, te in (("y3", 2013, range(2014, 2017), range(2017, 2023)), ("y5", 2011, range(2012, 2015), range(2015, 2021))):
    gb, iso = calibrado(alvo, tr_max, cal)
    tst = df[df["t"].isin(te)]
    yte = tst[alvo].values
    p_bruto = gb.predict_proba(X(tst))[:, 1]
    p_cal = iso.predict(p_bruto)
    m = {"regra_etapa": metr(yte, etapa(tst)), "modelo": metr(yte, p_bruto), "modelo_calibrado": metr(yte, p_cal)}
    m["por_grupo"] = {g: metr(yte[(tst["g_" + g] == 1).values], p_cal[(tst["g_" + g] == 1).values]) for g in GRUPOS
                      if "g_" + g in tst and yte[(tst["g_" + g] == 1).values].sum() >= 5}
    q = pd.qcut(p_cal, [0, .5, .8, .9, .95, .99, 1], duplicates="drop")
    cal_t = pd.DataFrame({"q": q, "p": p_cal, "y": yte}).groupby("q", observed=True).agg(previsto=("p", "mean"), observado=("y", "mean"), n=("y", "size"))
    m["calibracao"] = [dict(previsto=round(float(r.previsto), 4), observado=round(float(r.observado), 4), n=int(r.n)) for r in cal_t.itertuples()]
    # inícios previstos (soma das probabilidades) × observados em cada ano do teste: a faixa da razão dá os cenários da cauda
    pa = pd.DataFrame({"t": tst["t"].values, "p": p_cal, "y": yte}).groupby("t").agg(previsto=("p", "sum"), observado=("y", "sum"))
    m["por_ano"] = [dict(t=int(t), previsto=round(float(r.previsto), 1), observado=int(r.observado),
                         razao=round(float(r.observado / r.previsto), 3) if r.previsto else None) for t, r in pa.iterrows()]
    anos = alvo[1]
    md += [f"## Começar a produzir em até {anos} anos", "",
           f"Treino: *t* ≤ {tr_max}. Calibração: *t* = {cal.start}–{cal.stop - 1}. Teste: *t* = {te.start}–{te.stop - 1} "
           f"({len(tst):,} linhas, {int(yte.sum())} inícios, taxa {yte.mean():.2%}).", "",
           "| Modelo | AUC | AP | Brier | Os 1% mais prováveis captam | Os 5% captam |", "|---|---:|---:|---:|---:|---:|"]
    for rot, k in (("Regra: etapa mais avançada", "regra_etapa"), ("Gradient boosting", "modelo"), ("Gradient boosting recalibrado", "modelo_calibrado")):
        x = m[k]
        md.append(f"| {rot} | {x['auc']:.3f} | {x['ap']:.3f} | {'—' if x['brier'] is None else format(x['brier'], '.4f')} | {x['top1']:.0%} | {x['top5']:.0%} |")
    md += ["", "Por grupo de substância (modelo recalibrado):", "", "| Grupo | Inícios no teste | AUC | Os 5% captam |", "|---|---:|---:|---:|"]
    md += [f"| {g} | {x['inicios']} | {x['auc']:.3f} | {x['top5']:.0%} |" for g, x in m["por_grupo"].items()]
    md += ["", "Calibração (faixas de probabilidade prevista):", "", "| Prevista (média) | Observada | Linhas |", "|---:|---:|---:|"]
    md += [f"| {c['previsto']:.2%} | {c['observado']:.2%} | {c['n']:,} |" for c in m["calibracao"]]
    md += ["", "Inícios por ano do teste (soma das probabilidades recalibradas × inícios observados):", "",
           "| Ano *t* | Previstos | Observados | Observados ÷ previstos |", "|---:|---:|---:|---:|"]
    md += [f"| {x['t']} | {x['previsto']:.1f} | {x['observado']} | {x['razao']:.2f} |" for x in m["por_ano"] if x["razao"] is not None]
    md.append("")
    if alvo == "y3":
        imp = permutation_importance(gb, X(tst), yte, scoring="average_precision", n_repeats=3, random_state=0, n_jobs=-1)
        ordem = np.argsort(-imp.importances_mean)[:20]
        m["importancia"] = [dict(variavel=X_COLS[j], queda_ap=round(float(imp.importances_mean[j]), 4)) for j in ordem]
        md += ["Importância (queda da AP no teste quando a variável é embaralhada):", "", "| Variável | Queda da AP |", "|---|---:|"]
        md += [f"| `{x['variavel']}` | {x['queda_ap']:+.4f} |" for x in m["importancia"]]
        md.append("")
    metricas[alvo] = m
    print(alvo, {k: m[k] for k in ("regra_etapa", "modelo", "modelo_calibrado")})

# ------------------------------------------------------------------------------------------------ 2025: modelos finais
agora = df[df["t"] == 2025].copy()
gb3, iso3 = calibrado("y3", 2019, range(2020, 2023))
gb5, iso5 = calibrado("y5", 2017, range(2018, 2021))
agora["p3"] = iso3.predict(gb3.predict_proba(X(agora))[:, 1])
agora["p5"] = np.maximum(iso5.predict(gb5.predict_proba(X(agora))[:, 1]), agora["p3"])  # 5 anos nunca abaixo de 3


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", str(s)) if unicodedata.category(c) != "Mn")


def canon(ds):
    import re
    m = re.match(r"(\d+)\.?(\d*)/(\d{4})", ds)
    return f"{int(m.group(1) + m.group(2)):06d}/{m.group(3)}" if m else ds


subs = pd.read_csv(DADOS / "dicionarios" / "Substancia.txt", sep=";", dtype=str, encoding="cp1252").set_index("IDSubstancia")["NMSubstancia"]
mun = pd.read_csv(DADOS / "dicionarios" / "Municipio.txt", sep=";", dtype=str, encoding="cp1252").set_index("IDMunicipio")["NMMunicipio"]
sb = pd.read_csv(DADOS / "substancias.csv.gz", sep=";", dtype=str)
sb["p"] = sb["DSProcesso"].map(canon)
pm = pd.read_csv(DADOS / "municipios.csv.gz", sep=";", dtype=str)
pm["p"] = pm["DSProcesso"].map(canon)
ti = pd.read_csv(DADOS / "titulares.csv.gz", sep=";", dtype=str)
ti["p"] = ti["DSProcesso"].map(canon)
saida = pd.DataFrame({
    "processo": agora["p"], "grupo": grupo_txt.loc[agora.index],
    "substancia": agora["p"].map(sb.groupby("p")["IDSubstancia"].first().map(subs)),
    "municipio": agora["p"].map(pm.groupby("p")["IDMunicipio"].first().map(mun)),
    "titular_cnpj_raiz": agora["p"].map(ti.groupby("p")["titular"].last()).fillna("PF"),
    "area_ha": np.round(np.expm1(agora["area"]), 1), "idade_anos": agora["idade"],
    "dist_mina_ativa_km": dist_original.loc[agora.index].round(1),
    "eventos_ultimos_2_anos": agora["n_eventos_2a"],
    **{c[4:]: agora[c] for c in ("tem_alvara", "tem_rel_aprovado", "tem_req_lavra", "tem_lic_amb", "tem_guia_req", "tem_guia_aut", "tem_concessao",
                                 "tem_licen_aut", "tem_plg", "tem_cessao", "tem_edital")},
    "titular_ja_produz": agora["titular_produz"],
    "p_inicio_3_anos": agora["p3"].round(4), "p_inicio_5_anos": agora["p5"].round(4)})
saida["classe_modelo"] = np.select([saida["p_inicio_5_anos"] >= 0.25, saida["p_inicio_5_anos"] >= 0.05], ["provável", "possível"], "baixa")
saida = saida.sort_values("p_inicio_5_anos", ascending=False)
saida.to_csv(AQUI / "probabilidades_2025.csv.gz", sep=";", index=False, encoding="utf-8", compression="gzip")
resumo = {g: dict(processos=int((saida["grupo"] == g).sum()), inicios_ate_2028=round(float(saida.loc[saida["grupo"] == g, "p_inicio_3_anos"].sum()), 1),
                  inicios_ate_2030=round(float(saida.loc[saida["grupo"] == g, "p_inicio_5_anos"].sum()), 1)) for g in GRUPOS}
metricas["pontuacao_2025"] = dict(processos=int(len(saida)), inicios_ate_2028=round(float(saida["p_inicio_3_anos"].sum()), 1),
                                  inicios_ate_2030=round(float(saida["p_inicio_5_anos"].sum()), 1), por_grupo=resumo,
                                  classes=saida["classe_modelo"].value_counts().to_dict(),
                                  modelos_finais={"y3": "treino t ≤ 2019, calibração 2020–2022", "y5": "treino t ≤ 2017, calibração 2018–2020"})
md += ["## Pontuação de 2025", "",
       f"{len(saida):,} processos de Goiás ainda sem produção. Inícios esperados (soma das probabilidades): "
       f"**{saida['p_inicio_3_anos'].sum():.0f} até 2028** e **{saida['p_inicio_5_anos'].sum():.0f} até 2030**.", "",
       "| Grupo | Processos | Até 2028 | Até 2030 |", "|---|---:|---:|---:|"]
md += [f"| {g} | {x['processos']:,} | {x['inicios_ate_2028']:.1f} | {x['inicios_ate_2030']:.1f} |" for g, x in resumo.items()]
md += ["", "Classe do modelo: provável = P(5 anos) ≥ 25%; possível = 5% a 25%; baixa = abaixo de 5%.", ""]
(AQUI / "validacao.md").write_text("\n".join(md), encoding="utf-8")
(AQUI / "metricas.json").write_text(json.dumps(metricas, ensure_ascii=False, indent=1), encoding="utf-8")
print("2025:", metricas["pontuacao_2025"])
