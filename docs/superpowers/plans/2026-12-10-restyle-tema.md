# Restyle e tema claro e escuro no aplicativo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adotar o Restyle como sistema de estilos do aplicativo, com tokens para tema claro e tema escuro, escolha entre claro, escuro e sistema, persistência da preferência e migração das telas para os componentes estilizados.

**Architecture:** O `estilos.ts` vira o ponto único do design system: define os temas, os tokens e os componentes estilizados (Tela, TelaRolavel, Box, Texto, Cartao, Campo, Botao, BotaoIcone, Linha, Icone, BoxAnimado). O `tema.tsx` fornece o ProvedorTema, que lê a preferência no boot, resolve o tema e envolve o app no ThemeProvider do Restyle. As telas e componentes migrados passam a usar os componentes e variantes do `estilos.ts`, sem cores, bordas, raios ou tipografia fixos.

**Tech Stack:** Expo SDK 57, React Native 0.86.2, React 19.2.3, TypeScript 6, @shopify/restyle 2.4.5, Jest com jest-expo 57.0.4, @testing-library/react-native.

**Spec:** `docs/superpowers/specs/2026-12-10-restyle-tema-design.md`

## Global Constraints

- Stack: Expo SDK 57, React Native 0.86.2, React 19.2.3, TypeScript 6, @shopify/restyle 2.4.5.
- Comandos: `npm test` e `npm run typecheck` na raiz do app, sempre verdes ao final de cada tarefa.
- TDD em todas as tarefas: teste primeiro, ver falhar, implementar, ver passar.
- Um commit por tarefa, com mensagem em português, formal, impessoal e sem hífen nem travessão.
- Nenhuma cor, borda, raio ou tipografia fixa nas telas; tudo vem dos componentes e variantes do `estilos.ts`.
- Exceções para a regra de cores fixas: `estilos.ts`, `app.json` e arquivos de teste.
- Textos e rótulos existentes são preservados; as mudanças de texto ficam limitadas à seção de aparência.
- O `KeyboardAvoidingView` pode manter `style={{ flex: 1 }}`; o `Animated.View` do menu pode manter `style` para transform e opacity.

## Review Focus

- Boot sem tema: nenhuma tela de conteúdo monta antes da leitura da preferência; enquanto isso, tela de carga com esquema do sistema.
- Modo sistema: a mudança do esquema do aparelho atualiza o tema sem reiniciar o app.
- Contraste mínimo: os tokens dos dois temas atendem 4,5:1 para texto, placeholder e texto de botão, e 3:1 para ícones e bordas com função de limite; a função de contraste vive em `__tests__/contraste.ts`.
- Cores fixas remanescentes: `__tests__/sem-cores-fixas-test.ts` falha se houver hexadecimais, nomes de cor fixos (white, black, gray, dodgerblue, red, gainsboro, indianred) ou valores fixos de borderRadius, fontSize, fontWeight, borderWidth, sombra e placeholderTextColor fora de `estilos.ts`, `app.json` e testes.
- Preferência não persiste: leitura e gravação no SecureStore com chave `klok_tema`; falha de leitura devolve sistema.

---

## Decisões do plano

- `BoxAnimado` é um `Animated.View` que recebe as props de cor do tema, obtidas com `useTheme` do Restyle.
- A estrutura exata dos componentes e variantes está definida na Tarefa 1.
- A seção de aparência tem título `Aparência`, texto `A escolha vale para este aparelho.` e opções `Claro`, `Escuro` e `Sistema` em linha; a opção selecionada tem borda `primaria` e um `Icone` de check.

---

## Task 1: Dependência do Restyle e base do design system

### Arquivos

- Modify: `package.json`
- Rewrite: `estilos.ts`
- Create: `__tests__/restyle-base-test.tsx`

### Interfaces

