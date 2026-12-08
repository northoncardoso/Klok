# Plano de implementação da auditoria de ações administrativas

Data: 2026-12-08

Issue: #45

Design: `docs/superpowers/specs/2026-11-26-auditoria-design.md`

Branch: `feat/auditoria`, criada a partir de `main` no commit `71f77a0`.

## Objetivo

Registrar autor, empresa, ação, alvo, resultado e data das operações sensíveis
do Klok em uma tabela única do catálogo, oferecer consulta no painel
administrativo e expurgar registros com mais de 180 dias.

## Regras de execução

- TDD em todas as tarefas: escrever o teste, rodar e ver falhar, implementar,
  rodar e ver passar.
- Um commit por tarefa, com mensagem em português, formal, impessoal e sem
  hífen nem travessão.
- Não guardar senha, token, coordenada, IP, agente de navegador ou corpo de
  requisição.
- Falha de gravação da auditoria nunca altera a resposta da operação.
- Rodar `cd klok-api && npm test` ao fim de cada tarefa que mexe no backend.
- Rodar `npm run typecheck` na raiz antes do commit final.
- O servidor local em `http://localhost:3000` precisa ser reiniciado depois de
  mudanças no backend para o painel ver as rotas novas.

## Arquivos principais

- `klok-api/admin/catalogo.js`: migração 3, gravação, consulta e expurgo.
- `klok-api/admin/auditoria.js`: fachada tolerante a falha de gravação.
- `klok-api/admin/controladores.js`: login do admin, empresa, coordenador e
  injeção da auditoria.
- `klok-api/admin/consultas.js`: consulta global e abertura de empresa
  desativada.
- `klok-api/admin/escritas.js`: impersonação, senha, solicitações, perímetros,
  funcionário e exclusão de empresa.
- `klok-api/admin/exportacoes.js`: backup, restauração e CSV.
- `klok-api/controladores/auth.js`: login local e login Google.
- `klok-api/app.js`: cria a fachada e injeta nas rotas.
- `klok-api/admin/rotas.js`: `GET /api/admin/auditoria`.
- `klok-api/admin/painel/index.html`: seção Auditoria.
- `klok-api/admin/painel/admin.js`: filtros, tabela e paginação.
- `klok-api/test/auditoria-*.test.js`: testes novos.
- `README.md` e `AGENTS.md`: documentação.

---

## Tarefa 1: Tabela, gravação, consulta e expurgo no catálogo

### Teste primeiro

Criar `klok-api/test/auditoria-catalogo.test.js`:

```js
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
```

Rodar e ver falhar:

```bash
cd klok-api && node --test test/auditoria-catalogo.test.js
```

### Implementação

Em `klok-api/admin/catalogo.js`:

1. Importar `codigoEmpresa` de `../validacao.js`.
2. Exportar `RETENCAO_AUDITORIA_DIAS = 180`.
3. Adicionar a migração 3 em `MIGRACOES_CATALOGO`:

```sql
CREATE TABLE IF NOT EXISTS auditoria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    empresa TEXT,
    autorTipo TEXT NOT NULL,
    autorId INTEGER,
    autor TEXT NOT NULL,
    acao TEXT NOT NULL,
    alvo TEXT,
    alvoId INTEGER,
    resultado TEXT NOT NULL,
    detalhe TEXT,
    criadoEm TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS auditoria_criadoEm ON auditoria (criadoEm);
CREATE INDEX IF NOT EXISTS auditoria_empresa_criadoEm ON auditoria (empresa, criadoEm);
CREATE INDEX IF NOT EXISTS auditoria_autor_criadoEm ON auditoria (autor, criadoEm);
```

4. Adicionar funções internas:

```js
const TIPOS_AUTOR = ['admin', 'coordenador', 'funcionario', 'anonimo'];
const RESULTADOS_AUDITORIA = ['sucesso', 'falha'];

/** Aparar e limitar um texto curto da auditoria. */
function textoCurto(valor, max) {
    if (typeof valor !== 'string') return '';
    const limpo = valor.trim();
    return limpo.length > max ? limpo.slice(0, max) : limpo;
}

/** Converter um id opcional em inteiro positivo ou null. */
function idOpcional(valor) {
    const numero = Number(valor);
    return Number.isInteger(numero) && numero > 0 ? numero : null;
}

function buscarAuditoriaPorId(id) {
    return db.prepare('SELECT * FROM auditoria WHERE id = ?').get(id);
}

function registrarAuditoria(dados = {}) {
    const acao = textoCurto(dados.acao, 60);
    if (!acao) throw new Error('Ação da auditoria é obrigatória');

    const autorTipo = TIPOS_AUTOR.includes(dados.autorTipo) ? dados.autorTipo : 'anonimo';
    const resultado = RESULTADOS_AUDITORIA.includes(dados.resultado)
        ? dados.resultado
        : 'sucesso';
    const empresa = dados.empresa ? codigoEmpresa(dados.empresa) || null : null;

    const r = db
        .prepare(
            `INSERT INTO auditoria
                (empresa, autorTipo, autorId, autor, acao, alvo, alvoId, resultado, detalhe, criadoEm)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
            empresa,
            autorTipo,
            idOpcional(dados.autorId),
            textoCurto(dados.autor, 120),
            acao,
            textoCurto(dados.alvo, 120) || null,
            idOpcional(dados.alvoId),
            resultado,
            textoCurto(dados.detalhe, 200) || null,
            agora()
        );
    return buscarAuditoriaPorId(r.lastInsertRowid);
}

