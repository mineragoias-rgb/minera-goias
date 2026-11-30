"""Painel processo × ano para prever o início da produção mineral em Goiás.

    python -E -P painel.py

Para cada ano t de 2006 a 2025 e cada processo de Goiás "em risco" no fim de t (protocolado até t, ainda sem CFEM, não encerrado),
mede as variáveis com o que se sabia até 31/12/t e o rótulo: primeiro recolhimento de CFEM em t+1..t+3 (y3) e em t+1..t+5 (y5).
Os rótulos de t > 2022 (y3) e t > 2020 (y5) ficam incompletos e só servem para pontuar o presente.
Lê o recorte de Goiás em ../dados (recorte_go.py) e o SIGMINE de Squad 1/Dados brutos; grava o painel em
<tempdir>/minera_precursores/painel.pkl (~240 MB, fora do repositório).
"""
import csv
import math
import re
import sys
import unicodedata
import zipfile
import io
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd

import tempfile
AQUI = Path(__file__).resolve().parents[1]
REPO = AQUI.parents[1]
G = AQUI / "dados"
SCM = G / "dicionarios"
P = Path(tempfile.gettempdir()) / "minera_precursores"
P.mkdir(exist_ok=True)
ANOS = range(2006, 2026)


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", str(s)) if unicodedata.category(c) != "Mn").upper()


def canon_ds(ds):  # "812.827/1976" -> "812827/1976"
    m = re.match(r"(\d+)\.?(\d*)/(\d{4})", ds)
    return f"{int(m.group(1) + m.group(2)):06d}/{m.group(3)}" if m else ds


# ------------------------------------------------------------------------------------------------ dicionários
evento_nome = {r["IDEvento"]: sem_acento(r["DSEvento"]) for r in csv.DictReader(open(SCM / "Evento.txt", encoding="cp1252", errors="replace"), delimiter=";")}
subs_nome = {r["IDSubstancia"]: sem_acento(r["NMSubstancia"] if "NMSubstancia" in r else list(r.values())[1])
             for r in csv.DictReader(open(SCM / "Substancia.txt", encoding="cp1252", errors="replace"), delimiter=";")}
tipo_req = {r["IDTipoRequerimento"]: sem_acento(list(r.values())[1]) for r in csv.DictReader(open(SCM / "TipoRequerimento.txt", encoding="cp1252", errors="replace"), delimiter=";")}

# categorias de evento (regex sobre a descrição sem acento)
CAT = [
    ("alvara", r"ALVARA DE PESQUISA \d+ ANOS? PUBL|ALVARA PESQUISA PROVENIENTE|ALVARA RENOVACAO"),
    ("inicio_pesq", r"INICIO DE PESQUISA COMUNICADO"),
    ("tah_paga", r"TAH - PAGAMENTO EFETUADO|TAH - PAGAMENTO PARCELA"),
    ("tah_problema", r"TAH - (AUTO INFRACAO|MULTA APLICADA|NOTIFICACAO|DECLARACAO CADUCIDADE|INSTAURA)|COBRANCA TAH"),
    ("rel_final", r"RELATORIO PESQ(UISA)? FINAL PROTOC|RELATORIO FINAL PESQUISA (POSITIVO|NEGATIVO) PROTOC"),
    ("rel_positivo", r"RELATORIO FINAL PESQUISA POSITIVO"),
    ("rel_negativo", r"RELATORIO FINAL PESQUISA NEGATIVO|RELATORIO PESQUISA NAO APROVADO"),
    ("rel_aprovado", r"RELATORIO PESQUISA APROVADO"),
    ("req_lavra", r"REQ LAV/REQUERIMENTO LAVRA PROTOC|REQUERIMENTO LAVRA PROTOC"),
    ("pae", r"\bPAE\b"),
    ("lic_amb", r"LICENCA AMBIENTAL"),
    ("lic_operacao", r"LICENCA AMBIENTAL OPERACAO|LICENCA DE OPERACAO"),
    ("lic_instalacao", r"LICENCA AMBIENTAL INSTALACAO|LICENCA DE INSTALACAO"),
    ("guia_req", r"GUIA UTILIZACAO REQUERIMENTO"),
    ("guia_aut", r"GUIA UTILIZACAO AUTORIZADA"),
    ("concessao", r"PORTARIA CONCESSAO DE LAVRA|CONCESSAO DE LAVRA .*PUBL"),
    ("req_licen", r"REQ LICEN/REQUERIMENTO LICENCIAMENTO PROTOC"),
    ("licen_aut", r"REGISTRO DE LICENCA AUTORIZADO"),
    ("plg", r"PERMISSAO LAVRA GARIMPEIRA PUBL"),
    ("registro_ext", r"REGISTRO DE EXTRACAO .*PUBL|REGISTRO EXTRACAO .*PUBL"),
    ("cessao", r"CESSAO (TOTAL|PARCIAL).*(APROVADA|EFETIVADA)"),
    ("sigilo", r"SIGILO INFORMACAO MINERARIA"),
    ("edital", r"EDITAL|LEILAO|DISPONIBILIDADE PARA PESQUISA|PRIORITARIO"),
    ("prorroga_lavra", r"PRORROGACAO INICIO LAVRA"),
    ("reavalia_reserva", r"REAVALIACAO RESERVA"),
    ("ral", r"\bRAL\b.*APRESENTADO"),
    ("exigencia", r"EXIGENCIA|AUTO INFRACAO|MULTA"),
    ("encerra", r"BAIXA TRANSCRICAO|RENUNCIA .*HOMOLOGADA|ARQUIVAMENTO PROCESSO|DECLARA CADUC|CADUCIDADE .*PUBL$|INDEFERIMENTO|DESISTENCIA .*HOMOLOGADA|CANCELAD|DECLARADO NULO|AREA LIVRE|PROCESSO DESTRUIDO|TORNA S/EFEITO ALVARA"),
]
CATRE = [(c, re.compile(rx)) for c, rx in CAT]
cat_de = {}
for i, d in evento_nome.items():
    cat_de[i] = [c for c, rx in CATRE if rx.search(d)]

