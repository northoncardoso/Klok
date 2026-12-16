# Design: Restyle e tema claro e escuro no aplicativo

**Data:** 2026-12-10
**Issue:** #59
**Status:** aprovado

## Contexto

O aplicativo centraliza a maior parte dos estilos em `estilos.ts`, mas ainda tem
125 usos de estilo inline em `App.tsx`, `CardFuncionario.tsx`, `InputSenha.tsx` e
nas telas. As cores são fixas, como `white`, `black`, `gray`, `dodgerblue` e
valores hexadecimais. O PR #58 corrigiu o contraste dos campos no tema claro, mas
fixou `#222222` no texto e `#9e9e9e` no placeholder, o que não funciona no tema
escuro.

A issue #59 pede tokens de cor para os dois temas, escolha entre claro, escuro e
sistema, persistência da preferência, leitura no boot, aplicação na status bar,
nos modais, nos campos, nos botões e nos estados desabilitados, contraste mínimo
e testes.

A decisão é adotar o Restyle como base de estilos e manter o `estilos.ts` como
ponto único. O Restyle entra como sistema de tokens e componentes estilizados,
não como mais uma camada de `StyleSheet` espalhada pelas telas.

## Objetivos

- Adotar `@shopify/restyle` como sistema de estilos do aplicativo.
- Manter o `estilos.ts` como único arquivo de tokens, variantes e componentes
  estilizados.
- Remover cores e medidas visuais fixas das telas.
- Implementar tema claro, tema escuro e modo sistema.
- Persistir a preferência no SecureStore e lê-la antes de montar a primeira tela.
- Acompanhar a mudança do tema do sistema sem reiniciar o aplicativo.
- Aplicar o tema na status bar, no menu lateral, nos modais, nos campos, nos
  botões, nos links, nos avisos e nos estados desabilitados.
- Garantir contraste mínimo de 4,5:1 para texto, placeholder e texto de botão, e
  de 3:1 para ícones e bordas com função de limite.
- Manter os fluxos existentes: login local, login Google, cadastro, recuperação
  de senha, ponto com geolocalização, funcionários, coordenadores, solicitações,
  coordenadas e perfil.
- Manter `npm test` e `npm run typecheck` verdes.

## Não objetivos

- Redesenho visual das telas.
- Mudança de layout, de fontes ou de navegação.
- Tema por empresa ou por usuário no backend.
- Substituição do `@expo/vector-icons` por outra biblioteca de ícones.
- Adoção de Reanimated, Unistyles, Tamagui, HeroUI Native, Paper ou qualquer
  outra base de estilos.
- Alterações no backend.

## Anti-objetivos

- Manter dois sistemas de estilo nas telas, com Restyle e `StyleSheet` ao mesmo
  tempo.
- Deixar cores fixas de tema nas telas.
- Introduzir dependência nativa pesada sem necessidade.
- Quebrar o login Google, a geolocalização ou os testes existentes.
- Fazer o aplicativo piscar entre temas na abertura.

## Restrições

- Expo SDK 57, React Native 0.86.2, React 19.2.3 e TypeScript 6.
- O aplicativo não usa navegação. O menu lateral é manual, com `Animated`.
- O SecureStore já é usado para sessão, token e empresa.
- O CI roda `npx tsc --noEmit` e `npm test -- --runInBand`.
- O `estilos.ts` é o ponto único de estilos definido pelo usuário.
- O Restyle 2.4.5 é CommonJS, sem dependência nativa e compatível com React 19.
- A status bar é controlada pelo `StatusBar` do React Native.
- O `app.json` precisa permitir o tema automático do sistema.

## Abordagens consideradas

### 1. Restyle centralizado no `estilos.ts` (escolhida)

O `estilos.ts` passa a exportar os temas, os tokens e os componentes `Tela`,
`Texto`, `Cartao`, `Campo`, `Botao`, `BotaoIcone`, `Linha` e `Box`. As telas usam
esses componentes e as variantes. As props de layout do Restyle, como `flex`,
`padding`, `margin`, `gap`, `alignItems` e `justifyContent`, continuam disponíveis
para o layout específico de cada tela, mas cores, bordas, tipografia e raios vêm
dos tokens.

