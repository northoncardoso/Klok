import React from 'react';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Appearance, Pressable, Text } from 'react-native';
import { useTheme } from '@shopify/restyle';

import { lerPreferenciaTema, salvarPreferenciaTema } from '../tema-preferencia';
import type { PreferenciaTema } from '../tema-preferencia';
import { temaClaro, temaEscuro } from '../estilos';
import type { Tema } from '../estilos';
import ProvedorTema, { usePreferenciaTema } from '../tema';

jest.mock('../tema-preferencia', () => {
    const real = jest.requireActual('../tema-preferencia');
    return {
        ...real,
        lerPreferenciaTema: jest.fn(),
        salvarPreferenciaTema: jest.fn(),
    };
});

type EstadoEsquema = {
    valor: 'light' | 'dark' | null;
    ouvintes: Set<() => void>;
};

const mockEstadoEsquema: EstadoEsquema = { valor: 'light', ouvintes: new Set() };

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => {
    const ReactModule = require('react');
    return {
        __esModule: true,
        default: function useColorSchemeMock() {
            return ReactModule.useSyncExternalStore(
                (ouvinte: () => void) => {
                    mockEstadoEsquema.ouvintes.add(ouvinte);
                    return () => {
                        mockEstadoEsquema.ouvintes.delete(ouvinte);
                    };
                },
                () => mockEstadoEsquema.valor
            );
        },
    };
});

const estadoEsquema = mockEstadoEsquema;

let mockBarStyle: string | undefined;

jest.mock('react-native/Libraries/Components/StatusBar/StatusBar', () => ({
    __esModule: true,
    default: function StatusBarMock(props: { barStyle?: string }) {
        mockBarStyle = props.barStyle;
        return null;
    },
}));

const lerPreferenciaMock = jest.mocked(lerPreferenciaTema);
const salvarPreferenciaMock = jest.mocked(salvarPreferenciaTema);

let resolverPreferencia: (preferencia: PreferenciaTema) => void = () => {};
let rejeitarPreferencia: (erro: Error) => void = () => {};

beforeEach(() => {
    jest.clearAllMocks();
    estadoEsquema.valor = 'light';
    estadoEsquema.ouvintes.clear();
    lerPreferenciaMock.mockImplementation(
        () =>
            new Promise<PreferenciaTema>((resolver, rejeitar) => {
                resolverPreferencia = resolver;
                rejeitarPreferencia = rejeitar;
            })
    );
    salvarPreferenciaMock.mockResolvedValue(undefined);
    mockBarStyle = undefined;
    jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
});

afterEach(() => {
    jest.restoreAllMocks();
});

/** Mudar o esquema do sistema, disparando os ouvintes como o React Native faz. */
async function mudarEsquema(valor: 'light' | 'dark' | null) {
    await act(async () => {
        estadoEsquema.valor = valor;
        estadoEsquema.ouvintes.forEach((ouvinte) => ouvinte());
    });
}

/** Concluir a leitura da preferência gravada. */
async function concluirLeitura(preferencia: PreferenciaTema) {
    await act(async () => {
        resolverPreferencia(preferencia);
    });
}

/** Conteúdo de teste que expõe o fundo do tema aplicado pelo Restyle. */
function Conteudo() {
    const tema = useTheme<Tema>();
    return <Text>{`fundo:${tema.colors.fundo}`}</Text>;
}

/** Conteúdo de teste que lê a preferência e o comando de troca pelo contexto. */
function ConteudoComPreferencia() {
    const { preferencia, aoMudarTema } = usePreferenciaTema();
    const tema = useTheme<Tema>();
    return (
        <>
            <Text>{`preferencia:${preferencia}`}</Text>
            <Text>{`fundo:${tema.colors.fundo}`}</Text>
            <Pressable accessibilityRole="button" onPress={() => aoMudarTema('escuro')}>
                <Text>Trocar para escuro</Text>
            </Pressable>
        </>
    );
}

