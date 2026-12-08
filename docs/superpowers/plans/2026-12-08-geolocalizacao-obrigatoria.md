# Geolocalização obrigatória e contador de tentativas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) ou superpowers:executing-plans para executar tarefa a tarefa. Os passos usam caixas (`- [ ]`).

**Goal:** Tornar a localização obrigatória na batida, corrigir a configuração de iOS e Android e mostrar o contador de 10 segundos por tentativa de leitura do GPS.

**Architecture:** A mudança fica em `localizacao.ts` e `PontoScreen.tsx`, com uma correção de configuração em `app.json`. `localizacao.ts` passa a emitir eventos de progresso e a recusar permissão aproximada. `PontoScreen.tsx` consome os eventos, mostra o contador e bloqueia a batida nos quatro impedimentos. A suíte do aplicativo entra junto, com Jest 29 e `jest-expo` 57.

**Tech Stack:** Expo SDK 57, React Native 0.86, `expo-location` 57.0.24, Jest 29.7.0, `jest-expo` 57.0.6 e `@testing-library/react-native` 14.1.1.

**Spec:** `docs/superpowers/specs/2026-12-08-geolocalizacao-obrigatoria-design.md`

## Global Constraints

- A localização é obrigatória: nenhuma batida é registrada sem coordenada verificada.
- Não alterar o backend.
- Não persistir a coordenada.
- Jest 29 com `jest-expo` 57, não Jest 30 nem `jest-expo` 58.
- Textos em português, sem hífen e sem travessão.
- O código atual usa `TENTATIVAS = 4` e `LIMITE_POR_TENTATIVA_MS = 10000`.

## Review Focus

1. O botão nunca fica parado em “Registrando...” sem contador.
2. A segunda tentativa reinicia o contador em 10 e mostra o número da tentativa.
3. Permissão aproximada no iOS é `ios.accuracy === 'reduced'` e no Android é `android.accuracy === 'coarse'`.
4. Nenhum caminho de falha chama `api.baterPonto`.
5. O atalho de configurações abre a tela de localização do sistema no Android e as configurações do app no iOS.

---

### Task 1: Instalar a suíte do aplicativo

**Files:**
- Modify: `package.json`
- Modify: `tsconfig.json`
- Create: `__tests__/fumaca-test.tsx`

- [ ] **Step 1: Instalar as dependências**

Run: `npx expo install --dev jest-expo jest @types/jest @testing-library/react-native test-renderer`
Expected: `jest-expo` 57.0.6, `jest` 29.7.0 e `@testing-library/react-native` 14.1.1.

- [ ] **Step 2: Configurar o package.json**

Adicionar:

```json
"scripts": {
  "test": "jest",
  "test:coverage": "jest --coverage"
},
"jest": {
  "preset": "jest-expo",
  "transformIgnorePatterns": [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|standard-navigation)"
  ]
}
```

- [ ] **Step 3: Ajustar o tsconfig**

Trocar `"types": ["node"]` por `"types": ["node", "jest"]`.

- [ ] **Step 4: Criar o teste de fumaça**

`__tests__/fumaca-test.tsx`:

```tsx
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

test('a suíte renderiza um componente nativo', async () => {
    await render(<Text>Klok</Text>);
    expect(screen.getByText('Klok')).toBeTruthy();
});
```

- [ ] **Step 5: Rodar**

Run: `npm test`
Expected: 1 teste passa.

Run: `npm run typecheck`
Expected: sem erro.

### Task 2: Testar a permissão aproximada e o progresso

**Files:**
- Create: `__tests__/localizacao-test.ts`
- Modify: `localizacao.ts`

- [ ] **Step 1: Escrever os testes**

Casos:

```ts
test('permissão aproximada no iOS devolve motivo precisao', async () => {
    Localizacao.hasServicesEnabledAsync.mockResolvedValue(true);
    Localizacao.requestForegroundPermissionsAsync.mockResolvedValue({
        granted: true,
        ios: { accuracy: 'reduced', scope: 'whenInUse' },
    } as never);

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'precisao' });
    expect(Localizacao.getCurrentPositionAsync).not.toHaveBeenCalled();
});

test('permissão aproximada no Android devolve motivo precisao', async () => {
    Localizacao.hasServicesEnabledAsync.mockResolvedValue(true);
    Localizacao.requestForegroundPermissionsAsync.mockResolvedValue({
        granted: true,
        android: { accuracy: 'coarse' },
    } as never);

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'precisao' });
});

test('a primeira tentativa emite 10 segundos e a segunda reinicia em 10', async () => {
    jest.useFakeTimers();
    const eventos: ProgressoLocalizacao[] = [];
    Localizacao.getCurrentPositionAsync
        .mockImplementationOnce(() => new Promise(() => {}))
        .mockImplementationOnce(() => new Promise(() => {}))
        .mockImplementationOnce(() => new Promise(() => {}))
        .mockResolvedValue({ coords: { latitude: 1, longitude: 2, accuracy: 5 } } as never);

    const promessa = obterCoordenada((evento) => eventos.push(evento));
    await jest.advanceTimersByTimeAsync(30000);
    await expect(promessa).resolves.toMatchObject({ latitude: 1 });

    const tentativas = eventos.filter((e) => e.tipo === 'tentativa');
    expect(tentativas[0]).toMatchObject({ numero: 1, total: 4, segundosRestantes: 10 });
    expect(tentativas.some((e) => e.tipo === 'tentativa' && e.numero === 2 && e.segundosRestantes === 10)).toBe(true);
    expect(tentativas.at(-1)).toMatchObject({ numero: 4, segundosRestantes: 0 });
    jest.useRealTimers();
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- localizacao-test`
Expected: FAIL porque `obterCoordenada` ainda não aceita callback e não devolve `precisao`.

- [ ] **Step 3: Implementar em `localizacao.ts`**

- Exportar `MotivoFalha` e `ProgressoLocalizacao`.
- `obterCoordenada(aoProgredir?)` emite `{ tipo: 'tentativa', numero, total: TENTATIVAS, segundosRestantes }` no início e a cada segundo.
- Emitir `segundosRestantes: 0` quando a tentativa falhar.
- Verificar `permissao.ios?.accuracy === 'reduced'` e `permissao.android?.accuracy === 'coarse'` antes de ler o GPS.
- Manter `TENTATIVAS = 4` e `LIMITE_POR_TENTATIVA_MS = 10000`.
- Limpar o intervalo no `finally`.

- [ ] **Step 4: Rodar**

Run: `npm test -- localizacao-test`
Expected: PASS.

### Task 3: Testar os atalhos de configuração

**Files:**
- Modify: `__tests__/localizacao-test.ts`
- Modify: `localizacao.ts`

- [ ] **Step 1: Escrever os testes**

```ts
test('Android abre a tela de localização do sistema', async () => {
    jest.resetModules();
    jest.doMock('react-native', () => ({
        Platform: { OS: 'android' },
        Linking: { openSettings: jest.fn(), sendIntent: jest.fn() },
    }));
    const { abrirConfiguracoesDeLocalizacao } = await import('../localizacao');
    await abrirConfiguracoesDeLocalizacao();
    const { Linking } = await import('react-native');
    expect(Linking.sendIntent).toHaveBeenCalledWith('android.settings.LOCATION_SOURCE_SETTINGS');
    expect(Linking.openSettings).not.toHaveBeenCalled();
});
```

Repetir para iOS, esperando `Linking.openSettings()`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- localizacao-test`
Expected: FAIL porque a função não existe.

- [ ] **Step 3: Implementar**

```ts
export async function abrirConfiguracoesDoApp(): Promise<void> {
    await Linking.openSettings();
}

export async function abrirConfiguracoesDeLocalizacao(): Promise<void> {
    if (Platform.OS === 'android') {
        await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
        return;
    }
    await Linking.openSettings();
}
```

- [ ] **Step 4: Rodar**

Run: `npm test -- localizacao-test`
Expected: PASS.

### Task 4: Testar o contador e o bloqueio na tela

**Files:**
- Create: `__tests__/ponto-screen-test.tsx`
- Modify: `screens/PontoScreen.tsx`

- [ ] **Step 1: Escrever os testes**

Casos:

```tsx
test('mostra Registrando com contador e bloqueia quando o serviço está desligado', async () => {
    Obter.mockResolvedValue({ motivo: 'servico' });
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(
        'Localização necessária',
        expect.any(String),
        expect.any(Array)
    ));
    expect(Api.baterPonto).not.toHaveBeenCalled();
});

test('sem sinal não registra ponto e oferece tentar de novo', async () => {
    Obter.mockResolvedValue({ motivo: 'sinal' });
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(
        'GPS sem sinal',
        expect.stringContaining('Ponto não registrado'),
        expect.any(Array)
    ));
    expect(Api.baterPonto).not.toHaveBeenCalled();
});

test('permissão aproximada bloqueia e oferece configurações', async () => {
    Obter.mockResolvedValue({ motivo: 'precisao' });
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(
        'Localização precisa necessária',
        expect.any(String),
        expect.any(Array)
    ));
    expect(Api.baterPonto).not.toHaveBeenCalled();
});