- Produce: `export type Tema`, `export const temaClaro: Tema`, `export const temaEscuro: Tema`.
- Produce: componentes `Tela`, `TelaRolavel`, `Box`, `Texto`, `Cartao`, `Campo`, `Botao`, `BotaoIcone`, `Linha`, `Icone`, `BoxAnimado`.
- Produce: em cada tema, as chaves `colors`, `spacing`, `borderRadii`, `textVariants`, `cardVariants`, `buttonVariants`, `inputVariants`.
- Variant names: `textVariants` com `titulo`, `subtitulo`, `corpo`, `legenda`, `rotulo`, `botao`, `link`, `relogio`, `erro`; `cardVariants` com `padrao`, `elevado`; `buttonVariants` com `primario`, `secundario`, `perigo`, `texto`, `google`; `inputVariants` com `padrao`, `busca`.

### Passos

- [ ] Escrever `__tests__/restyle-base-test.tsx` cobrindo: `Tela` renderiza com fundo do tema; `Texto` com variante `titulo` tem fontSize 28, fontWeight bold e color do token `texto`; `Campo` com variante `padrao` tem placeholderTextColor do token `placeholder` e borderColor do token `borda`; `Cartao` com variante `elevado` tem a sombra do tema; `Botao` com variante `primario` tem backgroundColor `primaria` e color `primariaTexto`; `Linha` tem height 1 e backgroundColor `borda`.
- [ ] Rodar o teste e ver falhar (módulos não existem).
- [ ] Instalar `@shopify/restyle@2.4.5` exato.
- [ ] Reescrever `estilos.ts` conforme o design: tokens, temas, variantes criadas com `createVariant` e os componentes listados.
- [ ] Rodar `__tests__/restyle-base-test.tsx` e ver passar.
- [ ] Commit.

## Task 2: Preferência de tema

### Arquivos

- Create: `tema-preferencia.ts`
- Create: `__tests__/tema-preferencia-test.ts`

### Interfaces

- Produce: `type PreferenciaTema = 'claro' | 'escuro' | 'sistema'`.
- Produce: `lerPreferenciaTema(): Promise<PreferenciaTema>` com chave `klok_tema` no SecureStore e padrão `sistema`; tolera falha e devolve `sistema`.
- Produce: `salvarPreferenciaTema(preferencia: PreferenciaTema): Promise<void>`.
- Produce: `resolverTema(preferencia: PreferenciaTema, esquemaSistema: 'claro' | 'escuro'): 'claro' | 'escuro'`.

### Passos

- [ ] Escrever `__tests__/tema-preferencia-test.ts` cobrindo: padrão `sistema`; leitura e gravação no SecureStore mockado; tolerância a falha; resolução de `claro`, `escuro` e `sistema` com esquema claro e escuro.
- [ ] Rodar e ver falhar.
- [ ] Implementar `tema-preferencia.ts`.
- [ ] Rodar e ver passar.
- [ ] Commit.

## Task 3: Provedor de tema

### Arquivos

- Create: `tema.tsx`
- Create: `__tests__/tema-provedor-test.tsx`
- Modify: `app.json` (adicionar `"userInterfaceStyle": "automatic"`)

### Interfaces

- Produce: `export default function ProvedorTema({ children }: { children: React.ReactNode })`.
- Comportamento: lê a preferência no primeiro efeito, em paralelo com a leitura da sessão; não monta as telas de conteúdo antes da leitura terminar; resolve o tema com `useColorScheme`; envolve o conteúdo no `ThemeProvider` do Restyle; chama `Appearance.setColorScheme('light' | 'dark' | null)`; renderiza `StatusBar` com `barStyle` `light-content` no tema claro e `dark-content` no tema escuro.

### Passos

