import { api, mensagemDeErro } from '../api';

const fetchMock = jest.fn();

beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock as never;
    fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: 1 }),
    });
});

test('bater ponto com coordenada envia latitude, longitude e precisão', async () => {
    await api.baterPonto('batida', { latitude: -23.5, longitude: -46.6, precisaoMetros: 5 }, 'tok');

    const [url, opcoes] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/pontos');
    expect(opcoes.method).toBe('POST');
    expect(JSON.parse(opcoes.body)).toEqual({
        tipo: 'batida',
        latitude: -23.5,
        longitude: -46.6,
        precisaoMetros: 5,
    });
    expect(opcoes.headers.Authorization).toBe('Bearer tok');
});

test('bater ponto sem coordenada envia apenas o tipo', async () => {
    await api.baterPonto('batida', null, 'tok');

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ tipo: 'batida' });
});

test('listar locais e pedir local usam as rotas de perímetro', async () => {
    await api.listarLocais('tok');
    await api.pedirLocal(
        { tipo: 'criar', nome: 'Sede', latitude: -23.5, longitude: -46.6, raioMetros: 150 },
        'tok'
    );

    expect(fetchMock.mock.calls[0][0]).toContain('/api/locais');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
    expect(fetchMock.mock.calls[1][0]).toContain('/api/locais/pedidos');
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
});

test('erro do backend vira mensagem pronta para a tela', async () => {
    fetchMock.mockResolvedValue({
        ok: false,
        status: 409,
        text: async () => JSON.stringify({ erro: 'Empresa sem perímetro aprovado' }),
    });

    await expect(api.baterPonto('batida', null, 'tok')).rejects.toThrow(
        'Empresa sem perímetro aprovado'
    );
    expect(mensagemDeErro(new Error('Empresa sem perímetro aprovado'))).toBe(
        'Empresa sem perímetro aprovado'
    );
});