Vantagens: atende ao pedido de centralização, elimina os estilos inline, usa o
Restyle de forma idiomática e permite migrar as telas com segurança.

Desvantagens: exige reescrever as 13 telas e componentes e criar uma camada de
componentes estilizados.

### 2. Restyle apenas como tema, mantendo o `StyleSheet`

O `estilos.ts` continuaria com `StyleSheet` e leria o tema com `useTheme` para
montar os estilos dinamicamente. As telas mudariam pouco.

Desvantagens: não usa os componentes do Restyle, não resolve os 125 estilos
inline e deixa a migração pela metade. Foi descartada.

### 3. Componentes estilizados dentro de cada tela

Cada tela criaria seus próprios componentes com `createBox` e `createText`.

Desvantagens: contraria a centralização no `estilos.ts` e espalha o design
system. Foi descartada.

## Decisões de implementação

### Tokens e temas

O `estilos.ts` exporta `temaClaro`, `temaEscuro` e o tipo `Tema`. Os dois temas
têm a mesma forma, com as chaves que o Restyle espera:

- `colors`
- `spacing`
- `borderRadii`
- `textVariants`
- `cardVariants`
- `buttonVariants`
- `inputVariants`

As cores usam nomes semânticos em português. Os valores propostos atendem aos
contrastes calculados abaixo.

#### Tema claro

| Token | Valor | Uso |
|---|---|---|
| `fundo` | `#f4f5f7` | Fundo das telas |
| `superficie` | `#ffffff` | Cartões, campos, modais |
| `superficieElevada` | `#ffffff` | Cartões com sombra |
| `texto` | `#1f2933` | Texto principal |
| `textoSuave` | `#52606d` | Texto secundário |
| `textoFraco` | `#6b7280` | Legendas e apoio |
| `placeholder` | `#6b7280` | Placeholder dos campos |
| `primaria` | `#1565c0` | Botões, links e seleção |
| `primariaSuave` | `#1e90ff` | Detalhes decorativos e ícones |
| `primariaTexto` | `#ffffff` | Texto sobre a primária |
| `borda` | `#767676` | Bordas de campos e cartões |
| `bordaForte` | `#475569` | Bordas com ênfase |
| `erro` | `#b91c1c` | Texto e ícone de erro |
| `erroFundo` | `#fde8e8` | Fundo de aviso de erro |
| `erroTexto` | `#b91c1c` | Texto sobre `erroFundo` |
| `aviso` | `#92400e` | Texto de aviso |
| `avisoFundo` | `#fffbeb` | Fundo de aviso |
| `avisoTexto` | `#92400e` | Texto sobre `avisoFundo` |
| `sucesso` | `#166534` | Texto de sucesso |
| `sucessoFundo` | `#f0fdf4` | Fundo de sucesso |
| `sucessoTexto` | `#166534` | Texto sobre `sucessoFundo` |
| `overlay` | `rgba(15, 23, 42, 0.45)` | Fundo do menu lateral |
| `sombra` | `#0f172a` | Sombra dos cartões |

#### Tema escuro

