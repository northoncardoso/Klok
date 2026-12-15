import React, { useState, useEffect } from 'react';
import { Alert, Modal, StyleSheet } from 'react-native';

import { api, mensagemDeErro } from '../api';
import { Box, Botao, Campo, Cartao, TelaRolavel, Texto } from '../estilos';
import CardFuncionario from '../CardFuncionario';
import type { Funcionario } from '../types';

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
    busca: {
        width: '80%',
        alignSelf: 'center',
        marginBottom: 16,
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

type FuncionariosScreenProps = {
    token: string;
};

/**
 * Exibir a lista de funcionários com busca por nome, número ou email, mais o modal de cadastro.
 * Recebe a prop token, usada como credencial em todas as chamadas à API.
 */
export default function FuncionariosScreen({ token }: FuncionariosScreenProps) {
    const [modalVisivel, setModalVisivel] = useState(false);
    const [nomeNovo, setNomeNovo] = useState('');
    const [numeroNovo, setNumeroNovo] = useState('');
    const [emailNovo, setEmailNovo] = useState('');
    const [textoBusca, setTextoBusca] = useState('');
    const [listaFuncionarios, setListaFuncionarios] = useState<Funcionario[]>([]);

    useEffect(() => {
        carregarFuncionarios();
    }, [token]);

    /**
     * Buscar em GET /api/funcionarios a lista completa e guardar no estado.
     * Se falhar, mostra um Alert com a mensagem do servidor e mantém a lista anterior.
     */
    const carregarFuncionarios = async () => {
        try {
            const lista = await api.listarFuncionarios(token);
            setListaFuncionarios(lista);
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        }
    };

    /**
     * Enviar POST /api/funcionarios com nome, número e email, usando um nome padrão quando o campo vem vazio.
     * Ao concluir, recarrega a lista, fecha o modal e limpa os campos. Se der erro, o Alert mostra a mensagem
     * do servidor e o modal continua aberto. O botão não tem estado de carregando, então não bloqueia toque duplo.
     */
    const confirmarNovoFuncionario = async () => {
        const nome = nomeNovo.trim() || 'Nome do funcionario';
        const numero = numeroNovo.trim();
        const email = emailNovo.trim();
        try {
            await api.criarFuncionario({ nome, numero, email }, token);
            await carregarFuncionarios();
            setModalVisivel(false);
            setNomeNovo('');
            setNumeroNovo('');
            setEmailNovo('');
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        }
    };

    /**
     * Apagar o funcionário pelo id com DELETE em /api/funcionarios/{id} e recarregar a lista.
     * Se falhar, mostra um Alert com a mensagem do servidor e a lista segue como estava.
     */
    const deletarFuncionario = async (id: number) => {
        try {
            await api.deletarFuncionario(id, token);
            await carregarFuncionarios();
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        }
    };

    /**
     * Salvar as alterações do funcionário com PUT em /api/funcionarios/{id} e recarregar a lista.
     * Se falhar, mostra um Alert com a mensagem do servidor e o cartão volta ao valor anterior.
     */
    const editarFuncionario = async (id: number, nome: string, numero: string, email: string) => {
        try {
            await api.atualizarFuncionario(id, { nome, numero, email }, token);
            await carregarFuncionarios();
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        }
    };

    const listaFiltrada = listaFuncionarios.filter((f) =>
        f.nome.toLowerCase().includes(textoBusca.toLowerCase()) ||
        f.numero.toLowerCase().includes(textoBusca.toLowerCase()) ||
        f.email.toLowerCase().includes(textoBusca.toLowerCase())
    );

    return (
        <TelaRolavel contentContainerStyle={layout.conteudo}>
            <Botao
                variant="primario"
                onPress={() => setModalVisivel(true)}
                style={layout.botaoCriar}
            >
                <Texto variant="botao" textAlign="center">
                    Criar Novo Funcionario
                </Texto>
            </Botao>

            <Campo
                variant="busca"
                placeholder="Buscar funcionário..."
                value={textoBusca}
                onChangeText={setTextoBusca}
                style={layout.busca}
            />

            <Modal visible={modalVisivel} transparent={true} animationType="slide">
                <Box flex={1} justifyContent="center" alignItems="center">
                    <Cartao variant="elevado" style={layout.modalCaixa}>
                        <Texto variant="rotulo" marginBottom="s">
                            Novo Funcionário
                        </Texto>

                        <Campo
                            variant="padrao"
                            placeholder="Nome"
                            value={nomeNovo}
                            onChangeText={setNomeNovo}
                            style={layout.campo}
                        />
                        <Campo
                            variant="padrao"
                            placeholder="Número"
                            value={numeroNovo}
                            onChangeText={setNumeroNovo}
                            style={layout.campo}
                            keyboardType="phone-pad"
                        />
                        <Campo
                            variant="padrao"
                            placeholder="Email"
                            value={emailNovo}
                            onChangeText={setEmailNovo}
                            style={layout.campo}
                            keyboardType="email-address"
                        />

                        <Botao
                            variant="primario"
                            onPress={confirmarNovoFuncionario}
                            style={layout.botao}
                        >
                            <Texto variant="botao" textAlign="center">
                                Salvar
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

            {listaFiltrada.map(({ id, nome, numero, email }) => (
                <CardFuncionario
                    key={id}
                    id={id}
                    nomeInicial={nome}
                    numeroInicial={numero}
                    emailInicial={email}
                    aoDeletar={() => deletarFuncionario(id)}
                    aoEditar={(novoNome, novoNumero, novoEmail) =>
                        editarFuncionario(id, novoNome, novoNumero, novoEmail)
                    }
                />
            ))}
        </TelaRolavel>
    );
}
