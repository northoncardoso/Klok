import React from 'react';
import { ThemeProvider } from '@shopify/restyle';
import { cleanup, render } from '@testing-library/react-native';

import HomeScreen from '../screens/HomeScreen';
import PontoScreen from '../screens/PontoScreen';
import UsuarioScreen from '../screens/UsuarioScreen';
import CoordenadasScreen from '../screens/CoordenadasScreen';
import FuncionariosScreen from '../screens/FuncionariosScreen';
import SolicitacoesScreen from '../screens/SolicitacoesScreen';
import { api, lerEmpresa } from '../api';
import { temaClaro, temaEscuro } from '../estilos';
import type { UsuarioInfo } from '../types';
import type { Solicitacao } from '../types';

jest.mock('../api', () => ({
    api: {
        login: jest.fn(),
        registrar: jest.fn(),
        loginGoogle: jest.fn(),
        esqueciSenha: jest.fn(),
        redefinirSenha: jest.fn(),
        me: jest.fn(),
        meusPontos: jest.fn(),
        listarLocais: jest.fn(),
        pedirLocal: jest.fn(),
        listarFuncionarios: jest.fn(),
        criarFuncionario: jest.fn(),
        atualizarFuncionario: jest.fn(),
        deletarFuncionario: jest.fn(),
        listarCoordenadores: jest.fn(),
        criarCoordenador: jest.fn(),
        listarSolicitacoes: jest.fn(),
        aprovarSolicitacao: jest.fn(),
        recusarSolicitacao: jest.fn(),
    },
    lerEmpresa: jest.fn(),
    salvarEmpresa: jest.fn(),
    salvarSessao: jest.fn(),
    mensagemDeErro: (erro: unknown) => (erro instanceof Error ? erro.message : String(erro)),
}));

jest.mock('../localizacao', () => ({
    obterCoordenada: jest.fn(),
    abrirConfiguracoesDoApp: jest.fn(),
    abrirConfiguracoesDeLocalizacao: jest.fn(),
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
    GoogleSignin: {
        configure: jest.fn(),
        hasPlayServices: jest.fn(),
    },
    statusCodes: {
        SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
        PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
    },
    isErrorWithCode: jest.fn(() => false),
}));

const apiMock = jest.mocked(api);
const lerEmpresaMock = jest.mocked(lerEmpresa);

const USUARIO: UsuarioInfo = {
    id: 1,
    usuario: 'ana',
    tipo: 'coordenador',
    empresa: 'ACME',
    funcionarioId: 1,
    hasSenha: true,
    nome: 'Ana Silva',
    numero: '11999990000',
    email: 'ana@acme.com',
};

const FUNCIONARIO = {
    id: 1,
    nome: 'Ana Silva',
    numero: '11999990000',
    email: 'ana@acme.com',
};

const SOLICITACAO: Solicitacao = {
    id: 3,
    usuario: 'maria',
    nome: 'Maria Lima',
    email: 'maria@acme.com',
    numero: '11777776666',
    criadoEm: '2026-12-15T10:00:00.000Z',
    status: 'pendente',
};

type Caso = {
    nome: string;
    texto: string | RegExp;
    elemento: () => React.ReactElement;
};

const CASOS: Caso[] = [
    {
        nome: 'HomeScreen',
        texto: 'Klok',
        elemento: () => React.createElement(HomeScreen, { aoEntrar: jest.fn() }),
    },
    {
        nome: 'PontoScreen',
        texto: 'Histórico de pontos',
        elemento: () => React.createElement(PontoScreen, { token: 'tok' }),
    },
    {
        nome: 'UsuarioScreen',
        texto: 'Ana Silva',
        elemento: () =>
            React.createElement(UsuarioScreen, {
                token: 'tok',
                preferenciaTema: 'claro',
                aoMudarTema: jest.fn(),
            }),
    },
    {
        nome: 'CoordenadasScreen',
        texto: /Novo/,
        elemento: () => React.createElement(CoordenadasScreen, { token: 'tok' }),
    },
    {
        nome: 'FuncionariosScreen',
        texto: 'Ana Silva',
        elemento: () => React.createElement(FuncionariosScreen, { token: 'tok' }),
    },
    {
        nome: 'SolicitacoesScreen',
        texto: 'Maria Lima',
        elemento: () =>
            React.createElement(SolicitacoesScreen, {
                token: 'tok',
                aoAtualizarContagem: jest.fn(),
            }),
    },
];

beforeEach(() => {
    jest.clearAllMocks();
    lerEmpresaMock.mockResolvedValue('acme');
    apiMock.me.mockResolvedValue(USUARIO);
    apiMock.meusPontos.mockResolvedValue([]);
    apiMock.listarLocais.mockResolvedValue({ locais: [], pendentes: [] });
    apiMock.listarFuncionarios.mockResolvedValue([FUNCIONARIO]);
    apiMock.listarSolicitacoes.mockResolvedValue([SOLICITACAO]);
});

afterEach(() => {
    cleanup();
});

test('cada tela renderiza em ambos os temas com os dados mockados', async () => {
    for (const tema of [temaClaro, temaEscuro]) {
        for (const caso of CASOS) {
            const view = await render(
                <ThemeProvider theme={tema}>
                    {caso.elemento()}
                </ThemeProvider>
            );
            expect(await view.findByText(caso.texto)).toBeTruthy();
            await view.unmount();
        }
    }
});