test('não monta o conteúdo antes de terminar a leitura da preferência', async () => {
    await render(
        <ProvedorTema>
            <Conteudo />
        </ProvedorTema>
    );

    expect(screen.queryByText(/fundo:/)).toBeNull();
    expect(screen.getByTestId('carregando-tema')).toBeTruthy();
    expect(lerPreferenciaMock).toHaveBeenCalledTimes(1);

    await concluirLeitura('claro');

    expect(screen.getByText('fundo:' + temaClaro.colors.fundo)).toBeTruthy();
    expect(screen.queryByTestId('carregando-tema')).toBeNull();
});

test('a preferência escuro aplica o tema escuro e o esquema nativo dark', async () => {
    await render(
        <ProvedorTema>
            <Conteudo />
        </ProvedorTema>
    );

    await concluirLeitura('escuro');

    expect(screen.getByText('fundo:' + temaEscuro.colors.fundo)).toBeTruthy();
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('dark');
});

test('a preferência claro aplica o tema claro e o esquema nativo light', async () => {
    estadoEsquema.valor = 'dark';
    await render(
        <ProvedorTema>
            <Conteudo />
        </ProvedorTema>
    );

    await concluirLeitura('claro');

    expect(screen.getByText('fundo:' + temaClaro.colors.fundo)).toBeTruthy();
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('light');
});

test('a preferência sistema segue o esquema do aparelho e devolve o controle ao sistema', async () => {
    estadoEsquema.valor = 'dark';
    await render(
        <ProvedorTema>
            <Conteudo />
        </ProvedorTema>
    );

    await concluirLeitura('sistema');

    expect(screen.getByText('fundo:' + temaEscuro.colors.fundo)).toBeTruthy();
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('unspecified');
});

test('no modo sistema, a troca do esquema do aparelho atualiza o tema', async () => {
    await render(
        <ProvedorTema>
            <Conteudo />
        </ProvedorTema>
    );

    await concluirLeitura('sistema');
    expect(screen.getByText('fundo:' + temaClaro.colors.fundo)).toBeTruthy();

    await mudarEsquema('dark');

    expect(screen.getByText('fundo:' + temaEscuro.colors.fundo)).toBeTruthy();

    await mudarEsquema('light');

    expect(screen.getByText('fundo:' + temaClaro.colors.fundo)).toBeTruthy();
});

test('no modo claro, a troca do esquema do aparelho não muda o tema', async () => {
    await render(
        <ProvedorTema>
            <Conteudo />
        </ProvedorTema>
    );

    await concluirLeitura('claro');
    await mudarEsquema('dark');

    expect(screen.getByText('fundo:' + temaClaro.colors.fundo)).toBeTruthy();
});

test('a falha na leitura da preferência abre o aplicativo no modo sistema', async () => {
    estadoEsquema.valor = 'dark';
    await render(
        <ProvedorTema>
            <Conteudo />
        </ProvedorTema>
    );

    await act(async () => {
        rejeitarPreferencia(new Error('cofre indisponível'));
    });

    expect(screen.getByText('fundo:' + temaEscuro.colors.fundo)).toBeTruthy();
});

test('a status bar acompanha o contraste do tema resolvido', async () => {
    await render(
        <ProvedorTema>
            <Conteudo />
        </ProvedorTema>
    );

    await concluirLeitura('sistema');
    expect(mockBarStyle).toBe('light-content');

    await mudarEsquema('dark');
    expect(mockBarStyle).toBe('dark-content');
});

test('o contexto entrega a preferência e troca o tema antes da gravação terminar', async () => {
    let concluirGravacao: () => void = () => {};
    salvarPreferenciaMock.mockImplementation(
        () =>
            new Promise<void>((resolver) => {
                concluirGravacao = resolver;
            })
    );
    const usuario = userEvent.setup();
    await render(
        <ProvedorTema>
            <ConteudoComPreferencia />
        </ProvedorTema>
    );

    await concluirLeitura('claro');
    expect(screen.getByText('preferencia:claro')).toBeTruthy();

    await usuario.press(screen.getByRole('button', { name: 'Trocar para escuro' }));

    expect(screen.getByText('preferencia:escuro')).toBeTruthy();
    expect(screen.getByText('fundo:' + temaEscuro.colors.fundo)).toBeTruthy();
    expect(salvarPreferenciaMock).toHaveBeenCalledWith('escuro');

    await act(async () => {
        concluirGravacao();
    });
});
