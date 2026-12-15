import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';

import { api, mensagemDeErro } from '../api';
import { Botao, Tela, Texto } from '../estilos';
import InputSenha from '../InputSenha';

type RedefinirSenhaScreenProps = {
    empresa: string;
    token: string;
    aoConcluir: () => void;
};

const layout = StyleSheet.create({
    tela: {
        flex: 1,
    },
    campo: {
        width: '85%',
        alignSelf: 'center',
        marginBottom: 15,
    },
    botao: {
        width: '85%',
        paddingVertical: 14,
        marginTop: 10,
    },
});

/**
 * Permitir que quem abriu o link de recuperação defina uma nova senha.
 * Recebe empresa, usada na chamada; token, o token vindo do link; e aoConcluir, chamado
 * para voltar ao login depois do sucesso.
 */
export default function RedefinirSenhaScreen({ empresa, token, aoConcluir }: RedefinirSenhaScreenProps) {
    const [senhaNova, setSenhaNova] = useState('');
    const [confirmar, setConfirmar] = useState('');
    const [salvando, setSalvando] = useState(false);

    /**
     * Conferir os dois campos e chamar a rota de redefinir senha com a nova senha.
     * Enquanto salva, o botão fica desabilitado com o texto "Salvando...", barrando toque duplo.
     * Ao dar certo, um Alert pede login com a senha nova e chama aoConcluir. Se falhar, o Alert
     * traz a mensagem do servidor, como link expirado ou token inválido.
     */
    const enviar = async () => {
        if (!senhaNova || !confirmar) {
            Alert.alert('Atenção', 'Preencha os dois campos.');
            return;
        }
        if (senhaNova !== confirmar) {
            Alert.alert('Erro', 'As senhas não coincidem.');
            return;
        }
        setSalvando(true);
        try {
            await api.redefinirSenha(empresa, token, senhaNova);
            Alert.alert('Sucesso', 'Senha redefinida. Faça login com a nova senha.');
            aoConcluir();
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setSalvando(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={layout.tela}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <Tela alignItems="center" justifyContent="center" padding="l">
                <Texto variant="titulo" marginBottom="xs">Redefinir senha</Texto>
                <Texto variant="subtitulo" marginBottom="xl" textAlign="center">
                    Confirme que é você e defina uma nova senha.
                </Texto>

                <InputSenha
                    placeholder="Nova senha"
                    value={senhaNova}
                    onChangeText={setSenhaNova}
                    style={layout.campo}
                />
                <InputSenha
                    placeholder="Confirmar nova senha"
                    value={confirmar}
                    onChangeText={setConfirmar}
                    style={layout.campo}
                />

                <Botao
                    variant="primario"
                    style={layout.botao}
                    onPress={enviar}
                    disabled={salvando}
                >
                    <Texto variant="botao" textAlign="center">
                        {salvando ? 'Salvando...' : 'Salvar nova senha'}
                    </Texto>
                </Botao>
            </Tela>
        </KeyboardAvoidingView>
    );
}
