import { test } from 'node:test';
import assert from 'node:assert/strict';

import { EMPRESA, iniciarApp, logar, logarAdmin } from './helpers.js';

test('consulta exige admin e responde 401 sem token', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());

    assert.equal((await fetch(`${s.baseUrl}/api/admin/auditoria`)).status, 401);

    const tokenEmpresa = await logar(s.baseUrl, 'coordenador', 'senha-coordenador-teste');
    const comEmpresa = await fetch(`${s.baseUrl}/api/admin/auditoria`, {
        headers: { authorization: `Bearer ${tokenEmpresa}` },
    });
    assert.equal(comEmpresa.status, 401);
});

test('consulta filtra empresa, autor e período com paginação', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();

    const antiga = s.catalogo.registrarAuditoria({
        empresa: EMPRESA,
        autor: 'root',
        acao: 'empresa.criar',
    });
    const recente = s.catalogo.registrarAuditoria({
        empresa: EMPRESA,
        autor: 'chefe',
        acao: 'login.sucesso',
    });
    const outra = s.catalogo.registrarAuditoria({
        empresa: 'OUTRA',
        autor: 'root',
        acao: 'login.sucesso',
    });

    s.catalogo.db
        .prepare('UPDATE auditoria SET criadoEm = ? WHERE id = ?')
        .run('2026-12-01T10:00:00.000Z', antiga.id);
    s.catalogo.db
        .prepare('UPDATE auditoria SET criadoEm = ? WHERE id = ?')
        .run('2026-12-08T10:00:00.000Z', recente.id);
    s.catalogo.db
        .prepare('UPDATE auditoria SET criadoEm = ? WHERE id = ?')
        .run('2026-12-02T10:00:00.000Z', outra.id);

    const consultar = async (consulta) => {
        const resp = await fetch(`${s.baseUrl}/api/admin/auditoria${consulta}`, {
            headers: { authorization: `Bearer ${token}` },
        });
        return { status: resp.status, corpo: await resp.json() };
    };

    const porEmpresa = await consultar(`?empresa=${EMPRESA.toLowerCase()}`);
    assert.equal(porEmpresa.status, 200);
    assert.equal(porEmpresa.corpo.total, 2);
    assert.ok(porEmpresa.corpo.itens.every((item) => item.empresa === EMPRESA));

    const porAutor = await consultar('?autor=ROOT');
    assert.equal(porAutor.corpo.total, 2);

    const porPeriodo = await consultar('?de=2026-12-08&ate=2026-12-08');
    assert.equal(porPeriodo.corpo.total, 1);
    assert.equal(porPeriodo.corpo.itens[0].acao, 'login.sucesso');

    assert.equal((await consultar('?de=09/12/2026')).status, 400);
    assert.equal((await consultar('?empresa=?')).status, 400);
    assert.equal((await consultar('?pagina=0')).status, 400);
});

test('paginação usa 50 registros por página', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();

    for (let i = 1; i <= 51; i += 1) {
        s.catalogo.registrarAuditoria({ empresa: EMPRESA, autor: 'root', acao: `teste.${i}` });
    }

    const primeira = await fetch(`${s.baseUrl}/api/admin/auditoria?empresa=${EMPRESA}&pagina=1`, {
        headers: { authorization: `Bearer ${token}` },
    });
    const dados = await primeira.json();
    assert.equal(dados.itens.length, 50);
    assert.equal(dados.total, 51);
    assert.equal(dados.paginas, 2);
    assert.equal(dados.pagina, 1);

    const segunda = await fetch(`${s.baseUrl}/api/admin/auditoria?empresa=${EMPRESA}&pagina=2`, {
        headers: { authorization: `Bearer ${token}` },
    });
    const dados2 = await segunda.json();
    assert.equal(dados2.itens.length, 1);
    assert.equal(dados2.pagina, 2);
});
