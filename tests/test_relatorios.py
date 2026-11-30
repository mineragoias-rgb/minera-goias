"""Página de Relatórios (Frente 9): Estado, Município, Empresa e Minério.

Os testes do plano (seção 7):
1. nenhum dado de empresa vai para public/ sem login;
2. todo minério do catálogo encontra a si mesmo em cada base;
3. as somas do relatório do Estado batem com as das abas Atlas e Empresas;
4. todo texto tem versão em português e inglês;
5. os testes que já existem continuam passando (rodam à parte, no workflow).

As contas do navegador (public/relatorio-blocos.js) rodam aqui no Node, sobre as mesmas bases que a API serve.
"""
import collections
import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
BASES = {
    'atlas': ROOT / 'data' / 'atlas' / 'atlas.json',
    'empresas': ROOT / 'data' / 'empresas' / 'empresas.json',
    'ae': ROOT / 'data' / 'empresas' / 'atlas_empresas.json',
    'geo': ROOT / 'Squad 2' / 'mineracao_cerrado' / 'GO_radar_risco_ambiental.geojson',
    'p2': ROOT / 'data' / 'previsao2' / 'previsao2.json',
    'p1': PUBLIC / 'data' / 'previsao' / 'previsao_v1.json',
    'news': PUBLIC / 'data' / 'noticias' / 'latest.json',
}
SCRIPTS = ('relatorio.js', 'relatorio-blocos.js', 'relatorio-catalogo.js')


def ler(nome):
    return json.loads(BASES[nome].read_text(encoding='utf-8'))


def node(codigo):
    """Roda um trecho no Node com o catálogo (C) e as contas (CALC) carregados e devolve o JSON que ele imprime."""
    prelude = (
        "const C=require(%s);const {CALC}=require(%s);const fs=require('fs');"
        "const J=f=>JSON.parse(fs.readFileSync(f,'utf8'));const B=%s;"
        % (json.dumps(str(PUBLIC / 'relatorio-catalogo.js')), json.dumps(str(PUBLIC / 'relatorio-blocos.js')),
           json.dumps({k: str(v) for k, v in BASES.items()}))
    )
    r = subprocess.run(['node', '-e', prelude + codigo], capture_output=True, text=True, encoding='utf-8', check=True)
    return json.loads(r.stdout)


def norm(s):
    import unicodedata
    s = unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


class SintaxeTests(unittest.TestCase):
    def test_scripts_parse(self):
        for nome in SCRIPTS:
            subprocess.run(['node', '--check', str(PUBLIC / nome)], check=True)

    def test_pagina_carrega_traducao_primeiro_e_os_scripts_na_ordem(self):
        html = (PUBLIC / 'relatorio.html').read_text(encoding='utf-8')
        ordem = [html.index(s) for s in ('/i18n.js', '/relatorio-catalogo.js', '/relatorio-blocos.js', '/relatorio.js?')]
        self.assertEqual(ordem, sorted(ordem))


