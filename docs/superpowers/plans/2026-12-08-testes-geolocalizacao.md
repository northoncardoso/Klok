# Testes automatizados da geolocalização: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Goal:** Fechar as lacunas de teste da geolocalização no backend e criar a primeira suíte automatizada do aplicativo, cobrindo leitura de GPS, batida de ponto e configuração de perímetros.

**Architecture:** Duas fases independentes. A fase 1 amplia os testes já existentes com `node:test`, sem dependência nova, atacando as brechas que a cobertura apontou. A fase 2 instala `jest-expo` com `@testing-library/react-native` e testa a camada de GPS e as duas telas que a geolocalização tocou. Os testes existentes continuam valendo: o plano adiciona casos, não reescreve os que já passam.

**Tech Stack:** Node 22 com `node:test` e `node:sqlite` no backend; Expo SDK 57, React 19.2, React Native 0.86, Jest 29, `jest-expo` 57 e `@testing-library/react-native` 14 no aplicativo.

**Spec:** `docs/superpowers/specs/2026-11-24-geolocalizacao-ponto-design.md`

## Situação encontrada

A geolocalização já tem teste no backend, e a cobertura é alta: `geolocalizacao.js` com 100% de linhas e 90,57% de branches; `controladores/locais.js` com 95,45%; `controladores/pontos.js` com 95,12%. O que falta está localizado:

- `controladores/locais.js` linhas 48 e 49: pedido sem coordenada nunca é testado.
- `controladores/locais.js` linhas 64 e 65: `localId` inválido nunca é testado.
- Apuração: não há teste de antimeridiano, de desempate entre dois locais fora, de local com dado quebrado nem da vizinhança exata da borda.
- Aprovação: a transação e o conflito de nome repetido não têm teste.
- Privacidade: não há teste provando que latitude e longitude não entram na tabela `pontos`.
- Aplicativo: zero teste automatizado. `localizacao.ts`, `PontoScreen.tsx`, `CoordenadasScreen.tsx` e o trecho de `api.ts` que a geolocalização usa dependem só de inspeção manual.

O plano cobre essas lacunas em 12 tarefas, sendo 6 no backend e 6 no aplicativo.

## Global Constraints

- Backend exige Node 22.5 ou mais novo. A CI usa Node 24.
- Não adicionar dependência ao backend. A suíte usa apenas `node:test`, `node:assert/strict` e os auxiliares de `klok-api/test/helpers.js`.
- No aplicativo, usar `jest-expo` da linha 57 e Jest 29. Não subir para `jest-expo` 58 nem Jest 30: a documentação do Expo exige Jest 30 a partir do SDK 58, e o projeto está no SDK 57.
- Instalar as dependências do aplicativo com `npx expo install --dev`, para o Expo escolher as versões compatíveis com o SDK 57. Versões esperadas: `jest-expo` 57.0.6, `jest` 29.7.0, `@types/jest` 29.5.14, `@testing-library/react-native` 14.1.1 e `test-renderer` 1.3.3.
- Nenhum teste acessa rede real, GPS real, `SecureStore` real ou banco fora de `:memory:` e diretório temporário.
- A coordenada do funcionário não pode ser persistida nem aparecer em log. O backend não tem middleware de log de requisição hoje, então a prova fica no schema e no conteúdo gravado (Task 5). Se um middleware de log for adicionado no futuro, o teste de privacidade precisa ser revisto.
- Todo texto gerado fica em português, sem hífen e sem travessão.
- Estado de partida: 227 testes no backend, 97,71% de linhas e 89,00% de branches. O aplicativo tem zero teste automatizado e só roda `tsc --noEmit` na CI.

## Review Focus

1. Coordenada em qualquer ponto aceito pela validação, inclusive antimeridiano e os limites ±90 e ±180, precisa produzir distância correta. A fórmula atual só é exercitada entre São Paulo e Rio.
2. Precisão na vizinhança da borda: com margem de 1 milímetro, o resultado precisa alternar entre dentro, indeterminado e fora na ordem certa, sem depender de igualdade exata em ponto flutuante.
3. Pedido de perímetro com coordenada ausente ou `localId` inválido precisa responder 400, e não 500 nem 404.
4. Falha no meio da aprovação precisa desfazer a escrita do local, porque a regra promete transação.
5. No aplicativo, quatro tentativas de GPS sem sinal precisam registrar o ponto sem coordenada, com a mensagem exata, sem travar o botão.

---

## Fase 1: backend

### Task 1: Fixar a distância e o contrato de leitura de coordenada

**Files:**
- Modify: `klok-api/test/geolocalizacao.test.js`

**Interfaces:**
- Consumes: `distanciaEmMetros(origem, destino)`, `lerCoordenada(corpo)` e `raioValido(raio)`, exportados por `klok-api/geolocalizacao.js`.
- Produces: nada de novo. A tarefa amplia a suíte.

- [x] **Step 1: Escrever os testes de distância em pontos conhecidos**

Adicionar ao arquivo:

```js
test('um grau de latitude equivale a cerca de 111 km', () => {
    const metros = distanciaEmMetros({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 });
    assert.ok(metros > 111000 && metros < 111400, `recebido ${metros}`);
});

test('um grau de longitude no equador equivale a cerca de 111 km', () => {
    const metros = distanciaEmMetros({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 });
    assert.ok(metros > 111100 && metros < 111500, `recebido ${metros}`);
});

test('distância atravessa o antimeridiano sem dar a volta ao mundo', () => {
    const metros = distanciaEmMetros(
        { latitude: 0, longitude: 179.9 },
        { latitude: 0, longitude: -179.9 }
    );
    assert.ok(metros > 22000 && metros < 22500, `recebido ${metros}`);
});
```

