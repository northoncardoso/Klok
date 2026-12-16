import React from 'react';
import { Alert } from 'react-native';
import { ThemeProvider } from '@shopify/restyle';
import { cleanup, render, screen, userEvent, waitFor } from '@testing-library/react-native';

import UsuarioScreen from '../screens/UsuarioScreen';
import { api } from '../api';
import { temaClaro } from '../estilos';
import type { UsuarioInfo } from '../types';

jest.mock('../api', () => ({
    api: {
        me: jest.fn(),
        atualizarEu: jest.fn(),
        alterarSenha: jest.fn(),
        esqueciSenha: jest.fn(),
    },
    mensagemDeErro: (erro: unknown) => (erro instanceof Error ? erro.message : String(erro)),
}));

const apiMock = jest.mocked(api);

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

let alerta: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    apiMock.me.mockResolvedValue(USUARIO);
});

afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
});

/** Renderizar a UsuarioScreen com a preferência clara e o comando de troca. */
async function abrirUsuario(aoMudarTema: jest.Mock) {
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={temaClaro}>
            <UsuarioScreen
                token="tok"
                preferenciaTema="claro"
                aoMudarTema={aoMudarTema}
            />
        </ThemeProvider>
    );
    await screen.findByText('Ana Silva');
    return usuario;
}

test('a seção Aparência mostra as três opções e marca a atual', async () => {
    await abrirUsuario(jest.fn());

    expect(screen.getByText('Aparência')).toBeTruthy();
    expect(screen.getByText('Claro')).toBeTruthy();
    expect(screen.getByText('Escuro')).toBeTruthy();
    expect(screen.getByText('Sistema')).toBeTruthy();
    expect(screen.getByText('A escolha vale para este aparelho.')).toBeTruthy();

    const claro = screen.getByRole('radio', { name: 'Claro' });
    const escuro = screen.getByRole('radio', { name: 'Escuro' });
    const sistema = screen.getByRole('radio', { name: 'Sistema' });

    expect(claro.props.accessibilityState).toEqual({ checked: true });
    expect(escuro.props.accessibilityState).toEqual({ checked: false });
    expect(sistema.props.accessibilityState).toEqual({ checked: false });
    expect(screen.getByTestId('check-claro')).toBeTruthy();
    expect(screen.queryByTestId('check-escuro')).toBeNull();
    expect(screen.queryByTestId('check-sistema')).toBeNull();
});

test('tocar em Escuro chama aoMudarTema com escuro', async () => {
    const aoMudarTema = jest.fn().mockResolvedValue(undefined);
    const usuario = await abrirUsuario(aoMudarTema);

    await usuario.press(screen.getByRole('radio', { name: 'Escuro' }));

    await waitFor(() => expect(aoMudarTema).toHaveBeenCalledWith('escuro'));
});
