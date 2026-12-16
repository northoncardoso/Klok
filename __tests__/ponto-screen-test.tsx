import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@shopify/restyle';
import { Alert } from 'react-native';

import PontoScreen from '../screens/PontoScreen';
import { api } from '../api';
import { temaClaro } from '../estilos';
import {
    abrirConfiguracoesDeLocalizacao,
    abrirConfiguracoesDoApp,
    obterCoordenada,
} from '../localizacao';
import type { ProgressoLocalizacao } from '../localizacao';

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
const abrirLocalizacaoMock = jest.mocked(abrirConfiguracoesDeLocalizacao);
const abrirAppMock = jest.mocked(abrirConfiguracoesDoApp);

let alerta: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    apiMock.meusPontos.mockResolvedValue([]);
    alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

/** Abrir o alerta registrado e acionar o botão pedido. */
function acionarBotaoDoAlerta(texto: string) {
    const chamada = alerta.mock.calls.at(-1);
    const botoes = (chamada?.[2] ?? []) as { text: string; onPress?: () => unknown }[];
    return botoes.find((botao) => botao.text === texto)?.onPress?.();
}

/** Renderizar a tela de ponto dentro do tema claro. */
function renderizarPonto() {
    return render(
        <ThemeProvider theme={temaClaro}>
            <PontoScreen token="tok" />
        </ThemeProvider>
    );
}

test('serviço desligado bloqueia a batida e oferece a localização do sistema', async () => {
    obterCoordenadaMock.mockResolvedValue({ motivo: 'servico' });
    await renderizarPonto();

    await fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() =>
        expect(alerta).toHaveBeenCalledWith(
            'Localização necessária',
            expect.any(String),
            expect.any(Array)
        )
    );
    expect(apiMock.baterPonto).not.toHaveBeenCalled();
    expect(screen.getByText(/Localização desligada/)).toBeTruthy();

    await act(async () => {
        await acionarBotaoDoAlerta('Abrir configurações');
    });
    expect(abrirLocalizacaoMock).toHaveBeenCalled();
});

test('permissão negada bloqueia a batida e abre as configurações do app', async () => {
    obterCoordenadaMock.mockResolvedValue({ motivo: 'permissao' });
    await renderizarPonto();

    await fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() =>
        expect(alerta).toHaveBeenCalledWith(
            'Localização necessária',
            expect.any(String),
            expect.any(Array)
        )
    );
    expect(apiMock.baterPonto).not.toHaveBeenCalled();

    await act(async () => {
        await acionarBotaoDoAlerta('Abrir configurações');
    });
    expect(abrirAppMock).toHaveBeenCalled();
});

test('permissão aproximada bloqueia a batida e abre as configurações do app', async () => {
    obterCoordenadaMock.mockResolvedValue({ motivo: 'precisao' });
    await renderizarPonto();

    await fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() =>
        expect(alerta).toHaveBeenCalledWith(
            'Localização precisa necessária',
            expect.any(String),
            expect.any(Array)
        )
    );
    expect(apiMock.baterPonto).not.toHaveBeenCalled();
    expect(screen.getByText(/precisa/)).toBeTruthy();

    await act(async () => {
        await acionarBotaoDoAlerta('Abrir configurações');
    });
    expect(abrirAppMock).toHaveBeenCalled();
});

test('quatro tentativas sem sinal não registram ponto e oferecem tentar de novo', async () => {
    obterCoordenadaMock.mockResolvedValue({ motivo: 'sinal' });
    await renderizarPonto();

    await fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() =>
        expect(alerta).toHaveBeenCalledWith(
            'GPS sem sinal',
            expect.stringContaining('Ponto não registrado'),
            expect.any(Array)
        )
    );
    expect(apiMock.baterPonto).not.toHaveBeenCalled();
    expect(screen.getByText(/Sem sinal de GPS/)).toBeTruthy();
});

test('o botão Tentar de novo reinicia a leitura e não registra ponto', async () => {
    obterCoordenadaMock.mockResolvedValue({ motivo: 'sinal' });
    await renderizarPonto();

    await fireEvent.press(screen.getByText('Bater o Ponto'));
    await waitFor(() => expect(alerta).toHaveBeenCalled());

    await act(async () => {
        await acionarBotaoDoAlerta('Tentar de novo');
    });

    expect(obterCoordenadaMock).toHaveBeenCalledTimes(2);
    expect(apiMock.baterPonto).not.toHaveBeenCalled();
});

test('coordenada válida registra o ponto e mostra a hora', async () => {
    obterCoordenadaMock.mockResolvedValue({ latitude: -23.5, longitude: -46.6, precisaoMetros: 5 });
    apiMock.baterPonto.mockResolvedValue({ id: 1 } as never);
    await renderizarPonto();

    await fireEvent.press(screen.getByText('Bater o Ponto'));

    await waitFor(() =>
        expect(apiMock.baterPonto).toHaveBeenCalledWith(
            'batida',
            { latitude: -23.5, longitude: -46.6, precisaoMetros: 5 },
            'tok'
        )
    );
    expect(screen.getByText(/Ponto batido às/)).toBeTruthy();
});

test('o botão mostra o contador e reinicia na segunda tentativa', async () => {
    let progresso: ((evento: ProgressoLocalizacao) => void) | undefined;
    let concluir: (valor: { motivo: 'sinal' }) => void = () => {};
    obterCoordenadaMock.mockImplementation((callback) => {
        progresso = callback;
        return new Promise((resolve) => {
            concluir = resolve;
        });
    });
    await renderizarPonto();

    const pressao = fireEvent.press(screen.getByText('Bater o Ponto'));

    expect(await screen.findByText(/Registrando\.\.\. 10s/)).toBeTruthy();

    await act(async () => {
        progresso?.({ tipo: 'tentativa', numero: 1, total: 4, segundosRestantes: 9 });
    });
    expect(screen.getByText(/Registrando\.\.\. 9s/)).toBeTruthy();

    await act(async () => {
        progresso?.({ tipo: 'tentativa', numero: 2, total: 4, segundosRestantes: 10 });
    });
    expect(screen.getByText(/Tentando de novo \(2 de 4\)\.\.\. 10s/)).toBeTruthy();

    await act(async () => {
        concluir({ motivo: 'sinal' });
    });
    await pressao;
});