- [x] **Step 2: Escrever os testes de aceitação e recusa**

Adicionar:

```js
test('lerCoordenada aceita os limites exatos de latitude e longitude', () => {
    for (const [latitude, longitude] of [
        [90, 180],
        [-90, -180],
        [0, 0],
    ]) {
        const { coordenada } = lerCoordenada({ latitude, longitude });
        assert.deepEqual(coordenada, { latitude, longitude, precisaoMetros: 0 });
    }
});

test('lerCoordenada recusa número textual e valor infinito', () => {
    assert.ok(lerCoordenada({ latitude: '-23.5', longitude: -46.6 }).erro);
    assert.ok(lerCoordenada({ latitude: -23.5, longitude: '-46.6' }).erro);
    assert.ok(lerCoordenada({ latitude: Infinity, longitude: -46.6 }).erro);
    assert.ok(lerCoordenada({ latitude: NaN, longitude: -46.6 }).erro);
});

test('lerCoordenada converte precisão textual numérica', () => {
    const { coordenada } = lerCoordenada({ latitude: -23.5, longitude: -46.6, precisaoMetros: '50' });
    assert.equal(coordenada.precisaoMetros, 50);
    assert.ok(lerCoordenada({ latitude: -23.5, longitude: -46.6, precisaoMetros: Infinity }).erro);
});

test('raioValido aceita as bordas e recusa fora delas', () => {
    assert.equal(raioValido(100), true);
    assert.equal(raioValido(150), true);
    assert.equal(raioValido(99.9), false);
    assert.equal(raioValido(150.1), false);
    assert.equal(raioValido('120'), true);
    assert.equal(raioValido('x'), false);
});
```

- [x] **Step 3: Rodar a suíte**

Run: `cd klok-api && node --test test/geolocalizacao.test.js`
Expected: PASS nos testes novos. Se algum falhar, o código divergiu da especificação e a tarefa passa a ser correção do código, não ajuste da expectativa.

- [x] **Step 4: Commit**

```bash
git add klok-api/test/geolocalizacao.test.js
git commit -m "test: fixar distância e leitura de coordenada da geolocalização"
```

### Task 2: Cobrir borda exata, desempate e locais inválidos

**Files:**
- Modify: `klok-api/test/geolocalizacao.test.js`

**Interfaces:**
- Consumes: `apurarPerimetro(locais, coordenada)` e `distanciaEmMetros`.
- Produces: nada de novo.

- [x] **Step 1: Escrever os testes da vizinhança da borda**

A igualdade exata é instável em ponto flutuante. Os testes usam 1 milímetro de folga para cada lado, calculado a partir da distância real, sem número mágico:

```js
const LOCAL_DO_TESTE = { id: 1, latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };

test('um milímetro dentro da borda conta como dentro', () => {
    const coordenada = { latitude: -23.5505 + 0.0009, longitude: -46.6333 };
    const distancia = distanciaEmMetros(coordenada, LOCAL_DO_TESTE);
    const resultado = apurarPerimetro([LOCAL_DO_TESTE], {
        ...coordenada,
        precisaoMetros: LOCAL_DO_TESTE.raioMetros - distancia - 0.001,
    });

    assert.ok(distancia < LOCAL_DO_TESTE.raioMetros, 'a coordenada precisa começar dentro');
    assert.equal(resultado.dentroPerimetro, 1);
});

test('um milímetro além da borda conta como fora', () => {
    const coordenada = { latitude: -23.5505 + 0.0018, longitude: -46.6333 };
    const distancia = distanciaEmMetros(coordenada, LOCAL_DO_TESTE);
    const resultado = apurarPerimetro([LOCAL_DO_TESTE], {
        ...coordenada,
        precisaoMetros: distancia - LOCAL_DO_TESTE.raioMetros + 0.001,
    });

    assert.ok(distancia > LOCAL_DO_TESTE.raioMetros, 'a coordenada precisa começar fora');
    assert.equal(resultado.dentroPerimetro, 0);
});

test('precisão que cruza a borda deixa o resultado indeterminado', () => {
    const coordenada = { latitude: -23.5505 + 0.0018, longitude: -46.6333 };
    const distancia = distanciaEmMetros(coordenada, LOCAL_DO_TESTE);
    const resultado = apurarPerimetro([LOCAL_DO_TESTE], {
        ...coordenada,
        precisaoMetros: distancia - LOCAL_DO_TESTE.raioMetros - 0.001,
    });

    assert.ok(distancia > LOCAL_DO_TESTE.raioMetros, 'a coordenada precisa começar fora');
    assert.equal(resultado.dentroPerimetro, null);
});
```

- [x] **Step 2: Escrever os testes de desempate**

```js
test('entre dois locais dentro vence o mais próximo', () => {
    const perto = { id: 1, latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };
    const umPoucoLonge = { id: 2, latitude: -23.5512, longitude: -46.6333, raioMetros: 150 };
    const resultado = apurarPerimetro([umPoucoLonge, perto], {
        ...perto,
        precisaoMetros: 5,
    });

    assert.equal(resultado.localId, 1);
    assert.equal(resultado.dentroPerimetro, 1);
});

test('entre dois locais fora vence o mais próximo', () => {
    const longe = { id: 1, latitude: -23.6, longitude: -46.7, raioMetros: 150 };
    const perto = { id: 2, latitude: -23.56, longitude: -46.64, raioMetros: 150 };
    const resultado = apurarPerimetro([longe, perto], {
        latitude: -23.5505,
        longitude: -46.6333,
        precisaoMetros: 5,
    });

    assert.equal(resultado.localId, 2);
    assert.equal(resultado.dentroPerimetro, 0);
});
```