# ------------------------------------------------------------------------------------------------ processos e eventos
proc = pd.read_csv(G / "processos.csv.gz", sep=";", dtype=str)
proc["p"] = proc["DSProcesso"].map(canon_ds)
proc["protocolo"] = pd.to_datetime(proc["DTProtocolo"], errors="coerce").dt.year
proc["area"] = pd.to_numeric(proc["QTAreaHA"].str.replace(",", "."), errors="coerce").fillna(0)
proc["tipo"] = proc["IDTipoRequerimento"].map(tipo_req).fillna("")
P_ = proc.set_index("p")

ev = pd.read_csv(G / "eventos.csv.gz", sep=";", dtype=str)
ev["p"] = ev["DSProcesso"].map(canon_ds)
ev["ano"] = pd.to_datetime(ev["DTEvento"], errors="coerce").dt.year
ev = ev.dropna(subset=["ano"])
ev["ano"] = ev["ano"].astype(int)
linhas = []
for p, i, a in zip(ev["p"], ev["IDEvento"], ev["ano"]):
    for c in cat_de.get(i, ()):
        linhas.append((p, c, a))
EC = pd.DataFrame(linhas, columns=["p", "cat", "ano"])
primeiro = EC.groupby(["p", "cat"])["ano"].min().unstack()          # primeiro ano de cada categoria
ultimo = EC.groupby(["p", "cat"])["ano"].max().unstack()
cont = EC.groupby(["p", "cat", "ano"]).size()                         # contagem por ano
nev = ev.groupby(["p", "ano"]).size()                                 # todos os eventos por ano
print("processos:", len(proc), "eventos categorizados:", len(EC))

# ------------------------------------------------------------------------------------------------ CFEM: início da produção
cf = pd.read_csv(G / "cfem_go.csv.gz", sep=";", dtype={"processo": str})
cf = cf[cf["valor"] > 0]
inicio = cf.groupby("processo")["ano"].min()
print("processos com CFEM:", len(inicio), "primeiro ano por processo (contagem):", inicio.value_counts().sort_index().to_dict())

