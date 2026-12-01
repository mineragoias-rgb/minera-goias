#!/usr/bin/env python3
"""Installed as a root-owned script; executed as the unprivileged project user."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import time
import urllib.request

BASE = Path('/srv/minera-goias')
REPO = BASE / 'repository'
# Versões guardadas em releases/: a que está no ar e as mais recentes, até este total. Cada versão é uma cópia inteira do
# repositório com o próprio venv (centenas de MB) e sai uma por commit no main; sem limpeza, o disco enche e o deploy para.
# A versão no ar antes desta troca nunca sai: é para ela que o deploy.sh volta se a nova falhar depois da troca.
MANTER_VERSOES = 3

def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)

def limpar_versoes(pasta, no_ar, manter):
    """Apaga as versões antigas de `pasta`, guardando `no_ar` (nome da versão no ar) e as mais recentes até `manter` no total.

    Só toca em diretórios reais com nome de commit (40 caracteres hexadecimais); devolve os nomes apagados."""
    if not pasta.is_dir():
        return []
    versoes = [p for p in pasta.iterdir()
               if p.is_dir() and not p.is_symlink() and len(p.name) == 40 and all(c in '0123456789abcdef' for c in p.name)]
    versoes.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    guardar = {no_ar} if no_ar else set()
    for p in versoes:
        if len(guardar) >= manter:
            break
        guardar.add(p.name)
    apagadas = []
    for p in versoes:
        if p.name not in guardar:
            shutil.rmtree(p, ignore_errors=True)
            apagadas.append(p.name)
    return apagadas

if not REPO.exists():
    run('git', 'clone', '--no-checkout', '--single-branch', '--branch', 'main',
        'https://github.com/mineragoias-rgb/minera-goias.git', str(REPO))
run('git', '-C', str(REPO), 'fetch', '--prune', 'origin', 'main')
sha = subprocess.check_output(['git', '-C', str(REPO), 'rev-parse', 'origin/main'], text=True).strip()
assert len(sha) == 40 and all(c in '0123456789abcdef' for c in sha)
target = BASE / 'releases' / sha
current = BASE / 'current'
if current.is_symlink() and current.resolve() == target:
    print('Already deployed', sha)
    raise SystemExit(0)
# Limpa antes de criar a nova: guarda a versão no ar e mais uma (com a nova, ficam MANTER_VERSOES).
for nome in limpar_versoes(BASE / 'releases', current.resolve().name if current.is_symlink() else None, MANTER_VERSOES - 1):
    print('Removed old release', nome)
if target.exists():
    shutil.rmtree(target)
target.mkdir()
archive = BASE / 'source.tar'
archive.unlink(missing_ok=True)  # sobra de uma tentativa interrompida (disco cheio, por exemplo)
run('git', '-C', str(REPO), 'archive', '-o', str(archive), sha)
with tarfile.open(archive) as tf:
    members = tf.getmembers()
    for member in members:
        path = Path(member.name)
        if path.is_absolute() or '..' in path.parts or not (member.isfile() or member.isdir()):
            raise RuntimeError('Only regular repository files/directories are accepted')
    tf.extractall(target, members=members)
archive.unlink()
backend = target / 'Squad 3' / 'backend'
venv = target / '.venv'
run('python3', '-m', 'venv', str(venv))
requirements = target / 'deploy' / 'requirements-vps.txt'
if not requirements.is_file():
    raise RuntimeError('Missing deploy/requirements-vps.txt')
run(str(venv / 'bin/python'), '-m', 'pip', 'install', '--disable-pip-version-check',
    '--only-binary=:all:', '-r', str(requirements))
if not (target / 'public' / 'index.html').is_file():
    raise RuntimeError('Missing public/index.html')
run(str(venv / 'bin/python'), '-m', 'compileall', '-q', str(backend))
log = BASE / 'shared' / 'candidate.log'
with log.open('w') as output:
    proc = subprocess.Popen([str(venv / 'bin/python'), '-m', 'uvicorn', 'main:app',
                             '--host', '127.0.0.1', '--port', '18143'],
                            cwd=backend, stdout=output, stderr=subprocess.STDOUT)
    try:
        for _ in range(45):
            if proc.poll() is not None:
                raise RuntimeError('Candidate API exited; see candidate.log')
            try:
                for route in ['projetos', 'projecoes', 'fontes']:
                    with urllib.request.urlopen('http://127.0.0.1:18143/api/' + route, timeout=5) as response:
                        if not isinstance(json.load(response), list):
                            raise RuntimeError('Invalid API response')
                break
            except Exception:
                time.sleep(1)
        else:
            raise RuntimeError('Candidate health check failed; current release preserved')
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
next_link = BASE / 'next'
next_link.unlink(missing_ok=True)
next_link.symlink_to(target)
os.replace(next_link, current)
print('Prepared and verified', sha)