- [x] **Step 3: Escrever os testes de local inválido e precisão textual**

```js
test('local com coordenada ou raio inválido é ignorado', () => {
    const quebrado = { id: 1, latitude: null, longitude: -46.6, raioMetros: 150 };
    const semRaio = { id: 2, latitude: -23.5, longitude: -46.6, raioMetros: 'x' };
    const valido = { id: 3, latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };

    assert.equal(
        apurarPerimetro([quebrado, semRaio, valido], { ...valido, precisaoMetros: 5 }).localId,
        3
    );
    assert.equal(apurarPerimetro([quebrado, semRaio], { ...valido, precisaoMetros: 5 }), null);
});

test('precisão textual numérica é aceita na apuração', () => {
    const local = { id: 1, latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };
    const resultado = apurarPerimetro([local], {
        latitude: -23.5505 + 0.0018,
        longitude: -46.6333,
        precisaoMetros: '100',
    });

    assert.equal(resultado.precisaoMetros, 100);
});
```

- [x] **Step 4: Rodar e conferir**

Run: `cd klok-api && node --test test/geolocalizacao.test.js`
Expected: PASS. Este passo mede o comportamento real de borda: se `distancia - precisao == raio` cair em fora, há erro de comparação em `apurarPerimetro` e o código precisa mudar de `>` para `>=` na condição de fora.

- [x] **Step 5: Commit**

```bash
git add klok-api/test/geolocalizacao.test.js
git commit -m "test: cobrir borda exata e desempate da apuração de perímetro"
```

### Task 3: Fechar o contrato HTTP dos pedidos de perímetro

**Files:**
- Modify: `klok-api/test/locais.test.js`

**Interfaces:**
- Consumes: `iniciarApp({ semLocal: true })`, `logar`, `COORDENADOR_SENHA` de `klok-api/test/helpers.js`; as rotas `GET /api/locais` e `POST /api/locais/pedidos`.
- Produces: nada de novo.

- [x] **Step 1: Escrever os testes das brechas já identificadas**

Adicionar ao arquivo:

```js
test('pedido sem coordenada responde 400', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarCoordenador(s);

    const { status, corpo } = await pedir(s.baseUrl, token, {
        tipo: 'criar',
        nome: 'Sem coordenada',
        raioMetros: 120,
    });
    assert.equal(status, 400);
    assert.equal(corpo.erro, 'Coordenada é obrigatória');
});

test('localId inválido responde 400', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarCoordenador(s);

    for (const localId of [0, -1, 1.5, 'x', undefined]) {
        const { status } = await pedir(s.baseUrl, token, { ...NOVO, tipo: 'editar', localId });
        assert.equal(status, 400, `deveria recusar localId ${localId}`);
    }
});

test('raio nas bordas 100 e 150 é aceito', async (t) => {
    const s = await iniciarApp({ semLocal: true });
    t.after(() => s.fechar());
    const token = await logarCoordenador(s);

    assert.equal((await pedir(s.baseUrl, token, { ...NOVO, nome: 'Mínimo', raioMetros: 100 })).status, 201);
    // O pedido de criação pendente bloqueia o segundo, então a segunda borda usa edição de local existente.
    const local = s.banco.criarLocal({ ...NOVO });
    const borda = await pedir(s.baseUrl, token, {
        ...NOVO,
        tipo: 'editar',
        localId: local.id,
        raioMetros: 150,
    });
    assert.equal(borda.status, 201);
});

test('raio logo fora das bordas é recusado', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarCoordenador(s);

    assert.equal((await pedir(s.baseUrl, token, { ...NOVO, raioMetros: 99.9 })).status, 400);
    assert.equal((await pedir(s.baseUrl, token, { ...NOVO, raioMetros: 150.1 })).status, 400);
});

test('coordenada textual numérica é recusada no pedido', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await logarCoordenador(s);

    const { status } = await pedir(s.baseUrl, token, {
        ...NOVO,
        latitude: '-23.5489',
        longitude: '-46.6388',
    });
    assert.equal(status, 400);
});

test('empresa sem perímetro lista arrays vazios', async (t) => {
    const s = await iniciarApp({ semLocal: true });
    t.after(() => s.fechar());
    const token = await logarCoordenador(s);

    const { status, corpo } = await listar(s.baseUrl, token);
    assert.equal(status, 200);
    assert.deepEqual(corpo, { locais: [], pendentes: [] });
});
```

- [x] **Step 2: Rodar**

Run: `cd klok-api && node --test test/locais.test.js`
Expected: PASS. Qualquer falha aqui indica divergência entre controlador e especificação.

- [x] **Step 3: Commit**

```bash
git add klok-api/test/locais.test.js
git commit -m "test: fechar contrato http dos pedidos de perímetro"
```

### Task 4: Provar a transação da aprovação e o nome repetido

**Files:**
- Modify: `klok-api/test/admin-locais.test.js`

**Interfaces:**
- Consumes: `iniciarApp`, `logarAdmin`, `EMPRESA`, as rotas `/api/admin/empresas/:codigo/locais/pedidos/:id/aprovar` e `:id/recusar`; `s.banco.decidirPedidoLocal`.
- Produces: nada de novo.

- [x] **Step 1: Escrever o teste de nome repetido**

