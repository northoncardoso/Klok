import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

import type { Coordenada } from './types';

const TENTATIVAS = 4;
const LIMITE_POR_TENTATIVA_MS = 10000;
const INTERVALO_CONTAGEM_MS = 1000;

export type MotivoFalha = 'servico' | 'permissao' | 'precisao' | 'sinal';

export type FalhaLocalizacao = {
    motivo: MotivoFalha;
};

export type ProgressoLocalizacao =
    | { tipo: 'tentativa'; numero: number; total: number; segundosRestantes: number }
    | { tipo: 'resultado'; motivo?: MotivoFalha };

/**
 * Limitar uma promessa a um tempo máximo, para a leitura do GPS não travar a tela.
 *
 * @param {Promise<T>} promessa Promessa que pode demorar.
 * @param {number} limiteMs Tempo máximo em milissegundos.
 * @returns {Promise<T>} O valor da promessa ou o erro de tempo esgotado.
 */
function comLimite<T>(promessa: Promise<T>, limiteMs: number): Promise<T> {
    return new Promise((resolve, reject) => {
        const relogio = setTimeout(() => reject(new Error('Tempo esgotado')), limiteMs);
        promessa.then(
            (valor) => {
                clearTimeout(relogio);
                resolve(valor);
            },
            (erro) => {
                clearTimeout(relogio);
                reject(erro);
            }
        );
    });
}

/**
 * Verificar se a permissão concedida é apenas aproximada.
 *
 * No iOS a precisão reduzida aparece em `ios.accuracy` como 'reduced'. No
 * Android 12 ou mais novo a permissão aproximada aparece em `android.accuracy`
 * como 'coarse'.
 *
 * @param {Location.LocationPermissionResponse} permissao Resposta do pedido de permissão.
 * @returns {boolean} Verdadeiro quando a leitura precisa está bloqueada.
 */
function permissaoAproximada(permissao: Location.LocationPermissionResponse): boolean {
    return permissao.ios?.accuracy === 'reduced' || permissao.android?.accuracy === 'coarse';
}

/**
 * Abrir as configurações do aplicativo no sistema.
 *
 * @returns {Promise<void>} Resolve quando o sistema abre a tela.
 */
export async function abrirConfiguracoesDoApp(): Promise<void> {
    await Linking.openSettings();
}

/**
 * Abrir a tela de localização do sistema.
 *
 * No Android a tela certa é a de fontes de localização, e não a de detalhes do
 * aplicativo. No iOS o sistema não expõe essa tela, então abre as configurações
 * do aplicativo.
 *
 * @returns {Promise<void>} Resolve quando o sistema abre a tela.
 */
export async function abrirConfiguracoesDeLocalizacao(): Promise<void> {
    if (Platform.OS === 'android') {
        try {
            await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
            return;
        } catch {
            // Sem a tela de fontes de localização, cai nas configurações do app.
        }
    }
    await Linking.openSettings();
}

/**
 * Obter a coordenada do aparelho para a batida de ponto.
 *
 * A localização é obrigatória. Serviço desligado, permissão negada, permissão
 * aproximada e ausência de sinal depois de quatro tentativas impedem a batida e
 * devolvem o motivo. Uma tentativa nova reinicia a contagem em dez segundos.
 *
 * @param {(evento: ProgressoLocalizacao) => void} [aoProgredir] Recebe cada segundo da contagem e o resultado final.
 * @returns {Promise<Coordenada | FalhaLocalizacao>} Coordenada pronta ou o motivo da falha.
 */
export async function obterCoordenada(
    aoProgredir?: (evento: ProgressoLocalizacao) => void
): Promise<Coordenada | FalhaLocalizacao> {
    const servicoLigado = await Location.hasServicesEnabledAsync().catch(() => false);
    if (!servicoLigado) {
        aoProgredir?.({ tipo: 'resultado', motivo: 'servico' });
        return { motivo: 'servico' };
    }

    const permissao = await Location.requestForegroundPermissionsAsync();
    if (!permissao.granted) {
        aoProgredir?.({ tipo: 'resultado', motivo: 'permissao' });
        return { motivo: 'permissao' };
    }

    if (permissaoAproximada(permissao)) {
        aoProgredir?.({ tipo: 'resultado', motivo: 'precisao' });
        return { motivo: 'precisao' };
    }

    for (let indice = 0; indice < TENTATIVAS; indice++) {
        const numero = indice + 1;
        let segundosRestantes = LIMITE_POR_TENTATIVA_MS / INTERVALO_CONTAGEM_MS;

        aoProgredir?.({ tipo: 'tentativa', numero, total: TENTATIVAS, segundosRestantes });

        const contagem = setInterval(() => {
            segundosRestantes = Math.max(0, segundosRestantes - 1);
            aoProgredir?.({ tipo: 'tentativa', numero, total: TENTATIVAS, segundosRestantes });
        }, INTERVALO_CONTAGEM_MS);

        try {
            const posicao = await comLimite(
                Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
                LIMITE_POR_TENTATIVA_MS
            );
            aoProgredir?.({ tipo: 'resultado' });
            return {
                latitude: posicao.coords.latitude,
                longitude: posicao.coords.longitude,
                precisaoMetros: Math.max(0, Math.round(posicao.coords.accuracy ?? 0)),
            };
        } catch {
            // Sem sinal nesta tentativa, tenta de novo até o limite.
        } finally {
            clearInterval(contagem);
        }
    }

    aoProgredir?.({ tipo: 'resultado', motivo: 'sinal' });
    return { motivo: 'sinal' };
}
