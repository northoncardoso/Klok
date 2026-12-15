import React from 'react';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Appearance, StyleSheet, Text } from 'react-native';

import App from '../App';
import { api, lerSessao, limparSessao } from '../api';
import { lerPreferenciaTema, salvarPreferenciaTema } from '../tema-preferencia';
import type { PreferenciaTema } from '../tema-preferencia';
import { temaClaro } from '../estilos';
import type { Sessao } from '../types';

jest.mock('../api', () => ({
    api: {
        contarSolicitacoes: jest.fn(),
    },
    lerSessao: jest.fn(),
    limparSessao: jest.fn(),
    mensagemDeErro: (erro: unknown) => (erro instanceof Error ? erro.message : String(erro)),
    salvarEmpresa: jest.fn(),
    salvarSessao: jest.fn(),
}));

jest.mock('../tema-preferencia', () => {
    const real = jest.requireActual('../tema-preferencia');
    return {
        ...real,
        lerPreferenciaTema: jest.fn(),
        salvarPreferenciaTema: jest.fn(),
    };
});

jest.mock('../screens/HomeScreen', () => {
    const ReactModulo = require('react');
    const { Text: TextoNativo } = require('react-native');
    return {
        __esModule: true,
        default: function HomeScreenMock() {
            return ReactModulo.createElement(TextoNativo, null, 'HomeScreen');
        },
    };
});

jest.mock('../screens/FuncionariosScreen', () => {
    const ReactModulo = require('react');
    const { Text: TextoNativo } = require('react-native');
    return {
        __esModule: true,
        default: function FuncionariosScreenMock() {
            return ReactModulo.createElement(TextoNativo, null, 'FuncionariosScreen');
        },
    };
});

jest.mock('../screens/CoordenadoresScreen', () => {
    const ReactModulo = require('react');
    const { Text: TextoNativo } = require('react-native');
    return {
        __esModule: true,
        default: function CoordenadoresScreenMock() {
            return ReactModulo.createElement(TextoNativo, null, 'CoordenadoresScreen');
        },
    };
});

jest.mock('../screens/SolicitacoesScreen', () => {
    const ReactModulo = require('react');
    const { Text: TextoNativo } = require('react-native');
    return {
        __esModule: true,
        default: function SolicitacoesScreenMock() {
            return ReactModulo.createElement(TextoNativo, null, 'SolicitacoesScreen');
        },
    };
});

jest.mock('../screens/CoordenadasScreen', () => {
    const ReactModulo = require('react');
    const { Text: TextoNativo } = require('react-native');
    return {
        __esModule: true,
        default: function CoordenadasScreenMock() {
            return ReactModulo.createElement(TextoNativo, null, 'CoordenadasScreen');
        },
    };
});

jest.mock('../screens/PontoScreen', () => {
    const ReactModulo = require('react');
    const { Text: TextoNativo } = require('react-native');
    return {
        __esModule: true,
        default: function PontoScreenMock() {
            return ReactModulo.createElement(TextoNativo, null, 'PontoScreen');
        },
    };
});

jest.mock('../screens/RedefinirSenhaScreen', () => {
    const ReactModulo = require('react');
    const { Text: TextoNativo } = require('react-native');
    return {
        __esModule: true,
        default: function RedefinirSenhaScreenMock() {
            return ReactModulo.createElement(TextoNativo, null, 'RedefinirSenhaScreen');
        },
    };
});

jest.mock('../screens/UsuarioScreen', () => {
    const ReactModulo = require('react');
    const { Pressable, Text: TextoNativo } = require('react-native');
    return {
        __esModule: true,
        default: function UsuarioScreenMock(props: any) {
            return ReactModulo.createElement(
                ReactModulo.Fragment,
                null,
                ReactModulo.createElement(TextoNativo, null, `preferenciaTema:${props.preferenciaTema}`),
                ReactModulo.createElement(
                    Pressable,
                    {
                        accessibilityRole: 'button',
                        onPress: () => props.aoMudarTema?.('claro'),
                    },
                    ReactModulo.createElement(TextoNativo, null, 'Trocar tema')
                )
            );
        },
    };
});

const apiMock = jest.mocked(api);
const lerSessaoMock = jest.mocked(lerSessao);
const limparSessaoMock = jest.mocked(limparSessao);
const lerPreferenciaMock = jest.mocked(lerPreferenciaTema);
const salvarPreferenciaMock = jest.mocked(salvarPreferenciaTema);

const SESSAO_COORDENADOR: Sessao = {
    token: 'tok',
    tipo: 'coordenador',
    nome: 'Ana',
    id: 1,
    empresa: 'ACME',
};

let resolverPreferencia: (preferencia: PreferenciaTema) => void = () => {};

beforeEach(() => {
    jest.clearAllMocks();
    lerPreferenciaMock.mockImplementation(
        () =>
            new Promise<PreferenciaTema>((resolver) => {
                resolverPreferencia = resolver;
            })
    );
    salvarPreferenciaMock.mockResolvedValue(undefined);
    lerSessaoMock.mockResolvedValue(null);
    limparSessaoMock.mockResolvedValue(undefined);
    apiMock.contarSolicitacoes.mockResolvedValue({ pendentes: 0 });
    jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
});

