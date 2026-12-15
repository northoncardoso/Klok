import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Appearance, StatusBar, useColorScheme } from 'react-native';
import { ThemeProvider, useTheme } from '@shopify/restyle';

import { Tela, temaClaro, temaEscuro } from './estilos';
import type { Tema } from './estilos';
import { lerPreferenciaTema, resolverTema, salvarPreferenciaTema } from './tema-preferencia';
import type { PreferenciaTema } from './tema-preferencia';

/** Contexto do tema entregue aos consumidores depois da leitura da preferência. */
export type ContextoTema = {
    /** Preferência escolhida pelo usuário, com `sistema` quando nada foi gravado. */
    preferencia: PreferenciaTema;
    /** Tema efetivo depois de resolver a preferência com o esquema do aparelho. */
    tema: 'claro' | 'escuro';
    /** Trocar a preferência na hora e gravar no SecureStore. */
    aoMudarTema: (preferencia: PreferenciaTema) => Promise<void>;
};

const ContextoTemaInterno = createContext<ContextoTema | null>(null);

/**
 * Ler a preferência de tema e o comando de troca pelo contexto do `ProvedorTema`.
 *
 * @returns {ContextoTema} Preferência atual, tema efetivo e comando de troca.
 * @throws {Error} Quando usado fora da árvore do `ProvedorTema`.
 */
export function usePreferenciaTema(): ContextoTema {
    const contexto = useContext(ContextoTemaInterno);
    if (contexto === null) {
        throw new Error('usePreferenciaTema deve ser usado dentro do ProvedorTema.');
    }
    return contexto;
}

/**
 * Tela de carga exibida enquanto a preferência de tema é lida do SecureStore.
 *
 * Usa o esquema do sistema, sem montar as telas de conteúdo no tema errado.
 *
 * @returns {JSX.Element} Fundo do tema e indicador de atividade.
 */
function TelaDeCarga() {
    const tema = useTheme<Tema>();
    return (
        <Tela alignItems="center" justifyContent="center" testID="carregando-tema">
            <ActivityIndicator size="large" color={tema.colors.primaria} />
        </Tela>
    );
}

/**
 * Ler a preferência de tema no boot, resolver o tema e envolver o aplicativo no Restyle.
 *
 * A leitura da preferência é independente da leitura da sessão do `App.tsx`, então
 * as duas acontecem em paralelo. As telas de conteúdo só montam depois da leitura,
 * e o esquema nativo e a status bar acompanham o tema resolvido. A troca de tema
 * pelo contexto é imediata e a gravação no SecureStore acontece em seguida.
 *
 * @param {{ children: React.ReactNode }} props Conteúdo do aplicativo.
 * @returns {JSX.Element} Tela de carga, ou o conteúdo dentro do ThemeProvider.
 */
export default function ProvedorTema({ children }: { children: React.ReactNode }) {
    const esquemaSistema = useColorScheme();
    const [preferencia, setPreferencia] = useState<PreferenciaTema | null>(null);

    useEffect(() => {
        let montado = true;
        lerPreferenciaTema()
            .then((lida) => {
                if (montado) setPreferencia(lida);
            })
            .catch(() => {
                if (montado) setPreferencia('sistema');
            });
        return () => {
            montado = false;
        };
    }, []);

    const esquemaAparelho: 'claro' | 'escuro' = esquemaSistema === 'dark' ? 'escuro' : 'claro';
    const resolvido = resolverTema(preferencia ?? 'sistema', esquemaAparelho);
    const tema = resolvido === 'escuro' ? temaEscuro : temaClaro;

    useEffect(() => {
        if (preferencia === null) return;
        Appearance.setColorScheme(
            preferencia === 'sistema' ? 'unspecified' : preferencia === 'claro' ? 'light' : 'dark'
        );
    }, [preferencia]);

    /**
     * Trocar a preferência na hora e gravar no SecureStore em seguida.
     *
     * A troca imediata não é desfeita quando a gravação falha. A falha sobe para
     * o chamador, que decide como avisar o usuário.
     *
     * @param {PreferenciaTema} nova Preferência escolhida pelo usuário.
     * @returns {Promise<void>} Resolve quando a gravação termina.
     */
    const aoMudarTema = useCallback(async (nova: PreferenciaTema) => {
        setPreferencia(nova);
        await salvarPreferenciaTema(nova);
    }, []);

    const contexto = useMemo<ContextoTema | null>(() => {
        if (preferencia === null) return null;
        return { preferencia, tema: resolvido, aoMudarTema };
    }, [preferencia, resolvido, aoMudarTema]);

    return (
        <ThemeProvider theme={tema}>
            <StatusBar barStyle={resolvido === 'claro' ? 'light-content' : 'dark-content'} />
            {contexto === null ? (
                <TelaDeCarga />
            ) : (
                <ContextoTemaInterno.Provider value={contexto}>
                    {children}
                </ContextoTemaInterno.Provider>
            )}
        </ThemeProvider>
    );
}