| Token | Valor | Uso |
|---|---|---|
| `fundo` | `#121212` | Fundo das telas |
| `superficie` | `#1e1e1e` | Cartões, campos, modais |
| `superficieElevada` | `#2a2a2a` | Cartões com sombra |
| `texto` | `#f5f5f5` | Texto principal |
| `textoSuave` | `#cbd5e1` | Texto secundário |
| `textoFraco` | `#9ca3af` | Legendas e apoio |
| `placeholder` | `#9ca3af` | Placeholder dos campos |
| `primaria` | `#90caf9` | Botões, links e seleção |
| `primariaSuave` | `#64b5f6` | Detalhes decorativos e ícones |
| `primariaTexto` | `#0b1f33` | Texto sobre a primária |
| `borda` | `#64748b` | Bordas de campos e cartões |
| `bordaForte` | `#94a3b8` | Bordas com ênfase |
| `erro` | `#fca5a5` | Texto e ícone de erro |
| `erroFundo` | `#3b1212` | Fundo de aviso de erro |
| `erroTexto` | `#fca5a5` | Texto sobre `erroFundo` |
| `aviso` | `#fbbf24` | Texto de aviso |
| `avisoFundo` | `#2a1a00` | Fundo de aviso |
| `avisoTexto` | `#fbbf24` | Texto sobre `avisoFundo` |
| `sucesso` | `#86efac` | Texto de sucesso |
| `sucessoFundo` | `#052e16` | Fundo de sucesso |
| `sucessoTexto` | `#86efac` | Texto sobre `sucessoFundo` |
| `overlay` | `rgba(0, 0, 0, 0.6)` | Fundo do menu lateral |
| `sombra` | `#000000` | Sombra dos cartões |

#### Contraste verificado

| Par | Razão |
|---|---|
| Claro, texto sobre fundo | 13,53:1 |
| Claro, texto sobre superfície | 14,76:1 |
| Claro, borda sobre superfície | 4,54:1 |
| Claro, bordaForte sobre superfície | 7,58:1 |
| Claro, texto suave sobre superfície | 6,46:1 |
| Claro, placeholder sobre superfície | 4,83:1 |
| Claro, texto de botão sobre primária | 5,75:1 |
| Claro, erro sobre superfície | 6,47:1 |
| Claro, aviso sobre `avisoFundo` | 6,84:1 |
| Claro, sucesso sobre `sucessoFundo` | 6,81:1 |
| Escuro, texto sobre fundo | 17,18:1 |
| Escuro, texto sobre superfície | 15,29:1 |
| Escuro, borda sobre superfície | 3,50:1 |
| Escuro, bordaForte sobre superfície | 6,50:1 |
| Escuro, texto suave sobre superfície | 11,23:1 |
| Escuro, placeholder sobre superfície | 6,57:1 |
| Escuro, texto de botão sobre primária | 9,54:1 |
| Escuro, erro sobre superfície | 8,78:1 |
| Escuro, aviso sobre `avisoFundo` | 10,09:1 |
| Escuro, sucesso sobre `sucessoFundo` | 10,62:1 |

O azul `dodgerblue` atual tem 3,24:1 com branco e não atende ao contraste de
texto. Por isso, a primária do tema claro passa a ser `#1565c0`. O `dodgerblue`
continua como `primariaSuave` em detalhes decorativos, sem texto por cima.

#### Espaçamento, raios e tipografia

- `spacing`: `xs` 4, `s` 8, `m` 16, `l` 24, `xl` 32, `xxl` 48.
- `borderRadii`: `s` 4, `m` 8, `l` 12, `xl` 16, `circulo` 999.
- `textVariants`:
  - `titulo`: 28, negrito, `texto`.
  - `subtitulo`: 16, `textoSuave`.
  - `corpo`: 15, `texto`.
  - `legenda`: 13, `textoFraco`.
  - `rotulo`: 14, negrito, `texto`.
  - `botao`: 16, negrito, `primariaTexto`.
  - `link`: 14, `primaria`.
  - `relogio`: 56, negrito, `texto`, `tabular-nums`.
  - `erro`: 13, `erroTexto`.

### Componentes centralizados

O `estilos.ts` exporta:

- `Tela`: `Box` com `flex={1}` e `backgroundColor="fundo"`.
- `TelaRolavel`: `ScrollView` com `backgroundColor="fundo"` e `contentContainerStyle` seguro.
- `Box`: `createBox<Tema>()`.
- `Texto`: `createText<Tema>()`.
- `Cartao`: `Box` com `backgroundColor="superficie"`, `borderRadius="l"`, `padding="m"`, sombra do tema e variante `padrao` ou `elevado`.
- `Campo`: `TextInput` com `backgroundColor="superficie"`, `borderColor="borda"`, `color="texto"`, `placeholderTextColor` do tema e variantes `padrao` e `busca`.
- `Botao`: `Pressable` com variantes `primario`, `secundario`, `perigo`, `texto` e `google`, estados `disabled` e `pressed`, e `accessibilityRole="button"`.
- `BotaoIcone`: `Pressable` circular para ícones, com `accessibilityLabel` obrigatório.
- `Linha`: `Box` com altura de 1 e `backgroundColor="borda"`.
- `Icone`: wrapper do `@expo/vector-icons` com `color` do tema e tamanho padrão.
- `BoxAnimado`: `Animated.View` com as props de cor do tema para o menu lateral.

