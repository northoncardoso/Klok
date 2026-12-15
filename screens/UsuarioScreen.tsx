import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Modal,
    Alert,
    ActivityIndicator,
} from 'react-native';

import { api, mensagemDeErro } from '../api';
import estilos, { COR_PLACEHOLDER } from '../estilos';
import InputSenha from '../InputSenha';
import FormularioRecuperarSenha from './FormularioRecuperarSenha';
import type { UsuarioInfo } from '../types';
import type { PreferenciaTema } from '../tema-preferencia';

type UsuarioScreenProps = {
    token: string;
    aoAtualizarNome?: (nome: string) => void;
    preferenciaTema?: PreferenciaTema;
    aoMudarTema?: (preferencia: PreferenciaTema) => Promise<void>;
};

/**
 * Mostrar e editar os dados do usuário logado, além da troca e da recuperação de senha.
 * Recebe token, usado como credencial; e aoAtualizarNome, opcional, chamada com o novo nome
 * para o cabeçalho do app acompanhar a alteração.
 */
export default function UsuarioScreen({ token, aoAtualizarNome }: UsuarioScreenProps) {
    const [dados, setDados] = useState<UsuarioInfo | null>(null);
    const [carregando, setCarregando] = useState(true);

    const [nome, setNome] = useState('');
    const [numero, setNumero] = useState('');
    const [email, setEmail] = useState('');
    const [salvandoDados, setSalvandoDados] = useState(false);

    const [modalSenhaVisivel, setModalSenhaVisivel] = useState(false);
    const [mostrandoEsqueciSenha, setMostrandoEsqueciSenha] = useState(false);
    const [senhaAtual, setSenhaAtual] = useState('');
    const [senhaNova, setSenhaNova] = useState('');
    const [senhaConfirmar, setSenhaConfirmar] = useState('');
    const [salvandoSenha, setSalvandoSenha] = useState(false);

    /**
     * Buscar em GET /api/auth/eu os dados do usuário e preencher os campos do formulário.
     * Enquanto busca, a tela mostra apenas o indicador de carregamento. Se falhar, o Alert
     * mostra a mensagem do servidor.
     */
    const carregar = async () => {
        setCarregando(true);
        try {
            const u = await api.me(token);
            setDados(u);
            setNome(u.nome);
            setNumero(u.numero);
            setEmail(u.email);
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setCarregando(false);
        }
    };

    useEffect(() => {
        carregar();
    }, [token]);

    /**
     * Conferir o nome e enviar PUT em /api/auth/eu com nome, número e email.
     * Enquanto salva, o botão fica desabilitado com o texto "Salvando...", barrando toque duplo.
     * Ao dar certo, atualiza o estado, avisa aoAtualizarNome e mostra um Alert de sucesso.
     * Se falhar, o Alert traz a mensagem do servidor e os campos continuam preenchidos.
     */
    const salvarDados = async () => {
        if (!nome.trim()) {
            Alert.alert('Atenção', 'Informe o nome.');
            return;
        }
        setSalvandoDados(true);
        try {
            const u = await api.atualizarEu({ nome: nome.trim(), numero: numero.trim(), email: email.trim() }, token);
            setDados(u);
            if (aoAtualizarNome) aoAtualizarNome(u.nome);
            Alert.alert('Sucesso', 'Dados atualizados.');
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setSalvandoDados(false);
        }
    };

    /**
     * Fechar o modal de senha e limpar os três campos, incluindo a volta ao formulário de troca.
     */
    const fecharModalSenha = () => {
        setModalSenhaVisivel(false);
        setMostrandoEsqueciSenha(false);
        setSenhaAtual('');
        setSenhaNova('');
        setSenhaConfirmar('');
    };

    /**
     * Conferir os três campos e enviar PUT em /api/auth/senha com a senha atual e a nova.
     * Enquanto salva, o botão fica desabilitado com o texto "Salvando...", barrando toque duplo.
     * Ao dar certo, fecha o modal e mostra um Alert de sucesso. Se falhar, o Alert mostra a mensagem
     * do servidor, como senha atual incorreta.
     */
    const salvarSenha = async () => {
        if (!senhaAtual || !senhaNova || !senhaConfirmar) {
            Alert.alert('Atenção', 'Preencha todos os campos.');
            return;
        }
        if (senhaNova !== senhaConfirmar) {
            Alert.alert('Erro', 'As novas senhas não coincidem.');
            return;
        }
        if (senhaNova === senhaAtual) {
            Alert.alert('Erro', 'A nova senha deve ser diferente da senha atual.');
            return;
        }
        setSalvandoSenha(true);
        try {
            await api.alterarSenha(senhaAtual, senhaNova, token);
            fecharModalSenha();
            Alert.alert('Sucesso', 'Senha alterada.');
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setSalvandoSenha(false);
        }
    };

    if (carregando) {
        return (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator size="large" color="#4285F4" />
            </View>
        );
    }

    return (
        <ScrollView style={estilos.containerUsuario}>
            <Text style={estilos.usuarioTitulo}>{dados?.nome}</Text>
            <Text style={estilos.usuarioSubtitulo}>
                @{dados?.usuario} {dados?.tipo === 'coordenador' ? '• Coordenador' : '• Funcionário'}
            </Text>

            <View style={estilos.usuarioCartao}>
                <Text style={estilos.usuarioSecaoTitulo}>Meus dados</Text>
                <TextInput
                    placeholder="Nome"
                    placeholderTextColor={COR_PLACEHOLDER}
                    value={nome}
                    onChangeText={setNome}
                    style={estilos.usuarioInput}
                />
                <TextInput
                    placeholder="Número"
                    placeholderTextColor={COR_PLACEHOLDER}
                    value={numero}
                    onChangeText={setNumero}
                    style={estilos.usuarioInput}
                    keyboardType="phone-pad"
                />
                <TextInput
                    placeholder="Email"
                    placeholderTextColor={COR_PLACEHOLDER}
                    value={email}
                    onChangeText={setEmail}
                    style={estilos.usuarioInput}
                    keyboardType="email-address"
                    autoCapitalize="none"
                />
                <TouchableOpacity
                    style={estilos.usuarioBotaoSalvar}
                    onPress={salvarDados}
                    disabled={salvandoDados}
                >
                    <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>
                        {salvandoDados ? 'Salvando...' : 'Salvar dados'}
                    </Text>
                </TouchableOpacity>
            </View>

            {dados?.hasSenha && (
                <View style={estilos.usuarioCartao}>
                    <Text style={estilos.usuarioSecaoTitulo}>Segurança</Text>
                    <TouchableOpacity
                        style={estilos.usuarioBotaoSalvar}
                        onPress={() => setModalSenhaVisivel(true)}
                    >
                        <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>
                            Trocar senha
                        </Text>
                    </TouchableOpacity>
                </View>
            )}

            <Modal visible={modalSenhaVisivel} transparent={true} animationType="slide">
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <View style={estilos.usuarioModalCaixa}>
                        {mostrandoEsqueciSenha ? (
                            <>
                                <Text style={estilos.usuarioSecaoTitulo}>Recuperar senha</Text>
                                <FormularioRecuperarSenha
                                    empresa={dados?.empresa ?? ''}
                                    onVoltar={() => setMostrandoEsqueciSenha(false)}
                                    onEnviado={fecharModalSenha}
                                />
                            </>
                        ) : (
                            <>
                                <Text style={estilos.usuarioSecaoTitulo}>Trocar senha</Text>

                                <InputSenha
                                    placeholder="Senha atual"
                                    value={senhaAtual}
                                    onChangeText={setSenhaAtual}
                                    style={{ marginBottom: 12 }}
                                />
                                <InputSenha
                                    placeholder="Nova senha"
                                    value={senhaNova}
                                    onChangeText={setSenhaNova}
                                    style={{ marginBottom: 12 }}
                                />
                                <InputSenha
                                    placeholder="Confirmar nova senha"
                                    value={senhaConfirmar}
                                    onChangeText={setSenhaConfirmar}
                                    style={{ marginBottom: 12 }}
                                />

                                <TouchableOpacity
                                    style={estilos.usuarioBotaoSalvar}
                                    onPress={salvarSenha}
                                    disabled={salvandoSenha}
                                >
                                    <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>
                                        {salvandoSenha ? 'Salvando...' : 'Confirmar'}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity style={estilos.botaoModalDeletar} onPress={fecharModalSenha}>
                                    <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>
                                        Cancelar
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity onPress={() => setMostrandoEsqueciSenha(true)}>
                                    <Text
                                        style={{
                                            color: 'red',
                                            fontWeight: 'bold',
                                            textAlign: 'center',
                                            marginTop: 14,
                                        }}
                                    >
                                        Esqueci minha senha
                                    </Text>
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}