function listarAuditoria({ empresa, autor, de, ate, limite = 50, pagina = 1 } = {}) {
    const condicoes = [];
    const valores = [];

    if (empresa) {
        condicoes.push('empresa = ?');
        valores.push(codigoEmpresa(empresa));
    }
    if (autor) {
        condicoes.push('LOWER(autor) LIKE ?');
        valores.push(`%${String(autor).trim().toLowerCase()}%`);
    }
    if (de) {
        condicoes.push('criadoEm >= ?');
        valores.push(`${de}T00:00:00.000Z`);
    }
    if (ate) {
        condicoes.push('criadoEm <= ?');
        valores.push(`${ate}T23:59:59.999Z`);
    }

    const where = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
    const total = Number(
        db.prepare(`SELECT COUNT(*) AS total FROM auditoria ${where}`).get(...valores).total
    );

    const limiteSeguro = Math.min(Math.max(Number(limite) || 50, 1), 200);
    const paginaSegura = Math.max(Number(pagina) || 1, 1);
    const itens = db
        .prepare(
            `SELECT * FROM auditoria ${where}
             ORDER BY criadoEm DESC, id DESC
             LIMIT ? OFFSET ?`
        )
        .all(...valores, limiteSeguro, (paginaSegura - 1) * limiteSeguro);

    return { itens, total };
}

function expurgarAuditoria(dias = RETENCAO_AUDITORIA_DIAS) {
    const limite = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
    return db.prepare('DELETE FROM auditoria WHERE criadoEm < ?').run(limite).changes;
}
```

5. Logo depois de `aplicarMigracoes()`, executar o expurgo silencioso:

```js
try {
    expurgarAuditoria();
} catch {
    // O expurgo não pode impedir a abertura do catálogo.
}
```

6. Incluir `registrarAuditoria`, `buscarAuditoriaPorId`, `listarAuditoria` e
   `expurgarAuditoria` no objeto devolvido por `abrirCatalogo`.

### Verificação e commit

```bash
cd klok-api && node --test test/auditoria-catalogo.test.js
```

Commit: `Adiciona a tabela e as consultas de auditoria ao catálogo`

---

## Tarefa 2: Fachada tolerante a falha de gravação

### Teste primeiro

Criar `klok-api/test/auditoria-helper.test.js`:

```js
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
```

Rodar e ver falhar:

```bash
cd klok-api && node --test test/auditoria-helper.test.js
```

### Implementação

Criar `klok-api/admin/auditoria.js`:

```js
/**
 * Montar a fachada de gravação da auditoria. A falha de gravação vai para o log
 * e nunca muda a resposta da operação que já foi concluída.
 * @param {object} deps catálogo com registrarAuditoria e função de log
 * @returns {Function} auditar(dados) tolerante a falha
 */