class AcessoTests(unittest.TestCase):
    """1. Nenhum dado de empresa fica em public/ sem login."""

    def test_bases_com_nome_de_empresa_saem_so_pela_api(self):
        js = (PUBLIC / 'relatorio.js').read_text(encoding='utf-8')
        fontes = dict(re.findall(r"(\w+):'(/[^']+)'", js.split('const FONTES={', 1)[1].split('};', 1)[0]))
        self.assertEqual(set(fontes), {'atlas', 'empresas', 'ae', 'geo', 'p2', 'p1', 'news'})
        for chave in ('atlas', 'empresas', 'ae', 'geo', 'p2'):
            self.assertTrue(fontes[chave].startswith('/api/'), chave)
        # Só os dois arquivos que já eram públicos antes dos relatórios.
        publicos = {k: v for k, v in fontes.items() if not v.startswith('/api/')}
        self.assertEqual(publicos, {'p1': '/data/previsao/previsao_v1.json', 'news': '/data/noticias/latest.json'})
        for caminho in publicos.values():
            self.assertTrue((PUBLIC / caminho.lstrip('/')).is_file(), caminho)

    def test_nenhuma_base_protegida_foi_copiada_para_public(self):
        nomes = {p.name for p in PUBLIC.rglob('*') if p.is_file()}
        for protegido in ('atlas.json', 'empresas.json', 'atlas_empresas.json', 'GO_radar_risco_ambiental.geojson',
                          'previsao2.json', 'processes.json'):
            self.assertNotIn(protegido, nomes)

    def test_scripts_dos_relatorios_nao_trazem_numeros_de_empresa(self):
        # O catálogo só tem nomes e CNPJ raiz (públicos na ANM); nenhuma produção, energia ou CFEM digitada.
        for nome in SCRIPTS:
            codigo = (PUBLIC / nome).read_text(encoding='utf-8')
            self.assertNotRegex(codigo, r'\b\d{1,3}(?:[.,]\d{3}){2,}\b', nome)
            self.assertNotIn('mwh_observado', codigo)

    def test_pagina_exige_sessao(self):
        js = (PUBLIC / 'relatorio.js').read_text(encoding='utf-8')
        self.assertIn("fetch('/api/auth/me'", js)
        self.assertIn("location.replace('/login.html')", js)
        self.assertIn("location.replace('/login.html#senha')", js)

    def test_rotas_que_os_relatorios_leem_exigem_sessao(self):
        backend = ROOT / 'Squad 3' / 'backend'
        for arquivo in ('atlas.py', 'empresas.py', 'territorio.py', 'previsao2.py'):
            codigo = (backend / arquivo).read_text(encoding='utf-8')
            rotas = re.findall(r"@router\.get\([^\n]*\)\s*\ndef \w+\((.*?)\):", codigo)
            self.assertTrue(rotas, arquivo)
            for assinatura in rotas:
                self.assertIn('Depends(reader)', assinatura, arquivo)


class CatalogoTests(unittest.TestCase):
    """2. Todo minério do catálogo encontra a si mesmo em cada base."""

    @classmethod
    def setUpClass(cls):
        cls.cat = node("console.log(JSON.stringify(C.MINERIOS))")
        atlas, ae, geo = ler('atlas'), ler('ae'), ler('geo')
        feeds = json.loads((ROOT / 'Squad 3' / 'radar-noticias' / 'feeds.json').read_text(encoding='utf-8'))
        cls.nomes = {
            'anm': {m[0] for m in ae['dims']['min']},
            'ccee': {e['sub'] for e in atlas['energy']},
            'territorio': {f['properties']['mineral'] for f in geo['features']},
            'noticias': set(feeds['commodities']),
        }

    def test_cada_nome_do_catalogo_existe_na_base(self):
        for m in self.cat:
            for base, conhecidos in self.nomes.items():
                for nome in m[base]:
                    self.assertIn(nome, conhecidos, f'{m["id"]}: "{nome}" não está em {base}')

    def test_cada_nome_volta_para_o_proprio_minerio(self):
        pares = [(m['id'], n) for m in self.cat for b in self.nomes for n in m[b]]
        ids = node("console.log(JSON.stringify(%s.map(([i,n])=>[i,C.minerioDe(n)])))" % json.dumps(pares))
        for esperado, achado in ids:
            self.assertEqual(esperado, achado)

    def test_nomes_nao_sao_ambiguos(self):
        vistos = collections.defaultdict(set)
        for m in self.cat:
            for b in self.nomes:
                for n in m[b]:
                    vistos[norm(n)].add(m['id'])
        self.assertEqual({k: v for k, v in vistos.items() if len(v) > 1}, {})

    def test_catalogo_cobre_as_12_maiores_da_cfem_e_os_extras_do_plano(self):
        atlas = ler('atlas')
        maiores = [s for s in atlas['charts']['cfem_substances']['labels'] if s != 'outras']
        self.assertEqual(len(maiores), 12)
        anm = {n for m in self.cat for n in m['anm']}
        for s in maiores:
            self.assertIn(s, anm)
        ids = [m['id'] for m in self.cat]
        self.assertIn('terras_raras', ids)
        self.assertIn('litio', ids)
        self.assertEqual(len(ids), len(set(ids)))

    def test_cada_minerio_aparece_em_alguma_base_de_dados(self):
        atlas, ae, geo, p2 = ler('atlas'), ler('ae'), ler('geo'), ler('p2')
        com_cfem = {ae['dims']['min'][r[3]][0] for r in ae['cfem']['rows']}
        presentes = com_cfem | {s['sub'] for s in atlas['production']['subs']} | \
            {f['properties']['categoria'] for f in geo['features']} | set(p2['por_mineral']['referencia'])
        for m in self.cat:
            self.assertTrue(set(m['anm']) & presentes, m['id'])

    def test_apelidos_nao_casam_com_outra_empresa(self):
        # "Votorantim" (controladora da CBA) casaria com a Votorantim Cimentos; nomes genéricos ficam fora.
        r = node("const ae=J(B.ae);console.log(JSON.stringify(ae.empresas.filter(e=>e.enr).map(e=>[e.cnpj,C.apelidos(e)])))")
        for cnpj, apelidos in r:
            self.assertTrue(apelidos, cnpj)
            for a in apelidos:
                self.assertNotIn(a, {'votorantim', 'mineracao', 'brasil', 'aura', 'ltda'}, cnpj)
                self.assertGreaterEqual(len(a), 3)
        cita = node("console.log(JSON.stringify([C.cita('Jacobina Mineração',['cba']),C.cita('Companhia Brasileira de Alumínio (CBA)',['cba'])]))")
        self.assertEqual(cita, [None, 'cba'])


