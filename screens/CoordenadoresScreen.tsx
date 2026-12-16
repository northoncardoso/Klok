import React, { useEffect, useState } from 'react';
import { Alert, Modal, StyleSheet } from 'react-native';

import { api, mensagemDeErro } from '../api';
import { Box, Botao, Campo, Cartao, TelaRolavel, Texto } from '../estilos';
import InputSenha from '../InputSenha';
import type { Coordenador } from '../types';

const layout = StyleSheet.create({
    conteudo: {
        paddingBottom: 24,
    },
    botaoCriar: {
        alignSelf: 'center',
        marginVertical: 24,
        paddingVertical: 12,
        paddingHorizontal: 20,
    },
    modalCaixa: {
        width: '90%',
    },
    campo: {
        marginBottom: 10,
    },
    botao: {
        marginTop: 10,
    },
});

type CoordenadoresScreenProps = {
    token: string;
};

/**
 * Exibir a lista de coordenadores da empresa junto do modal de criação de um novo.
 * Recebe a prop token, usada como credencial em todas as chamadas à API.
 */
export default function CoordenadoresScreen({ token }: CoordenadoresScreenProps) {
    const [lista, setLista] = useState<Coordenador[]>([]);
    const [modalVisivel, setModalVisivel] = useState(false);
    const [usuario, setUsuario] = useState('');
    const [senha, setSenha] = useState('');
    const [nome, setNome] = useState('');
    const [email, setEmail] = useState('');
    const [numero, setNumero] = useState('');
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        carregar();
    }, [token]);

    /**
     * Buscar em GET /api/coordenadores a lista da empresa e guardar no estado.
     * Se falhar, mostra um Alert com a mensagem do servidor e mantém a lista anterior.
     */
    const carregar = async () => {
        try {
            setLista(await api.listarCoordenadores(token));
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        }
    };

    /**
     * Zerar os cinco campos do formulário depois da criação ou do cancelamento.
     */
    const limparFormulario = () => {
        setUsuario('');
        setSenha('');
        setNome('');
        setEmail('');
        setNumero('');
    };

    /**
     * Conferir os campos obrigatórios e enviar POST /api/coordenadores para criar o coordenador.
     * Enquanto salva, o botão fica desabilitado com o texto "Salvando...", o que barra toque duplo.
     * Ao concluir, recarrega a lista, fecha o modal e limpa o formulário. Se der erro, o Alert mostra
     * a mensagem do servidor e o modal continua aberto com os dados digitados.
     */
    const criar = async () => {
        if (!usuario.trim() || !senha || !email.trim() || !numero.trim()) {
            Alert.alert('Atenção', 'Preencha usuário, senha, email e número.');
            return;
        }
        setSalvando(true);
        try {
            await api.criarCoordenador(
                {
                    usuario: usuario.trim(),
                    senha,
                    nome: nome.trim(),
                    email: email.trim(),
                    numero: numero.trim(),
                },
                token
            );
            await carregar();
            setModalVisivel(false);
            limparFormulario();
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setSalvando(false);
        }
    };

    return (
        <TelaRolavel contentContainerStyle={layout.conteudo}>
            <Botao
                variant="primario"
                onPress={() => setModalVisivel(true)}
                style={layout.botaoCriar}
            >
                <Texto variant="botao" textAlign="center">
                    Criar Novo Coordenador
                </Texto>
            </Botao>

            {lista.map((coordenador) => (
                <Cartao
                    key={coordenador.id}
                    variant="elevado"
                    marginHorizontal="m"
                    marginTop="s"
                >
                    <Texto variant="rotulo">{coordenador.nome}</Texto>
                    <Texto variant="legenda">@{coordenador.usuario}</Texto>
                    {!!coordenador.email && <Texto variant="legenda">{coordenador.email}</Texto>}
                    {!!coordenador.numero && <Texto variant="legenda">{coordenador.numero}</Texto>}
                </Cartao>
            ))}

            <Modal visible={modalVisivel} transparent={true} animationType="slide">
                <Box flex={1} justifyContent="center" alignItems="center">
                    <Cartao variant="elevado" style={layout.modalCaixa}>
                        <Texto variant="rotulo" marginBottom="s">
                            Novo Coordenador
                        </Texto>

                        <Campo
                            variant="padrao"
                            placeholder="Usuário"
                            value={usuario}
                            onChangeText={setUsuario}
                            style={layout.campo}
                            autoCapitalize="none"
                            autoCorrect={false}
                        />
                        <InputSenha
                            placeholder="Senha"
                            value={senha}
                            onChangeText={setSenha}
                            style={layout.campo}
                        />
                        <Campo
                            variant="padrao"
                            placeholder="Nome"
                            value={nome}
                            onChangeText={setNome}
                            style={layout.campo}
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
                        <Campo
                            variant="padrao"
                            placeholder="Número"
                            value={numero}
                            onChangeText={setNumero}
                            style={layout.campo}
                            keyboardType="phone-pad"
                        />

                        <Botao
                            variant="primario"
                            onPress={criar}
                            disabled={salvando}
                            style={layout.botao}
                        >
                            <Texto variant="botao" textAlign="center">
                                {salvando ? 'Salvando...' : 'Salvar'}
                            </Texto>
                        </Botao>

                        <Botao
                            variant="secundario"
                            onPress={() => setModalVisivel(false)}
                            style={layout.botao}
                        >
                            <Texto variant="botao" color="texto" textAlign="center">
                                Cancelar
                            </Texto>
                        </Botao>
                    </Cartao>
                </Box>
            </Modal>
        </TelaRolavel>
    );
}
