import { test } from 'node:test';
import assert from 'node:assert/strict';

import { COORDENADOR, EMPRESA, LOCAL, iniciarApp, logarAdmin } from './helpers.js';

test('trilha não guarda senha, token nem coordenada', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();
    const cabecalhos = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

    const login = await fetch(`${s.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            empresa: EMPRESA,
            usuario: COORDENADOR.usuario,
            senha: COORDENADOR.senha,
        }),
    });
    assert.equal(login.status, 200);

    const coordenador = s.banco.buscarUsuarioPorLogin(COORDENADOR.usuario);
    const impersonado = await fetch(
        `${s.baseUrl}/api/admin/empresas/${EMPRESA}/coordenadores/${coordenador.id}/impersonar`,
        { method: 'POST', headers: cabecalhos }
    );
    assert.equal(impersonado.status, 200);
    const { token: tokenGerado } = await impersonado.json();

    const pedido = s.banco.criarPedidoLocal({
        tipo: 'criar',
        nome: 'Filial',
        latitude: LOCAL.latitude,
        longitude: LOCAL.longitude,
        raioMetros: LOCAL.raioMetros,
        solicitadoPor: coordenador.id,
    });
    const aprovado = await fetch(
        `${s.baseUrl}/api/admin/empresas/${EMPRESA}/locais/pedidos/${pedido.id}/aprovar`,
        { method: 'POST', headers: cabecalhos }
    );
    assert.equal(aprovado.status, 200);

    const backup = await fetch(`${s.baseUrl}/api/admin/empresas/${EMPRESA}/banco/backup`, {
        headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(backup.status, 200);

    const linhas = s.catalogo.db.prepare('SELECT * FROM auditoria').all();
    assert.ok(linhas.length > 0);
    const texto = JSON.stringify(linhas);
    assert.equal(texto.includes(COORDENADOR.senha), false);
    assert.equal(texto.includes(tokenGerado), false);
    assert.equal(texto.includes(String(LOCAL.latitude)), false);
    assert.equal(texto.includes(String(LOCAL.longitude)), false);
});

test('falha de gravação não muda a resposta e vai para o log', async (t) => {
    const logs = [];
    const s = await iniciarApp({ registrar: (texto) => logs.push(texto) });
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');

    s.catalogo.registrarAuditoria = () => {
        throw new Error('disco cheio');
    };

    const resp = await fetch(`${s.baseUrl}/api/admin/empresas`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ codigo: 'FALHA', nome: 'Falha' }),
    });
    assert.equal(resp.status, 201);
    assert.equal((await resp.json()).codigo, 'FALHA');
    assert.ok(logs.some((texto) => texto.includes('disco cheio')));
});
