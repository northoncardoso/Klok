import React from 'react';
import { StyleSheet } from 'react-native';
import { ThemeProvider } from '@shopify/restyle';
import { render, screen, userEvent } from '@testing-library/react-native';

import InputSenha from '../InputSenha';
import { temaClaro, temaEscuro } from '../estilos';

/** Renderizar o campo de senha dentro do ThemeProvider informado. */
async function abrirCampo(tema = temaClaro, style?: React.ComponentProps<typeof InputSenha>['style']) {
    const usuario = userEvent.setup();
    const onChangeText = jest.fn();
    await render(
        <ThemeProvider theme={tema}>
            <InputSenha
                placeholder="Senha"
                value=""
                onChangeText={onChangeText}
                style={style}
            />
        </ThemeProvider>
    );
    return { usuario, onChangeText };
}

test('o campo usa o placeholder e a borda do tema claro', async () => {
    await abrirCampo();

    const campo = screen.getByPlaceholderText('Senha');
    expect(campo.props.placeholderTextColor).toBe(temaClaro.colors.placeholder);
    expect(StyleSheet.flatten(campo.props.style).borderColor).toBe(temaClaro.colors.borda);
});

test('o campo usa o placeholder do tema escuro', async () => {
    await abrirCampo(temaEscuro);

    const campo = screen.getByPlaceholderText('Senha');
    expect(campo.props.placeholderTextColor).toBe(temaEscuro.colors.placeholder);
    expect(StyleSheet.flatten(campo.props.style).borderColor).toBe(temaEscuro.colors.borda);
});

test('o olho alterna entre ocultar e mostrar a senha', async () => {
    const { usuario } = await abrirCampo();

    expect(screen.getByPlaceholderText('Senha').props.secureTextEntry).toBe(true);

    await usuario.press(screen.getByLabelText('Mostrar senha'));

    expect(screen.getByPlaceholderText('Senha').props.secureTextEntry).toBe(false);
    expect(screen.getByLabelText('Ocultar senha')).toBeTruthy();

    await usuario.press(screen.getByLabelText('Ocultar senha'));

    expect(screen.getByPlaceholderText('Senha').props.secureTextEntry).toBe(true);
    expect(screen.getByLabelText('Mostrar senha')).toBeTruthy();
});

test('aceita style para ajustes de layout no grupo', async () => {
    await abrirCampo(temaClaro, { width: '85%', marginBottom: 15 });

    const raiz = screen.toJSON();
    const estilo = StyleSheet.flatten((raiz as any).props.style);
    expect(estilo.width).toBe('85%');
    expect(estilo.marginBottom).toBe(15);
});