# ------------------------------------------------------------------------------------------------ substância e grupo
sb = pd.read_csv(G / "substancias.csv.gz", sep=";", dtype=str)
sb["p"] = sb["DSProcesso"].map(canon_ds)
sb["nome"] = sb["IDSubstancia"].map(subs_nome).fillna("")
principal = sb.groupby("p")["nome"].first()
AGREG = ("AREIA", "CASCALHO", "BRITA", "ARGILA", "SAIBRO", "GRANITO", "BASALTO", "QUARTZITO", "GNAISSE", "CASCALH", "ROCHA")
CALC = ("CALCARIO", "DOLOMITO", "MARMORE")
METAL = ("OURO", "COBRE", "NIQUEL", "NIOBIO", "FOSFATO", "TERRAS RARAS", "MANGANES", "FERRO", "AMIANTO", "BAUXITA", "COBALTO",
         "PRATA", "TITANIO", "VERMICULITA", "ESTANHO", "TANTAL", "LITIO", "GRAFITA", "DIAMANTE", "ESMERALDA", "MONAZITA", "BARIO", "ZINCO", "CHUMBO")


def grupo(s):
    s = s or ""
    if any(a in s for a in METAL):
        return "metal_critico"
    if any(a in s for a in CALC):
        return "calcario"
    if "AGUA" in s:
        return "agua"
    if any(a in s for a in AGREG):
        return "agregado"
    return "outro"


grupo_de = principal.map(grupo)

# ------------------------------------------------------------------------------------------------ titular
ti = pd.read_csv(G / "titulares.csv.gz", sep=";", dtype=str)
ti["p"] = ti["DSProcesso"].map(canon_ds)
ti["ini"] = pd.to_datetime(ti["DTInicioVigencia"], errors="coerce").dt.year
ti["fim"] = pd.to_datetime(ti["DTFimVigencia"], errors="coerce").dt.year
tit_por_p = ti.sort_values("ini").groupby("p")[["titular", "ini", "fim"]].apply(lambda d: list(d.itertuples(index=False, name=None))).to_dict()


def titular_em(p, t):
    for tt, a, b in reversed(tit_por_p.get(p, [])):
        if (pd.isna(a) or a <= t) and (pd.isna(b) or b >= t):
            return tt
    lst = tit_por_p.get(p)
    return lst[-1][0] if lst else ""


# ------------------------------------------------------------------------------------------------ município (vizinhança)
pm = pd.read_csv(G / "municipios.csv.gz", sep=";", dtype=str)
pm["p"] = pm["DSProcesso"].map(canon_ds)
mun_de = pm.groupby("p")["IDMunicipio"].first()

# coordenadas (SIGMINE atual) para distância à mina ativa
import shapefile  # noqa: E402
from shapely.geometry import shape  # noqa: E402
z = zipfile.ZipFile(REPO / "Squad 1" / "Dados brutos" / "ANM - SIGMINE" / "GO.zip")
base = [n[:-4] for n in z.namelist() if n.lower().endswith(".shp")][0]
sf = shapefile.Reader(shp=io.BytesIO(z.read(base + ".shp")), dbf=io.BytesIO(z.read(base + ".dbf")), shx=io.BytesIO(z.read(base + ".shx")), encoding="latin-1")
campos = [f[0] for f in sf.fields[1:]]
coord = {}
for sr in sf.iterShapeRecords():
    rec = dict(zip(campos, sr.record))
    m = re.match(r"(\d+)/(\d{4})", str(rec["PROCESSO"]))
    if not m:
        continue
    try:
        c = shape(sr.shape.__geo_interface__).representative_point()
        coord[f"{int(m.group(1)):06d}/{m.group(2)}"] = (c.x, c.y)
    except Exception:
        pass
print("processos com coordenada (SIGMINE atual):", len(coord))


def dist_min_km(pt, arr):
    if arr is None or not len(arr):
        return np.nan
    lat = np.radians(arr[:, 1]); la0 = math.radians(pt[1])
    dlat = lat - la0; dlon = np.radians(arr[:, 0] - pt[0])
    h = np.sin(dlat / 2) ** 2 + math.cos(la0) * np.cos(lat) * np.sin(dlon / 2) ** 2
    return float((6371 * 2 * np.arcsin(np.sqrt(h))).min())


# ------------------------------------------------------------------------------------------------ painel
enc_ano = primeiro["encerra"] if "encerra" in primeiro else pd.Series(dtype=float)
ult_nao_enc = EC[EC["cat"] != "encerra"].groupby("p")["ano"].max()
cfem_ano = cf.groupby(["processo", "ano"])["valor"].sum()
# titulares que produzem em cada ano (algum processo com CFEM)
prod_tit = defaultdict(set)
for (p, a), v in cfem_ano.items():
    prod_tit[a].add(titular_em(p, a))
