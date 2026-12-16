import * as SecureStore from 'expo-secure-store';

/**
 * Preferência de tema escolhida pelo usuário: `claro`, `escuro` ou `sistema`.
 */
export type PreferenciaTema = 'claro' | 'escuro' | 'sistema';

/** Esquema de cores efetivo do aparelho, depois da resolução da preferência. */
type TemaResolvido = 'claro' | 'escuro';

/** Chave da preferência de tema no SecureStore. */
const CHAVE_TEMA = 'klok_tema';

/** Preferência usada quando nada foi gravado ou a leitura falha. */
const PREFERENCIA_PADRAO: PreferenciaTema = 'sistema';

/**
 * Conferir se um valor lido do SecureStore é uma preferência conhecida.
 *
 * @param {string | null} valor Valor bruto lido da chave ou null quando não existe.
 * @returns {boolean} True quando o valor é `claro`, `escuro` ou `sistema`.
 */
function ehPreferenciaTema(valor: string | null): valor is PreferenciaTema {
    return valor === 'claro' || valor === 'escuro' || valor === 'sistema';
}

/**
 * Ler a preferência de tema gravada em `klok_tema`.
 *
 * Tolerar falha do SecureStore devolvendo `sistema`, porque um erro de cofre não
 * deve impedir a abertura do aplicativo.
 *
 * @returns {Promise<PreferenciaTema>} Preferência gravada, `sistema` quando não há nada válido.
 */
export async function lerPreferenciaTema(): Promise<PreferenciaTema> {
    try {
        const valor = await SecureStore.getItemAsync(CHAVE_TEMA);
        return ehPreferenciaTema(valor) ? valor : PREFERENCIA_PADRAO;
    } catch {
        return PREFERENCIA_PADRAO;
    }
}

/**
 * Gravar a preferência de tema em `klok_tema`.
 *
 * A falha de gravação sobe para o chamador, que decide como avisar o usuário,
 * sem desfazer a troca imediata do tema na sessão.
 *
 * @param {PreferenciaTema} preferencia Preferência escolhida pelo usuário.
 * @returns {Promise<void>} Resolve quando a gravação termina.
 */
export async function salvarPreferenciaTema(preferencia: PreferenciaTema): Promise<void> {
    await SecureStore.setItemAsync(CHAVE_TEMA, preferencia);
}

/**
 * Resolver a preferência em tema claro ou escuro.
 *
 * Em `sistema`, o resultado acompanha o esquema atual do aparelho.
 *
 * @param {PreferenciaTema} preferencia Preferência escolhida pelo usuário.
 * @param {TemaResolvido} esquemaSistema Esquema de cores atual do aparelho.
 * @returns {TemaResolvido} Tema que deve ser aplicado.
 */
export function resolverTema(
    preferencia: PreferenciaTema,
    esquemaSistema: TemaResolvido
): TemaResolvido {
    if (preferencia === 'sistema') return esquemaSistema;
    return preferencia;
}
