import { test } from 'node:test';
import assert from 'node:assert/strict';

import { criarAuditor } from '../admin/auditoria.js';

test('falha ao gravar não lança e vai para o log', () => {
    const logs = [];
    const auditar = criarAuditor({
        catalogo: {
            registrarAuditoria() {
                throw new Error('disco cheio');
            },
        },
        registrar: (texto) => logs.push(texto),
    });

    assert.doesNotThrow(() => auditar({ acao: 'empresa.criar' }));
    assert.match(logs[0], /disco cheio/);
});

test('gravação bem sucedida devolve o registro', () => {
    const auditar = criarAuditor({
        catalogo: {
            registrarAuditoria(dados) {
                return { id: 7, ...dados };
            },
        },
        registrar() {},
    });

    assert.equal(auditar({ acao: 'login.sucesso' }).id, 7);
});
