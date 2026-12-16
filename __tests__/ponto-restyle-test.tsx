import { ThemeProvider } from '@shopify/restyle';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import PontoScreen from '../screens/PontoScreen';
import { api } from '../api';
import { obterCoordenada } from '../localizacao';
import { temaClaro, temaEscuro } from '../estilos';
import type { Ponto } from '../types';

jest.mock('../api', () => ({
    api: {
        baterPonto: jest.fn(),
        meusPontos: jest.fn(),
    },
    mensagemDeErro: (erro: unknown) => String(erro),
}));

jest.mock('../localizacao', () => ({
    obterCoordenada: jest.fn(),
    abrirConfiguracoesDoApp: jest.fn(),
    abrirConfiguracoesDeLocalizacao: jest.fn(),
}));

const apiMock = jest.mocked(api);
const obterCoordenadaMock = jest.mocked(obterCoordenada);

const PONTO: Ponto = {
    id: 7,
    funcionarioId: 1,
    dataHora: '2026-12-15T13:45:10.000Z',
    tipo: 'batida',
};

/** Formatar a data e a hora do ponto no mesmo padrão usado pela tela. */
function formatarDataHora(iso: string): string {
    const data = new Date(iso);
    const dia = String(data.getDate()).padStart(2, '0');
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const hora = String(data.getHours()).padStart(2, '0');
    const minuto = String(data.getMinutes()).padStart(2, '0');
    const segundo = String(data.getSeconds()).padStart(2, '0');
    return `${dia}/${mes}/${data.getFullYear()}  ${hora}:${minuto}:${segundo}`;
}

/** Procurar o primeiro estilo com cor de fundo na linhagem do nó do texto. */
function estiloComFundo(texto: string): Record<string, any> {
    let no: any = screen.getByText(texto);
    while (no) {
        const estilo = StyleSheet.flatten(no.props?.style ?? {});
        if (estilo && estilo.backgroundColor) return estilo;
        no = no.parent;
    }
    return {};
}

/** Renderizar a PontoScreen dentro do ThemeProvider informado. */
async function abrirPonto(tema = temaClaro) {
    await render(
        <ThemeProvider theme={tema}>
            <PontoScreen token="tok" />
        </ThemeProvider>
    );
    await screen.findByText('Histórico de pontos');
}

beforeEach(() => {
    jest.clearAllMocks();
    apiMock.meusPontos.mockResolvedValue([PONTO]);
});

test('a PontoScreen preserva os textos e usa os tokens do tema claro', async () => {
    await abrirPonto();

    expect(screen.getByText(/^\d{2}\/\d{2}\/\d{4}$/)).toBeTruthy();
    expect(screen.getByText(/^\d{2}:\d{2}:\d{2}$/)).toBeTruthy();
    expect(screen.getByText('Bata o ponto dentro dos perímetros da sua empresa')).toBeTruthy();
    expect(screen.getByText('Bater o Ponto')).toBeTruthy();
    expect(screen.getByText('Histórico de pontos')).toBeTruthy();
    expect(await screen.findByText(formatarDataHora(PONTO.dataHora))).toBeTruthy();
    expect(screen.getByText('batida')).toBeTruthy();

    const relogio = StyleSheet.flatten(screen.getByText(/^\d{2}:\d{2}:\d{2}$/).props.style);
    expect(relogio.fontSize).toBe(56);
    expect(relogio.fontWeight).toBe('bold');
    expect(relogio.color).toBe(temaClaro.colors.texto);

    const nota = StyleSheet.flatten(
        screen.getByText('Bata o ponto dentro dos perímetros da sua empresa').props.style
    );
    expect(nota.color).toBe(temaClaro.colors.textoFraco);

    expect(estiloComFundo('Bater o Ponto').backgroundColor).toBe(temaClaro.colors.primaria);

    const cartao = estiloComFundo(formatarDataHora(PONTO.dataHora));
    expect(cartao.backgroundColor).toBe(temaClaro.colors.superficie);
    expect(cartao.borderRadius).toBe(temaClaro.borderRadii.l);
});

test('a PontoScreen usa os tokens do tema escuro', async () => {
    await abrirPonto(temaEscuro);
    await screen.findByText(formatarDataHora(PONTO.dataHora));

    const relogio = StyleSheet.flatten(screen.getByText(/^\d{2}:\d{2}:\d{2}$/).props.style);
    expect(relogio.color).toBe(temaEscuro.colors.texto);

    const nota = StyleSheet.flatten(
        screen.getByText('Bata o ponto dentro dos perímetros da sua empresa').props.style
    );
    expect(nota.color).toBe(temaEscuro.colors.textoFraco);

    expect(estiloComFundo('Bater o Ponto').backgroundColor).toBe(temaEscuro.colors.primaria);
    expect(estiloComFundo(formatarDataHora(PONTO.dataHora)).backgroundColor).toBe(
        temaEscuro.colors.superficie
    );
});

test('o aviso de status usa a cor de texto fraco do tema', async () => {
    obterCoordenadaMock.mockResolvedValue({ motivo: 'sinal' });
    await abrirPonto();

    await fireEvent.press(screen.getByText('Bater o Ponto'));

    const status = await screen.findByText(/Sem sinal de GPS/);
    await waitFor(() =>
        expect(StyleSheet.flatten(status.props.style).color).toBe(temaClaro.colors.textoFraco)
    );
});