export function criarAuditor({ catalogo, registrar = console.error }) {
    return function auditar(dados) {
        try {
            return catalogo.registrarAuditoria(dados);
        } catch (erro) {
            registrar(`[klok] falha ao gravar auditoria: ${erro?.message ?? erro}`);
            return null;
        }
    };
}
```

Commit: `Adiciona a fachada de gravação da auditoria`

---

## Tarefa 3: Injeção da auditoria e login de empresa

### Teste primeiro

Criar `klok-api/test/auditoria-login.test.js` com os casos:

1. Login local com falha responde 401 com a mesma mensagem de hoje e grava
   `login.falha`, `empresa`, `autor`, `autorTipo=anonimo`, `resultado=falha`,
   `detalhe=senha`, `autorId=null`.
2. Login local com usuário inexistente grava `detalhe=inexistente`.
3. Login local com sucesso grava `login.sucesso`, `autorTipo=coordenador`,
   `autorId` e `autor`.
4. Login Google de conta nova grava `login.falha` com `detalhe=cadastro` e o
   email informado.
5. Login Google de conta existente grava `login.sucesso` com
   `detalhe=google`.

Modelo do teste:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { COORDENADOR, EMPRESA, iniciarApp, logarAdmin, pedidoLogin } from './helpers.js';

async function trilha(baseUrl, token) {
    const resp = await fetch(`${baseUrl}/api/admin/auditoria`, {
        headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(resp.status, 200);
    return (await resp.json()).itens;
}

test('login local grava sucesso e falha', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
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

    const itens = await trilha(s.baseUrl, token);
    const senhaErrada = itens.find((item) => item.acao === 'login.falha' && item.autor === 'coordenador');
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
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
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

    const itens = await trilha(s.baseUrl, token);
    assert.ok(itens.some((item) => item.acao === 'login.falha' && item.detalhe === 'cadastro'));
    const ok = itens.find((item) => item.acao === 'login.sucesso');
    assert.equal(ok.autorTipo, 'coordenador');
    assert.equal(ok.autor, 'coordenador');
    assert.equal(ok.detalhe, 'google');
});
```

Rodar e ver falhar.

### Implementação

1. Em `klok-api/app.js`, importar `criarAuditor` de `./admin/auditoria.js` e
   criar a fachada depois de `enviarEmailFinal`:

```js
const auditar = criarAuditor({ catalogo, registrar: registrar ?? console.error });
```

Incluir `auditar` no objeto `deps`.

2. Em `klok-api/controladores/auth.js`, a assinatura passa a aceitar
   `auditar = () => {}`:

```js
export function criarControladoresAuth({
    gerarTokenEmpresa,
    googleClient,
    enviarEmail,
    auditar = () => {},
}) {
```

3. No `login` local:

```js
const encontrado = banco.validarSenha(usuarioLimpo, senhaLimpa);
if (encontrado) {
    const token = await gerarTokenEmpresa(encontrado, req.empresa);
    auditar({
        empresa: req.empresa,
        autorTipo: encontrado.tipo,
        autorId: encontrado.id,
        autor: encontrado.usuario,
        acao: 'login.sucesso',
        alvo: encontrado.usuario,
    });
    return res.json({ ... });
}

const pedido = banco.validarSenhaSolicitacao(usuarioLimpo, senhaLimpa);
if (pedido?.status === 'pendente') {
    auditar({
        empresa: req.empresa,
        autorTipo: 'anonimo',
        autor: usuarioLimpo,
        acao: 'login.falha',
        alvo: usuarioLimpo,
        resultado: 'falha',
        detalhe: 'pendente',
    });
    return res.status(403).json({ ... });
}
if (pedido?.status === 'recusado') {
    auditar({
        empresa: req.empresa,
        autorTipo: 'anonimo',
        autor: usuarioLimpo,
        acao: 'login.falha',
        alvo: usuarioLimpo,
        resultado: 'falha',
        detalhe: 'recusado',
    });
    return res.status(403).json({ ... });
}

const existe = !!banco.buscarUsuarioPorLogin(usuarioLimpo);
auditar({
    empresa: req.empresa,
    autorTipo: 'anonimo',
    autor: usuarioLimpo,
    acao: 'login.falha',
    alvo: usuarioLimpo,
    resultado: 'falha',
    detalhe: existe ? 'senha' : 'inexistente',
});
return res.status(401).json({ erro: 'Usuário ou senha incorretos' });
```

4. No `loginGoogle`, declarar `let emailTentado = ''` antes do `try` e
   preencher assim que o payload chegar. Registrar:

- sucesso: `acao: 'login.sucesso'`, `detalhe: 'google'`, `autorTipo` e
  `autorId` do usuário, `autor: usuario.usuario`.
- pedido pendente, recusado ou decidido: `acao: 'login.falha'`,
  `autor: emailTentado || 'google'`, `resultado: 'falha'`, `detalhe` igual a
  `pendente`, `recusado` ou `decidido`.
- cadastro criado: `detalhe: 'cadastro'`.
- token inválido, `sub` ausente ou email inválido: `detalhe: 'google'` ou
  `detalhe: 'email'`, com `autor: emailTentado || 'google'`.

Não registrar 400 de `idToken` ausente, porque não houve tentativa de
autenticação.

### Verificação e commit

```bash
cd klok-api && node --test test/auditoria-login.test.js
```

Commit: `Registra login de empresa e do Google na auditoria`

---

## Tarefa 4: Login do admin e ações de empresa

### Teste primeiro

