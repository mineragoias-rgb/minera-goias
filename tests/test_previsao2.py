"""Previsão de demanda energética 2 — projetos vigentes (data/previsao2/previsao2.json, scripts/build_previsao2_base.py)."""
import csv
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data' / 'previsao2' / 'previsao2.json'
PREMISSAS = ROOT / 'previsao2' / 'premissas_vigentes.json'
BASE = ROOT / 'Squad 1' / 'Bases consolidadas' / 'documentacao' / 'base_producao' / 'base_producao_empresa_ano.csv'


class Previsao2Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = json.loads(DATA.read_text(encoding='utf-8'))
        cls.p = json.loads(PREMISSAS.read_text(encoding='utf-8'))

    def test_horizonte_e_cenarios(self):
        self.assertEqual(self.d['anos'][0], 2025)
        self.assertEqual(self.d['anos'][-1], 2040)
        self.assertEqual(set(self.d['totais']), {'baixo', 'referencia', 'alto'})

    def test_2025_concilia_com_a_base_de_producao(self):
        # 2025 = base de produção − fábrica de cimento + ouro do concentrado de Chapada + operações estimadas: igual nos três cenários
        c = self.d['conciliacao_2025']
        soma = sum(v for k, v in c.items() if k != 'modelo_2025_mwh')
        self.assertAlmostEqual(soma, c['modelo_2025_mwh'], delta=5)
        base = 0.0
        vistos = set()
        for r in csv.DictReader(open(BASE, encoding='utf-8-sig'), delimiter=';'):
            if r['ano'] == '2025' and r['energia_mwh'] and not r['metodo'].startswith('minério de outro'):
                k = (r['company_id'], r['mineral'])
                if k not in vistos:
                    vistos.add(k)
                    base += float(r['energia_mwh'])
        self.assertAlmostEqual(c['base_producao_2025_mwh'], base, delta=5)
        for cen in self.d['totais']:
            self.assertAlmostEqual(self.d['totais'][cen][0]['energia_mwh'], c['modelo_2025_mwh'], delta=1)

    def test_totais_somam_operacoes_e_grupos(self):
        for cen, tot in self.d['totais'].items():
            for i, t in enumerate(tot):
                a = sum(o['serie'][cen][i]['energia_mwh'] for o in self.d['nivel_a'])
                b = sum(g['serie'][cen][i]['energia_mwh'] for g in self.d['nivel_b'])
                self.assertAlmostEqual(t['energia_mwh'], a + b, delta=1)
                self.assertAlmostEqual(sum(v[i] for v in self.d['por_mineral'][cen].values()), t['energia_mwh'], delta=2)
                self.assertGreaterEqual(t['energia_mwh'], 0)

    def test_cenarios_ordenados(self):
        for i in range(1, len(self.d['anos'])):
            b, r, a = (self.d['totais'][c][i]['energia_mwh'] for c in ('baixo', 'referencia', 'alto'))
            self.assertLessEqual(b, r + 1)
            self.assertLessEqual(r, a + 1)

    def test_amianto_encerra_por_decisao_judicial(self):
        op = next(o for o in self.d['nivel_a'] if o['id'] == 'VIG_SAMA_AMIANTO')
        for cen in ('baixo', 'referencia', 'alto'):
            for p in op['serie'][cen]:
                if p['ano'] >= 2027:
                    self.assertEqual(p['energia_mwh'], 0.0, (cen, p))
                    self.assertEqual(p['producao_t'], 0.0, (cen, p))

    def test_operacao_encerrada_nao_consome(self):
        for o in self.d['nivel_a']:
            for cen, serie in o['serie'].items():
                for p in serie:
                    if p['indice'] == 0:
                        self.assertEqual(p['energia_mwh'], 0.0, (o['id'], cen, p))

    def test_cada_operacao_tem_fonte_e_justificativa(self):
        ids = set(self.p['fontes'])
        for o in self.p['operacoes']:
            self.assertTrue(o['fontes'] and set(o['fontes']) <= ids, o['id'])
            self.assertGreater(len(o['justificativa']), 80, o['id'])
            self.assertEqual(set(o['indice']), {'baixo', 'referencia', 'alto'}, o['id'])
        for f in self.p['fontes'].values():
            self.assertTrue(f['url'], f['nome'])

    def test_cimento_fora_e_metalurgia_marcada(self):
        self.assertLess(self.d['conciliacao_2025']['carga_de_fabrica_de_cimento_excluida_mwh'], -100_000)
        metal = {o['id'] for o in self.d['nivel_a'] if o['metalurgia']}
        self.assertEqual(metal, {'VIG_NIQUEL_BARRO_ALTO', 'VIG_CMOC_NIOBIO'})

    def test_sem_pessoa_fisica_identificada(self):
        cpf = re.compile(r'\d{3}\.?\d{3}\.?\d{3}-\d{2}')
        texto = DATA.read_text(encoding='utf-8')
        self.assertIsNone(cpf.search(texto))
        self.assertNotIn('***', texto)

    # ------------------------------------------------------------------------------- etapa 2: projetos novos
    def test_total_geral_soma_vigentes_e_novos(self):
        nv = self.d['novos']
        for cen in ('baixo', 'referencia', 'alto'):
            for i, g in enumerate(self.d['totais_geral'][cen]):
                v, n = self.d['totais'][cen][i], nv['totais'][cen][i]
                self.assertEqual(g['ano'], v['ano'])
                self.assertAlmostEqual(g['energia_mwh'], v['energia_mwh'] + n['energia_mwh'], delta=1)
                cur = sum(p['serie'][cen][i]['energia_mwh'] for p in nv['projetos'])
                self.assertAlmostEqual(n['curados_mwh'], cur, delta=1)
                self.assertAlmostEqual(n['cauda_mwh'], nv['cauda']['serie'][cen][i]['energia_mwh'], delta=1)
                self.assertGreaterEqual(n['energia_mwh'], 0)
                # prováveis + possíveis = novos; vigentes + prováveis + possíveis = total
                self.assertAlmostEqual(n['provaveis_mwh'] + n['possiveis_mwh'], n['energia_mwh'], delta=1)
                self.assertAlmostEqual(n['curados_mwh'] + n['cauda_mwh'] + n['reposicao_mwh'], n['energia_mwh'], delta=1)
                if g['ano'] < self.d['novos']['reposicao']['inicio']:
                    self.assertEqual(n['reposicao_mwh'], 0.0)
                # a reposição nunca leva o total acima do nível de 2025
                if n['reposicao_mwh'] > 0:
                    self.assertLessEqual(g['energia_mwh'], self.d['totais'][cen][0]['energia_mwh'] + 1)
                self.assertAlmostEqual(g['vigentes_mwh'] + g['provaveis_mwh'] + g['possiveis_mwh'], g['energia_mwh'], delta=1)
                cd = nv['cauda']['serie'][cen][i]
                self.assertAlmostEqual(cd['provaveis_mwh'] + cd['possiveis_mwh'], cd['energia_mwh'], delta=1)
            self.assertEqual(nv['totais'][cen][0]['energia_mwh'], 0.0)  # 2025 é observado: nada novo
        # projeção única: por mineral, vigentes + novos fecha com o total de cada cenário e ano
        for cen in ('baixo', 'referencia', 'alto'):
            for i, g in enumerate(self.d['totais_geral'][cen]):
                self.assertAlmostEqual(sum(v[i] for v in self.d['por_mineral_geral'][cen].values()), g['energia_mwh'], delta=5)
        cat = {p['id']: p['categoria'] for p in nv['projetos']}
        self.assertEqual(cat['NOV_SURUCA'], 'possiveis')
        self.assertEqual({cat[k] for k in ('NOV_SAUVA', 'NOV_CARINA', 'NOV_PILAR')}, {'provaveis'})

    def test_novos_cenarios_ordenados(self):
        # o total (vigentes + novos + reposição) fica ordenado; os novos sozinhos não, porque o baixo repõe o que os vigentes perdem
        nv = self.d['totais_geral']
        for i in range(len(self.d['anos'])):
            b, r, a = (nv[c][i]['energia_mwh'] for c in ('baixo', 'referencia', 'alto'))
            self.assertLessEqual(b, r + 1)
            self.assertLessEqual(r, a + 1)
        f = self.d['novos']['cauda']['fatores']
        self.assertLessEqual(f['baixo'], 1.0)
        self.assertGreaterEqual(f['alto'], 1.0)
        # a faixa vem das razões observados ÷ previstos dos dois modelos, que a aba mostra ano a ano
        mo = self.d['novos']['cauda']['modelo']
        razoes = [x['razao'] for k in ('por_ano_teste', 'por_ano_teste_5_anos') for x in mo[k] if x.get('razao')]
        self.assertAlmostEqual(f['baixo'], min(razoes), places=3)
        self.assertAlmostEqual(f['alto'], max(razoes), places=3)
        self.assertTrue(mo['importancia'])

    def test_pesos_de_maturidade_do_squad2(self):
        cen = {'baixo': 'conservador', 'referencia': 'referencia', 'alto': 'expansao'}
        tab = {r['maturidade']: r for r in csv.DictReader(open(ROOT / 'Squad 2' / 'modello_reale' / 'parameters' / 'project_maturity_weights.csv', encoding='utf-8-sig'))}
        for pr in self.d['novos']['projetos']:
            for c, c2 in cen.items():
                self.assertEqual(pr['pesos'][c], float(tab[pr['maturidade']][c2]), pr['id'])
                if pr['pesos'][c] == 0:
                    self.assertTrue(all(p['energia_mwh'] == 0 for p in pr['serie'][c]), (pr['id'], c))
            self.assertTrue(pr['fontes'] and all(f['url'] for f in pr['fontes']), pr['id'])
            self.assertGreater(len(pr['justificativa']), 80, pr['id'])

    def test_serra_verde_nao_conta_duas_vezes(self):
        # a expansão da Serra Verde já está na curva vigente: fica só como acompanhada, sem energia
        ids = {p['id'] for p in self.d['novos']['projetos']}
        self.assertNotIn('ACO_SERRA_VERDE_6500', ids)
        aco = {a['id']: a for a in self.d['novos']['acompanhados']}
        self.assertEqual(aco['ACO_SERRA_VERDE_6500']['motivo'], 'ja_vigente')
        sv = next(o for o in self.p['operacoes'] if o['id'] == 'VIG_SERRA_VERDE')
        self.assertNotIn(sv['cnpj_raiz'], {p['cnpj_raiz'] for p in self.d['novos']['projetos']})

    def test_cauda_so_minerais_de_oferta(self):
        g = self.d['premissas']['grupos']
        mercado = set(g['agro']) | set(g['construcao'])
        for m in self.d['novos']['cauda']['por_mineral']:
            self.assertNotIn(m['mineral'], mercado)
            self.assertNotEqual(m['mineral'], 'Amianto')
        for x in self.d['novos']['cauda']['processos_destaque']:
            self.assertEqual(x['motivo'], 'soma')
            self.assertNotIn('titular', x)
        self.assertEqual(self.d['novos']['cauda']['serie']['referencia'][0]['energia_mwh'], 0.0)

    def test_probabilidades_sem_pessoa_fisica(self):
        import gzip
        arq = ROOT / 'Squad 1' / 'Precursores de projetos' / 'probabilidades_2025.csv.gz'
        with gzip.open(arq, 'rt', encoding='utf-8') as f:
            linhas = list(csv.DictReader(f, delimiter=';'))
        self.assertGreater(len(linhas), 1000)
        for r in linhas:
            self.assertRegex(r['titular_cnpj_raiz'], r'^(\d{8}|PF)$')
            self.assertTrue(0 <= float(r['p_inicio_3_anos']) <= float(r['p_inicio_5_anos']) <= 1, r['processo'])

    def test_sensibilidade_do_niquel(self):
        sn = self.d['sensibilidade_niquel']
        self.assertAlmostEqual(sn['taxa_anual'], 0.033, delta=0.01)
        for cen, pts in sn['serie'].items():
            self.assertAlmostEqual(pts[0]['energia_mwh'], self.d['totais_geral'][cen][0]['energia_mwh'], delta=1)  # 2025 igual
            for p, g in zip(pts, self.d['totais_geral'][cen]):
                self.assertAlmostEqual(p['diferenca_mwh'], p['energia_mwh'] - g['energia_mwh'], delta=1)
            # a projeção usa a tendência do Squad 2; a sensibilidade (curva curada, platô) fica abaixo dela
            self.assertLess(pts[-1]['energia_mwh'], self.d['totais_geral'][cen][-1]['energia_mwh'])
        ni = next(o for o in self.d['nivel_a'] if o['id'] == 'VIG_NIQUEL_BARRO_ALTO')
        for cen in ('baixo', 'referencia', 'alto'):
            self.assertAlmostEqual(ni['serie'][cen][-1]['indice'], (1 + sn['taxa_anual']) ** 15, delta=0.002)

    def test_consumo_medido_bate_com_a_base(self):
        # o consumo medido de 2025 (CCEE das empresas da projeção, sem cimenteiras) fica perto do modelo de 2025
        co = self.d['consumo_observado']
        s = {p['ano']: p for p in co['serie']}
        self.assertEqual(s[2025]['meses'], 12)
        self.assertAlmostEqual(s[2025]['energia_mwh'], self.d['conciliacao_2025']['modelo_2025_mwh'], delta=150_000)
        for p in co['serie']:
            self.assertAlmostEqual(p['energia_mwh'], p['observado_mwh'] / p['meses'] * 12, delta=1)

    def test_fica_atras_do_login(self):
        self.assertFalse((ROOT / 'public' / 'data' / 'previsao2').exists())
        rota = (ROOT / 'Squad 3' / 'backend' / 'previsao2.py').read_text(encoding='utf-8')
        self.assertIn('Depends(reader)', rota)


if __name__ == '__main__':
    unittest.main()