afterEach(() => {
    jest.restoreAllMocks();
});

/** Concluir a leitura da preferência de tema. */
async function concluirPreferencia(preferencia: PreferenciaTema) {
    await act(async () => {
        resolverPreferencia(preferencia);
    });
}

/** Abrir o menu lateral pelo botão de ícone. */
async function abrirMenu(usuario: ReturnType<typeof userEvent.setup>) {
    await usuario.press(screen.getByLabelText('Abrir menu'));
    expect(await screen.findByText('Menu')).toBeTruthy();
}

test('o boot aguarda a preferência de tema sem bloquear a leitura da sessão', async () => {
    await render(<App />);

    expect(lerSessaoMock).toHaveBeenCalledTimes(1);
    expect(lerPreferenciaMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('HomeScreen')).toBeNull();
    expect(screen.getByTestId('carregando-tema')).toBeTruthy();

    await concluirPreferencia('claro');

    expect(await screen.findByText('HomeScreen')).toBeTruthy();
    expect(screen.queryByTestId('carregando-tema')).toBeNull();
});

test('o menu usa o ícone de menu e os tokens do tema, com os textos preservados', async () => {
    lerSessaoMock.mockResolvedValue(SESSAO_COORDENADOR);
    const usuario = userEvent.setup();
    await render(<App />);

    await concluirPreferencia('claro');

    expect(await screen.findByText('PontoScreen')).toBeTruthy();
    expect(screen.getByText('Klok')).toBeTruthy();
    expect(screen.queryByText('☰')).toBeNull();
    expect(screen.getByLabelText('Abrir menu')).toBeTruthy();

    await abrirMenu(usuario);

    const overlay = screen.getByTestId('menu-overlay');
    const lateral = screen.getByTestId('menu-lateral');
    expect(StyleSheet.flatten(overlay.props.style).backgroundColor).toBe(temaClaro.colors.overlay);
    expect(StyleSheet.flatten(lateral.props.style).backgroundColor).toBe(temaClaro.colors.superficie);

    expect(screen.getByText('Ana')).toBeTruthy();
    expect(screen.getByText('Início')).toBeTruthy();
    expect(screen.getByText('Funcionários')).toBeTruthy();
    expect(screen.getByText('Coordenadores')).toBeTruthy();
    expect(screen.getByText('Solicitações')).toBeTruthy();
    expect(screen.getByText('Configuração de Coordenadas')).toBeTruthy();
    expect(screen.getByText('Bater o ponto')).toBeTruthy();
    expect(screen.getByText('Usuário')).toBeTruthy();
    expect(screen.getByText('Sair')).toBeTruthy();
});

test('o UsuarioScreen recebe a preferência e o comando de troca de tema', async () => {
    lerSessaoMock.mockResolvedValue(SESSAO_COORDENADOR);
    const usuario = userEvent.setup();
    await render(<App />);

    await concluirPreferencia('escuro');
    await screen.findByText('PontoScreen');

    await abrirMenu(usuario);
    await usuario.press(screen.getByText('Usuário'));

    expect(await screen.findByText('preferenciaTema:escuro')).toBeTruthy();

    await usuario.press(screen.getByText('Trocar tema'));

    expect(salvarPreferenciaMock).toHaveBeenCalledWith('claro');
    expect(await screen.findByText('preferenciaTema:claro')).toBeTruthy();
});

test('o modal de saída usa o tema e preserva a confirmação de sair', async () => {
    lerSessaoMock.mockResolvedValue(SESSAO_COORDENADOR);
    const usuario = userEvent.setup();
    await render(<App />);

    await concluirPreferencia('claro');
    await screen.findByText('PontoScreen');

    await abrirMenu(usuario);
    await usuario.press(screen.getByText('Sair'));

    expect(await screen.findByText('Tem certeza que deseja sair?')).toBeTruthy();
    const caixa = screen.getByTestId('modal-sair');
    expect(StyleSheet.flatten(caixa.props.style).backgroundColor).toBe(temaClaro.colors.superficie);

    await usuario.press(screen.getByText('Cancelar'));
    expect(screen.queryByText('Tem certeza que deseja sair?')).toBeNull();

    await usuario.press(screen.getByText('Sair'));
    await screen.findByText('Tem certeza que deseja sair?');
    await usuario.press(screen.getByText('Sim, sair'));

    expect(limparSessaoMock).toHaveBeenCalled();
    expect(await screen.findByText('HomeScreen')).toBeTruthy();
});

test('o erro de sessão usa o tema e o botão Tentar novamente tenta de novo', async () => {
    lerSessaoMock.mockRejectedValueOnce(new Error('sem rede')).mockResolvedValue(null);
    const usuario = userEvent.setup();
    await render(<App />);

    await concluirPreferencia('claro');

    expect(await screen.findByText('Não foi possível falar com o servidor')).toBeTruthy();
    expect(screen.getByText('sem rede')).toBeTruthy();

    await usuario.press(screen.getByText('Tentar novamente'));

    expect(await screen.findByText('HomeScreen')).toBeTruthy();
    expect(lerSessaoMock).toHaveBeenCalledTimes(2);
});