Criar `klok-api/test/auditoria-empresas.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { iniciarApp, logarAdmin } from './helpers.js';

async function trilha(baseUrl, token, consulta = '') {
    const resp = await fetch(`${baseUrl}/api/admin/auditoria${consulta}`, {
        headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(resp.status, 200);
    return (await resp.json()).itens;
}

test('login do admin grava sucesso e falha', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    s.catalogo.db.prepare('DELETE FROM auditoria').run();

    const falha = await fetch(`${s.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ usuario: 'root', senha: 'errada' }),
    });
    assert.equal(falha.status, 401);
    await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');

    const itens = await trilha(s.baseUrl, token);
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

    const acoes = (await trilha(s.baseUrl, token, '?empresa=NOVA')).map((item) => item.acao);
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
```

Rodar e ver falhar.

### Implementação

1. Em `klok-api/admin/controladores.js`, adicionar `auditar = () => {}` na
   assinatura de `criarControladoresAdmin` e repassar para
   `criarConsultasAdmin`, `criarEscritasAdmin` e `criarExportacoesAdmin`.

2. No `login` do admin:

```js
if (!usuario || !senha) {
    auditar({
        autorTipo: 'anonimo',
        autor: usuario,
        acao: 'login.admin.falha',
        resultado: 'falha',
        detalhe: 'dados',
    });
    return res.status(400).json({ erro: 'Informe usuário e senha' });
}
const admin = catalogo.verificarSenhaAdmin(usuario, senha);
if (!admin) {
    auditar({
        autorTipo: 'anonimo',
        autor: usuario,
        acao: 'login.admin.falha',
        resultado: 'falha',
        detalhe: 'credencial',
    });
    return res.status(401).json({ erro: 'Usuário ou senha incorretos' });
}
auditar({
    autorTipo: 'admin',
    autorId: admin.id,
    autor: admin.usuario,
    acao: 'login.admin.sucesso',
    alvo: admin.usuario,
});
```

3. No `criarEmpresa`:

```js
auditar({
    autorTipo: 'admin',
    autorId: req.admin?.id,
    autor: req.admin?.usuario,
    empresa: resultado.codigo,
    acao: 'empresa.criar',
    alvo: resultado.codigo,
});
```

4. No `atualizarEmpresa`, buscar `const antes = catalogo.buscarEmpresa(codigo)`
   antes de chamar o gerenciador e, depois do sucesso, registrar:

- `empresa.renomear` quando `nome !== undefined` e o nome mudou.
- `empresa.desativar` quando `ativa === false` e `antes.desativadaEm` era nulo.
- `empresa.reativar` quando `ativa === true` e `antes.desativadaEm` existia.

5. No `criarCoordenador`, registrar `coordenador.criar` com
   `empresa: aberta.empresa.codigo`, `alvo: criado.usuario`,
   `alvoId: criado.id`.

6. Em `klok-api/admin/consultas.js`, aceitar `auditar = () => {}` e, no
   `resumo`, depois de abrir a empresa, registrar `empresa.abrir_desativada`
   quando `aberta.empresa.desativadaEm` existir:

```js
if (aberta.empresa.desativadaEm) {
    auditar({
        autorTipo: 'admin',
        autorId: req.admin?.id,
        autor: req.admin?.usuario,
        empresa: aberta.empresa.codigo,
        acao: 'empresa.abrir_desativada',
        alvo: aberta.empresa.codigo,
    });
}
```

### Verificação e commit

```bash
cd klok-api && node --test test/auditoria-empresas.test.js
```

Commit: `Registra login do admin e ações de empresa na auditoria`

---

## Tarefa 5: Senha, impersonação, solicitações e perímetros

### Teste primeiro

Criar `klok-api/test/auditoria-decisoes.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { COORDENADOR, EMPRESA, iniciarApp, logarAdmin } from './helpers.js';