As variantes de botão definem cor de fundo, cor do texto, borda e estado
desabilitado. O botão desabilitado usa `opacidade` 0,5 e `disabled` do
`Pressable`.

O `Campo` deve repassar `placeholderTextColor` do tema e aceitar `style` do
chamador para ajustes de layout. O `InputSenha` deixa de desenhar o olho com
`Text` e passa a usar `BotaoIcone` com `Ionicons`.

O `CardFuncionario` deixa de desenhar o avatar com `View` e passa a usar o
`Icone` `person` dentro de um `Box` circular. A lixeira vira `BotaoIcone` com
`trash-outline`.

O menu lateral deixa de usar o `☰` e passa a usar `Icone` `menu`.

### Preferência de tema

Criar `tema-preferencia.ts` com:

- `type PreferenciaTema = 'claro' | 'escuro' | 'sistema'`.
- `lerPreferenciaTema(): Promise<PreferenciaTema>` com a chave `klok_tema` no
  SecureStore e padrão `sistema`.
- `salvarPreferenciaTema(preferencia): Promise<void>`.
- `resolverTema(preferencia, esquemaSistema): 'claro' | 'escuro'`.

A leitura tolera falha e devolve `sistema`. A gravação falha de forma visível
para o usuário, mas não impede a troca imediata do tema na sessão.

### Boot e troca de tema

Criar `tema.tsx` com o componente `ProvedorTema`, que:

- Lê a preferência no primeiro efeito, em paralelo com a leitura da sessão.
- Não monta as telas de conteúdo antes de a leitura terminar. Enquanto isso,
  mostra a tela de carga com o esquema do sistema.
- Resolve `claro`, `escuro` e `sistema` com `useColorScheme`.
- Envolve o conteúdo no `ThemeProvider` do Restyle.
- Chama `Appearance.setColorScheme('light' | 'dark' | null)` para os diálogos
  nativos e o teclado acompanharem a escolha. No modo `sistema`, chama `null`.
- Renderiza `StatusBar` com `barStyle` `light-content` no tema claro e
  `dark-content` no tema escuro, porque a barra superior é `primaria` e o texto
  sobre ela é `primariaTexto`.

O `App.tsx` usa o `ProvedorTema` e passa `preferenciaTema` e `aoMudarTema` para
o `UsuarioScreen`.

A status bar fica transparente sobre a barra superior, por causa do
`edgeToEdgeEnabled=true` já presente no projeto. Não usar `backgroundColor` do
`StatusBar`, que não tem efeito no Android 15 ou mais novo. O ícone acompanha o
contraste da barra superior.

O `app.json` recebe `"userInterfaceStyle": "automatic"`. Não entram
`expo-splash-screen` nem `expo-system-ui` neste PR. A tela de carga pode mudar de
cor depois da leitura, mas nenhuma tela de conteúdo é montada no tema errado. O
splash nativo continua branco como hoje, e o ajuste dele fica para uma issue
separada.

O `android:configChanges` do `MainActivity` já inclui `uiMode`, então o
`Appearance.setColorScheme` não recria a atividade no Android. O plano deve
conferir essa linha no prebuild.

### Tela de aparência

O `UsuarioScreen` ganha a seção `Aparência`, depois de `Segurança` e antes do
modal de senha, com:

- Título `Aparência`.
- Texto de apoio `A escolha vale para este aparelho.`
- Três opções em linha ou em coluna, conforme a largura: `Claro`, `Escuro` e
  `Sistema`.
