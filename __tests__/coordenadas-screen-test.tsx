import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { ThemeProvider } from '@shopify/restyle';

import CoordenadasScreen from '../screens/CoordenadasScreen';
import { api } from '../api';
import { temaClaro } from '../estilos';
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
    jest.useRealTimers();
    jest.restoreAllMocks();
});

/** Acionar o botão escolhido no último alerta exibido. */
async function acionarBotaoDoAlerta(texto: string) {
    const chamada = alerta.mock.calls.at(-1);
    const botoes = (chamada?.[2] ?? []) as { text: string; onPress?: () => unknown }[];
    const botao = botoes.find((item) => item.text === texto);
    await act(async () => {
        await botao?.onPress?.();
    });
}

/** Renderizar a tela e esperar a carga inicial da lista de perímetros. */
async function abrirTela() {
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={temaClaro}>
            <CoordenadasScreen token="tok" />
        </ThemeProvider>
    );
    await screen.findByText('Novo perímetro');
    return usuario;
}

test('mostra o perímetro ativo e a situação do pedido pendente', async () => {
    apiMock.listarLocais.mockResolvedValue({
        locais: [LOCAL],
        pendentes: [
            {
                ...LOCAL,
                id: 2,
                tipo: 'editar',
                status: 'pendente',
                localId: LOCAL.id,
                solicitadoEm: '2026-12-08T00:00:00.000Z',
            },
        ],
    });
    await render(
        <ThemeProvider theme={temaClaro}>
            <CoordenadasScreen token="tok" />
        </ThemeProvider>
    );

    expect(await screen.findByText('Sede')).toBeTruthy();
    expect(screen.getByText('Pedido de edição pendente de aprovação.')).toBeTruthy();
});

test('os campos do modal usam o placeholder do tema claro', async () => {
    const usuario = await abrirTela();
    await usuario.press(screen.getByText('Novo perímetro'));

    expect(screen.getByPlaceholderText('Nome do perímetro').props.placeholderTextColor).toBe(
        temaClaro.colors.placeholder
    );
});

test('nome vazio não envia pedido', async () => {
    const usuario = await abrirTela();
    await usuario.press(screen.getByText('Novo perímetro'));
    await usuario.press(screen.getByText('Enviar pedido'));

    expect(alerta).toHaveBeenCalledWith('Atenção', 'Informe o nome do perímetro.');
    expect(apiMock.pedirLocal).not.toHaveBeenCalled();
});

test('raio fora de 100 a 150 não envia pedido', async () => {
    const usuario = await abrirTela();
    await usuario.press(screen.getByText('Novo perímetro'));
    await usuario.type(screen.getByPlaceholderText('Nome do perímetro'), 'Filial');
    await usuario.clear(screen.getByPlaceholderText('Raio em metros (100 a 150)'));
    await usuario.type(screen.getByPlaceholderText('Raio em metros (100 a 150)'), '99');
    await usuario.type(screen.getByPlaceholderText('Latitude'), '-23.5');
    await usuario.type(screen.getByPlaceholderText('Longitude'), '-46.6');
    await usuario.press(screen.getByText('Enviar pedido'));

    expect(alerta).toHaveBeenCalledWith('Atenção', 'O raio precisa ficar entre 100 e 150 metros.');
    expect(apiMock.pedirLocal).not.toHaveBeenCalled();
});

test('coordenada fora da faixa não envia pedido', async () => {
    const usuario = await abrirTela();
    await usuario.press(screen.getByText('Novo perímetro'));
    await usuario.type(screen.getByPlaceholderText('Nome do perímetro'), 'Filial');
    await usuario.type(screen.getByPlaceholderText('Latitude'), '91');
    await usuario.type(screen.getByPlaceholderText('Longitude'), '-46.6');
    await usuario.press(screen.getByText('Enviar pedido'));

    expect(alerta).toHaveBeenCalledWith('Atenção', 'Informe latitude e longitude válidas.');
    expect(apiMock.pedirLocal).not.toHaveBeenCalled();
});

test('vírgula decimal é aceita e o pedido de criação é enviado', async () => {
    const usuario = await abrirTela();
    await usuario.press(screen.getByText('Novo perímetro'));
    await usuario.type(screen.getByPlaceholderText('Nome do perímetro'), 'Filial');
    await usuario.clear(screen.getByPlaceholderText('Raio em metros (100 a 150)'));
    await usuario.type(screen.getByPlaceholderText('Raio em metros (100 a 150)'), '120');
    await usuario.type(screen.getByPlaceholderText('Latitude'), '-23,5489');
    await usuario.type(screen.getByPlaceholderText('Longitude'), '-46,6388');
    await usuario.press(screen.getByText('Enviar pedido'));

    await acionarBotaoDoAlerta('Enviar');

    await waitFor(() =>
        expect(apiMock.pedirLocal).toHaveBeenCalledWith(
            {
                tipo: 'criar',
                nome: 'Filial',
                latitude: -23.5489,
                longitude: -46.6388,
                raioMetros: 120,
            },
            'tok'
        )
    );
});

test('edição envia o localId', async () => {
    const usuario = await abrirTela();
    await usuario.press(screen.getByLabelText('Editar Sede'));
    await usuario.press(screen.getByText('Enviar pedido'));

    await acionarBotaoDoAlerta('Enviar');

    await waitFor(() =>
        expect(apiMock.pedirLocal).toHaveBeenCalledWith(
            expect.objectContaining({ tipo: 'editar', localId: LOCAL.id }),
            'tok'
        )
    );
});

test('exclusão envia o pedido do local escolhido', async () => {
    const usuario = await abrirTela();
    await usuario.press(screen.getByLabelText('Excluir Sede'));

    await acionarBotaoDoAlerta('Enviar pedido');

    await waitFor(() =>
        expect(apiMock.pedirLocal).toHaveBeenCalledWith(
            expect.objectContaining({ tipo: 'excluir', localId: LOCAL.id }),
            'tok'
        )
    );
});

test('usar a localização atual preenche latitude e longitude', async () => {
    obterCoordenadaMock.mockResolvedValue({ latitude: -23.55, longitude: -46.63, precisaoMetros: 4 });
    const usuario = await abrirTela();
    await usuario.press(screen.getByText('Novo perímetro'));
    await usuario.press(screen.getByText('Usar minha localização atual'));

    await waitFor(() => {
        expect(screen.getByDisplayValue('-23.55')).toBeTruthy();
        expect(screen.getByDisplayValue('-46.63')).toBeTruthy();
    });
});
