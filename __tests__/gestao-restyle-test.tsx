import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { ThemeProvider } from '@shopify/restyle';
import { act, cleanup, render, screen, userEvent } from '@testing-library/react-native';

import FuncionariosScreen from '../screens/FuncionariosScreen';
import CoordenadoresScreen from '../screens/CoordenadoresScreen';
import SolicitacoesScreen from '../screens/SolicitacoesScreen';
import { api } from '../api';
import { temaClaro, temaEscuro } from '../estilos';
import type { Coordenador, Funcionario, Solicitacao } from '../types';

jest.mock('../api', () => ({
    api: {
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
    mensagemDeErro: (erro: unknown) => (erro instanceof Error ? erro.message : String(erro)),
}));

const apiMock = jest.mocked(api);

const FUNCIONARIO: Funcionario = {
    id: 1,
    nome: 'Ana Silva',
    numero: '11999990000',
    email: 'ana@acme.com',
};

const COORDENADOR: Coordenador = {
    id: 2,
    usuario: 'joao',
    nome: 'Joao Souza',
    numero: '11888887777',
    email: 'joao@acme.com',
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

let alerta: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    apiMock.listarFuncionarios.mockResolvedValue([FUNCIONARIO]);
    apiMock.criarFuncionario.mockResolvedValue(FUNCIONARIO);
    apiMock.atualizarFuncionario.mockResolvedValue(FUNCIONARIO);
    apiMock.deletarFuncionario.mockResolvedValue(null);
    apiMock.listarCoordenadores.mockResolvedValue([COORDENADOR]);
    apiMock.criarCoordenador.mockResolvedValue(COORDENADOR);
    apiMock.listarSolicitacoes.mockResolvedValue([SOLICITACAO]);
    apiMock.aprovarSolicitacao.mockResolvedValue(FUNCIONARIO);
    apiMock.recusarSolicitacao.mockResolvedValue({ sucesso: true });
});

afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
});

/** Procurar o primeiro estilo com cor de fundo na linhagem do nó do texto. */
function estiloComFundo(texto: string): Record<string, any> {
    let no: any = screen.getAllByText(texto)[0];
    while (no) {
        const estilo = StyleSheet.flatten(no.props?.style ?? {});
        if (estilo && estilo.backgroundColor) return estilo;
        no = no.parent;
    }
    return {};
}

/** Localizar o botão escolhido no último alerta exibido. */
function obterBotaoDoAlerta(texto: string) {
    const chamada = alerta.mock.calls.at(-1);
    const botoes = (chamada?.[2] ?? []) as { text: string; onPress?: () => unknown }[];
    return botoes.find((item) => item.text === texto);
}

/** Acionar o botão escolhido no último alerta exibido. */
async function acionarBotaoDoAlerta(texto: string) {
    const botao = obterBotaoDoAlerta(texto);
    await act(async () => {
        await botao?.onPress?.();
    });
}

/** Subir na árvore até achar o nó que informa o estado desabilitado. */
function estaDesabilitado(texto: string): boolean {
    let no: any = screen.getAllByText(texto)[0];
    while (no) {
        if (typeof no.props?.disabled === 'boolean') return no.props.disabled;
        if (typeof no.props?.accessibilityState?.disabled === 'boolean') {
            return no.props.accessibilityState.disabled;
        }
        no = no.parent;
    }
    return false;
}

/** Renderizar a tela de funcionários no tema informado. */
async function abrirFuncionarios(tema = temaClaro) {
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={tema}>
            <FuncionariosScreen token="tok" />
        </ThemeProvider>
    );
    await screen.findByText('Ana Silva');
    return usuario;
}

/** Renderizar a tela de coordenadores no tema informado. */
async function abrirCoordenadores(tema = temaClaro) {
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={tema}>
            <CoordenadoresScreen token="tok" />
        </ThemeProvider>
    );
    await screen.findByText('Joao Souza');
    return usuario;
}

/** Renderizar a tela de solicitações no tema informado. */
async function abrirSolicitacoes(tema = temaClaro) {
    const usuario = userEvent.setup();
    const aoAtualizarContagem = jest.fn().mockResolvedValue(undefined);
    await render(
        <ThemeProvider theme={tema}>
            <SolicitacoesScreen token="tok" aoAtualizarContagem={aoAtualizarContagem} />
        </ThemeProvider>
    );
    await screen.findByText('Maria Lima');
    return { usuario, aoAtualizarContagem };
}