- Cada opção é um `Pressable` com `accessibilityRole="radio"`,
  `accessibilityState={{ checked }}` e um `Icone` de sol, lua ou celular.
- A opção selecionada tem borda `primaria` e um `Icone` de check.
- A mudança é imediata e persiste.

### Migração das telas

Migrar os seguintes arquivos:

- `App.tsx`
- `CardFuncionario.tsx`
- `InputSenha.tsx`
- `screens/HomeScreen.tsx`
- `screens/PontoScreen.tsx`
- `screens/FuncionariosScreen.tsx`
- `screens/CoordenadoresScreen.tsx`
- `screens/SolicitacoesScreen.tsx`
- `screens/CoordenadasScreen.tsx`
- `screens/UsuarioScreen.tsx`
- `screens/RedefinirSenhaScreen.tsx`
- `screens/FormularioRecuperarSenha.tsx`

Regras da migração:

- Nenhuma cor, borda, raio ou tipografia fixa nas telas. Tudo vem dos
  componentes e variantes do `estilos.ts`.
- Layout específico pode usar props do Restyle, como `flex`, `padding`, `margin`,
  `gap`, `alignItems` e `justifyContent`.
- `ScrollView`, `Modal`, `KeyboardAvoidingView` e `Animated.View` continuam do
  React Native, mas o conteúdo visual dentro deles usa os componentes do
  `estilos.ts`.
- O `KeyboardAvoidingView` pode manter `style={{ flex: 1 }}` porque é layout, não
  tema.
- O `Animated.View` do menu pode manter `style` para `transform` e `opacity`,
  mas as cores vêm do `BoxAnimado` ou do `useTheme`.
- Textos e rótulos existentes são preservados para não quebrar os testes de
  comportamento. As mudanças de texto ficam limitadas à seção de aparência.

### Testes

- `__tests__/restyle-base-test.tsx`: teste mínimo de `Texto`, `Botao` e `Campo`
  dentro do `ThemeProvider`, antes de migrar as telas. Ele confirma que o
  Restyle funciona no Jest e que as variantes não usam props inválidas.
- `__tests__/estilos-test.ts`: reescrever para verificar os tokens dos dois
  temas, a existência das variantes e o contraste mínimo. Usar uma função de
  contraste em `__tests__/contraste.ts`.
- `__tests__/tema-preferencia-test.ts`: verificar o padrão `sistema`, a leitura e
  a gravação no SecureStore mockado, a tolerância a falha e a resolução de
  `claro`, `escuro` e `sistema`.
- `__tests__/tema-provedor-test.tsx`: renderizar o `ProvedorTema` com
  `lerPreferenciaTema` e `useColorScheme` mockados, verificar que a preferência
  salva resolve o tema, que `Appearance.setColorScheme` recebe `dark`, `light`
  ou `null` e que a troca do esquema do sistema atualiza o tema no modo
  `sistema`.
- `__tests__/tema-telas-test.tsx`: renderizar `HomeScreen`, `PontoScreen`,
  `UsuarioScreen`, `CoordenadasScreen`, `FuncionariosScreen` e
  `SolicitacoesScreen` com `ThemeProvider` claro e escuro, usando os mocks
  existentes. Verificar que os textos principais aparecem e que não há erro de
  renderização. As demais telas ficam cobertas pelo teste de costura.
- `__tests__/tema-usuario-test.tsx`: verificar que a seção `Aparência` mostra as
  três opções, que a opção atual está marcada e que tocar em `Escuro` chama
  `aoMudarTema`.
- `__tests__/sem-cores-fixas-test.ts`: teste de costura que lê `App.tsx`,
  `CardFuncionario.tsx`, `InputSenha.tsx` e `screens/*.tsx` e falha se encontrar
  cores hexadecimais, nomes de cor fixos, como `white`, `black`, `gray`,
  `dodgerblue`, `red` e `gainsboro`, ou valores fixos de `borderRadius`,
  `fontSize`, `fontWeight`, `borderWidth`, sombra e `placeholderTextColor`.
  Exceções: `estilos.ts`, `app.json` e arquivos de teste.
