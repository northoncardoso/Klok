import React, { useState, useEffect } from 'react';
import {
    Alert,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
} from 'react-native';
import { GoogleSignin, statusCodes, isErrorWithCode } from '@react-native-google-signin/google-signin';
import { Botao, Campo, Tela, Texto } from '../estilos';
import InputSenha from '../InputSenha';
import FormularioRecuperarSenha from './FormularioRecuperarSenha';
import { api, lerEmpresa, salvarEmpresa, salvarSessao, mensagemDeErro } from '../api';
import type { Sessao } from '../types';

type HomeScreenProps = {
    aoEntrar: (dados: Sessao) => void;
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
    link: {
        marginTop: 12,
    },
    linkAlternar: {
        marginTop: 20,
    },
});

GoogleSignin.configure({
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB,
    offlineAccess: false,
});

/** Padronizar o código da empresa: tirar espaços nas pontas e passar para maiúsculas. */
function codigoDaEmpresa(valor: string): string {
    return valor.trim().toUpperCase();
}

/**
 * Mostrar a tela de entrada com login local, login Google, cadastro de pedido e recuperação de senha.
 * Recebe a prop aoEntrar, chamada com a sessão devolvida pela API quando o login dá certo.
 */
export default function HomeScreen({ aoEntrar }: HomeScreenProps) {
    const [empresa, setEmpresa] = useState('');
    const [usuario, setUsuario] = useState('');
    const [senha, setSenha] = useState('');
    const [nome, setNome] = useState('');
    const [email, setEmail] = useState('');
    const [modoCadastro, setModoCadastro] = useState(false);
    const [modoRecuperar, setModoRecuperar] = useState(false);
    const [carregando, setCarregando] = useState(false);

    useEffect(() => {
        lerEmpresa().then(setEmpresa).catch(() => setEmpresa(''));
    }, []);

    /**
     * Devolver o código da empresa normalizado ou null, avisando por Alert quando o campo está vazio.
     */
    const empresaPreenchida = (): string | null => {
        const codigo = codigoDaEmpresa(empresa);
        if (!codigo) {
            Alert.alert('Atenção', 'Informe o código da empresa.');
            return null;
        }
        return codigo;
    };

    /**
     * Conferir usuário, senha e código da empresa e chamar POST /api/auth/login.
     * Enquanto carrega, o botão fica desabilitado com o texto "Entrando...", o que barra toque duplo.
     * Ao dar certo, grava a sessão no aparelho e chama aoEntrar. Se falhar, o Alert mostra a mensagem
     * do servidor, inclusive o caso de pedido ainda pendente de aprovação.
     */
    const entrar = async () => {
        if (!usuario.trim() || !senha.trim()) {
            Alert.alert('Atenção', 'Preencha usuário e senha.');
            return;
        }
        const codigo = empresaPreenchida();
        if (!codigo) return;

        setCarregando(true);
        try {
            const dados = await api.login(codigo, usuario.trim(), senha);
            await salvarSessao(dados);
            aoEntrar(dados);
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setCarregando(false);
        }
    };

    /**
     * Conferir os campos e enviar POST /api/auth/registrar, que cria um pedido pendente de aprovação.
     * Enquanto carrega, o botão fica desabilitado com o texto "Cadastrando...", barrando toque duplo.
     * Ao dar certo, um Alert pede para aguardar o coordenador e a tela volta ao modo de login.
     * Se falhar, o Alert traz a mensagem do servidor e o formulário continua preenchido.
     */
    const cadastrar = async () => {
        if (!usuario.trim() || !senha.trim()) {
            Alert.alert('Atenção', 'Preencha usuário e senha.');
            return;
        }
        const codigo = empresaPreenchida();
        if (!codigo) return;
        if (!email.trim()) {
            Alert.alert('Atenção', 'Informe seu email para receber o aviso de aprovação.');
            return;
        }

        setCarregando(true);
        try {
            await salvarEmpresa(codigo);
            await api.registrar(codigo, usuario.trim(), senha, nome.trim(), email.trim());
            Alert.alert(
                'Pedido enviado',
                'Seu cadastro foi enviado. Aguarde a aprovação de um coordenador da empresa.'
            );
            setModoCadastro(false);
            setSenha('');
            setNome('');
            setEmail('');
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setCarregando(false);
        }
    };

    /**
     * Abrir o fluxo do Google, exigir Play Services e enviar o idToken para POST /api/auth/google.
     * Enquanto carrega, o botão fica desabilitado, o que barra toque duplo.
     * O cancelamento do usuário fica silencioso; falta de Play Services, idToken ausente e erro da API
     * aparecem por Alert. Quando dá certo, grava a sessão no aparelho e chama aoEntrar.
     */
    const entrarComGoogle = async () => {
        const codigo = empresaPreenchida();
        if (!codigo) return;

        try {
            await GoogleSignin.hasPlayServices();
            const resposta = await GoogleSignin.signIn();
            const idToken = resposta.data?.idToken;

            if (!idToken) {
                Alert.alert('Erro', 'Não foi possível obter o token do Google.');
                return;
            }

            setCarregando(true);
            await salvarEmpresa(codigo);
            const dados = await api.loginGoogle(codigo, idToken);
            await salvarSessao(dados);
            aoEntrar(dados);
        } catch (e) {
            if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) {
                // usuário cancelou
            } else if (isErrorWithCode(e) && e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
                Alert.alert('Erro', 'Google Play Services não disponível.');
            } else {
                Alert.alert('Erro', mensagemDeErro(e));
            }
        } finally {
            setCarregando(false);
        }
    };

    /**
     * Conferir o código da empresa, gravá-lo no aparelho e abrir o formulário de recuperação de senha.
     * A falha da gravação é ignorada de propósito, porque o formulário tem o próprio aviso de erro.
     */
    const abrirRecuperacao = () => {
        const codigo = empresaPreenchida();
        if (!codigo) return;
        salvarEmpresa(codigo).catch(() => {});
        setModoRecuperar(true);
    };

    return (
        <KeyboardAvoidingView
            style={layout.tela}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <Tela alignItems="center" justifyContent="center" padding="l">
                <Texto variant="titulo" marginBottom="xs">Klok</Texto>
                <Texto variant="subtitulo" marginBottom="xl">
                    {modoRecuperar
                        ? 'Recuperar senha'
                        : modoCadastro
                            ? 'Crie sua conta'
                            : 'Faça login para continuar'}
                </Texto>

                {modoRecuperar && (
                    <FormularioRecuperarSenha
                        empresa={codigoDaEmpresa(empresa)}
                        onVoltar={() => setModoRecuperar(false)}
                        onEnviado={() => setModoRecuperar(false)}
                    />
                )}

                {!modoRecuperar && (
                    <>
                        <Campo
                            variant="padrao"
                            placeholder="Empresa"
                            value={empresa}
                            onChangeText={setEmpresa}
                            style={layout.campo}
                            autoCapitalize="characters"
                            autoCorrect={false}
                            maxLength={20}
                        />

                        {modoCadastro && (
                            <Campo
                                variant="padrao"
                                placeholder="Nome"
                                value={nome}
                                onChangeText={setNome}
                                style={layout.campo}
                            />
                        )}

                        {modoCadastro && (
                            <Campo
                                variant="padrao"
                                placeholder="Email"
                                value={email}
                                onChangeText={setEmail}
                                style={layout.campo}
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                            />
                        )}

                        <Campo
                            variant="padrao"
                            placeholder="Usuário"
                            value={usuario}
                            onChangeText={setUsuario}
                            style={layout.campo}
                            autoCapitalize="none"
                        />

                        <InputSenha
                            placeholder="Senha"
                            value={senha}
                            onChangeText={setSenha}
                            style={layout.campo}
                        />

                        {modoCadastro ? (
                            <Botao
                                variant="primario"
                                style={layout.botao}
                                onPress={cadastrar}
                                disabled={carregando}
                            >
                                <Texto variant="botao" textAlign="center">
                                    {carregando ? 'Cadastrando...' : 'Cadastrar'}
                                </Texto>
                            </Botao>
                        ) : (
                            <Botao
                                variant="primario"
                                style={layout.botao}
                                onPress={entrar}
                                disabled={carregando}
                            >
                                <Texto variant="botao" textAlign="center">
                                    {carregando ? 'Entrando...' : 'Entrar'}
                                </Texto>
                            </Botao>
                        )}

                        {!modoCadastro && (
                            <Botao
                                variant="texto"
                                style={layout.link}
                                onPress={abrirRecuperacao}
                            >
                                <Texto variant="link">Esqueci minha senha?</Texto>
                            </Botao>
                        )}

                        <Botao
                            variant="google"
                            style={layout.botao}
                            onPress={entrarComGoogle}
                            disabled={carregando}
                        >
                            <Texto variant="botao" color="googleTexto" textAlign="center">
                                Entrar com Google
                            </Texto>
                        </Botao>

                        <Botao
                            variant="texto"
                            style={layout.linkAlternar}
                            onPress={() => setModoCadastro(!modoCadastro)}
                        >
                            <Texto variant="link">
                                {modoCadastro
                                    ? 'Já tem conta? Fazer login'
                                    : 'Não tem conta? Cadastre-se'}
                            </Texto>
                        </Botao>
                    </>
                )}
            </Tela>
        </KeyboardAvoidingView>
    );
}