test('a FuncionariosScreen preserva os textos e usa os tokens do tema claro', async () => {
    const usuario = await abrirFuncionarios();

    expect(screen.getByText('Criar Novo Funcionario')).toBeTruthy();
    expect(screen.getByText('Ana Silva')).toBeTruthy();
    expect(estiloComFundo('Criar Novo Funcionario').backgroundColor).toBe(temaClaro.colors.primaria);

    const busca = screen.getByPlaceholderText('Buscar funcionário...');
    expect(busca.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
    expect(StyleSheet.flatten(busca.props.style).borderColor).toBe(temaClaro.colors.borda);

    await usuario.press(screen.getByText('Criar Novo Funcionario'));

    expect(await screen.findByText('Novo Funcionário')).toBeTruthy();
    for (const placeholder of ['Nome', 'Número', 'Email']) {
        const campo = screen.getByPlaceholderText(placeholder);
        expect(campo.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
        expect(StyleSheet.flatten(campo.props.style).borderColor).toBe(temaClaro.colors.borda);
    }
    expect(estiloComFundo('Salvar').backgroundColor).toBe(temaClaro.colors.primaria);
    expect(estiloComFundo('Cancelar').backgroundColor).toBe(temaClaro.colors.superficie);
    expect(StyleSheet.flatten(screen.getByText('Cancelar').props.style).color).toBe(
        temaClaro.colors.texto
    );
});

test('a FuncionariosScreen usa o tema escuro e cria o funcionário', async () => {
    const usuario = await abrirFuncionarios(temaEscuro);

    expect(estiloComFundo('Criar Novo Funcionario').backgroundColor).toBe(temaEscuro.colors.primaria);
    const busca = screen.getByPlaceholderText('Buscar funcionário...');
    expect(busca.props.placeholderTextColor).toBe(temaEscuro.colors.placeholder);

    await usuario.press(screen.getByText('Criar Novo Funcionario'));
    await screen.findByText('Novo Funcionário');
    expect(screen.getByPlaceholderText('Nome').props.placeholderTextColor).toBe(
        temaEscuro.colors.placeholder
    );

    await usuario.type(screen.getByPlaceholderText('Nome'), 'Bruno');
    await usuario.type(screen.getByPlaceholderText('Número'), '11912345678');
    await usuario.type(screen.getByPlaceholderText('Email'), 'bruno@acme.com');
    await usuario.press(screen.getByText('Salvar'));

    expect(apiMock.criarFuncionario).toHaveBeenCalledWith(
        { nome: 'Bruno', numero: '11912345678', email: 'bruno@acme.com' },
        'tok'
    );
});

test('a CoordenadoresScreen preserva os textos e usa os tokens do tema claro', async () => {
    const usuario = await abrirCoordenadores();

    expect(screen.getByText('Criar Novo Coordenador')).toBeTruthy();
    expect(screen.getByText('Joao Souza')).toBeTruthy();
    expect(screen.getByText('@joao')).toBeTruthy();
    expect(screen.getByText('joao@acme.com')).toBeTruthy();
    expect(screen.getByText('11888887777')).toBeTruthy();

    const cartao = estiloComFundo('Joao Souza');
    expect(cartao.backgroundColor).toBe(temaClaro.colors.superficie);
    expect(cartao.borderRadius).toBe(temaClaro.borderRadii.l);
    expect(estiloComFundo('Criar Novo Coordenador').backgroundColor).toBe(
        temaClaro.colors.primaria
    );

    await usuario.press(screen.getByText('Criar Novo Coordenador'));

    expect(await screen.findByText('Novo Coordenador')).toBeTruthy();
    for (const placeholder of ['Usuário', 'Senha', 'Nome', 'Email', 'Número']) {
        const campo = screen.getByPlaceholderText(placeholder);
        expect(campo.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
        expect(StyleSheet.flatten(campo.props.style).borderColor).toBe(temaClaro.colors.borda);
    }
    expect(estiloComFundo('Salvar').backgroundColor).toBe(temaClaro.colors.primaria);
    expect(estiloComFundo('Cancelar').backgroundColor).toBe(temaClaro.colors.superficie);
});

test('a CoordenadoresScreen usa o tema escuro e cria o coordenador', async () => {
    const usuario = await abrirCoordenadores(temaEscuro);

    expect(estiloComFundo('Joao Souza').backgroundColor).toBe(temaEscuro.colors.superficie);
    expect(estiloComFundo('Criar Novo Coordenador').backgroundColor).toBe(
        temaEscuro.colors.primaria
    );

    await usuario.press(screen.getByText('Criar Novo Coordenador'));
    await screen.findByText('Novo Coordenador');

    await usuario.type(screen.getByPlaceholderText('Usuário'), 'carla');
    await usuario.type(screen.getByPlaceholderText('Senha'), 'senha123');
    await usuario.type(screen.getByPlaceholderText('Nome'), 'Carla');
    await usuario.type(screen.getByPlaceholderText('Email'), 'carla@acme.com');
    await usuario.type(screen.getByPlaceholderText('Número'), '11955554444');
    await usuario.press(screen.getByText('Salvar'));

    expect(apiMock.criarCoordenador).toHaveBeenCalledWith(
        {
            usuario: 'carla',
            senha: 'senha123',
            nome: 'Carla',
            email: 'carla@acme.com',
            numero: '11955554444',
        },
        'tok'
    );
});

test('a SolicitacoesScreen preserva os textos e usa os tokens do tema claro', async () => {
    await abrirSolicitacoes();

    expect(screen.getByText('Atualizar pedidos')).toBeTruthy();
    expect(screen.getByText('Maria Lima')).toBeTruthy();
    expect(screen.getByText('@maria')).toBeTruthy();
    expect(screen.getByText('maria@acme.com')).toBeTruthy();
    expect(screen.getByText('11777776666')).toBeTruthy();
    expect(screen.getByText('Aprovar')).toBeTruthy();
    expect(screen.getByText('Recusar')).toBeTruthy();

    const atualizar = estiloComFundo('Atualizar pedidos');
    expect(atualizar.backgroundColor).toBe(temaClaro.colors.superficie);
    expect(atualizar.borderColor).toBe(temaClaro.colors.borda);
    expect(StyleSheet.flatten(screen.getByText('Atualizar pedidos').props.style).color).toBe(
        temaClaro.colors.texto
    );

    const cartao = estiloComFundo('Maria Lima');
    expect(cartao.backgroundColor).toBe(temaClaro.colors.superficie);
    expect(cartao.borderRadius).toBe(temaClaro.borderRadii.l);

    expect(estiloComFundo('Aprovar').backgroundColor).toBe(temaClaro.colors.primaria);
    expect(estiloComFundo('Recusar').backgroundColor).toBe(temaClaro.colors.erro);
});

test('a SolicitacoesScreen usa o tema escuro', async () => {
    await abrirSolicitacoes(temaEscuro);

    expect(estiloComFundo('Maria Lima').backgroundColor).toBe(temaEscuro.colors.superficie);
    expect(estiloComFundo('Atualizar pedidos').backgroundColor).toBe(temaEscuro.colors.superficie);
    expect(estiloComFundo('Aprovar').backgroundColor).toBe(temaEscuro.colors.primaria);
    expect(estiloComFundo('Recusar').backgroundColor).toBe(temaEscuro.colors.erro);
});

test('a SolicitacoesScreen mostra o estado vazio com a cor do tema', async () => {
    apiMock.listarSolicitacoes.mockResolvedValue([]);
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={temaClaro}>
            <SolicitacoesScreen token="tok" aoAtualizarContagem={jest.fn()} />
        </ThemeProvider>
    );

    const vazio = await screen.findByText('Nenhum pedido pendente.');
    expect(StyleSheet.flatten(vazio.props.style).color).toBe(temaClaro.colors.textoFraco);
    expect(usuario).toBeTruthy();
});

test('a SolicitacoesScreen desabilita os botões durante a decisão e recarrega a lista', async () => {
    let resolver: (valor: Funcionario) => void = () => {};
    apiMock.aprovarSolicitacao.mockImplementation(
        () =>
            new Promise<Funcionario>((resolve) => {
                resolver = resolve;
            })
    );
    const { usuario, aoAtualizarContagem } = await abrirSolicitacoes();

    await usuario.press(screen.getByText('Aprovar'));
    expect(alerta).toHaveBeenCalledWith(
        'Aprovar pedido',
        'Liberar o acesso de Maria Lima?',
        expect.any(Array)
    );
    const botaoConfirmar = obterBotaoDoAlerta('Aprovar');
    let promessa: unknown;
    await act(async () => {
        promessa = botaoConfirmar?.onPress?.();
    });

    const aguardes = await screen.findAllByText('Aguarde...');
    expect(aguardes).toHaveLength(2);
    expect(estaDesabilitado('Aguarde...')).toBe(true);

    resolver(FUNCIONARIO);
    await act(async () => {
        await promessa;
    });
    expect(await screen.findByText('Aprovar')).toBeTruthy();
    expect(apiMock.aprovarSolicitacao).toHaveBeenCalledWith(3, 'tok');
    expect(apiMock.listarSolicitacoes).toHaveBeenCalledTimes(2);
    expect(aoAtualizarContagem).toHaveBeenCalled();
    expect(estaDesabilitado('Aprovar')).toBe(false);
});

test('a SolicitacoesScreen confirma e recusa o pedido', async () => {
    const { usuario, aoAtualizarContagem } = await abrirSolicitacoes();

    await usuario.press(screen.getByText('Recusar'));
    expect(alerta).toHaveBeenCalledWith(
        'Recusar pedido',
        'Recusar o pedido de Maria Lima? Ele não vai conseguir entrar.',
        expect.any(Array)
    );
    await acionarBotaoDoAlerta('Recusar');

    expect(apiMock.recusarSolicitacao).toHaveBeenCalledWith(3, 'tok');
    expect(aoAtualizarContagem).toHaveBeenCalled();
});