test('coordenada válida registra o ponto e mostra a hora', async () => {
    Obter.mockResolvedValue({ latitude: -23.5, longitude: -46.6, precisaoMetros: 5 });
    Api.baterPonto.mockResolvedValue({ id: 1 } as never);
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() => expect(Api.baterPonto).toHaveBeenCalledWith(
        'batida',
        { latitude: -23.5, longitude: -46.6, precisaoMetros: 5 },
        'tok'
    ));
    expect(screen.getByText(/Ponto batido às/)).toBeTruthy();
});

test('o contador aparece no botão e diminui', async () => {
    jest.useFakeTimers();
    let progresso: ((evento: ProgressoLocalizacao) => void) | undefined;
    Obter.mockImplementation((callback) => {
        progresso = callback;
        return new Promise(() => {});
    });
    render(<PontoScreen token="tok" />);

    fireEvent.press(screen.getByText('Bater o Ponto'));
    await act(async () => {
        progresso?.({ tipo: 'tentativa', numero: 1, total: 4, segundosRestantes: 10 });
    });
    expect(screen.getByText(/Registrando\.\.\. 10s/)).toBeTruthy();

    await act(async () => {
        progresso?.({ tipo: 'tentativa', numero: 1, total: 4, segundosRestantes: 9 });
    });
    expect(screen.getByText(/Registrando\.\.\. 9s/)).toBeTruthy();
    jest.useRealTimers();
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- ponto-screen-test`
Expected: FAIL nos textos e no bloqueio de sinal.

- [ ] **Step 3: Implementar em `PontoScreen.tsx`**

- Estado `tentativa`, `segundos` e `status`.
- `baterPonto` chama `obterCoordenada` com callback e atualiza os estados.
- Bloquear todos os motivos com Alert e status.
- Não chamar `api.baterPonto` em nenhum motivo de falha.
- Texto do botão: `Registrando... ${segundos}s` na primeira tentativa e `Tentando de novo (${tentativa} de 4)... ${segundos}s` nas seguintes.
- Linha de status abaixo do botão.
- No motivo `servico`, o botão do Alert chama `abrirConfiguracoesDeLocalizacao`; nos motivos `permissao` e `precisao`, chama `abrirConfiguracoesDoApp`; no motivo `sinal`, chama `baterPonto` de novo.

- [ ] **Step 4: Rodar**

Run: `npm test -- ponto-screen-test`
Expected: PASS.

### Task 5: Corrigir a configuração do iOS e testar

**Files:**
- Modify: `app.json`
- Create: `__tests__/app-config-test.ts`

- [ ] **Step 1: Escrever o teste**

```ts
import app from '../app.json';

test('o plugin de localização usa a permissão de primeiro plano', () => {
    const plugin = app.expo.plugins.find(
        (item) => Array.isArray(item) && item[0] === 'expo-location'
    ) as [string, Record<string, string>];

    expect(plugin[1].locationWhenInUsePermission).toBe(
        'O Klok usa sua localização apenas para confirmar a batida de ponto.'
    );
    expect(plugin[1].locationAlwaysAndWhenInUsePermission).toBeUndefined();
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -- app-config-test`
Expected: FAIL porque a chave atual é `locationAlwaysAndWhenInUsePermission`.

- [ ] **Step 3: Corrigir o app.json**

Trocar a opção para `locationWhenInUsePermission`.

- [ ] **Step 4: Rodar e conferir o introspect**

Run: `npm test -- app-config-test`
Expected: PASS.

Run: `npx expo config --type introspect --json > /tmp/opencode/klok-introspect.json`
Expected: `NSLocationWhenInUseUsageDescription` com a frase em português.

### Task 6: Fechamento

- [ ] **Step 1: Rodar a suíte inteira**

Run: `npm test`
Expected: PASS.

Run: `npm run typecheck`
Expected: sem erro.

Run: `cd klok-api && npm test`
Expected: 227 testes verdes.

- [ ] **Step 2: Atualizar a especificação antiga**

Em `docs/superpowers/specs/2026-11-24-geolocalizacao-ponto-design.md`, substituir a frase que permite registrar sem coordenada por uma nota que aponta para o design de 2026-12-08.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json tsconfig.json __tests__ localizacao.ts screens/PontoScreen.tsx app.json docs/superpowers/specs/2026-11-24-geolocalizacao-ponto-design.md docs/superpowers/specs/2026-12-08-geolocalizacao-obrigatoria-design.md docs/superpowers/plans/2026-12-08-geolocalizacao-obrigatoria.md
git commit -m "feat: exigir localização precisa e mostrar contador na batida"
```
