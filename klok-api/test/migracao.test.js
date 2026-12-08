import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { criarBanco, MIGRACOES } from '../db.js';

test('criarBanco aplica migrações e marca a versão atual', () => {
    const banco = criarBanco(':memory:');

    assert.equal(banco.userVersion(), MIGRACOES.length);
    assert.equal(banco.existeCoordenador(), false, 'nenhum coordenador é semeado no boot');
    banco.db.close();
});

test('banco legado migra sem perder dados', () => {
    const dir = mkdtempSync(join(tmpdir(), 'klok-migra-'));
    const caminho = join(dir, 'klok.db');
    const bruto = new DatabaseSync(caminho);
    bruto.exec(MIGRACOES[0].sql);
    bruto.exec("INSERT INTO funcionarios (nome) VALUES ('Sobrevivente')");
    bruto.exec(
        "INSERT INTO usuarios (usuario, senhaHash, tipo) VALUES ('antigo', 'hash', 'funcionario')"
    );
    bruto.close();

    const banco = criarBanco(caminho);
    assert.equal(banco.userVersion(), MIGRACOES.length, 'user_version deve subir para a versão atual');
    assert.ok(
        banco.listarFuncionarios().some((f) => f.nome === 'Sobrevivente'),
        'dados existentes devem ser preservados'
    );
    const antigo = banco.buscarUsuarioPorLogin('antigo');
    assert.ok(antigo, 'usuário pré-migração deve continuar existindo');
    assert.equal(
        Number(antigo.senhaVersao),
        0,
        'usuário migrado começa na versão 0 de senha, para não invalidar a sessão dele'
    );
    banco.db.close();
    rmSync(dir, { recursive: true, force: true });
});

test('banco legado com mestre vira coordenador e aceita um segundo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'klok-migra-mestre-'));
    const caminho = join(dir, 'klok.db');
    const bruto = new DatabaseSync(caminho);
    for (const migracao of MIGRACOES.slice(0, 5)) bruto.exec(migracao.sql);
    bruto.exec('PRAGMA user_version = 5');
    bruto.exec(
        "INSERT INTO usuarios (usuario, senhaHash, tipo) VALUES ('chefe-antigo', 'hash', 'mestre')"
    );
    bruto.close();

    const banco = criarBanco(caminho);
    const antigo = banco.buscarUsuarioPorLogin('chefe-antigo');
    assert.equal(antigo.tipo, 'coordenador', 'o papel antigo precisa ser renomeado');
    assert.equal(banco.contarCoordenadores(), 1);

    banco.criarCoordenador('segundo-chefe', 'senha-1234', 'Segundo', 'segundo@teste.com', '2');
    assert.equal(banco.contarCoordenadores(), 2, 'o índice único não pode mais barrar o segundo');

    const indice = banco.db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_usuarios_mestre'")
        .get();
    assert.equal(indice, undefined, 'o índice antigo precisa ser removido');

    banco.db.close();
    rmSync(dir, { recursive: true, force: true });
});

test('cada migração nova é aplicada em ordem e sem pular versão', () => {
    const versoes = MIGRACOES.map((m) => m.versao);
    assert.deepEqual(
        versoes,
        [...versoes].sort((a, b) => a - b),
        'as migrações precisam estar em ordem crescente'
    );
    assert.equal(new Set(versoes).size, versoes.length, 'não pode haver versão repetida');
    assert.equal(versoes[0], 1, 'a primeira migração é a versão 1');
    for (let i = 1; i < versoes.length; i += 1) {
        assert.equal(
            versoes[i],
            versoes[i - 1] + 1,
            `faltou a versão ${versoes[i - 1] + 1} entre ${versoes[i - 1]} e ${versoes[i]}`
        );
    }
});

test('atualizar senha incrementa a versão e mantém a sessão antiga revogada', () => {
    const banco = criarBanco(':memory:');
    banco.criarCoordenador('chefe', 'senha-1234', 'Chefe', 'chefe@teste.com', '1');
    const antes = banco.buscarUsuarioPorLogin('chefe');
    assert.equal(Number(antes.senhaVersao), 0);

    banco.atualizarSenha(antes.id, banco.criarHashSenha('outra-senha-9'));
    const depois = banco.buscarUsuarioPorLogin('chefe');
    assert.equal(Number(depois.senhaVersao), 1, 'a versão precisa subir a cada troca');

    banco.atualizarSenha(antes.id, banco.criarHashSenha('terceira-senha-8'));
    assert.equal(Number(banco.buscarUsuarioPorLogin('chefe').senhaVersao), 2);
    assert.ok(banco.validarSenha('terceira-senha-8', depois.senhaHash) === null, 'o hash antigo não vale mais');
    banco.db.close();
});

