import React, { useState } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';

import { BotaoIcone, Box, Campo } from './estilos';

type InputSenhaProps = {
    placeholder?: string;
    value: string;
    onChangeText: (texto: string) => void;
    style?: ViewStyle | ViewStyle[];
};

const layout = StyleSheet.create({
    campo: {
        flex: 1,
    },
});

/**
 * Resolver o campo de senha com botão de olho que alterna entre oculto e visível.
 *
 * O componente guarda o estado local `visivel` e cuida do `secureTextEntry`, então o
 * formulário que usa não precisa saber disso. As props `value` e `onChangeText` mantêm
 * o texto controlado pelo pai e `style` deixa o formulário ajustar o layout.
 *
 * @param {InputSenhaProps} props Placeholder, valor, callback de mudança e estilo do grupo.
 * @returns {JSX.Element} Grupo com Campo e BotaoIcone de mostrar ou ocultar.
 */
export default function InputSenha({ placeholder, value, onChangeText, style }: InputSenhaProps) {
    const [visivel, setVisivel] = useState(false);

    return (
        <Box flexDirection="row" alignItems="center" style={style}>
            <Campo
                variant="padrao"
                value={value}
                onChangeText={onChangeText}
                placeholder={placeholder}
                secureTextEntry={!visivel}
                autoCapitalize="none"
                autoCorrect={false}
                style={layout.campo}
            />
            <BotaoIcone
                nome={visivel ? 'eye-off-outline' : 'eye-outline'}
                cor="textoSuave"
                acessibilidade={visivel ? 'Ocultar senha' : 'Mostrar senha'}
                onPress={() => setVisivel(!visivel)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            />
        </Box>
    );
}
