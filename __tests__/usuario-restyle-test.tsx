import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { ThemeProvider } from '@shopify/restyle';
import { act, cleanup, render, screen, userEvent, waitFor } from '@testing-library/react-native';

import UsuarioScreen from '../screens/UsuarioScreen';
import { api } from '../api';
import { temaClaro, temaEscuro } from '../estilos';
import type { UsuarioInfo } from '../types';
import type { PreferenciaTema } from '../tema-preferencia';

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
    apiMock.atualizarEu.mockResolvedValue(USUARIO);
    apiMock.alterarSenha.mockResolvedValue({ sucesso: true } as never);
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

/** Renderizar a tela de usuário no tema e com a preferência informados. */
async function abrirUsuario(
    tema = temaClaro,
    preferenciaTema: PreferenciaTema = 'claro',
    aoMudarTema = jest.fn().mockResolvedValue(undefined)
) {
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={tema}>
            <UsuarioScreen
                token="tok"
                preferenciaTema={preferenciaTema}
                aoMudarTema={aoMudarTema}
            />
        </ThemeProvider>
    );
    await screen.findByText('Ana Silva');
    return { usuario, aoMudarTema };
}

test('a UsuarioScreen preserva os textos e usa os tokens do tema claro', async () => {
    const { usuario } = await abrirUsuario();

    expect(screen.getByText('Ana Silva')).toBeTruthy();
    expect(screen.getByText('@ana • Coordenador')).toBeTruthy();
    expect(screen.getByText('Meus dados')).toBeTruthy();
    expect(screen.getByText('Segurança')).toBeTruthy();
    expect(screen.getByText('Aparência')).toBeTruthy();
    expect(screen.getByText('A escolha vale para este aparelho.')).toBeTruthy();
    expect(screen.getByText('Salvar dados')).toBeTruthy();
    expect(screen.getByText('Trocar senha')).toBeTruthy();

    const cartao = estiloComFundo('Meus dados');
    expect(cartao.backgroundColor).toBe(temaClaro.colors.superficie);
    expect(cartao.borderRadius).toBe(temaClaro.borderRadii.l);
    expect(estiloComFundo('Salvar dados').backgroundColor).toBe(temaClaro.colors.primaria);
    expect(estiloComFundo('Trocar senha').backgroundColor).toBe(temaClaro.colors.primaria);

    for (const placeholder of ['Nome', 'Número', 'Email']) {
        const campo = screen.getByPlaceholderText(placeholder);
        expect(campo.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
        expect(StyleSheet.flatten(campo.props.style).borderColor).toBe(temaClaro.colors.borda);
    }

    await usuario.press(screen.getByText('Trocar senha'));
    expect(await screen.findByPlaceholderText('Senha atual')).toBeTruthy();
    expect(screen.getAllByText('Trocar senha')).toHaveLength(2);
    expect(screen.getByText('Confirmar')).toBeTruthy();
    expect(screen.getByText('Cancelar')).toBeTruthy();
    expect(screen.getByText('Esqueci minha senha')).toBeTruthy();
});

test('a UsuarioScreen usa os tokens do tema escuro', async () => {
    await abrirUsuario(temaEscuro, 'escuro');

    expect(estiloComFundo('Meus dados').backgroundColor).toBe(temaEscuro.colors.superficie);
    expect(estiloComFundo('Salvar dados').backgroundColor).toBe(temaEscuro.colors.primaria);
    expect(screen.getByPlaceholderText('Nome').props.placeholderTextColor).toBe(
        temaEscuro.colors.placeholder
    );
    const escuro = screen.getByRole('radio', { name: 'Escuro' });
    expect(StyleSheet.flatten(escuro.props.style).borderColor).toBe(temaEscuro.colors.primaria);
});

test('a seção Aparência mostra as três opções, marca a atual e troca o tema na hora', async () => {
    const { usuario, aoMudarTema } = await abrirUsuario(temaClaro, 'claro');

    const claro = screen.getByRole('radio', { name: 'Claro' });
    const escuro = screen.getByRole('radio', { name: 'Escuro' });
    const sistema = screen.getByRole('radio', { name: 'Sistema' });

    expect(claro.props.accessibilityState).toEqual({ checked: true });
    expect(escuro.props.accessibilityState).toEqual({ checked: false });
    expect(sistema.props.accessibilityState).toEqual({ checked: false });
    expect(StyleSheet.flatten(claro.props.style).borderColor).toBe(temaClaro.colors.primaria);
    expect(StyleSheet.flatten(escuro.props.style).borderColor).toBe(temaClaro.colors.borda);
    expect(screen.getByTestId('check-claro')).toBeTruthy();
    expect(screen.queryByTestId('check-escuro')).toBeNull();
    expect(screen.queryByTestId('check-sistema')).toBeNull();

    await usuario.press(escuro);
    await waitFor(() => expect(aoMudarTema).toHaveBeenCalledWith('escuro'));

    await usuario.press(sistema);
    await waitFor(() => expect(aoMudarTema).toHaveBeenCalledWith('sistema'));

    await usuario.press(claro);
    await waitFor(() => expect(aoMudarTema).toHaveBeenCalledWith('claro'));
});

test('a falha ao gravar a preferência é avisada por Alert', async () => {
    const aoMudarTema = jest.fn().mockRejectedValue(new Error('cofre indisponível'));
    const { usuario } = await abrirUsuario(temaClaro, 'claro', aoMudarTema);

    await act(async () => {
        await usuario.press(screen.getByRole('radio', { name: 'Escuro' }));
    });

    await waitFor(() =>
        expect(alerta).toHaveBeenCalledWith('Erro', 'cofre indisponível')
    );
});

test('a UsuarioScreen mantém o fluxo de salvar dados', async () => {
    const aoAtualizarNome = jest.fn();
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={temaClaro}>
            <UsuarioScreen
                token="tok"
                aoAtualizarNome={aoAtualizarNome}
                preferenciaTema="claro"
                aoMudarTema={jest.fn().mockResolvedValue(undefined)}
            />
        </ThemeProvider>
    );
    await screen.findByText('Ana Silva');

    await usuario.clear(screen.getByPlaceholderText('Nome'));
    await usuario.type(screen.getByPlaceholderText('Nome'), 'Ana Souza');
    await usuario.press(screen.getByText('Salvar dados'));

    await waitFor(() =>
        expect(apiMock.atualizarEu).toHaveBeenCalledWith(
            { nome: 'Ana Souza', numero: '11999990000', email: 'ana@acme.com' },
            'tok'
        )
    );
    await waitFor(() => expect(aoAtualizarNome).toHaveBeenCalledWith('Ana Silva'));
});
