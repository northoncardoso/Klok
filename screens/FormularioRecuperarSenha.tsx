import React, { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { api, mensagemDeErro } from '../api';
import { Botao, Box, Campo, Texto } from '../estilos';

type FormularioRecuperarSenhaProps = {
    empresa: string;
    onVoltar: () => void;
    onEnviado?: () => void;
};

const layout = StyleSheet.create({
    botao: {
        paddingVertical: 12,
    },
    voltar: {
        marginTop: 16,
    },
});

/**
 * Pedir o email do usuário e solicitar o link de recuperação de senha.
 * Recebe empresa, o código usado na chamada; onVoltar, chamado para fechar o formulário;
 * e onEnviado, opcional, executado quando o pedido é aceito, com queda para onVoltar.
 */
export default function FormularioRecuperarSenha({
    empresa,
    onVoltar,
    onEnviado,
}: FormularioRecuperarSenhaProps) {
    const [email, setEmail] = useState('');
    const [enviando, setEnviando] = useState(false);

    /**
     * Conferir email e empresa e chamar a rota de esqueci senha em POST.
     * Enquanto envia, o botão fica desabilitado com o texto "Enviando...", barrando toque duplo.
     * Ao dar certo, um Alert avisa que o link foi enviado e a tela é fechada. Se falhar, o Alert
     * traz a mensagem do servidor e o formulário continua preenchido.
     */
    const enviar = async () => {
        if (!email.trim()) {
            Alert.alert('Atenção', 'Informe seu email.');
            return;
        }
        if (!empresa) {
            Alert.alert('Atenção', 'Volte e informe o código da empresa.');
            return;
        }
        setEnviando(true);
        try {
            await api.esqueciSenha(empresa, email.trim());
            Alert.alert(
                'Email enviado',
                'Se este email estiver cadastrado, você receberá um link para redefinir a senha.'
            );
            if (onEnviado) onEnviado();
            else onVoltar();
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setEnviando(false);
        }
    };

    return (
        <Box width="85%" alignSelf="center">
            <Campo
                variant="padrao"
                placeholder="Email cadastrado"
                value={email}
                onChangeText={setEmail}
                marginBottom="s"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
            />
            <Botao
                variant="primario"
                style={layout.botao}
                onPress={enviar}
                disabled={enviando}
            >
                <Texto variant="botao" textAlign="center">
                    {enviando ? 'Enviando...' : 'Enviar link de recuperação'}
                </Texto>
            </Botao>
            <Botao variant="texto" style={layout.voltar} onPress={onVoltar}>
                <Texto variant="link" textAlign="center">
                    Voltar
                </Texto>
            </Botao>
        </Box>
    );
}