- [ ] Escrever `__tests__/tema-provedor-test.tsx` com `lerPreferenciaTema`, `lerSessao` e `useColorScheme` mockados; verificar que a preferência salva resolve o tema, que `Appearance.setColorScheme` recebe `dark`, `light` ou `null`, que o conteúdo não monta antes da leitura e que a troca do esquema do sistema atualiza o tema no modo `sistema`.
- [ ] Rodar e ver falhar.
- [ ] Implementar `tema.tsx` e ajustar `app.json`.
- [ ] Conferir no `AndroidManifest.xml` da activity que a linha de `configChanges` inclui `uiMode`.
- [ ] Rodar e ver passar.
- [ ] Commit.

## Task 4: Migração do App.tsx

### Arquivos

- Modify: `App.tsx`

### Passos

- [ ] Rodar a suíte atual para baseline verde.
- [ ] Migrar `App.tsx` para os componentes do design system: `Tela`, `TelaRolavel`, `Botao`, `BotaoIcone`, `Icone`, `BoxAnimado`, `Linha`; usar `estilos.ts` para o fundo, as cores e os raios; o menu lateral usa `BoxAnimado`; o overlay usa o token `overlay`; o modal de saída usa `Cartao` ou `Botao` com variantes; o botão do menu passa a usar `Icone` `menu` em vez de `☰`; o `UsuarioScreen` recebe `preferenciaTema` e `aoMudarTema`; os textos existentes são preservados.
- [ ] Rodar a suíte e `npm run typecheck` e ver tudo verde.
- [ ] Commit.

## Task 5: Migração de CardFuncionario e InputSenha

### Arquivos

- Modify: `CardFuncionario.tsx`
- Modify: `InputSenha.tsx`

### Passos

- [ ] Rodar a suíte atual para baseline verde.
- [ ] Migrar `CardFuncionario.tsx` para os componentes: avatar com `Icone` `person` dentro de um `Box` circular; a lixeira vira `BotaoIcone` com `trash-outline`; o modal de edição usa `Campo`; os textos existentes são preservados.
- [ ] Migrar `InputSenha.tsx` para o `Campo` com variante `padrao`; o olho passa a ser um `BotaoIcone` com `Ionicons`; o `style` da prop continua aceito para ajustes de layout.
- [ ] Rodar a suíte e `npm run typecheck` e ver tudo verde.
- [ ] Commit.

## Task 6: Migração de Home, RedefinirSenha e FormularioRecuperarSenha

### Arquivos

- Modify: `screens/HomeScreen.tsx`
- Modify: `screens/RedefinirSenhaScreen.tsx`
- Modify: `screens/FormularioRecuperarSenha.tsx`

### Passos

- [ ] Rodar a suíte atual para baseline verde.
- [ ] Migrar `HomeScreen.tsx`, `RedefinirSenhaScreen.tsx` e `screens/FormularioRecuperarSenha.tsx` para os componentes e variantes do `estilos.ts`; os estilos de login, título, subtítulo, input, botão de entrada e link azul são substituídos por `Campo`, `Botao` e variantes; os textos existentes são preservados.
- [ ] Rodar a suíte e `npm run typecheck` e ver tudo verde.
- [ ] Commit.

## Task 7: Migração do PontoScreen

### Arquivos

- Modify: `screens/PontoScreen.tsx`

### Passos

- [ ] Rodar a suíte atual para baseline verde.
- [ ] Migrar `PontoScreen.tsx` para os componentes do design system: container, texto de data, relógio (`Texto` com variante `relogio`), botão de bater o ponto (`Botao` com variante `primario`) e cards de histórico (`Cartao`); os estilos inline de status, nota e container do histórico são extraídos para chaves de estilo do `estilos.ts`; os textos existentes são preservados.
- [ ] Rodar a suíte e `npm run typecheck` e ver tudo verde.
- [ ] Commit.

## Task 8: Migração de Funcionarios, Coordenadores e Solicitacoes

### Arquivos

- Modify: `screens/FuncionariosScreen.tsx`
- Modify: `screens/CoordenadoresScreen.tsx`
- Modify: `screens/SolicitacoesScreen.tsx`

### Passos

