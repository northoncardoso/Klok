import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { ThemeProvider } from '@shopify/restyle';
import { cleanup, render, screen, userEvent } from '@testing-library/react-native';

import HomeScreen from '../screens/HomeScreen';
import RedefinirSenhaScreen from '../screens/RedefinirSenhaScreen';
import FormularioRecuperarSenha from '../screens/FormularioRecuperarSenha';
import { api, lerEmpresa, salvarEmpresa, salvarSessao } from '../api';
import { temaClaro, temaEscuro } from '../estilos';
import type { Sessao } from '../types';

jest.mock('../api', () => ({
    api: {
        login: jest.fn(),
        registrar: jest.fn(),
        loginGoogle: jest.fn(),
        esqueciSenha: jest.fn(),
        redefinirSenha: jest.fn(),
    },
    lerEmpresa: jest.fn(),
    salvarEmpresa: jest.fn(),
    salvarSessao: jest.fn(),
    mensagemDeErro: (erro: unknown) => (erro instanceof Error ? erro.message : String(erro)),
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
    GoogleSignin: {
        configure: jest.fn(),
        hasPlayServices: jest.fn(),
        signIn: jest.fn(),
    },
    statusCodes: {
        SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
        PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
    },
    isErrorWithCode: jest.fn(() => false),
}));

const apiMock = jest.mocked(api);
const lerEmpresaMock = jest.mocked(lerEmpresa);
const salvarEmpresaMock = jest.mocked(salvarEmpresa);
const salvarSessaoMock = jest.mocked(salvarSessao);

const SESSAO: Sessao = {
    token: 'tok',
    tipo: 'coordenador',
    nome: 'Ana',
    id: 1,
    empresa: 'ACME',
};

let alerta: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    lerEmpresaMock.mockResolvedValue('acme');
    salvarEmpresaMock.mockResolvedValue(undefined);
    salvarSessaoMock.mockResolvedValue(undefined);
    apiMock.login.mockResolvedValue(SESSAO);
    apiMock.esqueciSenha.mockResolvedValue({ sucesso: true, mensagem: 'ok' });
    apiMock.redefinirSenha.mockResolvedValue({ sucesso: true, mensagem: 'ok' });
    alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
});

/** Procurar a primeira cor de fundo definida na linhagem do nó do texto. */
function fundoDoTexto(texto: string): string | undefined {
    let no: any = screen.getByText(texto);
    while (no) {
        const estilo = StyleSheet.flatten(no.props?.style ?? {});
        if (estilo && estilo.backgroundColor) return estilo.backgroundColor;
        no = no.parent;
    }
    return undefined;
}

/** Renderizar a HomeScreen dentro do ThemeProvider informado. */
async function abrirHome(tema = temaClaro) {
    const usuario = userEvent.setup();
    const aoEntrar = jest.fn();
    await render(
        <ThemeProvider theme={tema}>
            <HomeScreen aoEntrar={aoEntrar} />
        </ThemeProvider>
    );
    await screen.findByDisplayValue('acme');
    return { usuario, aoEntrar };
}

