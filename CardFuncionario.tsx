import React, { useState } from 'react';
import { Modal, StyleSheet } from 'react-native';

import {
    Botao,
    BotaoIcone,
    Box,
    Campo,
    Cartao,
    Icone,
    Linha,
    Texto,
} from './estilos';

type CardFuncionarioProps = {
    id: number;
    nomeInicial: string;
    numeroInicial: string;
    emailInicial: string;
    aoDeletar: () => void;
    aoEditar: (nome: string, numero: string, email: string) => void;
};

type TipoModal = "delete" | "editar" | "links";

const layout = StyleSheet.create({
    campo: {
        marginBottom: 10,
    },
    botao: {
        marginTop: 10,
    },
    modal: {
        width: '90%',
    },
    avatar: {
        width: 70,
        height: 70,
    },
    lixeira: {
        padding: 4,
    },
});

/**
 * Mostrar o cartão de um funcionário com os três modais de deletar, editar e links.
 *
 * As props com sufixo Inicial alimentam os campos de edição, e `aoEditar` e
 * `aoDeletar` avisam a tela de Funcionários para que ela fale com a API. O restante,
 * aberto e fechado de modal, fica todo dentro do componente. O modal de links ainda
 * é local, com os campos de LinkedIn, GitHub e portfólio só na memória da tela.
 *
 * @param {CardFuncionarioProps} props Identificador, dados iniciais e callbacks de edição e exclusão.
 * @returns {JSX.Element} Cartão do funcionário com modal e ações.
 */
