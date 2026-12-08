import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { abrirCatalogo } from '../admin/catalogo.js';

test('migração 3 cria a tabela e os índices da auditoria', () => {
    const c = abrirCatalogo(':memory:');
    assert.equal(c.userVersion(), 3);

    const nomes = (tipo) =>
        c.db
            .prepare('SELECT name FROM sqlite_master WHERE type = ?')
            .all(tipo)
            .map((linha) => linha.name);

    assert.ok(nomes('table').includes('auditoria'));
    const indices = nomes('index');
    assert.ok(indices.includes('auditoria_criadoEm'));
    assert.ok(indices.includes('auditoria_empresa_criadoEm'));
    assert.ok(indices.includes('auditoria_autor_criadoEm'));
    c.fechar();
});

test('migração 3 é idempotente', () => {
    const dir = mkdtempSync(join(tmpdir(), 'klok-auditoria-'));
    const caminho = join(dir, 'catalogo.db');
    try {
        const primeira = abrirCatalogo(caminho);
        assert.equal(primeira.userVersion(), 3);
        primeira.fechar();

        const segunda = abrirCatalogo(caminho);
        assert.equal(segunda.userVersion(), 3);
        segunda.fechar();
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('grava e lista auditoria com filtros e paginação', () => {
    const c = abrirCatalogo(':memory:');
    const primeiro = c.registrarAuditoria({
        empresa: 'ACME',
        autorTipo: 'admin',
        autorId: 1,
        autor: 'root',
        acao: 'empresa.criar',
        alvo: 'ACME',
        resultado: 'sucesso',
    });
    assert.equal(primeiro.acao, 'empresa.criar');
    assert.equal(primeiro.empresa, 'ACME');

    c.registrarAuditoria({
        empresa: 'OUTRA',
        autorTipo: 'coordenador',
        autorId: 2,
        autor: 'chefe',
        acao: 'login.sucesso',
        resultado: 'sucesso',
    });
    c.registrarAuditoria({
        empresa: 'ACME',
        autorTipo: 'anonimo',
        autor: 'chefe',
        acao: 'login.falha',
        resultado: 'falha',
        detalhe: 'senha',
    });

    assert.equal(c.listarAuditoria({ empresa: 'ACME' }).total, 2);
    assert.equal(c.listarAuditoria({ autor: 'ROOT' }).total, 1, 'autor não diferencia maiúsculas');
    assert.equal(c.listarAuditoria({ autor: 'chefe' }).total, 2);

    const pagina = c.listarAuditoria({ empresa: 'ACME', limite: 1, pagina: 2 });
    assert.equal(pagina.total, 2);
    assert.equal(pagina.itens.length, 1);
    c.fechar();
});

test('expurgo apaga além de 180 dias e preserva o resto', () => {
    const dir = mkdtempSync(join(tmpdir(), 'klok-auditoria-'));
    const caminho = join(dir, 'catalogo.db');
    try {
        const c = abrirCatalogo(caminho);
        const antiga = c.registrarAuditoria({ autor: 'root', acao: 'antiga' });
        const recente = c.registrarAuditoria({ autor: 'root', acao: 'recente' });
        const limite = new Date(Date.now() - 181 * 24 * 60 * 60 * 1000).toISOString();
        c.db.prepare('UPDATE auditoria SET criadoEm = ? WHERE id = ?').run(limite, antiga.id);
        c.fechar();

        const reaberto = abrirCatalogo(caminho);
        const { itens } = reaberto.listarAuditoria({});
        assert.deepEqual(itens.map((item) => item.acao), ['recente']);
        assert.equal(itens[0].id, recente.id);
        reaberto.fechar();
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