test('migração 7 cria a coluna empresa e grava nos usuários', () => {
    const banco = criarBanco(':memory:', { empresa: 'ACME' });
    assert.equal(banco.userVersion(), MIGRACOES.length);
    const coluna = banco.db
        .prepare("SELECT name FROM pragma_table_info('usuarios') WHERE name = 'empresa'")
        .get();
    assert.equal(coluna.name, 'empresa');

    const coordenador = banco.criarCoordenador('chefe', 'senha-1234', 'Chefe', 'c@acme.com', '1');
    assert.equal(coordenador.empresa, 'ACME');
    assert.equal(banco.criarUsuarioLocal('ana', 'senha-1234', 'Ana').empresa, 'ACME');
});

test('migração 8 cria solicitacoes com índices parciais', () => {
    const dir = mkdtempSync(join(tmpdir(), 'klok-migra-pedidos-'));
    const caminho = join(dir, 'klok.db');
    const bruto = new DatabaseSync(caminho);
    for (const migracao of MIGRACOES.slice(0, 7)) bruto.exec(migracao.sql);
    bruto.exec('PRAGMA user_version = 7');
    bruto.close();

    const banco = criarBanco(caminho);
    assert.equal(banco.userVersion(), MIGRACOES.length);
    const tabela = banco.db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'solicitacoes'")
        .get();
    assert.equal(tabela.name, 'solicitacoes');
    const indices = banco.db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'solicitacoes'")
        .all()
        .map((i) => i.name)
        .sort();
    assert.deepEqual(indices, ['idx_solicitacoes_google', 'idx_solicitacoes_status', 'idx_solicitacoes_usuario']);
    banco.db.close();
    rmSync(dir, { recursive: true, force: true });
});

test('coordenador antigo ganha funcionário vinculado na migração', () => {
    const dir = mkdtempSync(join(tmpdir(), 'klok-migra-coordenador-'));
    const caminho = join(dir, 'klok.db');
    const bruto = new DatabaseSync(caminho);
    for (const migracao of MIGRACOES.slice(0, 8)) bruto.exec(migracao.sql);
    bruto.exec('PRAGMA user_version = 8');
    bruto.exec(
        "INSERT INTO usuarios (usuario, senhaHash, tipo, nome, numero, email) VALUES ('chefe', 'hash', 'coordenador', 'Chefe Antigo', '1199', 'chefe@teste.com')"
    );
    bruto.exec("INSERT INTO funcionarios (nome, numero, email) VALUES ('Ja Existia', '', '')");
    bruto.close();

    const banco = criarBanco(caminho);
    const chefe = banco.buscarUsuarioPorLogin('chefe');
    assert.ok(chefe.funcionarioId, 'coordenador migrado precisa de funcionarioId');
    const funcionario = banco.buscarFuncionario(Number(chefe.funcionarioId));
    assert.equal(funcionario.nome, 'Chefe Antigo');
    assert.equal(funcionario.numero, '1199');
    assert.equal(funcionario.email, 'chefe@teste.com');
    assert.equal(banco.listarFuncionarios().length, 2, 'o funcionário que já existia continua');
    banco.db.close();
    rmSync(dir, { recursive: true, force: true });
});

test('migração 10 cria locais, pedidos e colunas da batida', () => {
    const banco = criarBanco(':memory:');
    assert.equal(banco.userVersion(), 10);

    const tabelas = banco.db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        .all()
        .map((t) => t.name);
    assert.ok(tabelas.includes('locais'));
    assert.ok(tabelas.includes('pedidos_local'));

    const colunas = banco.db.prepare('PRAGMA table_info(pontos)').all().map((c) => c.name);
    for (const nome of ['localId', 'dentroPerimetro', 'distanciaMetros', 'precisaoMetros']) {
        assert.ok(colunas.includes(nome), `pontos precisa da coluna ${nome}`);
    }
    banco.db.close();
});

test('migração 10 preserva pontos existentes', () => {
    const banco = criarBanco(':memory:');
    const funcionarioId = banco.criarFuncionario('Antigo');
    const ponto = banco.baterPonto(funcionarioId, 'batida');

    assert.equal(ponto.dentroPerimetro, null);
    assert.equal(banco.userVersion(), 10);
    banco.db.close();
});

const SEDE = { nome: 'Sede', latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };

test('tabela pontos não guarda latitude nem longitude', () => {
    const banco = criarBanco(':memory:');
    const colunas = banco.db.prepare('PRAGMA table_info(pontos)').all().map((c) => c.name);

    assert.equal(colunas.includes('latitude'), false);
    assert.equal(colunas.includes('longitude'), false);
    banco.db.close();
});

test('nome de local ativo é único e pode ser reutilizado depois da remoção', () => {
    const banco = criarBanco(':memory:');
    const local = banco.criarLocal(SEDE);

    assert.throws(() => banco.criarLocal(SEDE));
    banco.removerLocal(local.id);
    assert.ok(banco.criarLocal(SEDE));
    banco.db.close();
});