class SomasTests(unittest.TestCase):
    """3. As somas do relatório do Estado batem com as das abas Atlas e Empresas."""

    @classmethod
    def setUpClass(cls):
        cls.atlas, cls.emp, cls.geo = ler('atlas'), ler('empresas'), ler('geo')
        cls.r = node(
            "const a=J(B.atlas),e=J(B.empresas),g=J(B.geo),p2=J(B.p2);"
            "console.log(JSON.stringify({cfem:CALC.cfemEstado(a),prod:CALC.producaoEstado(a),emp:CALC.resumoEmpresas(e),"
            "imp:(({projetos,...x})=>x)(CALC.impacto(g.features)),pv:CALC.previsao(p2),"
            "munAH:CALC.cfemMunicipio(a,'ALTO HORIZONTE'),prodAH:CALC.producaoMunicipio(a,'5200555'),"
            "niq:CALC.municipiosDoMinerio(a,'niquel')}))")

    def test_cfem_do_estado(self):
        c = self.r['cfem']
        linhas = self.atlas['cfem']['linhas']
        total = sum(float(l['2025'] or 0) for l in linhas)
        self.assertAlmostEqual(c['total'], total, places=2)
        # A mesma soma do gráfico CFEM por ano da aba Atlas.
        ano = next(r for r in self.atlas['cfem_years'] if r['Ano'] == 2025)
        self.assertAlmostEqual(c['total'], ano['valor'], delta=1)
        self.assertEqual(c['municipiosComCfem'], ano['municipios'])
        top = sorted(((l['Município'], float(l['2025'] or 0)) for l in linhas), key=lambda x: -x[1])[:10]
        self.assertEqual([(x['mun'], round(x['valor'], 2)) for x in c['top10']], [(m, round(v, 2)) for m, v in top])
        self.assertAlmostEqual(sum(x['valor'] for x in c['porSub']), total, delta=total * 0.001)
        self.assertEqual([a['ano'] for a in c['anos']], self.atlas['cfem']['anos'])

    def test_producao_do_estado(self):
        subs = self.r['prod']['subs']
        self.assertEqual(len(subs), len(self.atlas['production']['subs']))
        for s in subs:
            dados = self.atlas['production']['dados'][s['sub']]
            self.assertAlmostEqual(sum(v[0] for v in dados.values()), s['ton'], delta=max(1, s['ton'] * 1e-6))

    def test_empresas_do_estado(self):
        r = self.r['emp']
        cnpjs = {l['cnpj_raiz'] for l in self.emp['linhas']}
        self.assertEqual({e['cnpj'] for e in r}, cnpjs)
        self.assertEqual(len(r), 10)
        for e in r:
            if e['ano'] is None:
                continue
            linhas = [l for l in self.emp['linhas'] if l['cnpj_raiz'] == e['cnpj'] and l['ano'] == e['ano']]
            energias = {round(l['energia'].get('mwh_empresa_anualizado') or l['energia']['mwh_anualizado'], 3)
                        for l in linhas if l['energia']}
            # A energia é da empresa: a mesma em todas as linhas do ano, e entra uma vez.
            self.assertLessEqual(len(energias), 1, e['cnpj'])
            if energias:
                self.assertAlmostEqual(e['energia'], energias.pop(), places=2)
            self.assertEqual(len(e['producao']), sum(1 for l in linhas if l['producao']))
            self.assertLessEqual(e['ano'], 2025)

    def test_impacto_do_estado(self):
        i = self.r['imp']
        P = [f['properties'] for f in self.geo['features']]
        self.assertEqual(i['n'], 1046)
        self.assertEqual(i['n'], len(P))
        self.assertAlmostEqual(i['areaLavrada'], sum(p['area_lavrada_2025'] or 0 for p in P), places=3)
        self.assertAlmostEqual(i['desmat'], sum(p['pot_desmat_nativa_ha_p50'] or 0 for p in P), places=3)
        self.assertAlmostEqual(i['co2'], sum(p['pot_tCO2_p50'] or 0 for p in P), places=1)
        self.assertEqual(sum(i['porRisco'].values()), len(P))

    def test_previsao(self):
        p2 = ler('p2')
        pv = self.r['pv']
        self.assertEqual(pv['anos'], p2['anos'])
        # Os mesmos números da aba Previsão 2: a projeção única (vigentes + prováveis + possíveis).
        totais = p2.get('totais_geral') or p2['totais']
        self.assertEqual(pv['base'], totais['referencia'][0]['energia_mwh'])
        self.assertEqual(pv['serie']['alto'][-1], totais['alto'][-1]['energia_mwh'])
        p1 = ler('p1')
        ref1 = {r['ano']: r['energia_mwh'] for r in p1['total'] if r['cenario'] == 'referencia'}
        for ano, v in zip(pv['anos'], pv['p1ref']):
            if v is not None:
                self.assertAlmostEqual(v, ref1[ano], places=2)

    def test_municipio_e_minerio(self):
        ah = {r['ano']: r for r in self.r['munAH']}
        linha = next(l for l in self.atlas['cfem']['linhas'] if l['Município'] == 'Alto Horizonte')
        self.assertAlmostEqual(ah[2025]['valor'], linha['2025'], places=2)
        self.assertEqual(ah[2025]['posicao'], 1)
        self.assertEqual([p['sub'] for p in self.r['prodAH']], ['Cobre'])
        niq = self.atlas['production']['dados']['Níquel']
        self.assertEqual({x['cod'] for x in self.r['niq']}, set(niq))