```js
test('aprovação de criação com nome já ativo responde 409 e mantém o pedido pendente', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const tokenCoordenador = await logarCoordenador(s);
    const tokenAdmin = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    const { corpo: pedido } = await pedir(s.baseUrl, tokenCoordenador, { ...NOVO, nome: LOCAL.nome });

    const { status, corpo } = await adminPost(s, tokenAdmin, `${caminhoPedidos(pedido.id)}/aprovar`);

    assert.equal(status, 409);
    assert.ok(corpo.erro);
    assert.equal(s.banco.listarLocais().length, 1, 'o local repetido não pode ser criado');
    assert.equal(s.banco.buscarPedidoLocal(pedido.id).status, 'pendente');
});
```

- [x] **Step 2: Escrever o teste de falha no meio da transação**

O gerenciador mantém a conexão em cache, então substituir o método de `s.banco` afeta a rota:

```js
test('falha ao decidir o pedido desfaz a criação do local', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const tokenCoordenador = await logarCoordenador(s);
    const tokenAdmin = await logarAdmin(s.baseUrl, 'root', 'senha-admin-teste');
    const { corpo: pedido } = await pedir(s.baseUrl, tokenCoordenador, NOVO);

    const original = s.banco.decidirPedidoLocal;
    s.banco.decidirPedidoLocal = () => {
        throw new Error('falha injetada');
    };
    t.after(() => {
        s.banco.decidirPedidoLocal = original;
    });

    const { status } = await adminPost(s, tokenAdmin, `${caminhoPedidos(pedido.id)}/aprovar`);

    assert.equal(status, 500);
    assert.equal(s.banco.listarLocais().length, 1, 'o local criado na transação precisa sumir');
    assert.equal(s.banco.buscarPedidoLocal(pedido.id).status, 'pendente');
});
```

- [x] **Step 3: Rodar**

Run: `cd klok-api && node --test test/admin-locais.test.js`
Expected: PASS nos dois testes. Se o segundo devolver 200, a transação não está sendo usada e a tarefa vira correção em `klok-api/admin/escritas.js`.

- [x] **Step 4: Commit**

```bash
git add klok-api/test/admin-locais.test.js
git commit -m "test: provar transação e nome repetido na aprovação de perímetro"
```

### Task 5: Provar que a coordenada não é persistida e fixar o índice de nome

**Files:**
- Modify: `klok-api/test/pontos.test.js`
- Modify: `klok-api/test/migracao.test.js`

**Interfaces:**
- Consumes: a tabela `pontos`, a tabela `locais` e `banco.criarLocal`.
- Produces: nada de novo.

- [x] **Step 1: Escrever o teste de schema em `migracao.test.js`**

Declarar a constante no topo do arquivo, logo depois dos imports:

```js
const SEDE = { nome: 'Sede', latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };
```

E adicionar os testes:

```js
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
```

- [x] **Step 2: Escrever o teste de conteúdo em `pontos.test.js`**

```js
test('coordenada da batida não aparece em nenhuma coluna gravada', async (t) => {
    const s = await iniciarApp();
    t.after(() => s.fechar());
    const token = await criarFuncionarioLogado(s, 'sem-persistencia');

    await bater(s.baseUrl, token, DENTRO);

    const linha = s.banco.db.prepare('SELECT * FROM pontos ORDER BY id DESC LIMIT 1').get();
    const serializado = JSON.stringify(linha);
    assert.equal(Object.keys(linha).includes('latitude'), false);
    assert.equal(Object.keys(linha).includes('longitude'), false);
    assert.equal(serializado.includes(String(DENTRO.latitude)), false);
    assert.equal(serializado.includes(String(DENTRO.longitude)), false);
});
```

- [x] **Step 3: Rodar**

Run: `cd klok-api && node --test test/pontos.test.js test/migracao.test.js`
Expected: PASS.

- [x] **Step 4: Commit**

```bash
git add klok-api/test/pontos.test.js klok-api/test/migracao.test.js
git commit -m "test: provar descarte da coordenada e unicidade do nome do local"
```

### Task 6: Criar o comando de cobertura e atualizar a contagem

**Files:**
- Modify: `klok-api/package.json`
- Modify: `AGENTS.md`

**Interfaces:**
- Produces: script `npm run test:coverage` no backend.

- [x] **Step 1: Adicionar o script**

Em `klok-api/package.json`, dentro de `scripts`:

```json
"test:coverage": "node --experimental-test-coverage --test \"test/*.test.js\""
```

- [x] **Step 2: Rodar e registrar o resultado**

Run: `cd klok-api && npm run test:coverage`
Expected: a suíte inteira passa e o relatório mostra `geolocalizacao.js` com 100% de linhas e acima de 95% de branches. Anotar o total de testes.

- [x] **Step 3: Atualizar o AGENTS.md**

Trocar a frase que hoje diz que a suíte tem 175 testes pelo total real e acrescentar o comando `npm run test:coverage` na seção "Como rodar e testar".

- [x] **Step 4: Commit**

```bash
git add klok-api/package.json AGENTS.md
git commit -m "test: adicionar cobertura do backend e atualizar a contagem"
```

---

## Fase 2: aplicativo

### Task 7: Instalar e configurar a suíte do aplicativo

**Files:**
- Modify: `package.json`
- Modify: `tsconfig.json`
- Modify: `.github/workflows/ci.yml`
- Create: `__tests__/fumaca-test.tsx`

**Interfaces:**
- Produces: `npm test` e `npm run test:coverage` no aplicativo; preset `jest-expo`; `__tests__` como pasta de testes.

- [x] **Step 1: Instalar as dependências**

