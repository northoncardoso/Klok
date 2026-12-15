import * as SecureStore from 'expo-secure-store';

import {
    lerPreferenciaTema,
    salvarPreferenciaTema,
    resolverTema,
} from '../tema-preferencia';

jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(),
    setItemAsync: jest.fn(),
}));

const getItemAsync = SecureStore.getItemAsync as jest.Mock;
const setItemAsync = SecureStore.setItemAsync as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    getItemAsync.mockResolvedValue(null);
    setItemAsync.mockResolvedValue(undefined);
});

describe('lerPreferenciaTema', () => {
    test('devolve sistema quando nada está gravado', async () => {
        await expect(lerPreferenciaTema()).resolves.toBe('sistema');
        expect(getItemAsync).toHaveBeenCalledWith('klok_tema');
    });

    test('devolve a preferência gravada no SecureStore', async () => {
        getItemAsync.mockResolvedValue('escuro');
        await expect(lerPreferenciaTema()).resolves.toBe('escuro');
        expect(getItemAsync).toHaveBeenCalledWith('klok_tema');
    });

    test('devolve sistema quando a leitura falha', async () => {
        getItemAsync.mockRejectedValue(new Error('cofre indisponível'));
        await expect(lerPreferenciaTema()).resolves.toBe('sistema');
    });

    test('devolve sistema quando o valor gravado não é uma preferência conhecida', async () => {
        getItemAsync.mockResolvedValue('roxo');
        await expect(lerPreferenciaTema()).resolves.toBe('sistema');
    });
});

describe('salvarPreferenciaTema', () => {
    test('grava a preferência na chave klok_tema', async () => {
        await salvarPreferenciaTema('claro');
        expect(setItemAsync).toHaveBeenCalledWith('klok_tema', 'claro');
    });

    test('devolve a preferência gravada na leitura seguinte', async () => {
        setItemAsync.mockImplementation(async (_chave: string, valor: string) => {
            getItemAsync.mockResolvedValue(valor);
        });

        await salvarPreferenciaTema('escuro');
        await expect(lerPreferenciaTema()).resolves.toBe('escuro');
    });
});

describe('resolverTema', () => {
    test('claro resolve claro mesmo com o sistema escuro', () => {
        expect(resolverTema('claro', 'escuro')).toBe('claro');
        expect(resolverTema('claro', 'claro')).toBe('claro');
    });

    test('escuro resolve escuro mesmo com o sistema claro', () => {
        expect(resolverTema('escuro', 'claro')).toBe('escuro');
        expect(resolverTema('escuro', 'escuro')).toBe('escuro');
    });

    test('sistema acompanha o esquema do sistema', () => {
        expect(resolverTema('sistema', 'claro')).toBe('claro');
        expect(resolverTema('sistema', 'escuro')).toBe('escuro');
    });
});