class TraducaoTests(unittest.TestCase):
    """4. Todo texto tem versão em português e inglês (inclusive as chaves montadas no código)."""

    def test_chaves_dinamicas_existem_nas_duas_linguas(self):
        from test_i18n import dictionaries
        pt, en = dictionaries()
        tipos = ('estado', 'municipio', 'empresa', 'minerio')
        dinamicas = {f'rl.{p}.{t}' for p in ('tipo', 'cab', 'dica', 'escolha') for t in tipos}
        dinamicas |= {f'rl.te.risco.{k}' for k in range(4)} | {'rl.st.parcial', 'rl.origem.x'}
        origens = {l['producao']['origem'] for l in ler('empresas')['linhas'] if l['producao']}
        dinamicas |= {f'rl.origem.{o}' for o in origens}
        self.assertEqual(dinamicas - pt, set())
        self.assertEqual(dinamicas - en, set())

    def test_scripts_dos_relatorios_estao_na_varredura_do_i18n(self):
        codigo = (ROOT / 'tests' / 'test_i18n.py').read_text(encoding='utf-8')
        for nome in SCRIPTS:
            self.assertIn(f"'{nome}'", codigo)

    def test_menu_e_atalho_da_previsao(self):
        painel = (PUBLIC / 'painel.html').read_text(encoding='utf-8')
        self.assertIn('id="relatorios-nav"', painel)
        self.assertIn('data-i18n="nav.relatorios"', painel)
        self.assertEqual(painel.count('href="/relatorio.html#estado"'), 2)
        self.assertIn("$('relatorios-nav').onclick=()=>location.assign('/relatorio.html')",
                      (PUBLIC / 'painel.js').read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main()