Run: `npx expo install --dev jest-expo jest @types/jest @testing-library/react-native test-renderer`
Expected: `package.json` e `package-lock.json` atualizados com a linha 57 do `jest-expo` e Jest 29. Se o Expo instalar Jest 30 ou `jest-expo` 58, fixar `jest-expo@57.0.6`, `jest@29.7.0` e `@types/jest@29.5.14`.

- [x] **Step 2: Configurar o package.json**

Adicionar os scripts:

```json
"test": "jest",
"test:coverage": "jest --coverage"
```

E o bloco:

```json
"jest": {
  "preset": "jest-expo",
  "transformIgnorePatterns": [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|standard-navigation)"
  ]
}
```

- [x] **Step 3: Ajustar o tsconfig**

Em `tsconfig.json`, trocar `"types": ["node"]` por `"types": ["node", "jest"]`.

- [x] **Step 4: Escrever o teste de fumaça**

`__tests__/fumaca-test.tsx`:

```tsx
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

test('a suíte renderiza um componente nativo', async () => {
    await render(<Text>Klok</Text>);
    expect(screen.getByText('Klok')).toBeTruthy();
});
```

- [x] **Step 5: Rodar**

Run: `npm test`
Expected: 1 teste passa.

Run: `npm run typecheck`
Expected: sem erro.

- [x] **Step 6: Ligar a suíte na CI**

No job `app` de `.github/workflows/ci.yml`, depois de `npx tsc --noEmit`:

```yaml
      - run: npm test
```

- [x] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json __tests__/fumaca-test.tsx .github/workflows/ci.yml
git commit -m "test: configurar jest no aplicativo e ligar a suíte na ci"
```

### Task 8: Testar a leitura de GPS

**Files:**
- Create: `__tests__/localizacao-test.ts`
- Verify: `localizacao.ts` (mudança só se um teste revelar defeito)

**Interfaces:**
- Consumes: `obterCoordenada()` de `localizacao.ts`; módulo `expo-location`.
- Produces: mocks reutilizáveis por `PontoScreen` e `CoordenadasScreen` não são necessários; cada tela mocka o módulo `../localizacao`.

- [x] **Step 1: Montar os mocks**

```ts
import * as Location from 'expo-location';
import { obterCoordenada } from '../localizacao';

jest.mock('expo-location', () => ({
    Accuracy: { High: 4 },
    hasServicesEnabledAsync: jest.fn(),
    requestForegroundPermissionsAsync: jest.fn(),
    getCurrentPositionAsync: jest.fn(),
}));

const Localizacao = Location as jest.Mocked<typeof Location>;

beforeEach(() => {
    jest.clearAllMocks();
});
```

- [x] **Step 2: Escrever os testes de impedimento**

```ts
test('serviço desligado devolve motivo servico e não pede permissão', async () => {
    Localizacao.hasServicesEnabledAsync.mockResolvedValue(false);

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'servico' });
    expect(Localizacao.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});

test('falha ao consultar o serviço também devolve servico', async () => {
    Localizacao.hasServicesEnabledAsync.mockRejectedValue(new Error('sem api'));

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'servico' });
});

test('permissão negada devolve motivo permissao', async () => {
    Localizacao.hasServicesEnabledAsync.mockResolvedValue(true);
    Localizacao.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false } as never);

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'permissao' });
    expect(Localizacao.getCurrentPositionAsync).not.toHaveBeenCalled();
});
```

- [x] **Step 3: Escrever os testes de leitura**

```ts
test('posição lida vira coordenada com precisão arredondada', async () => {
    Localizacao.hasServicesEnabledAsync.mockResolvedValue(true);
    Localizacao.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never);
    Localizacao.getCurrentPositionAsync.mockResolvedValue({
        coords: { latitude: -23.5505, longitude: -46.6333, accuracy: 12.6 },
    } as never);

    await expect(obterCoordenada()).resolves.toEqual({
        latitude: -23.5505,
        longitude: -46.6333,
        precisaoMetros: 13,
    });
});

test('precisão ausente ou negativa vira zero', async () => {
    Localizacao.hasServicesEnabledAsync.mockResolvedValue(true);
    Localizacao.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never);

    for (const accuracy of [null, -3]) {
        Localizacao.getCurrentPositionAsync.mockResolvedValue({
            coords: { latitude: 0, longitude: 0, accuracy },
        } as never);
        const resultado = await obterCoordenada();
        expect(resultado).toMatchObject({ precisaoMetros: 0 });
    }
});

test('três falhas e sucesso na quarta tentativa devolvem a coordenada', async () => {
    Localizacao.hasServicesEnabledAsync.mockResolvedValue(true);
    Localizacao.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never);
    Localizacao.getCurrentPositionAsync
        .mockRejectedValueOnce(new Error('sem sinal'))
        .mockRejectedValueOnce(new Error('sem sinal'))
        .mockRejectedValueOnce(new Error('sem sinal'))
        .mockResolvedValue({ coords: { latitude: 1, longitude: 2, accuracy: 5 } } as never);

    await expect(obterCoordenada()).resolves.toEqual({
        latitude: 1,
        longitude: 2,
        precisaoMetros: 5,
    });
    expect(Localizacao.getCurrentPositionAsync).toHaveBeenCalledTimes(4);
});