async function trilha(baseUrl, token) {
    const resp = await fetch(`${baseUrl}/api/admin/auditoria`, {
        headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(resp.status, 200);
    return (await resp.json()).itens;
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

    const itens = await trilha(s.baseUrl, token);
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
```

Rodar e ver falhar.

### Implementação

1. Em `klok-api/admin/escritas.js`, adicionar `auditar = () => {}` na
   assinatura e registrar depois do sucesso de cada ação:

- `redefinirSenhaCoordenador`: `acao: 'coordenador.senha'`,
  `empresa: aberta.empresa.codigo`, `alvo: coordenador.usuario`,
  `alvoId: coordenador.id`.
- `impersonarCoordenador`: `acao: 'admin.impersonar'`,
  `empresa: aberta.empresa.codigo`, `alvo: coordenador.usuario`,
  `alvoId: coordenador.id`. Não incluir o token no detalhe.
- `apagarFuncionario`: buscar o funcionário antes de apagar e guardar o nome.
  Depois do sucesso, `acao: 'funcionario.excluir'`, `alvo: funcionario.nome`,
  `alvoId: id`.
- `aprovarSolicitacao`: buscar `pedido = banco.buscarSolicitacaoPorId(id)`
  antes do serviço e, depois do sucesso, `acao: 'solicitacao.aprovar'`,
  `alvo: pedido?.usuario ?? pedido?.email ?? String(id)`, `alvoId: id`.
- `recusarSolicitacao`: mesmo padrão, com `acao: 'solicitacao.recusar'`.
- `aprovarPedidoLocal`: `acao: 'local.aprovar'`,
  `alvo: pedido.nome ?? pedido.localNomeAtual ?? String(pedido.id)`,
  `alvoId: pedido.id`, `detalhe: pedido.tipo`.
- `recusarPedidoLocal`: mesmo padrão, com `acao: 'local.recusar'`.
- `apagarEmpresa`: `acao: 'empresa.apagar'`, `empresa: codigo`,
  `alvo: codigo`.

2. Todos os registros do painel usam `autorTipo: 'admin'`,
   `autorId: req.admin?.id`, `autor: req.admin?.usuario`.

### Verificação e commit

```bash
cd klok-api && node --test test/auditoria-decisoes.test.js
```

Commit: `Registra decisões de cadastro e de perímetro na auditoria`

---

## Tarefa 6: Backup, restauração, CSV e exclusão de funcionário

### Teste primeiro

Criar `klok-api/test/auditoria-exportacoes.test.js` com os casos:

1. `GET /api/admin/empresas/TESTE/banco/backup` grava `backup.baixar`.
2. `POST /api/admin/empresas/TESTE/banco/restaurar` com os bytes do backup
   grava `backup.restaurar`.
3. `GET .../funcionarios.csv` e `GET .../pontos.csv` gravam `csv.exportar` com
   `alvo` igual a `funcionarios` e `pontos`.
4. `DELETE .../funcionarios/:id` grava `funcionario.excluir` com o nome do
   funcionário apagado.

Modelo:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { EMPRESA, iniciarApp, logarAdmin } from './helpers.js';

async function trilha(baseUrl, token) {
    const resp = await fetch(`${baseUrl}/api/admin/auditoria`, {
        headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(resp.status, 200);
    return (await resp.json()).itens;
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
        (await fetch(`${s.baseUrl}/api/admin/empresas/${EMPRESA}/funcionarios.csv`, {
            headers: cabecalhos,
        })).status,
        200
    );
    assert.equal(
        (await fetch(`${s.baseUrl}/api/admin/empresas/${EMPRESA}/pontos.csv`, {
            headers: cabecalhos,
        })).status,
        200
    );

    const itens = await trilha(s.baseUrl, token);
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

    const itens = await trilha(s.baseUrl, token);
    const exclusao = itens.find((item) => item.acao === 'funcionario.excluir');
    assert.equal(exclusao.alvo, 'Apagar');
    assert.equal(exclusao.alvoId, id);
    assert.equal(exclusao.empresa, EMPRESA);
});
```

Rodar e ver falhar.

### Implementação

Em `klok-api/admin/exportacoes.js`, aceitar `auditar = () => {}` e registrar:

- `backup`: depois do `VACUUM INTO` bem sucedido, antes de `res.download`,
  `acao: 'backup.baixar'`, `empresa: aberta.empresa.codigo`,
  `alvo: aberta.empresa.codigo`.
- `restaurarBackup`: no caminho `res.json({ sucesso: true, versao: ... })`,
  `acao: 'backup.restaurar'`, `empresa: codigo`, `alvo: codigo`,
  `detalhe: `versão ${reaberta.banco.userVersion()}``.
- `exportarFuncionariosCsv`: depois de `enviarCsv`, `acao: 'csv.exportar'`,
  `alvo: 'funcionarios'`.
- `exportarPontosCsv`: depois de `enviarCsv`, `acao: 'csv.exportar'`,
  `alvo: 'pontos'`.

Em `klok-api/admin/escritas.js`, a exclusão de funcionário já foi tratada na
tarefa 5.

### Verificação e commit

```bash
cd klok-api && node --test test/auditoria-exportacoes.test.js
```

Commit: `Registra backup, restauração e exportação na auditoria`

---

## Tarefa 7: Rota de consulta com filtros e paginação

### Teste primeiro

Criar `klok-api/test/auditoria-consulta.test.js`:

```js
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
    s.catalogo.registrarAuditoria({ empresa: 'OUTRA', autor: 'root', acao: 'login.sucesso' });

    s.catalogo.db
        .prepare('UPDATE auditoria SET criadoEm = ? WHERE id = ?')
        .run('2026-12-01T10:00:00.000Z', antiga.id);
    s.catalogo.db
        .prepare('UPDATE auditoria SET criadoEm = ? WHERE id = ?')
        .run('2026-12-08T10:00:00.000Z', recente.id);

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
    assert.equal((await consultar('?empresa=1')).status, 400);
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
```

Rodar e ver falhar.

### Implementação

1. Em `klok-api/admin/consultas.js`, aceitar `catalogo` e `auditar`:

```js
export function criarConsultasAdmin({ gerenciador, catalogo, auditar = () => {} }) {
```

2. Adicionar o controlador:

```js
function listarAuditoria(req, res) {
    const empresa = req.query.empresa ? codigoEmpresa(req.query.empresa) : null;
    if (req.query.empresa && !empresa) {
        return res.status(400).json({ erro: 'Empresa inválida' });
    }
    const de = dataIso(req.query.de);
    if (req.query.de && de === null) {
        return res.status(400).json({ erro: 'Data inicial inválida' });
    }
    const ate = dataIso(req.query.ate);
    if (req.query.ate && ate === null) {
        return res.status(400).json({ erro: 'Data final inválida' });
    }
    const pagina = inteiroPositivo(req.query.pagina, 1);
    if (req.query.pagina && pagina === null) {
        return res.status(400).json({ erro: 'Página inválida' });
    }
    const autor = typeof req.query.autor === 'string' ? req.query.autor.trim() : '';

    const { itens, total } = catalogo.listarAuditoria({
        empresa,
        autor,
        de,
        ate,
        limite: 50,
        pagina,
    });

    res.json({
        itens,
        pagina,
        paginas: total === 0 ? 0 : Math.ceil(total / 50),
        total,
    });
}
```

3. Incluir `listarAuditoria` no retorno de `criarConsultasAdmin`.

4. Em `klok-api/admin/controladores.js`, chamar
   `criarConsultasAdmin({ gerenciador, catalogo, auditar })`.

5. Em `klok-api/admin/rotas.js`, adicionar:

```js
rota.get('/auditoria', autenticarAdmin, seguro(c.listarAuditoria));
```

### Verificação e commit

```bash
cd klok-api && node --test test/auditoria-consulta.test.js
```

Commit: `Expõe a consulta de auditoria no painel administrativo`

---

## Tarefa 8: Seção Auditoria no painel

### Teste primeiro

Em `klok-api/test/painel.test.js`, adicionar os IDs e funções novos:

```js
test('painel tem a seção de auditoria', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const html = await (await fetch(`${s.baseUrl}/admin`)).text();
    for (const id of [
        'filtro-auditoria',
        'auditoria-empresa',
        'auditoria-autor',
        'auditoria-de',
        'auditoria-ate',
        'auditoria-limpar',
        'auditoria-anterior',
        'auditoria-proximo',
        'auditoria-paginacao',
        'tabela-auditoria',
        'mensagem-auditoria',
    ]) {
        assert.match(html, new RegExp(`id="${id}"`));
    }

    const js = await (await fetch(`${s.baseUrl}/admin/admin.js`)).text();
    assert.match(js, /carregarAuditoria/);
    assert.match(js, /limparFiltrosAuditoria/);
    assert.match(js, /desenharSeletorAuditoriaEmpresas/);
});
```

Rodar e ver falhar.

### Implementação no HTML

Em `klok-api/admin/painel/index.html`, dentro de `#bloco-painel`, depois do
cartão de Empresas e antes do cartão do seletor de empresa, inserir:

```html
<div class="cartao">
    <h2>Auditoria</h2>
    <p class="dica">
        Registro das ações sensíveis, com retenção de 180 dias. Consulta restrita ao admin.
    </p>

    <form id="filtro-auditoria" class="formulario">
        <label for="auditoria-empresa">Empresa</label>
        <select id="auditoria-empresa">
            <option value="">Todas</option>
        </select>

        <label for="auditoria-autor">Autor</label>
        <input id="auditoria-autor" maxlength="120" placeholder="trecho do usuário" />

        <label for="auditoria-de">De</label>
        <input id="auditoria-de" type="date" />

        <label for="auditoria-ate">Até</label>
        <input id="auditoria-ate" type="date" />

        <button type="submit">Filtrar</button>
        <button id="auditoria-limpar" class="secundario" type="button">Limpar</button>
    </form>

    <div class="paginacao">
        <button id="auditoria-anterior" class="secundario" type="button">Anterior</button>
        <p id="auditoria-paginacao" class="dica"></p>
        <button id="auditoria-proximo" class="secundario" type="button">Próxima</button>
    </div>

    <div class="tabela-rolagem">
        <table>
            <thead>
                <tr>
                    <th>Data</th>
                    <th>Empresa</th>
                    <th>Autor</th>
                    <th>Ação</th>
                    <th>Alvo</th>
                    <th>Resultado</th>
                </tr>
            </thead>
            <tbody id="tabela-auditoria"></tbody>
        </table>
    </div>
    <p id="mensagem-auditoria" class="mensagem" role="alert"></p>
</div>
```

### Implementação no JavaScript

Em `klok-api/admin/painel/admin.js`:

1. No `estado`, adicionar `auditoriaPagina: 1` e `auditoriaPaginas: 0`.
2. Adicionar o mapa de rótulos:

```js
const ROTULO_ACAO = {
    'login.sucesso': 'Login',
    'login.falha': 'Tentativa de login',
    'login.admin.sucesso': 'Login do admin',
    'login.admin.falha': 'Tentativa de login do admin',
    'admin.impersonar': 'Impersonação',
    'empresa.criar': 'Criação de empresa',
    'empresa.renomear': 'Renomeação de empresa',
    'empresa.desativar': 'Desativação de empresa',
    'empresa.reativar': 'Reativação de empresa',
    'empresa.apagar': 'Exclusão de empresa',
    'empresa.abrir_desativada': 'Abertura de empresa desativada',
    'coordenador.criar': 'Criação de coordenador',
    'coordenador.senha': 'Redefinição de senha',
    'solicitacao.aprovar': 'Aprovação de cadastro',
    'solicitacao.recusar': 'Recusa de cadastro',
    'local.aprovar': 'Aprovação de perímetro',
    'local.recusar': 'Recusa de perímetro',
    'backup.baixar': 'Download de backup',
    'backup.restaurar': 'Restauração de backup',
    'csv.exportar': 'Exportação CSV',
    'funcionario.excluir': 'Exclusão de funcionário',
};

const ROTULO_RESULTADO = { sucesso: 'Sucesso', falha: 'Falha' };
```

3. Adicionar `desenharSeletorAuditoriaEmpresas`, preservando a escolha atual:

```js
function desenharSeletorAuditoriaEmpresas() {
    const seletor = porId('auditoria-empresa');
    const atual = seletor.value;
    seletor.textContent = '';

    const todas = document.createElement('option');
    todas.value = '';
    todas.textContent = 'Todas';
    seletor.append(todas);

    for (const empresa of estado.empresas) {
        const opcao = document.createElement('option');
        opcao.value = empresa.codigo;
        opcao.textContent = `${empresa.codigo}: ${empresa.nome}`;
        seletor.append(opcao);
    }

    seletor.value = estado.empresas.some((empresa) => empresa.codigo === atual) ? atual : '';
}
```

Chamar dentro de `desenharEmpresas`, antes de `desenharSeletorEmpresas` ou
depois.

4. Adicionar `carregarAuditoria`:

```js
async function carregarAuditoria(pagina = 1) {
    const parametros = new URLSearchParams();
    const empresa = porId('auditoria-empresa').value;
    if (empresa) parametros.set('empresa', empresa);
    const autor = porId('auditoria-autor').value.trim();
    if (autor) parametros.set('autor', autor);
    const de = porId('auditoria-de').value;
    if (de) parametros.set('de', de);
    const ate = porId('auditoria-ate').value;
    if (ate) parametros.set('ate', ate);
    parametros.set('pagina', String(pagina));

    try {
        const dados = (await api(`/api/admin/auditoria?${parametros}`)) ?? {};
        const itens = Array.isArray(dados.itens) ? dados.itens : [];
        const paginas = Number(dados.paginas) || 0;
        const atual = Number(dados.pagina) || 1;
        const total = Number(dados.total) || 0;

        estado.auditoriaPagina = atual;
        estado.auditoriaPaginas = paginas;

        const corpo = porId('tabela-auditoria');
        corpo.textContent = '';
        if (itens.length === 0) {
            linhaVazia(corpo, 6, 'Nenhum registro no filtro.');
        } else {
            for (const item of itens) {
                const linha = document.createElement('tr');
                linha.append(
                    celulaTexto(formatarDataHora(item.criadoEm)),
                    celulaTexto(item.empresa ?? 'Global'),
                    celulaTexto(item.autor || 'anônimo'),
                    celulaTexto(ROTULO_ACAO[item.acao] ?? item.acao),
                    celulaTexto(item.alvo ?? ''),
                    celulaTexto(ROTULO_RESULTADO[item.resultado] ?? item.resultado)
                );
                corpo.append(linha);
            }
        }

        porId('auditoria-paginacao').textContent =
            paginas === 0
                ? 'Nenhum registro encontrado.'
                : `Página ${atual} de ${paginas}, ${total === 1 ? '1 registro' : `${total} registros`}.`;
        porId('auditoria-anterior').disabled = atual <= 1;
        porId('auditoria-proximo').disabled = paginas === 0 || atual >= paginas;
    } catch (erro) {
        mensagem('mensagem-auditoria', erro.message);
    }
}
```

5. Adicionar `limparFiltrosAuditoria`:

```js
function limparFiltrosAuditoria() {
    porId('filtro-auditoria').reset();
    carregarAuditoria(1);
}
```

6. Em `entrarNoPainel`, chamar `carregarAuditoria(1)` junto de
   `carregarEmpresas()`.
7. Em `sair`, limpar a tabela, a paginação, os filtros e o estado:

```js
porId('tabela-auditoria').textContent = '';
porId('auditoria-paginacao').textContent = '';
porId('filtro-auditoria').reset();
porId('auditoria-anterior').disabled = true;
porId('auditoria-proximo').disabled = true;
estado.auditoriaPagina = 1;
estado.auditoriaPaginas = 0;
```

8. Adicionar os eventos no fim do arquivo:

```js
porId('filtro-auditoria').addEventListener('submit', (evento) => {
    evento.preventDefault();
    carregarAuditoria(1);
});

porId('auditoria-limpar').addEventListener('click', limparFiltrosAuditoria);

porId('auditoria-anterior').addEventListener('click', () => {
    if (estado.auditoriaPagina <= 1) return;
    carregarAuditoria(estado.auditoriaPagina - 1);
});

porId('auditoria-proximo').addEventListener('click', () => {
    if (estado.auditoriaPaginas === 0 || estado.auditoriaPagina >= estado.auditoriaPaginas) return;
    carregarAuditoria(estado.auditoriaPagina + 1);
});
```

### Verificação e commit

```bash
cd klok-api && node --test test/painel.test.js
```

Commit: `Adiciona a seção de auditoria ao painel`

---

## Tarefa 9: Privacidade e falha de gravação

### Teste primeiro

Criar `klok-api/test/auditoria-privacidade.test.js` com os casos:

1. A trilha não contém senha, token, latitude ou longitude depois de login,
   impersonação, aprovação de perímetro e backup.
2. Falha de gravação não muda a resposta de uma criação de empresa e vai para o
   log.

Modelo:

```js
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
```

Rodar e ver falhar.

### Implementação

Se os testes anteriores estiverem corretos, esta tarefa não deve exigir código
novo. Se algo falhar, corrigir a gravação para não incluir o valor proibido e
confirmar que a fachada `criarAuditor` está sendo usada em todos os caminhos.

### Verificação e commit

```bash
cd klok-api && node --test test/auditoria-privacidade.test.js
```

Commit: `Cobre privacidade e falha de gravação da auditoria`

---

## Tarefa 10: Documentação e verificação final

1. Atualizar `README.md`:
   - Na arquitetura, trocar `catalogo.db → empresas | admins` por
     `catalogo.db → empresas | admins | auditoria`.
   - Na tabela de API, adicionar
     `GET /api/admin/auditoria | admin | Consulta a trilha de auditoria`.
   - Na seção do painel, citar a seção Auditoria, os filtros e a retenção de
     180 dias.
2. Atualizar `AGENTS.md`:
   - Atualizar o número de testes do backend para o total real.
   - Adicionar o item J com a auditoria concluída e a issue #45.
   - Remover a auditoria da lista de pendências.
3. Rodar a suíte inteira:

```bash
cd klok-api && npm test
```

4. Rodar o typecheck do app:

```bash
cd /home/northoncardoso/dev/projetos/klok && npm run typecheck
```

5. Reiniciar o servidor local para o painel ver as rotas novas.
6. Conferir `git status` e confirmar que só entraram os arquivos previstos.
7. Commit final: `Atualiza a documentação da auditoria`

---

## Critérios de aceite

- Migração 3 do catálogo cria `auditoria` e os três índices, e é idempotente.
- Login local, login Google e login do admin gravam sucesso e falha.
- Cada ação do escopo grava o código definido no design.
- Falha de gravação não altera a resposta da operação.
- `GET /api/admin/auditoria` exige admin, filtra por empresa, autor e período,
  pagina de 50 em 50 e devolve `itens`, `total` e `paginas`.
- O painel tem a seção Auditoria com filtros, tabela e paginação.
- O expurgo apaga registros com mais de 180 dias.
- Nenhuma linha contém senha, token ou coordenada.
- `npm test` e `npm run typecheck` verdes.
- README e AGENTS.md atualizados.
