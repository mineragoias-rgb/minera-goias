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

    def test_fica_atras_do_login(self):
        self.assertFalse((ROOT / 'public' / 'data' / 'previsao2').exists())
        rota = (ROOT / 'Squad 3' / 'backend' / 'previsao2.py').read_text(encoding='utf-8')
        self.assertIn('Depends(reader)', rota)


if __name__ == '__main__':
    unittest.main()
