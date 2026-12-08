import { test } from 'node:test';
import assert from 'node:assert/strict';

import { EMPRESA, iniciarApp, logarAdmin } from './helpers.js';

/** Ler a trilha direto do catálogo, porque a rota de consulta ainda não existe nesta tarefa. */
function trilha(s) {
    return s.catalogo.db.prepare('SELECT * FROM auditoria ORDER BY id').all();
}

test('backup, restauração e CSV gravam auditoria', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();
    const cabecalhos = { authorization: `Bearer ${token}` };

    const backup = await fetch(`${s.baseUrl}/api/admin/empresas/${EMPRESA}/banco/backup`, {
        headers: cabecalhos,
    });
    assert.equal(backup.status, 200);
    const bytes = Buffer.from(await backup.arrayBuffer());

    const restaurado = await fetch(`${s.baseUrl}/api/admin/empresas/${EMPRESA}/banco/restaurar`, {
        method: 'POST',
        headers: {
            ...cabecalhos,
            'content-type': 'application/octet-stream',
            'x-confirmar-codigo': EMPRESA,
        },
        body: bytes,
    });
    assert.equal(restaurado.status, 200);

    assert.equal(
        (
            await fetch(`${s.baseUrl}/api/admin/empresas/${EMPRESA}/funcionarios.csv`, {
                headers: cabecalhos,
            })
        ).status,
        200
    );
    assert.equal(
        (
            await fetch(`${s.baseUrl}/api/admin/empresas/${EMPRESA}/pontos.csv`, {
                headers: cabecalhos,
            })
        ).status,
        200
    );

    const itens = trilha(s);
    const acoes = itens.map((item) => item.acao);
    assert.ok(acoes.includes('backup.baixar'));
    assert.ok(acoes.includes('backup.restaurar'));
    const exportacoes = itens.filter((item) => item.acao === 'csv.exportar');
    assert.deepEqual(exportacoes.map((item) => item.alvo).sort(), ['funcionarios', 'pontos']);
});

test('exclusão de funcionário grava o nome do alvo', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();

    const id = s.banco.criarFuncionario('Apagar', '', '');
    const resp = await fetch(`${s.baseUrl}/api/admin/empresas/${EMPRESA}/funcionarios/${id}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(resp.status, 204);

    const itens = trilha(s);
    const exclusao = itens.find((item) => item.acao === 'funcionario.excluir');
    assert.equal(exclusao.alvo, 'Apagar');
    assert.equal(exclusao.alvoId, id);
    assert.equal(exclusao.empresa, EMPRESA);
});