test('quatro falhas devolvem motivo sinal', async () => {
    Localizacao.hasServicesEnabledAsync.mockResolvedValue(true);
    Localizacao.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never);
    Localizacao.getCurrentPositionAsync.mockRejectedValue(new Error('sem sinal'));

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'sinal' });
    expect(Localizacao.getCurrentPositionAsync).toHaveBeenCalledTimes(4);
});
```

- [x] **Step 4: Escrever o teste de tempo limite**

```ts
test('leitura travada estoura em 10 segundos e a tentativa seguinte vale', async () => {
    jest.useFakeTimers();
    Localizacao.hasServicesEnabledAsync.mockResolvedValue(true);
    Localizacao.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never);
    Localizacao.getCurrentPositionAsync
        .mockImplementationOnce(() => new Promise(() => {}))
        .mockResolvedValue({ coords: { latitude: 3, longitude: 4, accuracy: 8 } } as never);

    const promessa = obterCoordenada();
    await jest.advanceTimersByTimeAsync(10000);

    await expect(promessa).resolves.toMatchObject({ latitude: 3, precisaoMetros: 8 });
    jest.useRealTimers();
});
```

- [x] **Step 5: Rodar**

Run: `npm test -- localizacao-test`
Expected: 9 testes passam. Se o teste de tempo limite travar, a limpeza do timer em `comLimite` está errada e `localizacao.ts` precisa de correção.

- [x] **Step 6: Commit**

```bash
git add __tests__/localizacao-test.ts
git commit -m "test: cobrir leitura de gps e tentativas da batida"
```

### Task 9: Testar a batida de ponto na tela

**Files:**
- Create: `__tests__/ponto-screen-test.tsx`
- Verify: `screens/PontoScreen.tsx` (mudança só se um teste revelar defeito)

**Interfaces:**
- Consumes: `PontoScreen({ token })`, `obterCoordenada` de `../localizacao` e `api` de `../api`.
- Produces: nada de novo.

- [x] **Step 1: Montar os mocks**

```tsx
import { Alert, Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import PontoScreen from '../screens/PontoScreen';
import { api } from '../api';
import { obterCoordenada } from '../localizacao';

jest.mock('../api');
jest.mock('../localizacao');

const Api = api as jest.Mocked<typeof api>;
const Obter = obterCoordenada as jest.MockedFunction<typeof obterCoordenada>;

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined as never);
    Api.meusPontos.mockResolvedValue([]);
});

afterEach(() => {
    jest.useRealTimers();
});
```

- [x] **Step 2: Escrever os testes de impedimento**

```tsx
test('serviço desligado abre aviso com atalho para as configurações', async () => {
    Obter.mockResolvedValue({ motivo: 'servico' });
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(Alert.alert).toHaveBeenCalledWith(
        'Localização necessária',
        expect.stringContaining('Ative o serviço'),
        expect.any(Array)
    );
    expect(Api.baterPonto).not.toHaveBeenCalled();
});

test('permissão negada não registra ponto', async () => {
    Obter.mockResolvedValue({ motivo: 'permissao' });
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(Api.baterPonto).not.toHaveBeenCalled();
});
```

- [x] **Step 3: Escrever os testes de envio**

```tsx
test('sem sinal registra ponto sem coordenada e avisa', async () => {
    Obter.mockResolvedValue({ motivo: 'sinal' });
    Api.baterPonto.mockResolvedValue({ id: 1 } as never);
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() => expect(Api.baterPonto).toHaveBeenCalledWith('batida', null, 'tok'));
    expect(Alert.alert).toHaveBeenCalledWith(
        'Ponto registrado',
        'Ponto registrado sem coordenada verificada.'
    );
});

test('coordenada lida é enviada com o ponto', async () => {
    const coordenada = { latitude: -23.5, longitude: -46.6, precisaoMetros: 5 };
    Obter.mockResolvedValue(coordenada);
    Api.baterPonto.mockResolvedValue({ id: 1 } as never);
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() => expect(Api.baterPonto).toHaveBeenCalledWith('batida', coordenada, 'tok'));
    expect(Api.meusPontos).toHaveBeenCalledTimes(2);
});

test('erro do backend aparece no aviso', async () => {
    Obter.mockResolvedValue({ latitude: 0, longitude: 0, precisaoMetros: 5 });
    Api.baterPonto.mockRejectedValue(new Error('Empresa sem perímetro aprovado'));
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() =>
        expect(Alert.alert).toHaveBeenCalledWith('Erro', 'Empresa sem perímetro aprovado')
    );
});
```

- [x] **Step 4: Escrever o teste de botão ocupado**

```tsx
test('durante o envio o botão mostra Registrando e fica desabilitado', async () => {
    Obter.mockResolvedValue({ latitude: 0, longitude: 0, precisaoMetros: 5 });
    let resolver: (valor: unknown) => void = () => {};
    Api.baterPonto.mockReturnValue(new Promise((r) => {
        resolver = r;
    }) as never);
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));
    expect(screen.getByText('Registrando...')).toBeTruthy();

    resolver({ id: 1 });
    await waitFor(() => expect(screen.getByText('Bater o Ponto')).toBeTruthy());
});
```

- [x] **Step 5: Rodar**

Run: `npm test -- ponto-screen-test`
Expected: PASS. Se o aviso de erro vier com texto genérico, conferir `mensagemDeErro`.

- [x] **Step 6: Commit**

```bash
git add __tests__/ponto-screen-test.tsx
git commit -m "test: cobrir batida de ponto com gps na tela"
```

### Task 10: Testar a tela de configuração de coordenadas

**Files:**
- Create: `__tests__/coordenadas-screen-test.tsx`
- Verify: `screens/CoordenadasScreen.tsx` (mudança só se um teste revelar defeito)

**Interfaces:**
- Consumes: `CoordenadasScreen({ token })`, `api.listarLocais`, `api.pedirLocal` e `obterCoordenada`.
- Produces: nada de novo.

- [x] **Step 1: Montar os mocks e a carga inicial**

```tsx
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import CoordenadasScreen from '../screens/CoordenadasScreen';
import { api } from '../api';
import { obterCoordenada } from '../localizacao';

