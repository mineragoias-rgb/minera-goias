# -*- coding: utf-8 -*-
"""Recorte de Goiás dos microdados do Cadastro Mineiro (SCM) e da CFEM histórica, para o modelo de precursores.

    python -E -P recorte_go.py <pasta com microdados-scm.zip e CFEM_Arrecadacao.csv>

Os brutos (ANM, dadosabertos.anm.gov.br: SCM/microdados/microdados-scm.zip, ~180 MB, e CFEM/CFEM_Arrecadacao.csv, ~310 MB) ficam fora
do repositório; baixar com o robô ou à mão. Processo de Goiás = tem algum município de Goiás (código IBGE 52xxxxx) em
ProcessoMunicipio. Grava em ../dados/ (compactado, para o importador do site não carregar):
  processos.csv.gz     — Processo.txt dos processos de Goiás (sem dado pessoal)
  eventos.csv.gz       — DSProcesso, IDEvento, DTEvento (sem o texto livre do evento)
  substancias.csv.gz   — substâncias por processo, com vigência
  titulares.csv.gz     — titular por processo e período: só a raiz do CNPJ, ou "PF" (nome e CPF não saem)
  municipios.csv.gz    — municípios de Goiás de cada processo
  cfem_go.csv.gz       — CFEM de Goiás (2003 em diante) por processo, ano e substância
  dicionarios/         — Evento, Substancia, TipoRequerimento, FaseProcesso, Municipio (tabelas de códigos do SCM)
"""
import csv
import gzip
import re
import shutil
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
BRUTOS = Path(sys.argv[1])
SAIDA = Path(__file__).resolve().parents[1] / "dados"
(SAIDA / "dicionarios").mkdir(parents=True, exist_ok=True)
csv.field_size_limit(10 ** 8)
Z = zipfile.ZipFile(BRUTOS / "microdados-scm.zip")


def ler(nome):
    with Z.open(nome) as f:
        import io
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="cp1252", errors="replace", newline=""), delimiter=";")


def gravar(nome, cab, linhas):
    with gzip.open(SAIDA / nome, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(cab)
        n = 0
        for l in linhas:
            w.writerow(l)
            n += 1
    print(f"{nome}: {n:,} linhas")


for d in ("Evento.txt", "Substancia.txt", "TipoRequerimento.txt", "FaseProcesso.txt", "Municipio.txt"):
    with Z.open(d) as fi, open(SAIDA / "dicionarios" / d, "wb") as fo:
        shutil.copyfileobj(fi, fo)

go = defaultdict(list)
for r in ler("ProcessoMunicipio.txt"):
    if r["IDMunicipio"].startswith("52"):
        go[r["DSProcesso"]].append(r["IDMunicipio"])
print("processos de Goiás:", len(go))
gravar("municipios.csv.gz", ["DSProcesso", "IDMunicipio"], ((p, m) for p, ms in go.items() for m in ms))

cab = None
lin = []
for r in ler("Processo.txt"):
    if r["DSProcesso"] in go:
        cab = cab or list(r)
        lin.append([r[c] for c in cab])
gravar("processos.csv.gz", cab, lin)
gravar("eventos.csv.gz", ["DSProcesso", "IDEvento", "DTEvento"],
       ((r["DSProcesso"], r["IDEvento"], r["DTEvento"]) for r in ler("ProcessoEvento.txt") if r["DSProcesso"] in go))
gravar("substancias.csv.gz", ["DSProcesso", "IDSubstancia", "IDTipoUsoSubstancia", "DTInicioVigencia", "DTFimVigencia"],
       ((r["DSProcesso"], r["IDSubstancia"], r["IDTipoUsoSubstancia"], r["DTInicioVigencia"], r["DTFimVigencia"])
        for r in ler("ProcessoSubstancia.txt") if r["DSProcesso"] in go))

rel = [(r["DSProcesso"], r["IDPessoa"], r["DTInicioVigencia"], r["DTFimVigencia"]) for r in ler("ProcessoPessoa.txt")
       if r["DSProcesso"] in go and r["IDTipoRelacao"] == "1"]
pessoas = {x[1] for x in rel}
raiz = {}
for r in ler("Pessoa.txt"):
    if r["IDPessoa"] in pessoas:
        doc = re.sub(r"\D", "", r.get("NRCPFCNPJ") or "")
        raiz[r["IDPessoa"]] = doc[:8] if len(doc) == 14 else "PF"
gravar("titulares.csv.gz", ["DSProcesso", "titular", "DTInicioVigencia", "DTFimVigencia"], ((p, raiz.get(i, "PF"), a, b) for p, i, a, b in rel))

agg = defaultdict(lambda: [0.0, 0])
with open(BRUTOS / "CFEM_Arrecadacao.csv", encoding="cp1252", errors="replace", newline="") as f:
    for r in csv.DictReader(f, delimiter=","):
        if (r.get("UF") or "").strip() != "GO":
            continue
        try:
            p = f"{int(re.sub(r'[^0-9]', '', r['Processo'])):06d}/{int(r['AnoDoProcesso'])}"
        except (ValueError, KeyError):
            continue
        v = float((r.get("ValorRecolhido") or "0").replace(".", "").replace(",", ".") or 0)
        a = agg[(p, int(r["Ano"]), (r.get("Substância") or "").strip())]
        a[0] += v
        a[1] += 1
gravar("cfem_go.csv.gz", ["processo", "ano", "substancia", "valor", "linhas"],
       ([p, a, s, round(v, 2), n] for (p, a, s), (v, n) in sorted(agg.items())))
