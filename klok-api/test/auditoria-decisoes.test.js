import { test } from 'node:test';
import assert from 'node:assert/strict';

import { COORDENADOR, EMPRESA, iniciarApp, logarAdmin } from './helpers.js';

/** Ler a trilha direto do catálogo, porque a rota de consulta ainda não existe nesta tarefa. */
function trilha(s) {
    return s.catalogo.db.prepare('SELECT * FROM auditoria ORDER BY id').all();
}

test('senha, impersonação, solicitação e perímetro gravam auditoria', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();
    const cabecalhos = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

    const criado = await fetch(`${s.baseUrl}/api/admin/empresas/${EMPRESA}/coordenador`, {
        method: 'POST',
        headers: cabecalhos,
        body: JSON.stringify({
            usuario: 'chefe2',
            senha: 'senha-123456',
            nome: 'Chefe Dois',
            email: 'chefe2@teste.com',
            numero: '11988887777',
        }),
    });
    assert.equal(criado.status, 201);
    const coordenador = await criado.json();

    const senha = await fetch(
        `${s.baseUrl}/api/admin/empresas/${EMPRESA}/coordenadores/${coordenador.id}/senha`,
        {
            method: 'POST',
            headers: cabecalhos,
            body: JSON.stringify({ senha: 'senha-nova-123' }),
        }
    );
    assert.equal(senha.status, 204);

    const tokenCoordenador = await fetch(
        `${s.baseUrl}/api/admin/empresas/${EMPRESA}/coordenadores/${coordenador.id}/impersonar`,
        { method: 'POST', headers: cabecalhos }
    );
    assert.equal(tokenCoordenador.status, 200);
    const { token: tokenGerado } = await tokenCoordenador.json();

    const pedido = s.banco.criarSolicitacao({
        usuario: 'bia',
        senhaHash: null,
        nome: 'Bia',
        email: 'bia@teste.com',
    });
    const aprovado = await fetch(
        `${s.baseUrl}/api/admin/empresas/${EMPRESA}/solicitacoes/${pedido.id}/aprovar`,
        { method: 'POST', headers: cabecalhos }
    );
    assert.equal(aprovado.status, 201);

    const pedidoRecusado = s.banco.criarSolicitacao({
        usuario: 'caio',
        senhaHash: null,
        nome: 'Caio',
        email: 'caio@teste.com',
    });
    const recusado = await fetch(
        `${s.baseUrl}/api/admin/empresas/${EMPRESA}/solicitacoes/${pedidoRecusado.id}/recusar`,
        { method: 'POST', headers: cabecalhos }
    );
    assert.equal(recusado.status, 200);

    const usuario = s.banco.buscarUsuarioPorLogin(COORDENADOR.usuario);
    const localPedido = s.banco.criarPedidoLocal({
        tipo: 'criar',
        nome: 'Filial',
        latitude: -23.5,
        longitude: -46.6,
        raioMetros: 150,
        solicitadoPor: usuario.id,
    });
    const localAprovado = await fetch(
        `${s.baseUrl}/api/admin/empresas/${EMPRESA}/locais/pedidos/${localPedido.id}/aprovar`,
        { method: 'POST', headers: cabecalhos }
    );
    assert.equal(localAprovado.status, 200);

    const localRecusado = s.banco.criarPedidoLocal({
        tipo: 'criar',
        nome: 'Outra Filial',
        latitude: -23.6,
        longitude: -46.7,
        raioMetros: 150,
        solicitadoPor: usuario.id,
    });
    const recusaLocal = await fetch(
        `${s.baseUrl}/api/admin/empresas/${EMPRESA}/locais/pedidos/${localRecusado.id}/recusar`,
        { method: 'POST', headers: cabecalhos, body: JSON.stringify({ motivo: 'Fora do plano' }) }
    );
    assert.equal(recusaLocal.status, 200);

    const itens = trilha(s);
    const acoes = itens.map((item) => item.acao);
    for (const acao of [
        'coordenador.criar',
        'coordenador.senha',
        'admin.impersonar',
        'solicitacao.aprovar',
        'solicitacao.recusar',
        'local.aprovar',
        'local.recusar',
    ]) {
        assert.ok(acoes.includes(acao), acao);
    }

    const impersonacao = itens.find((item) => item.acao === 'admin.impersonar');
    assert.equal(impersonacao.alvo, 'chefe2');
    assert.equal(impersonacao.empresa, EMPRESA);
    assert.equal(impersonacao.autor, 'root');

    const local = itens.find((item) => item.acao === 'local.aprovar');
    assert.equal(local.alvo, 'Filial');
    assert.equal(local.detalhe, 'criar');

    const texto = JSON.stringify(itens);
    assert.equal(texto.includes(tokenGerado), false);
    assert.equal(texto.includes('-23.5'), false);
    assert.equal(texto.includes('-46.6'), false);
});
