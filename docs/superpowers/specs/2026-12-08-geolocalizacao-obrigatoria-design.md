# Geolocalização obrigatória e contador de tentativas: design

Data: 2026-12-08

## Contexto

A revisão multiplataforma da geolocalização encontrou quatro pontos: a mensagem de permissão do iOS estava na chave de segundo plano, o atalho de configurações abria a tela errada no Android, a permissão aproximada não era detectada e a tela não mostrava o tempo restante de cada tentativa de leitura do GPS.

A decisão de produto de 2026-12-08 é que a localização é obrigatória para bater o ponto. Nenhuma batida é registrada sem coordenada verificada.

## Objetivo

Impedir a batida quando o serviço de localização estiver desligado, quando a permissão estiver negada, quando a permissão for aproximada ou quando o GPS não entregar sinal após quatro tentativas. Mostrar o tempo restante de cada tentativa e o estado final da operação.

## Não objetivos

- Alterar a apuração de perímetro no backend.
- Guardar a coordenada do funcionário.
- Usar localização em segundo plano.
- Criar o mapa dos perímetros, que segue na issue #47.

## Anti objetivos

- Registrar ponto sem coordenada verificada.
- Aceitar permissão aproximada como suficiente.
- Deixar o botão em “Registrando...” sem indicar progresso.

## Alternativas consideradas

1. Manter o comportamento atual, que registra o ponto sem coordenada após quatro tentativas sem sinal. Foi descartada porque a localização passa a ser obrigatória.
2. Bloquear apenas serviço desligado, permissão negada e permissão aproximada, mantendo o registro sem coordenada quando não houver sinal. Foi descartada pela mesma decisão.
3. Bloquear em todos os casos. Adotada.

## Comportamento decidido

### Impedimentos

| Situação | Aviso | Ação | Batida |
| --- | --- | --- | --- |
| Serviço de localização desligado | “Localização necessária” | “Abrir configurações” leva à tela de localização do sistema no Android e às configurações do app no iOS | Não |
| Permissão negada | “Localização necessária” | “Abrir configurações” leva às configurações do app | Não |
| Permissão aproximada | “Localização precisa necessária” | “Abrir configurações” leva às configurações do app | Não |
| Quatro tentativas sem sinal | “GPS sem sinal” | “Tentar de novo” reinicia a leitura | Não |

### Contador

O contador é por tentativa. Cada tentativa dura 10 segundos.

- No início da primeira tentativa, o botão mostra `Registrando... 10s`.
- A cada segundo, o número diminui até `0s`.
- Se a tentativa falhar e ainda houver tentativas, o botão mostra `Tentando de novo (2 de 4)... 10s` e o contador reinicia.
- Se a leitura der certo, o botão volta a `Bater o Ponto` e a linha de estado mostra `Ponto batido às HH:MM:SS.`
- Se as quatro tentativas falharem, o botão volta a `Bater o Ponto` e a linha de estado mostra `Ponto não registrado. Sem sinal de GPS.`
- Nos impedimentos de serviço, permissão e precisão, a linha de estado mostra o motivo e a batida não acontece.

### Permissão aproximada

A decisão é lida da própria resposta de permissão:

- iOS: `permissao.ios.accuracy === 'reduced'` significa aproximada.
- Android: `permissao.android.accuracy === 'coarse'` significa aproximada.

`expo-location` 57 expõe os dois campos. Não é necessário comparar a precisão da leitura.

### Configurações por plataforma

- `abrirConfiguracoesDoApp()` usa `Linking.openSettings()` nos dois sistemas.
- `abrirConfiguracoesDeLocalizacao()` usa `Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS')` no Android e `Linking.openSettings()` no iOS.

## Interface

Em `localizacao.ts`:

```ts
export type MotivoFalha = 'servico' | 'permissao' | 'precisao' | 'sinal';

export type ProgressoLocalizacao =
    | { tipo: 'tentativa'; numero: number; total: number; segundosRestantes: number }
    | { tipo: 'resultado'; motivo?: MotivoFalha };

export function obterCoordenada(
    aoProgredir?: (evento: ProgressoLocalizacao) => void
): Promise<Coordenada | { motivo: MotivoFalha }>;

export function abrirConfiguracoesDoApp(): Promise<void>;
export function abrirConfiguracoesDeLocalizacao(): Promise<void>;
```

Em `PontoScreen.tsx`, o botão usa `tentativa` e `segundosRestantes` para montar o texto, e uma linha de estado abaixo do botão guarda o resultado.

## Configuração do iOS

No `app.json`, a opção do plugin passa de `locationAlwaysAndWhenInUsePermission` para `locationWhenInUsePermission`, que gera `NSLocationWhenInUseUsageDescription`, a chave usada por `requestForegroundPermissionsAsync`.

## Testes

- `localizacao.ts`: quatro tentativas, contador emitindo 10 até 0, timeout de 10 segundos, permissão aproximada no iOS e no Android, motivos de serviço e permissão.
- `PontoScreen.tsx`: contador no botão, reinício na segunda tentativa, bloqueio nos quatro casos, linha de estado final e chamada de `api.baterPonto` apenas com coordenada válida.
- `app.json`: a chave `locationWhenInUsePermission` está presente e a chave de segundo plano não é usada.
- Suíte executada com Jest 29 e `jest-expo` 57, conforme a documentação do Expo para o SDK 57.

## Consequências

A especificação de 2026-11-24 dizia que, após quatro tentativas sem sinal, a batida seria registrada sem coordenada. Essa parte fica substituída por este documento. O restante da especificação continua valendo.
