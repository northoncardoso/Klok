import React, { useState, useEffect } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet } from 'react-native';
import { useTheme } from '@shopify/restyle';

import { api, mensagemDeErro } from '../api';
import {
    Botao,
    Box,
    Campo,
    Cartao,
    Icone,
    Tela,
    TelaRolavel,
    Texto,
} from '../estilos';
import type { Tema } from '../estilos';
import InputSenha from '../InputSenha';
import FormularioRecuperarSenha from './FormularioRecuperarSenha';
import type { UsuarioInfo } from '../types';
import type { PreferenciaTema } from '../tema-preferencia';

const layout = StyleSheet.create({
    conteudo: {
        padding: 20,
        paddingBottom: 32,
    },
    subtitulo: {
        marginBottom: 20,
    },
    cartao: {
        marginBottom: 20,
    },
    campo: {
        marginBottom: 10,
    },
    botao: {
        marginTop: 4,
    },
    modalCaixa: {
        width: '90%',
    },
    modalBotao: {
        marginTop: 10,
    },
    link: {
        marginTop: 14,
    },
    opcoes: {
        flexDirection: 'row',
        gap: 8,
    },
    opcao: {
        flex: 1,
    },
    opcaoConteudo: {
        alignItems: 'center',
    },
    opcaoRotulo: {
        marginTop: 4,
    },
    opcaoCheck: {
        marginTop: 4,
    },
});

const OPCOES_TEMA: { valor: PreferenciaTema; rotulo: string; icone: 'sunny' | 'moon' | 'phone-portrait' }[] = [
    { valor: 'claro', rotulo: 'Claro', icone: 'sunny' },
    { valor: 'escuro', rotulo: 'Escuro', icone: 'moon' },
    { valor: 'sistema', rotulo: 'Sistema', icone: 'phone-portrait' },
];

type UsuarioScreenProps = {
    token: string;
    aoAtualizarNome?: (nome: string) => void;
    preferenciaTema?: PreferenciaTema;
    aoMudarTema?: (preferencia: PreferenciaTema) => Promise<void>;
};

/**
 * Mostrar e editar os dados do usuário logado, além da troca e da recuperação de senha.
 * Recebe token, usado como credencial; e aoAtualizarNome, opcional, chamada com o novo nome
 * para o cabeçalho do app acompanhar a alteração. Também recebe a preferência de tema atual
 * e o comando de troca, exibidos na seção Aparência.
 */