grupos_ano = cf.assign(g=cf["processo"].map(grupo_de)).groupby(["g", "ano"])["valor"].sum()

rows = []
procs = list(P_.index)
for t in ANOS:
    produzindo = set(inicio[inicio <= t].index)
    ativos_coord = np.array([coord[p] for p in produzindo if p in coord])
    mun_prod = pd.Series([mun_de.get(p) for p in produzindo]).value_counts().to_dict()
    port_tit = defaultdict(int)
    for p in procs:
        a0 = P_.at[p, "protocolo"]
        if not pd.isna(a0) and a0 <= t:
            port_tit[titular_em(p, t)] += 1
    for p in procs:
        a0 = P_.at[p, "protocolo"]
        if pd.isna(a0) or a0 > t or p in produzindo:
            continue
        e = enc_ano.get(p, np.nan) if len(enc_ano) else np.nan
        u = ult_nao_enc.get(p, np.nan)
        if not pd.isna(e) and e <= t and (pd.isna(u) or u <= e):   # encerrado até t e sem atividade depois
            continue
        ini = inicio.get(p, np.nan)
        r = dict(p=p, t=t, y3=int(not pd.isna(ini) and t < ini <= t + 3), y5=int(not pd.isna(ini) and t < ini <= t + 5),
                 inicio=ini, idade=t - a0, area=P_.at[p, "area"], grupo=grupo_de.get(p, "outro"),
                 tipo_pesq=int("PESQUISA" in P_.at[p, "tipo"]), tipo_licen=int("LICEN" in P_.at[p, "tipo"]),
                 tipo_plg=int("GARIMP" in P_.at[p, "tipo"]), tipo_reg=int("REGISTRO" in P_.at[p, "tipo"]))
        for c in ("alvara", "inicio_pesq", "rel_final", "rel_positivo", "rel_negativo", "rel_aprovado", "req_lavra", "pae", "lic_amb",
                  "lic_operacao", "lic_instalacao", "guia_req", "guia_aut", "concessao", "req_licen", "licen_aut", "plg", "registro_ext",
                  "cessao", "sigilo", "edital", "prorroga_lavra", "reavalia_reserva"):
            a = primeiro.at[p, c] if (p in primeiro.index and c in primeiro.columns) else np.nan
            ok = not pd.isna(a) and a <= t
            r["tem_" + c] = int(ok)
            r["anos_desde_" + c] = (t - a) if ok else -1
        for c, jan in (("tah_paga", 3), ("tah_problema", 3), ("exigencia", 3), ("cessao", 3)):
            r[f"n_{c}_{jan}a"] = int(sum(cont.get((p, c, a), 0) for a in range(t - jan + 1, t + 1)))
        r["n_eventos_2a"] = int(sum(nev.get((p, a), 0) for a in (t - 1, t)))
        r["n_eventos_tot"] = int(sum(nev.get((p, a), 0) for a in range(1930, t + 1)))
        tt = titular_em(p, t)
        r["titular_pf"] = int(tt == "PF")
        r["titular_produz"] = int(tt != "PF" and tt in prod_tit.get(t, set()))
        r["titular_portfolio"] = port_tit.get(tt, 0) if tt != "PF" else 1
        mu = mun_de.get(p)
        r["mun_minas_ativas"] = mun_prod.get(mu, 0) if mu else 0
        r["dist_mina_ativa_km"] = dist_min_km(coord[p], ativos_coord) if p in coord else np.nan
        g = r["grupo"]
        a_ = grupos_ano.get((g, t), 0.0); b_ = grupos_ano.get((g, t - 3), 0.0)
        r["mercado_grupo_cresc3a"] = (a_ / b_ - 1) if b_ > 0 else 0.0
        rows.append(r)
    print(t, "em risco:", sum(1 for x in rows if x["t"] == t), "entradas em 3 anos:", sum(x["y3"] for x in rows if x["t"] == t), flush=True)

df = pd.DataFrame(rows)
df.to_pickle(P / "painel.pkl")
print("painel:", df.shape, "em", P / "painel.pkl")