- Atualizar `__tests__/coordenadas-screen-test.tsx` para o novo
  `placeholderTextColor` do tema claro.
- Manter os testes de comportamento existentes verdes.

### Documentação

- Este design em `docs/superpowers/specs/2026-12-10-restyle-tema-design.md`.
- Plano em `docs/superpowers/plans/2026-12-10-restyle-tema.md`.
- O PR cita a issue #59 e os dois documentos.
- O `AGENTS.md` é atualizado com a decisão de que o `estilos.ts` é o design
  system central e que novas telas devem usar os componentes dele.

## Riscos

- O Restyle 2.4.5 não tem release desde março de 2025, mas o repositório tem
  commits recentes, é CommonJS e não tem dependência nativa. O risco é baixo.
- O `createText` do Restyle pode falhar no Jest quando uma variante usa uma prop
  inválida, como `background` em vez de `backgroundColor`, ou `transform`. O
  teste mínimo de base e a revisão das variantes cobrem esse risco.
- A migração de 13 arquivos é grande. O plano divide o trabalho em fundação,
  migração por tela e testes, com subagentes nas telas independentes.
- O tema escuro pode revelar contraste ruim em componentes não mapeados. O teste
  de contraste e o teste de costura cobrem os pontos principais.
- O `expo-splash-screen` e o `expo-system-ui` não entram neste PR, para evitar
  dependência nativa e novo dev client. O splash nativo branco pode aparecer
  antes da tela de carga em quem usa tema escuro. O ajuste do splash fica para
  uma issue separada.
- O `StatusBar` no Android 15 ou mais novo não aceita `backgroundColor` com
  `edgeToEdgeEnabled=true`. O design usa `barStyle` sobre a barra superior e não
  depende da cor da status bar.
- A barra de navegação do Android também fica transparente no edge to edge. O
  conteúdo pode encostar nela nas telas roláveis. O ajuste com
  `react-native-safe-area-context` exige dependência nativa e mudança de layout,
  então fica para uma issue separada.
- O `Appearance.setColorScheme` no Android depende do `uiMode` em
  `configChanges`, que já está no `MainActivity`. Se um prebuild futuro remover
  essa linha, a atividade pode ser recriada na troca de tema. O plano deve
  conferir e o teste de costura pode ler o `AndroidManifest.xml`.
- O `Modal` do React Native mantém o contexto do `ThemeProvider`, então os
  componentes dentro dele recebem o tema. O construtor deve confirmar com um
  teste de renderização.

## Critérios de aceite

- Todas as telas usam os componentes do `estilos.ts` e não têm cores fixas.
- O tema claro, o tema escuro e o modo sistema funcionam.
- A preferência persiste depois de fechar e abrir o aplicativo.
- O modo sistema acompanha a mudança do aparelho sem reiniciar.
- A status bar, o menu, os modais, os campos, os botões e os estados
  desabilitados usam o tema.
- Os `Alert` e o teclado seguem a preferência de tema.
- O contraste mínimo é verificado por teste.
- `npm test` e `npm run typecheck` ficam verdes.
- O PR cita a issue #59.

## O que fica para o construtor

- Ajustar os valores dos tokens se algum contraste falhar nos testes.
- Definir a estrutura exata dos componentes e das variantes.
- Escolher entre `BoxAnimado` e `Animated.View` com `useTheme` no menu lateral.
- Ajustar a ordem e o texto dos rótulos da seção de aparência.
- Definir a estrutura do `ProvedorTema` para que o boot seja testável sem montar
  as telas.
- Conferir no prebuild se o `uiMode` continua em `configChanges`.
- Dividir as tarefas do plano e escolher quais telas podem ser migradas em
  paralelo.

## Decisão de build

O app Android usa o endereço padrão `http://10.0.2.2:3000` para falar com o
backend. Como o targetSdk é 28 ou mais, o Android bloqueia tráfego http por
padrão. O plugin de propriedades de build foi adicionado ao `app.json` com
`android.usesCleartextTraffic: true`, e o prebuild passa a gerar o flag no
manifest.