jest.mock('../api');
jest.mock('../localizacao');

const Api = api as jest.Mocked<typeof api>;
const Obter = obterCoordenada as jest.MockedFunction<typeof obterCoordenada>;

const LOCAL = { id: 1, nome: 'Sede', latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    Api.listarLocais.mockResolvedValue({ locais: [LOCAL], pendentes: [] });
    Api.pedirLocal.mockResolvedValue({ id: 9, status: 'pendente' } as never);
});

afterEach(() => {
    jest.useRealTimers();
});
```

- [x] **Step 2: Escrever o teste de listagem e situação**

```tsx
test('mostra o perímetro ativo e a situação do pedido pendente', async () => {
    Api.listarLocais.mockResolvedValue({
        locais: [LOCAL],
        pendentes: [{ ...LOCAL, id: 2, tipo: 'editar', status: 'pendente', localId: LOCAL.id }],
    });
    render(<CoordenadasScreen token="tok" />);

    expect(await screen.findByText('Sede')).toBeTruthy();
    expect(screen.getByText('Pedido de edição pendente de aprovação.')).toBeTruthy();
});
```

- [x] **Step 3: Escrever os testes de validação**

```tsx
test('nome vazio não envia pedido', async () => {
    render(<CoordenadasScreen token="tok" />);
    fireEvent.press(await screen.findByText('Novo perímetro'));
    fireEvent.press(screen.getByText('Enviar pedido'));

    expect(Alert.alert).toHaveBeenCalledWith('Atenção', 'Informe o nome do perímetro.');
    expect(Api.pedirLocal).not.toHaveBeenCalled();
});

test('raio fora de 100 a 150 não envia pedido', async () => {
    render(<CoordenadasScreen token="tok" />);
    fireEvent.press(await screen.findByText('Novo perímetro'));
    fireEvent.changeText(screen.getByPlaceholderText('Nome do perímetro'), 'Filial');
    fireEvent.changeText(screen.getByPlaceholderText('Raio em metros (100 a 150)'), '99');
    fireEvent.changeText(screen.getByPlaceholderText('Latitude'), '-23.5');
    fireEvent.changeText(screen.getByPlaceholderText('Longitude'), '-46.6');
    fireEvent.press(screen.getByText('Enviar pedido'));

    expect(Alert.alert).toHaveBeenCalledWith('Atenção', 'O raio precisa ficar entre 100 e 150 metros.');
    expect(Api.pedirLocal).not.toHaveBeenCalled();
});

test('coordenada fora da faixa não envia pedido', async () => {
    render(<CoordenadasScreen token="tok" />);
    fireEvent.press(await screen.findByText('Novo perímetro'));
    fireEvent.changeText(screen.getByPlaceholderText('Nome do perímetro'), 'Filial');
    fireEvent.changeText(screen.getByPlaceholderText('Latitude'), '91');
    fireEvent.changeText(screen.getByPlaceholderText('Longitude'), '-46.6');
    fireEvent.press(screen.getByText('Enviar pedido'));

    expect(Alert.alert).toHaveBeenCalledWith('Atenção', 'Informe latitude e longitude válidas.');
    expect(Api.pedirLocal).not.toHaveBeenCalled();
});
```

- [x] **Step 4: Escrever o teste de vírgula decimal e envio confirmado**

```tsx
test('vírgula decimal é aceita e o pedido de criação é enviado', async () => {
    render(<CoordenadasScreen token="tok" />);
    fireEvent.press(await screen.findByText('Novo perímetro'));
    fireEvent.changeText(screen.getByPlaceholderText('Nome do perímetro'), 'Filial');
    fireEvent.changeText(screen.getByPlaceholderText('Raio em metros (100 a 150)'), '120');
    fireEvent.changeText(screen.getByPlaceholderText('Latitude'), '-23,5489');
    fireEvent.changeText(screen.getByPlaceholderText('Longitude'), '-46,6388');
    fireEvent.press(screen.getByText('Enviar pedido'));

    const botoes = (Alert.alert as jest.Mock).mock.calls.at(-1)[2];
    await botoes.find((b: { text: string }) => b.text === 'Enviar').onPress();

    await waitFor(() =>
        expect(Api.pedirLocal).toHaveBeenCalledWith(
            {
                tipo: 'criar',
                nome: 'Filial',
                latitude: -23.5489,
                longitude: -46.6388,
                raioMetros: 120,
            },
            'tok'
        )
    );
});
```

- [x] **Step 5: Escrever os testes de edição, exclusão e GPS**

```tsx
test('edição envia o localId', async () => {
    render(<CoordenadasScreen token="tok" />);
    fireEvent.press(await screen.findByLabelText('Editar Sede'));
    fireEvent.press(screen.getByText('Enviar pedido'));
    const botoes = (Alert.alert as jest.Mock).mock.calls.at(-1)[2];
    await botoes.find((b: { text: string }) => b.text === 'Enviar').onPress();

    await waitFor(() =>
        expect(Api.pedirLocal).toHaveBeenCalledWith(
            expect.objectContaining({ tipo: 'editar', localId: LOCAL.id }),
            'tok'
        )
    );
});

test('exclusão envia o pedido do local escolhido', async () => {
    render(<CoordenadasScreen token="tok" />);
    fireEvent.press(await screen.findByLabelText('Excluir Sede'));
    const botoes = (Alert.alert as jest.Mock).mock.calls.at(-1)[2];
    await botoes.find((b: { text: string }) => b.text === 'Enviar pedido').onPress();

    await waitFor(() =>
        expect(Api.pedirLocal).toHaveBeenCalledWith(
            expect.objectContaining({ tipo: 'excluir', localId: LOCAL.id }),
            'tok'
        )
    );
});

