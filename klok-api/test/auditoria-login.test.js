import { test } from 'node:test';
import assert from 'node:assert/strict';

import { COORDENADOR, EMPRESA, iniciarApp, logarAdmin, pedidoLogin } from './helpers.js';

/** Ler a trilha direto do catálogo, porque a rota de consulta ainda não existe nesta tarefa. */
function trilha(s) {
    return s.catalogo.db.prepare('SELECT * FROM auditoria ORDER BY id').all();
}

test('login local grava sucesso e falha', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();

    const falha = await pedidoLogin(s.baseUrl, {
        empresa: EMPRESA,
        usuario: COORDENADOR.usuario,
        senha: 'senha-errada',
    });
    assert.equal(falha.status, 401);
    assert.deepEqual(falha.corpo, { erro: 'Usuário ou senha incorretos' });

    const inexistente = await pedidoLogin(s.baseUrl, {
        empresa: EMPRESA,
        usuario: 'ninguem',
        senha: 'senha-errada',
    });
    assert.equal(inexistente.status, 401);

    const sucesso = await pedidoLogin(s.baseUrl, {
        empresa: EMPRESA,
        usuario: COORDENADOR.usuario,
        senha: COORDENADOR.senha,
    });
    assert.equal(sucesso.status, 200);

    const itens = trilha(s);
    const senhaErrada = itens.find(
        (item) => item.acao === 'login.falha' && item.autor === 'coordenador'
    );
    assert.equal(senhaErrada.empresa, EMPRESA);
    assert.equal(senhaErrada.autorTipo, 'anonimo');
    assert.equal(senhaErrada.autorId, null);
    assert.equal(senhaErrada.resultado, 'falha');
    assert.equal(senhaErrada.detalhe, 'senha');

    const desconhecido = itens.find((item) => item.autor === 'ninguem');
    assert.equal(desconhecido.detalhe, 'inexistente');

    const ok = itens.find((item) => item.acao === 'login.sucesso');
    assert.equal(ok.autorTipo, 'coordenador');
    assert.equal(ok.autor, 'coordenador');
    assert.equal(ok.empresa, EMPRESA);
    assert.ok(ok.autorId > 0);
    assert.equal(JSON.stringify(itens).includes(COORDENADOR.senha), false);
});

test('login Google grava cadastro pendente e sucesso', async (t) => {
    let sub = 'g-novo';
    const clienteGoogle = {
        verifyIdToken: async () => ({
            getPayload: () => ({ sub, name: 'Google', email: 'google@teste.com' }),
        }),
    };
    const s = await iniciarApp({ clienteGoogle });
    t.after(() => s.fechar());
    await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();

    const novo = await fetch(`${s.baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ empresa: EMPRESA, idToken: 'x' }),
    });
    assert.equal(novo.status, 403);

    sub = 'g-coordenador';
    s.banco.db.prepare('UPDATE usuarios SET googleId = ? WHERE usuario = ?').run(sub, 'coordenador');
    const existente = await fetch(`${s.baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ empresa: EMPRESA, idToken: 'x' }),
    });
    assert.equal(existente.status, 200);

    const itens = trilha(s);
    const cadastro = itens.find((item) => item.acao === 'login.falha' && item.detalhe === 'cadastro');
    assert.equal(cadastro.autor, 'google@teste.com');
    assert.equal(cadastro.resultado, 'falha');

    const ok = itens.find((item) => item.acao === 'login.sucesso');
    assert.equal(ok.autorTipo, 'coordenador');
    assert.equal(ok.autor, 'coordenador');
    assert.equal(ok.detalhe, 'google');
});