- [ ] Rodar a suíte atual para baseline verde.
- [ ] Migrar `FuncionariosScreen.tsx` e `CoordenadoresScreen.tsx` para os componentes: botão de criar nova, campos de busca e inputs do modal (`Campo`), botões de salvar e cancelar (`Botao`), cartões de lista (`Cartao`).
- [ ] Migrar `SolicitacoesScreen.tsx` para os componentes: botão de atualizar pedidos (`Botao` com variante secundario), cards de pedido (`Cartao`) e botões de aprovar e recusar (`Botao` com variantes `primario` e `perigo`), com estado ocupado usando `disabled`.
- [ ] Rodar a suíte e `npm run typecheck` e ver tudo verde.
- [ ] Commit.

## Task 9: Migração de Coordenadas e Usuario, com seção de aparência

### Arquivos

- Modify: `screens/CoordenadasScreen.tsx`
- Modify: `screens/UsuarioScreen.tsx`

### Passos

- [ ] Rodar a suíte atual para baseline verde.
- [ ] Migrar `CoordenadasScreen.tsx` para os componentes: botão de novo período, inputs do modal (`Campo`), botões de salvar e cancelar (`Botao`), cartões de local (`Cartao`).
- [ ] Migrar `screens/UsuarioScreen.tsx` para os componentes das seções existentes (Meus dados e Segurança) e adicionar a seção `Aparência` com as três opções `Claro`, `Escuro` e `Sistema`, cada uma um `Pressable` com `accessibilityRole="radio"`, `accessibilityState={{ checked }}` e um `Icone` de sol, lua ou celular; a opção selecionada tem borda `primaria` e um `Icone` de check; a mudança é imediata e persiste.
- [ ] Rodar a suíte e `npm run typecheck` e ver tudo verde.
- [ ] Commit.

## Task 10: Contratos finais

### Arquivos

- Rewrite: `__tests__/estilos-test.ts`
- Create: `__tests__/contraste.ts`
- Create: `__tests__/sem-cores-fixas-test.ts`
- Create: `__tests__/tema-telas-test.tsx`
- Create: `__tests__/tema-usuario-test.tsx`
- Modify: `__tests__/coordenadas-screen-test.tsx`

### Passos

- [ ] Reescrever `__tests__/estilos-test.ts` para verificar os tokens dos dois temas, a existência das variantes e o contraste mínimo usando a função de contraste de `__tests__/contraste.ts`.
- [ ] Criar `__tests__/contraste.ts` com a função de contraste mínima exigida pelo design.
- [ ] Criar `__tests__/sem-cores-fixas-test.ts` que lê `App.tsx`, `CardFuncionario.tsx`, `InputSenha.tsx` e `screens/*.tsx` e falha se encontrar cores hexadecimais, nomes de cor fixos ou valores fixos de `borderRadius`, `fontSize`, `fontWeight`, `borderWidth`, sombra e `placeholderTextColor`; exceções: `estilos.ts`, `app.json` e arquivos de teste.
- [ ] Criar `__tests__/tema-telas-test.tsx` renderizando `HomeScreen`, `PontoScreen`, `UsuarioScreen`, `CoordenadasScreen`, `FuncionariosScreen` e `SolicitacoesScreen` com `ThemeProvider` claro e escuro, usando os mocks existentes, e verificando que os textos principais aparecem sem erro de renderização.
- [ ] Criar `__tests__/tema-usuario-test.tsx` verificando que a seção `Aparência` mostra as três opções, que a opção atual está marcada e que tocar em `Escuro` chama `aoMudarTema`.
- [ ] Atualizar `__tests__/coordenadas-screen-test.tsx` para o novo `placeholderTextColor` do tema claro.
- [ ] Rodar a suíte completa e `npm run typecheck` e ver tudo verde.
- [ ] Atualizar `AGENTS.md` com a decisão de que `estilos.ts` é o design system central e que novas telas usam os componentes dele.
- [ ] Commit.
