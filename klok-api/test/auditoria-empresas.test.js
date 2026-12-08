import { test } from 'node:test';
import assert from 'node:assert/strict';

import { iniciarApp, logarAdmin } from './helpers.js';

/** Ler a trilha direto do catálogo, porque a rota de consulta ainda não existe nesta tarefa. */
function trilha(s) {
    return s.catalogo.db.prepare('SELECT * FROM auditoria ORDER BY id').all();
}

test('login do admin grava sucesso e falha', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();

    const falha = await fetch(`${s.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ usuario: 'root', senha: 'errada' }),
    });
    assert.equal(falha.status, 401);
    await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');

    const itens = trilha(s);
    const erro = itens.find((item) => item.acao === 'login.admin.falha');
    assert.equal(erro.autor, 'root');
    assert.equal(erro.autorTipo, 'anonimo');
    assert.equal(erro.empresa, null);
    assert.equal(erro.resultado, 'falha');
    assert.equal(erro.detalhe, 'credencial');

    const ok = itens.find((item) => item.acao === 'login.admin.sucesso');
    assert.equal(ok.autor, 'root');
    assert.equal(ok.autorTipo, 'admin');
    assert.ok(ok.autorId > 0);
    assert.equal(ok.empresa, null);
});

test('ações de empresa gravam cada código', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();
    const cabecalhos = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

    const criada = await fetch(`${s.baseUrl}/api/admin/empresas`, {
        method: 'POST',
        headers: cabecalhos,
        body: JSON.stringify({ codigo: 'NOVA', nome: 'Nova' }),
    });
    assert.equal(criada.status, 201);

    const renomeada = await fetch(`${s.baseUrl}/api/admin/empresas/NOVA`, {
        method: 'PATCH',
        headers: cabecalhos,
        body: JSON.stringify({ nome: 'Nova Dois' }),
    });
    assert.equal(renomeada.status, 200);

    const desativada = await fetch(`${s.baseUrl}/api/admin/empresas/NOVA`, {
        method: 'PATCH',
        headers: cabecalhos,
        body: JSON.stringify({ ativa: false }),
    });
    assert.equal(desativada.status, 200);

    const resumo = await fetch(`${s.baseUrl}/api/admin/empresas/NOVA/resumo`, {
        headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(resumo.status, 200);

    const reativada = await fetch(`${s.baseUrl}/api/admin/empresas/NOVA`, {
        method: 'PATCH',
        headers: cabecalhos,
        body: JSON.stringify({ ativa: true }),
    });
    assert.equal(reativada.status, 200);

    const apagada = await fetch(`${s.baseUrl}/api/admin/empresas/NOVA`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${token}`, 'x-confirmar-codigo': 'NOVA' },
    });
    assert.equal(apagada.status, 204);

    const acoes = trilha(s)
        .filter((item) => item.empresa === 'NOVA')
        .map((item) => item.acao);
    for (const acao of [
        'empresa.criar',
        'empresa.renomear',
        'empresa.desativar',
        'empresa.abrir_desativada',
        'empresa.reativar',
        'empresa.apagar',
    ]) {
        assert.ok(acoes.includes(acao), acao);
    }
});