test('usar a localização atual preenche latitude e longitude', async () => {
    Obter.mockResolvedValue({ latitude: -23.55, longitude: -46.63, precisaoMetros: 4 });
    render(<CoordenadasScreen token="tok" />);
    fireEvent.press(await screen.findByText('Novo perímetro'));
    fireEvent.press(screen.getByText('Usar minha localização atual'));

    await waitFor(() => {
        expect(screen.getByDisplayValue('-23.55')).toBeTruthy();
        expect(screen.getByDisplayValue('-46.63')).toBeTruthy();
    });
});
```

- [x] **Step 6: Rodar**

Run: `npm test -- coordenadas-screen-test`
Expected: PASS. Se `findByLabelText` não achar os ícones, adicionar `testID` aos botões no componente e repetir.

- [x] **Step 7: Commit**

```bash
git add __tests__/coordenadas-screen-test.tsx screens/CoordenadasScreen.tsx
git commit -m "test: cobrir configuração de coordenadas e pedidos de perímetro"
```

### Task 11: Fixar o contrato HTTP usado pelo aplicativo

**Files:**
- Create: `__tests__/api-test.ts`
- Verify: `api.ts` (mudança só se um teste revelar defeito)

**Interfaces:**
- Consumes: `api.baterPonto`, `api.listarLocais`, `api.pedirLocal` e `mensagemDeErro`.
- Produces: nada de novo.

- [x] **Step 1: Montar o mock de fetch**

```ts
import { api, mensagemDeErro } from '../api';

const fetchMock = jest.fn();

beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock as never;
    fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: 1 }),
    });
});
```

- [x] **Step 2: Escrever os testes de corpo e rota**

```ts
test('bater ponto com coordenada envia latitude, longitude e precisão', async () => {
    await api.baterPonto('batida', { latitude: -23.5, longitude: -46.6, precisaoMetros: 5 }, 'tok');

    const [url, opcoes] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/pontos');
    expect(opcoes.method).toBe('POST');
    expect(JSON.parse(opcoes.body)).toEqual({
        tipo: 'batida',
        latitude: -23.5,
        longitude: -46.6,
        precisaoMetros: 5,
    });
    expect(opcoes.headers.Authorization).toBe('Bearer tok');
});

test('bater ponto sem coordenada envia apenas o tipo', async () => {
    await api.baterPonto('batida', null, 'tok');

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ tipo: 'batida' });
});

test('listar locais e pedir local usam as rotas de perímetro', async () => {
    await api.listarLocais('tok');
    await api.pedirLocal(
        { tipo: 'criar', nome: 'Sede', latitude: -23.5, longitude: -46.6, raioMetros: 150 },
        'tok'
    );

    expect(fetchMock.mock.calls[0][0]).toContain('/api/locais');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
    expect(fetchMock.mock.calls[1][0]).toContain('/api/locais/pedidos');
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
});
```

- [x] **Step 3: Escrever o teste de erro 409**

```ts
test('erro do backend vira mensagem pronta para a tela', async () => {
    fetchMock.mockResolvedValue({
        ok: false,
        status: 409,
        text: async () => JSON.stringify({ erro: 'Empresa sem perímetro aprovado' }),
    });

    await expect(api.baterPonto('batida', null, 'tok')).rejects.toThrow(
        'Empresa sem perímetro aprovado'
    );
    expect(mensagemDeErro(new Error('Empresa sem perímetro aprovado'))).toBe(
        'Empresa sem perímetro aprovado'
    );
});
```

- [x] **Step 4: Rodar**

Run: `npm test -- api-test`
Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add __tests__/api-test.ts
git commit -m "test: fixar contrato http de pontos e locais no aplicativo"
```

### Task 12: Fechamento e prova final

**Files:**
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: tudo das tarefas anteriores.
- Produces: suíte do aplicativo na CI e números atualizados.

- [x] **Step 1: Rodar o backend inteiro**

Run: `cd klok-api && npm test`
Expected: todos os testes passam, contagem acima de 240.

- [x] **Step 2: Rodar o aplicativo inteiro**

Run: `npm test`
Expected: todos os testes passam.

Run: `npm run typecheck`
Expected: sem erro.

- [x] **Step 3: Conferir a cobertura**

Run: `cd klok-api && npm run test:coverage`
Expected: `geolocalizacao.js` com 100% de linhas e acima de 95% de branches; `controladores/locais.js` e `controladores/pontos.js` com 100% de linhas.

Run: `npm run test:coverage` na raiz
Expected: `localizacao.ts`, `PontoScreen.tsx` e `CoordenadasScreen.tsx` aparecem no relatório.

- [x] **Step 4: Atualizar o AGENTS.md**

Registrar a contagem final dos dois lados e o comando `npm test` do aplicativo. Remover a frase que diz que só existe `npm run typecheck` no app.

- [x] **Step 5: Abrir o PR e esperar a CI**

```bash
git push -u origin HEAD
gh pr create --title "test: cobrir testes automatizados da geolocalização" --body "Amplia a suíte do backend e cria a suíte do aplicativo para a geolocalização. Fecha as lacunas apontadas pela cobertura e liga os testes na CI."
```

Expected: job `backend` e job `app` verdes. Só fazer o merge depois dos dois.

- [x] **Step 6: Commit final da documentação**

```bash
git add AGENTS.md
git commit -m "docs: registrar a suíte de testes da geolocalização"
```
