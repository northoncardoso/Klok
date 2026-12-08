import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

import {
    abrirConfiguracoesDeLocalizacao,
    abrirConfiguracoesDoApp,
    obterCoordenada,
} from '../localizacao';
import type { ProgressoLocalizacao } from '../localizacao';

jest.mock('expo-location', () => ({
    Accuracy: { High: 4 },
    hasServicesEnabledAsync: jest.fn(),
    requestForegroundPermissionsAsync: jest.fn(),
    getCurrentPositionAsync: jest.fn(),
}));

const localizacao = jest.mocked(Location);

const posicaoValida = {
    coords: { latitude: -23.5, longitude: -46.6, accuracy: 8 },
} as never;

beforeEach(() => {
    jest.clearAllMocks();
    localizacao.hasServicesEnabledAsync.mockResolvedValue(true);
    localizacao.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never);
});

afterEach(() => {
    jest.useRealTimers();
});

test('serviço desligado devolve motivo servico e não pede permissão', async () => {
    localizacao.hasServicesEnabledAsync.mockResolvedValue(false);

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'servico' });
    expect(localizacao.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});

test('permissão negada devolve motivo permissao e não lê o GPS', async () => {
    localizacao.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false } as never);

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'permissao' });
    expect(localizacao.getCurrentPositionAsync).not.toHaveBeenCalled();
});

test('permissão aproximada no iOS devolve motivo precisao', async () => {
    localizacao.requestForegroundPermissionsAsync.mockResolvedValue({
        granted: true,
        ios: { accuracy: 'reduced', scope: 'whenInUse' },
    } as never);

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'precisao' });
    expect(localizacao.getCurrentPositionAsync).not.toHaveBeenCalled();
});

test('permissão aproximada no Android devolve motivo precisao', async () => {
    localizacao.requestForegroundPermissionsAsync.mockResolvedValue({
        granted: true,
        android: { accuracy: 'coarse' },
    } as never);

    await expect(obterCoordenada()).resolves.toEqual({ motivo: 'precisao' });
    expect(localizacao.getCurrentPositionAsync).not.toHaveBeenCalled();
});

test('permissão precisa devolve a coordenada com precisão arredondada', async () => {
    localizacao.requestForegroundPermissionsAsync.mockResolvedValue({
        granted: true,
        ios: { accuracy: 'full', scope: 'whenInUse' },
        android: { accuracy: 'fine' },
    } as never);
    localizacao.getCurrentPositionAsync.mockResolvedValue(posicaoValida);

    await expect(obterCoordenada()).resolves.toEqual({
        latitude: -23.5,
        longitude: -46.6,
        precisaoMetros: 8,
    });
});

test('precisão negativa vira zero', async () => {
    localizacao.getCurrentPositionAsync.mockResolvedValue({
        coords: { latitude: 1, longitude: 2, accuracy: -12 },
    } as never);

    await expect(obterCoordenada()).resolves.toMatchObject({ precisaoMetros: 0 });
});

test('a primeira tentativa emite 10 segundos e a segunda reinicia em 10', async () => {
    jest.useFakeTimers();
    const eventos: ProgressoLocalizacao[] = [];
    localizacao.getCurrentPositionAsync
        .mockImplementationOnce(() => new Promise(() => {}))
        .mockResolvedValue(posicaoValida);

    const promessa = obterCoordenada((evento) => eventos.push(evento));
    await jest.advanceTimersByTimeAsync(10000);
    await expect(promessa).resolves.toMatchObject({ latitude: -23.5 });

    const tentativas = eventos.filter((evento) => evento.tipo === 'tentativa');
    expect(tentativas[0]).toMatchObject({ numero: 1, total: 4, segundosRestantes: 10 });
    expect(tentativas.some((evento) => evento.tipo === 'tentativa' && evento.numero === 2 && evento.segundosRestantes === 10)).toBe(true);
});

test('quatro tentativas sem sinal devolvem motivo sinal e contam até zero', async () => {
    jest.useFakeTimers();
    const eventos: ProgressoLocalizacao[] = [];
    localizacao.getCurrentPositionAsync.mockImplementation(() => new Promise(() => {}));

    const promessa = obterCoordenada((evento) => eventos.push(evento));
    await jest.advanceTimersByTimeAsync(40000);
    await expect(promessa).resolves.toEqual({ motivo: 'sinal' });

    const tentativas = eventos.filter((evento) => evento.tipo === 'tentativa');
    const ultima = tentativas.at(-1);
    expect(ultima).toMatchObject({ numero: 4, total: 4, segundosRestantes: 0 });
    expect(eventos.at(-1)).toEqual({ tipo: 'resultado', motivo: 'sinal' });
});

test('cada tentativa emite a contagem de 10 até 0', async () => {
    jest.useFakeTimers();
    const eventos: ProgressoLocalizacao[] = [];
    localizacao.getCurrentPositionAsync
        .mockImplementationOnce(() => new Promise(() => {}))
        .mockResolvedValue(posicaoValida);

    const promessa = obterCoordenada((evento) => eventos.push(evento));
    await jest.advanceTimersByTimeAsync(10000);
    await promessa;

    const primeira = eventos.filter(
        (evento) => evento.tipo === 'tentativa' && evento.numero === 1
    );
    expect(primeira.map((evento) => evento.tipo === 'tentativa' && evento.segundosRestantes)).toEqual([
        10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0,
    ]);
});

describe('atalhos de configuração', () => {
    const osOriginal = Platform.OS;

    afterEach(() => {
        Object.defineProperty(Platform, 'OS', { value: osOriginal, configurable: true });
        jest.restoreAllMocks();
    });

    test('Android abre a tela de localização do sistema', async () => {
        Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
        const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
        const sendIntent = jest.spyOn(Linking, 'sendIntent').mockResolvedValue(undefined);

        await abrirConfiguracoesDeLocalizacao();

        expect(sendIntent).toHaveBeenCalledWith('android.settings.LOCATION_SOURCE_SETTINGS');
        expect(openSettings).not.toHaveBeenCalled();
    });

    test('Android cai nas configurações do app quando a tela do sistema falha', async () => {
        Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
        const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
        jest.spyOn(Linking, 'sendIntent').mockRejectedValue(new Error('sem tela'));

        await abrirConfiguracoesDeLocalizacao();

        expect(openSettings).toHaveBeenCalled();
    });

    test('iOS abre as configurações do sistema', async () => {
        Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
        const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
        const sendIntent = jest.spyOn(Linking, 'sendIntent').mockResolvedValue(undefined);

        await abrirConfiguracoesDeLocalizacao();

        expect(openSettings).toHaveBeenCalled();
        expect(sendIntent).not.toHaveBeenCalled();
    });

    test('abrirConfiguracoesDoApp usa openSettings nos dois sistemas', async () => {
        const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);

        await abrirConfiguracoesDoApp();

        expect(openSettings).toHaveBeenCalled();
    });
});
