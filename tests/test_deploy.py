"""Deploy na VPS: a limpeza das versões antigas em deploy/prepare-release.py.

O script roda na VPS e faz o deploy ao ser executado, então o teste lê só a função de limpeza (ast) e a roda numa pasta temporária.
"""
import ast
import os
import shutil
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'deploy' / 'prepare-release.py'


def carregar():
    arvore = ast.parse(SCRIPT.read_text(encoding='utf-8'))
    partes = [n for n in arvore.body if isinstance(n, ast.FunctionDef) and n.name == 'limpar_versoes']
    partes += [n for n in arvore.body if isinstance(n, ast.Assign) and any(getattr(t, 'id', '') == 'MANTER_VERSOES' for t in n.targets)]
    ns = {'shutil': shutil}
    exec(compile(ast.Module(body=partes, type_ignores=[]), str(SCRIPT), 'exec'), ns)
    return ns['limpar_versoes'], ns['MANTER_VERSOES']


class LimpezaDasVersoesTests(unittest.TestCase):
    def setUp(self):
        self.limpar, self.manter = carregar()
        self.tmp = Path(tempfile.mkdtemp())
        self.pasta = self.tmp / 'releases'
        self.pasta.mkdir()
        agora = time.time()
        self.nomes = [f'{i:040x}' for i in range(1, 6)]  # do mais antigo ao mais novo
        for i, nome in enumerate(self.nomes):
            d = self.pasta / nome
            (d / '.venv').mkdir(parents=True)
            (d / 'arquivo.txt').write_text('x')
            os.utime(d, (agora - 1000 + i * 100, agora - 1000 + i * 100))

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def restantes(self):
        return sorted(p.name for p in self.pasta.iterdir())

    def test_guarda_a_versao_no_ar_e_as_mais_recentes(self):
        no_ar = self.nomes[1]  # uma antiga continua no ar (a troca mais nova falhou)
        apagadas = self.limpar(self.pasta, no_ar, 2)
        self.assertEqual(self.restantes(), sorted([no_ar, self.nomes[4]]))
        self.assertEqual(sorted(apagadas), sorted(set(self.nomes) - {no_ar, self.nomes[4]}))

    def test_nunca_apaga_a_versao_no_ar_nem_o_que_nao_e_versao(self):
        (self.pasta / 'anotacoes').mkdir()
        (self.pasta / 'leia-me.txt').write_text('x')
        self.limpar(self.pasta, self.nomes[0], 1)
        self.assertEqual(self.restantes(), sorted([self.nomes[0], 'anotacoes', 'leia-me.txt']))

    def test_pasta_inexistente_ou_poucas_versoes(self):
        self.assertEqual(self.limpar(self.tmp / 'nao-existe', None, 2), [])
        self.assertEqual(self.limpar(self.pasta, self.nomes[4], 10), [])
        self.assertEqual(len(self.restantes()), 5)

    def test_com_a_nova_ficam_tres_versoes(self):
        # o script limpa antes de criar a nova guardando MANTER_VERSOES - 1; a versão no ar é a volta do deploy.sh
        self.assertGreaterEqual(self.manter, 2)
        self.limpar(self.pasta, self.nomes[4], self.manter - 1)
        self.assertEqual(len(self.restantes()), self.manter - 1)
        self.assertIn(self.nomes[4], self.restantes())


if __name__ == '__main__':
    unittest.main()