test('a HomeScreen preserva os textos de login e usa os tokens do tema claro', async () => {
    await abrirHome();

    expect(screen.getByText('Klok')).toBeTruthy();
    expect(screen.getByText('Faça login para continuar')).toBeTruthy();
    expect(screen.getByPlaceholderText('Empresa')).toBeTruthy();
    expect(screen.getByPlaceholderText('Usuário')).toBeTruthy();
    expect(screen.getByPlaceholderText('Senha')).toBeTruthy();

    const empresa = screen.getByPlaceholderText('Empresa');
    expect(empresa.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
    expect(StyleSheet.flatten(empresa.props.style).borderColor).toBe(temaClaro.colors.borda);

    expect(fundoDoTexto('Entrar')).toBe(temaClaro.colors.primaria);
    expect(fundoDoTexto('Entrar com Google')).toBe(temaClaro.colors.google);
    expect(StyleSheet.flatten(screen.getByText('Entrar com Google').props.style).color).toBe(
        temaClaro.colors.googleTexto
    );
    expect(StyleSheet.flatten(screen.getByText('Esqueci minha senha?').props.style).color).toBe(
        temaClaro.colors.primaria
    );
    expect(StyleSheet.flatten(screen.getByText('Não tem conta? Cadastre-se').props.style).color).toBe(
        temaClaro.colors.primaria
    );
});

test('a HomeScreen usa os tokens do tema escuro', async () => {
    await abrirHome(temaEscuro);

    const empresa = screen.getByPlaceholderText('Empresa');
    expect(empresa.props.placeholderTextColor).toBe(temaEscuro.colors.placeholder);
    expect(StyleSheet.flatten(empresa.props.style).borderColor).toBe(temaEscuro.colors.borda);
    expect(fundoDoTexto('Entrar')).toBe(temaEscuro.colors.primaria);
    expect(StyleSheet.flatten(screen.getByText('Esqueci minha senha?').props.style).color).toBe(
        temaEscuro.colors.primaria
    );
});

test('a HomeScreen alterna para o cadastro e preserva os textos', async () => {
    const { usuario } = await abrirHome();

    await usuario.press(screen.getByText('Não tem conta? Cadastre-se'));

    expect(await screen.findByText('Crie sua conta')).toBeTruthy();
    expect(screen.getByPlaceholderText('Nome')).toBeTruthy();
    expect(screen.getByPlaceholderText('Email')).toBeTruthy();
    expect(screen.getByText('Cadastrar')).toBeTruthy();
    expect(screen.getByText('Já tem conta? Fazer login')).toBeTruthy();
});

test('a HomeScreen envia o login com o código da empresa normalizado', async () => {
    const { usuario, aoEntrar } = await abrirHome();

    await usuario.type(screen.getByPlaceholderText('Usuário'), 'ana');
    await usuario.type(screen.getByPlaceholderText('Senha'), 'senha123');

    await usuario.press(screen.getByText('Entrar'));

    expect(apiMock.login).toHaveBeenCalledWith('ACME', 'ana', 'senha123');
    expect(salvarSessaoMock).toHaveBeenCalledWith(SESSAO);
    expect(aoEntrar).toHaveBeenCalledWith(SESSAO);
});

test('a HomeScreen abre a recuperação de senha e volta ao login', async () => {
    const { usuario } = await abrirHome();

    await usuario.press(screen.getByText('Esqueci minha senha?'));

    expect(await screen.findByText('Recuperar senha')).toBeTruthy();
    expect(screen.getByPlaceholderText('Email cadastrado')).toBeTruthy();
    expect(screen.getByText('Enviar link de recuperação')).toBeTruthy();

    await usuario.press(screen.getByText('Voltar'));

    expect(await screen.findByText('Faça login para continuar')).toBeTruthy();
});

test('o FormularioRecuperarSenha usa o tema e envia o email informado', async () => {
    const usuario = userEvent.setup();
    const onVoltar = jest.fn();
    await render(
        <ThemeProvider theme={temaClaro}>
            <FormularioRecuperarSenha empresa="ACME" onVoltar={onVoltar} />
        </ThemeProvider>
    );

    const email = screen.getByPlaceholderText('Email cadastrado');
    expect(email.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
    expect(StyleSheet.flatten(email.props.style).borderColor).toBe(temaClaro.colors.borda);
    expect(fundoDoTexto('Enviar link de recuperação')).toBe(temaClaro.colors.primaria);
    expect(StyleSheet.flatten(screen.getByText('Voltar').props.style).color).toBe(
        temaClaro.colors.primaria
    );

    await usuario.type(email, ' ana@acme.com ');
    await usuario.press(screen.getByText('Enviar link de recuperação'));

    expect(apiMock.esqueciSenha).toHaveBeenCalledWith('ACME', 'ana@acme.com');
    expect(onVoltar).toHaveBeenCalled();
});

test('o FormularioRecuperarSenha avisa quando o email está vazio', async () => {
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={temaClaro}>
            <FormularioRecuperarSenha empresa="ACME" onVoltar={jest.fn()} />
        </ThemeProvider>
    );

    await usuario.press(screen.getByText('Enviar link de recuperação'));

    expect(alerta).toHaveBeenCalledWith('Atenção', 'Informe seu email.');
    expect(apiMock.esqueciSenha).not.toHaveBeenCalled();
});

test('a RedefinirSenhaScreen preserva os textos e usa os tokens do tema', async () => {
    await render(
        <ThemeProvider theme={temaClaro}>
            <RedefinirSenhaScreen empresa="ACME" token="tok" aoConcluir={jest.fn()} />
        </ThemeProvider>
    );

    expect(screen.getByText('Redefinir senha')).toBeTruthy();
    expect(screen.getByText('Confirme que é você e defina uma nova senha.')).toBeTruthy();
    expect(screen.getByPlaceholderText('Nova senha')).toBeTruthy();
    expect(screen.getByPlaceholderText('Confirmar nova senha')).toBeTruthy();
    expect(fundoDoTexto('Salvar nova senha')).toBe(temaClaro.colors.primaria);

    const novaSenha = screen.getByPlaceholderText('Nova senha');
    expect(novaSenha.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
    expect(StyleSheet.flatten(novaSenha.props.style).borderColor).toBe(temaClaro.colors.borda);
});

test('a RedefinirSenhaScreen envia a nova senha e conclui', async () => {
    const usuario = userEvent.setup();
    const aoConcluir = jest.fn();
    await render(
        <ThemeProvider theme={temaClaro}>
            <RedefinirSenhaScreen empresa="ACME" token="tok" aoConcluir={aoConcluir} />
        </ThemeProvider>
    );

    await usuario.type(screen.getByPlaceholderText('Nova senha'), 'novaSenha1');
    await usuario.type(screen.getByPlaceholderText('Confirmar nova senha'), 'novaSenha1');
    await usuario.press(screen.getByText('Salvar nova senha'));

    expect(apiMock.redefinirSenha).toHaveBeenCalledWith('ACME', 'tok', 'novaSenha1');
    expect(aoConcluir).toHaveBeenCalled();
});

test('a RedefinirSenhaScreen bloqueia senhas diferentes', async () => {
    const usuario = userEvent.setup();
    const aoConcluir = jest.fn();
    await render(
        <ThemeProvider theme={temaClaro}>
            <RedefinirSenhaScreen empresa="ACME" token="tok" aoConcluir={aoConcluir} />
        </ThemeProvider>
    );

    await usuario.type(screen.getByPlaceholderText('Nova senha'), 'novaSenha1');
    await usuario.type(screen.getByPlaceholderText('Confirmar nova senha'), 'outraSenha2');
    await usuario.press(screen.getByText('Salvar nova senha'));

    expect(alerta).toHaveBeenCalledWith('Erro', 'As senhas não coincidem.');
    expect(apiMock.redefinirSenha).not.toHaveBeenCalled();
    expect(aoConcluir).not.toHaveBeenCalled();
});