export default function UsuarioScreen({
    token,
    aoAtualizarNome,
    preferenciaTema = 'sistema',
    aoMudarTema,
}: UsuarioScreenProps) {
    const tema = useTheme<Tema>();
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

    /**
     * Trocar a preferência de tema na hora e avisar quando a gravação falhar.
     *
     * A troca visual já aconteceu dentro do provedor de tema; a falha de gravação
     * aparece por Alert sem desfazer a escolha da sessão.
     *
     * @param {PreferenciaTema} preferencia Preferência escolhida no controle de aparência.
     */
    const escolherTema = async (preferencia: PreferenciaTema) => {
        if (!aoMudarTema) return;
        try {
            await aoMudarTema(preferencia);
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        }
    };

    if (carregando) {
        return (
            <Tela alignItems="center" justifyContent="center">
                <ActivityIndicator size="large" color={tema.colors.primaria} />
            </Tela>
        );
    }

    return (
        <TelaRolavel contentContainerStyle={layout.conteudo}>
            <Texto variant="titulo" textAlign="center" marginBottom="xs">
                {dados?.nome}
            </Texto>
            <Texto variant="legenda" textAlign="center" style={layout.subtitulo}>
                @{dados?.usuario} {dados?.tipo === 'coordenador' ? '• Coordenador' : '• Funcionário'}
            </Texto>

            <Cartao variant="elevado" style={layout.cartao}>
                <Texto variant="rotulo" marginBottom="m">Meus dados</Texto>
                <Campo
                    variant="padrao"
                    placeholder="Nome"
                    value={nome}
                    onChangeText={setNome}
                    style={layout.campo}
                />
                <Campo
                    variant="padrao"
                    placeholder="Número"
                    value={numero}
                    onChangeText={setNumero}
                    style={layout.campo}
                    keyboardType="phone-pad"
                />
                <Campo
                    variant="padrao"
                    placeholder="Email"
                    value={email}
                    onChangeText={setEmail}
                    style={layout.campo}
                    keyboardType="email-address"
                    autoCapitalize="none"
                />
                <Botao
                    variant="primario"
                    onPress={salvarDados}
                    disabled={salvandoDados}
                    style={layout.botao}
                >
                    <Texto variant="botao" textAlign="center">
                        {salvandoDados ? 'Salvando...' : 'Salvar dados'}
                    </Texto>
                </Botao>
            </Cartao>

            {dados?.hasSenha && (
                <Cartao variant="elevado" style={layout.cartao}>
                    <Texto variant="rotulo" marginBottom="m">Segurança</Texto>
                    <Botao
                        variant="primario"
                        onPress={() => setModalSenhaVisivel(true)}
                    >
                        <Texto variant="botao" textAlign="center">
                            Trocar senha
                        </Texto>
                    </Botao>
                </Cartao>
            )}

            <Cartao variant="elevado" style={layout.cartao}>
                <Texto variant="rotulo" marginBottom="xs">Aparência</Texto>
                <Texto variant="legenda" marginBottom="m">A escolha vale para este aparelho.</Texto>
                <Box style={layout.opcoes}>
                    {OPCOES_TEMA.map((opcao) => {
                        const selecionada = preferenciaTema === opcao.valor;
                        return (
                            <Botao
                                key={opcao.valor}
                                variant="secundario"
                                onPress={() => void escolherTema(opcao.valor)}
                                accessibilityRole="radio"
                                accessibilityLabel={opcao.rotulo}
                                accessibilityState={{ checked: selecionada }}
                                style={[
                                    layout.opcao,
                                    selecionada ? { borderColor: tema.colors.primaria } : null,
                                ]}
                            >
                                <Box style={layout.opcaoConteudo}>
                                    <Icone
                                        nome={opcao.icone}
                                        tamanho={20}
                                        cor={selecionada ? 'primaria' : 'textoSuave'}
                                    />
                                    <Texto
                                        variant="legenda"
                                        color={selecionada ? 'primaria' : 'texto'}
                                        style={layout.opcaoRotulo}
                                    >
                                        {opcao.rotulo}
                                    </Texto>
                                    {selecionada && (
                                        <Icone
                                            nome="checkmark-circle"
                                            tamanho={16}
                                            cor="primaria"
                                            style={layout.opcaoCheck}
                                            testID={`check-${opcao.valor}`}
                                        />
                                    )}
                                </Box>
                            </Botao>
                        );
                    })}
                </Box>
            </Cartao>

            <Modal visible={modalSenhaVisivel} transparent={true} animationType="slide">
                <Box flex={1} justifyContent="center" alignItems="center">
                    <Cartao variant="elevado" style={layout.modalCaixa}>
                        {mostrandoEsqueciSenha ? (
                            <>
                                <Texto variant="rotulo" marginBottom="m">Recuperar senha</Texto>
                                <FormularioRecuperarSenha
                                    empresa={dados?.empresa ?? ''}
                                    onVoltar={() => setMostrandoEsqueciSenha(false)}
                                    onEnviado={fecharModalSenha}
                                />
                            </>
                        ) : (
                            <>
                                <Texto variant="rotulo" marginBottom="m">Trocar senha</Texto>

                                <InputSenha
                                    placeholder="Senha atual"
                                    value={senhaAtual}
                                    onChangeText={setSenhaAtual}
                                    style={layout.campo}
                                />
                                <InputSenha
                                    placeholder="Nova senha"
                                    value={senhaNova}
                                    onChangeText={setSenhaNova}
                                    style={layout.campo}
                                />
                                <InputSenha
                                    placeholder="Confirmar nova senha"
                                    value={senhaConfirmar}
                                    onChangeText={setSenhaConfirmar}
                                    style={layout.campo}
                                />

                                <Botao
                                    variant="primario"
                                    onPress={salvarSenha}
                                    disabled={salvandoSenha}
                                    style={layout.botao}
                                >
                                    <Texto variant="botao" textAlign="center">
                                        {salvandoSenha ? 'Salvando...' : 'Confirmar'}
                                    </Texto>
                                </Botao>

                                <Botao
                                    variant="secundario"
                                    onPress={fecharModalSenha}
                                    style={layout.modalBotao}
                                >
                                    <Texto variant="botao" color="texto" textAlign="center">
                                        Cancelar
                                    </Texto>
                                </Botao>

                                <Botao
                                    variant="texto"
                                    onPress={() => setMostrandoEsqueciSenha(true)}
                                    style={layout.link}
                                >
                                    <Texto variant="link" textAlign="center">
                                        Esqueci minha senha
                                    </Texto>
                                </Botao>
                            </>
                        )}
                    </Cartao>
                </Box>
            </Modal>
        </TelaRolavel>
    );
}