function CardFuncionario({ id, nomeInicial, numeroInicial, emailInicial, aoDeletar, aoEditar }: CardFuncionarioProps) {

    const [modalVisivel, setModalVisivel] = useState(false);
    const [tipoModal, setTipoModal] = useState<TipoModal | "">("");
    const [nomeFuncionario, setNomeFuncionario] = useState(nomeInicial);
    const [numero, setNumero] = useState(numeroInicial);
    const [emailFuncionario, setEmailFuncionario] = useState(emailInicial);

    const [linkedin, setLinkedin] = useState("");
    const [github, setGitHub] = useState("");
    const [portfolio, setPortfolio] = useState("");

    const [editandoLinks, setEditandoLinks] = useState(false);

    /** Abrir o modal já no tipo pedido. */
    const abrirModal = (tipoDoModal: TipoModal) => {
        setModalVisivel(true);
        setTipoModal(tipoDoModal);
    };

    /** Fechar o modal e limpar o tipo e o modo de edição de links. */
    const fecharModal = () => {
        setModalVisivel(false);
        setTipoModal("");
        setEditandoLinks(false);
    };

    /** Repassar a exclusão para o pai e fechar o modal. */
    const deletarFuncionario = () => {
        aoDeletar();
        fecharModal();
    };

    /** Enviar a edição com campos vazios caindo no valor inicial e fechar o modal. */
    const salvarEdicao = () => {
        const nome = nomeFuncionario.trim() || nomeInicial;
        const numeroFinal = numero.trim() || numeroInicial;
        const email = emailFuncionario.trim() || emailInicial;

        aoEditar(nome, numeroFinal, email);
        fecharModal();
    };

    /** Montar o conteúdo do modal conforme o tipo aberto, devolvendo null quando não há tipo. */
    const renderizarTipoModal = () => {
        switch (tipoModal) {

            case "delete":
                return (
                    <Box>
                        <Texto variant="corpo">Tem certeza que deseja deletar?</Texto>
                        <Botao
                            variant="perigo"
                            onPress={deletarFuncionario}
                            style={layout.botao}
                        >
                            <Texto variant="botao" color="superficie" textAlign="center">
                                Sim, deletar
                            </Texto>
                        </Botao>
                    </Box>
                );

            case "editar":
                return (
                    <Box>
                        <Texto variant="rotulo" marginBottom="s">Editar Informacoes</Texto>
                        <Campo
                            variant="padrao"
                            placeholder="Nome"
                            value={nomeFuncionario}
                            onChangeText={setNomeFuncionario}
                            style={layout.campo}
                            keyboardType="default"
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
                            value={emailFuncionario}
                            onChangeText={setEmailFuncionario}
                            style={layout.campo}
                            keyboardType="email-address"
                        />
                        <Botao
                            variant="primario"
                            onPress={salvarEdicao}
                            style={layout.botao}
                        >
                            <Texto variant="botao" textAlign="center">Salvar</Texto>
                        </Botao>
                    </Box>
                );

            case "links":
                return (
                    <Box>
                        <Texto variant="corpo" marginBottom="s">
                            Links relacionados ao funcionario:
                        </Texto>

                        {editandoLinks ? (
                            <>
                                <Campo
                                    variant="padrao"
                                    placeholder="LinkedIn"
                                    value={linkedin}
                                    onChangeText={setLinkedin}
                                    style={layout.campo}
                                    keyboardType="url"
                                />
                                <Campo
                                    variant="padrao"
                                    placeholder="GitHub"
                                    value={github}
                                    onChangeText={setGitHub}
                                    style={layout.campo}
                                    keyboardType="url"
                                />
                                <Campo
                                    variant="padrao"
                                    placeholder="Portfolio"
                                    value={portfolio}
                                    onChangeText={setPortfolio}
                                    style={layout.campo}
                                    keyboardType="url"
                                />
                            </>
                        ) : (
                            <>
                                <Texto variant="legenda">- LinkedIn: {linkedin || "(nao informado)"}</Texto>
                                <Texto variant="legenda">- GitHub: {github || "(nao informado)"}</Texto>
                                <Texto variant="legenda">- Portfolio: {portfolio || "(nao informado)"}</Texto>
                            </>
                        )}

                        <Botao
                            variant="primario"
                            onPress={() => setEditandoLinks(!editandoLinks)}
                            style={layout.botao}
                        >
                            <Texto variant="botao" textAlign="center">
                                {editandoLinks ? "Salvar Links" : "Editar Links"}
                            </Texto>
                        </Botao>
                    </Box>
                );

            default:
                return null;
        }
    };

    return (
        <Box>
            <Modal visible={modalVisivel} transparent={true} animationType="slide">
                <Box flex={1} justifyContent="center" alignItems="center">
                    <Cartao variant="elevado" style={layout.modal}>
                        {renderizarTipoModal()}
                        <Botao
                            variant="secundario"
                            onPress={fecharModal}
                            style={layout.botao}
                        >
                            <Texto variant="botao" color="texto" textAlign="center">
                                Fechar
                            </Texto>
                        </Botao>
                    </Cartao>
                </Box>
            </Modal>

            <Cartao variant="elevado" width="90%" alignSelf="center" margin="m">
                <Box flexDirection="row" alignItems="center" justifyContent="space-around">
                    <Box
                        style={layout.avatar}
                        borderRadius="circulo"
                        backgroundColor="fundo"
                        alignItems="center"
                        justifyContent="center"
                    >
                        <Icone nome="person" tamanho={36} cor="textoSuave" />
                    </Box>

                    <Box flex={1} marginLeft="s" justifyContent="center">
                        <Texto variant="rotulo">{nomeFuncionario}</Texto>
                        <Texto variant="legenda">-- {numero}</Texto>
                        <Texto variant="legenda">-- {emailFuncionario}</Texto>
                    </Box>
                </Box>

                <Linha marginVertical="s" marginHorizontal="s" />

                <Box flexDirection="row" justifyContent="space-around" alignItems="center">
                    <BotaoIcone
                        nome="trash-outline"
                        cor="erro"
                        acessibilidade="Deletar funcionário"
                        onPress={() => abrirModal("delete")}
                        style={layout.lixeira}
                    />
                    <Botao variant="texto" onPress={() => abrirModal("editar")}>
                        <Texto variant="rotulo" color="primaria">Editar</Texto>
                    </Botao>
                    <Botao variant="texto" onPress={() => abrirModal("links")}>
                        <Texto variant="rotulo" color="primaria">Link</Texto>
                    </Botao>
                </Box>
            </Cartao>
        </Box>
    );
}

export default CardFuncionario;
