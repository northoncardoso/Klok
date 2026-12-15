import React from 'react';
import { ThemeProvider } from '@shopify/restyle';
import { render, screen, userEvent } from '@testing-library/react-native';

import CardFuncionario from '../CardFuncionario';
import { temaClaro } from '../estilos';

type PropsCard = React.ComponentProps<typeof CardFuncionario>;

/** Renderizar o cartão dentro do ThemeProvider com os dados padrão e mocks de callback. */
async function abrirCard(sobrescritas: Partial<PropsCard> = {}) {
    const aoDeletar = jest.fn();
    const aoEditar = jest.fn();
    const props: PropsCard = {
        id: 1,
        nomeInicial: 'Ana Silva',
        numeroInicial: '11999990000',
        emailInicial: 'ana@example.com',
        aoDeletar,
        aoEditar,
        ...sobrescritas,
    };
    const usuario = userEvent.setup();
    await render(
        <ThemeProvider theme={temaClaro}>
            <CardFuncionario {...props} />
        </ThemeProvider>
    );
    return { usuario, aoDeletar, aoEditar };
}

test('mostra os dados do funcionário e as ações com os textos preservados', async () => {
    await abrirCard();

    expect(screen.getByText('Ana Silva')).toBeTruthy();
    expect(screen.getByText('-- 11999990000')).toBeTruthy();
    expect(screen.getByText('-- ana@example.com')).toBeTruthy();
    expect(screen.getByText('Editar')).toBeTruthy();
    expect(screen.getByText('Link')).toBeTruthy();
    expect(screen.getByLabelText('Deletar funcionário')).toBeTruthy();
});

test('o modal de edição usa Campo com o placeholder do tema e salva a edição', async () => {
    const { usuario, aoEditar } = await abrirCard();

    await usuario.press(screen.getByText('Editar'));

    expect(await screen.findByText('Editar Informacoes')).toBeTruthy();
    expect(screen.getByPlaceholderText('Nome').props.placeholderTextColor).toBe(
        temaClaro.colors.placeholder
    );
    expect(screen.getByPlaceholderText('Número').props.placeholderTextColor).toBe(
        temaClaro.colors.placeholder
    );
    expect(screen.getByPlaceholderText('Email').props.placeholderTextColor).toBe(
        temaClaro.colors.placeholder
    );

    await usuario.clear(screen.getByPlaceholderText('Nome'));
    await usuario.type(screen.getByPlaceholderText('Nome'), 'Ana Souza');
    await usuario.press(screen.getByText('Salvar'));

    expect(aoEditar).toHaveBeenCalledWith('Ana Souza', '11999990000', 'ana@example.com');
    expect(screen.queryByText('Editar Informacoes')).toBeNull();
});

test('o modal de links usa Campo com o tema e preserva os textos', async () => {
    const { usuario } = await abrirCard();

    await usuario.press(screen.getByText('Link'));

    expect(await screen.findByText('Links relacionados ao funcionario:')).toBeTruthy();
    expect(screen.getByText('- LinkedIn: (nao informado)')).toBeTruthy();
    expect(screen.getByText('- GitHub: (nao informado)')).toBeTruthy();
    expect(screen.getByText('- Portfolio: (nao informado)')).toBeTruthy();

    await usuario.press(screen.getByText('Editar Links'));

    expect(screen.getByPlaceholderText('LinkedIn').props.placeholderTextColor).toBe(
        temaClaro.colors.placeholder
    );
    expect(screen.getByPlaceholderText('GitHub').props.placeholderTextColor).toBe(
        temaClaro.colors.placeholder
    );
    expect(screen.getByPlaceholderText('Portfolio').props.placeholderTextColor).toBe(
        temaClaro.colors.placeholder
    );

    await usuario.type(screen.getByPlaceholderText('LinkedIn'), 'https://linkedin.com/in/ana');
    await usuario.press(screen.getByText('Salvar Links'));

    expect(screen.getByText('- LinkedIn: https://linkedin.com/in/ana')).toBeTruthy();
});

test('a lixeira abre o modal de exclusão e confirma pelo texto preservado', async () => {
    const { usuario, aoDeletar } = await abrirCard();

    await usuario.press(screen.getByLabelText('Deletar funcionário'));

    expect(await screen.findByText('Tem certeza que deseja deletar?')).toBeTruthy();
    expect(screen.getByText('Sim, deletar')).toBeTruthy();

    await usuario.press(screen.getByText('Sim, deletar'));

    expect(aoDeletar).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Tem certeza que deseja deletar?')).toBeNull();
});

test('o botão Fechar fecha o modal sem salvar', async () => {
    const { usuario, aoEditar, aoDeletar } = await abrirCard();

    await usuario.press(screen.getByText('Editar'));
    await screen.findByText('Editar Informacoes');

    await usuario.press(screen.getByText('Fechar'));

    expect(screen.queryByText('Editar Informacoes')).toBeNull();
    expect(aoEditar).not.toHaveBeenCalled();
    expect(aoDeletar).not.toHaveBeenCalled();
});
