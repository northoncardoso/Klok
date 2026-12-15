import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { ThemeProvider } from '@shopify/restyle';
import { act, cleanup, render, screen, userEvent, waitFor } from '@testing-library/react-native';

import CoordenadasScreen from '../screens/CoordenadasScreen';
import { api } from '../api';
import { temaClaro, temaEscuro } from '../estilos';
import { obterCoordenada } from '../localizacao';

jest.mock('../api', () => ({
    api: {
        listarLocais: jest.fn(),
        pedirLocal: jest.fn(),
    },
    mensagemDeErro: (erro: unknown) => (erro instanceof Error ? erro.message : String(erro)),
}));

jest.mock('../localizacao', () => ({
    obterCoordenada: jest.fn(),
}));

const apiMock = jest.mocked(api);
const obterCoordenadaMock = jest.mocked(obterCoordenada);

const LOCAL = { id: 1, nome: 'Sede', latitude: -23.5505, longitude: -46.6333, raioMetros: 150 };

let alerta: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    apiMock.listarLocais.mockResolvedValue({ locais: [LOCAL], pendentes: [] });
    apiMock.pedirLocal.mockResolvedValue({ id: 9, status: 'pendente' } as never);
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

/** Renderizar a tela de coordenadas no tema informado. */
async function abrirCoordenadas(tema = temaClaro) {
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={tema}>
            <CoordenadasScreen token="tok" />
        </ThemeProvider>
    );
    await screen.findByText('Novo perímetro');
    return usuario;
}

test('a CoordenadasScreen preserva os textos e usa os tokens do tema claro', async () => {
    const usuario = await abrirCoordenadas();

    expect(
        screen.getByText(/Os perímetros definem onde a batida de ponto é considerada dentro da empresa/)
    ).toBeTruthy();
    expect(screen.getByText('Novo perímetro')).toBeTruthy();
    expect(await screen.findByText('Sede')).toBeTruthy();
    expect(screen.getByText('-23.55050, -46.63330')).toBeTruthy();
    expect(screen.getByText('Raio de 150 metros')).toBeTruthy();

    expect(estiloComFundo('Novo perímetro').backgroundColor).toBe(temaClaro.colors.primaria);
    const cartao = estiloComFundo('Sede');
    expect(cartao.backgroundColor).toBe(temaClaro.colors.superficie);
    expect(cartao.borderRadius).toBe(temaClaro.borderRadii.l);

    await usuario.press(screen.getByText('Novo perímetro'));
    expect(await screen.findByText('Novo Perímetro')).toBeTruthy();

    for (const placeholder of [
        'Nome do perímetro',
        'Raio em metros (100 a 150)',
        'Latitude',
        'Longitude',
    ]) {
        const campo = screen.getByPlaceholderText(placeholder);
        expect(campo.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
        expect(StyleSheet.flatten(campo.props.style).borderColor).toBe(temaClaro.colors.borda);
    }
    expect(estiloComFundo('Enviar pedido').backgroundColor).toBe(temaClaro.colors.primaria);
    expect(estiloComFundo('Cancelar').backgroundColor).toBe(temaClaro.colors.superficie);
    expect(StyleSheet.flatten(screen.getByText('Cancelar').props.style).color).toBe(
        temaClaro.colors.texto
    );
});

test('a CoordenadasScreen usa os tokens do tema escuro', async () => {
    const usuario = await abrirCoordenadas(temaEscuro);

    expect(estiloComFundo('Novo perímetro').backgroundColor).toBe(temaEscuro.colors.primaria);
    expect(estiloComFundo('Sede').backgroundColor).toBe(temaEscuro.colors.superficie);

    await usuario.press(screen.getByText('Novo perímetro'));
    await screen.findByText('Novo Perímetro');
    const nome = screen.getByPlaceholderText('Nome do perímetro');
    expect(nome.props.placeholderTextColor).toBe(temaEscuro.colors.placeholder);
    expect(StyleSheet.flatten(nome.props.style).borderColor).toBe(temaEscuro.colors.borda);
    expect(estiloComFundo('Enviar pedido').backgroundColor).toBe(temaEscuro.colors.primaria);
});

test('o pedido de criação pendente usa o aviso do tema', async () => {
    apiMock.listarLocais.mockResolvedValue({
        locais: [],
        pendentes: [
            {
                ...LOCAL,
                id: 2,
                tipo: 'criar',
                status: 'pendente',
                localId: null,
                solicitadoEm: '2026-12-15T00:00:00.000Z',
            },
        ],
    });
    await abrirCoordenadas();

    expect(await screen.findByText('Pedido de criação pendente')).toBeTruthy();
    expect(estiloComFundo('Pedido de criação pendente').backgroundColor).toBe(
        temaClaro.colors.avisoFundo
    );
    expect(screen.getByText('Nenhum perímetro cadastrado.')).toBeTruthy();
});

test('os ícones de editar e excluir continuam acionando as ações', async () => {
    obterCoordenadaMock.mockResolvedValue({ latitude: -23.55, longitude: -46.63, precisaoMetros: 4 });
    const usuario = await abrirCoordenadas();

    await usuario.press(screen.getByLabelText('Editar Sede'));
    expect(await screen.findByText('Editar Perímetro')).toBeTruthy();
    await usuario.press(screen.getByText('Cancelar'));

    await usuario.press(screen.getByLabelText('Excluir Sede'));
    expect(alerta).toHaveBeenCalledWith(
        'Excluir perímetro',
        expect.stringContaining('Sede'),
        expect.any(Array)
    );

    await act(async () => {
        const botoes = (alerta.mock.calls.at(-1)?.[2] ?? []) as { text: string; onPress?: () => unknown }[];
        await botoes.find((item) => item.text === 'Enviar pedido')?.onPress?.();
    });

    await waitFor(() =>
        expect(apiMock.pedirLocal).toHaveBeenCalledWith(
            expect.objectContaining({ tipo: 'excluir', localId: LOCAL.id }),
            'tok'
        )
    );
});
