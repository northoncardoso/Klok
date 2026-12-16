import React, { useState, useRef, useEffect } from 'react';
import {
    Modal,
    Animated,
    Dimensions,
    ActivityIndicator,
    Linking,
    Pressable,
    StyleSheet,
} from 'react-native';
import { useTheme } from '@shopify/restyle';

import {
    Botao,
    BotaoIcone,
    Box,
    BoxAnimado,
    Cartao,
    Linha,
    Tela,
    Texto,
} from './estilos';
import type { Tema } from './estilos';
import ProvedorTema, { usePreferenciaTema } from './tema';
import type { PreferenciaTema } from './tema-preferencia';
import HomeScreen from './screens/HomeScreen';
import FuncionariosScreen from './screens/FuncionariosScreen';
import CoordenadoresScreen from './screens/CoordenadoresScreen';
import SolicitacoesScreen from './screens/SolicitacoesScreen';
import CoordenadasScreen from './screens/CoordenadasScreen';
import PontoScreen from './screens/PontoScreen';
import RedefinirSenhaScreen from './screens/RedefinirSenhaScreen';
import UsuarioScreen from './screens/UsuarioScreen';
import { api, lerSessao, limparSessao, mensagemDeErro, salvarEmpresa, salvarSessao } from './api';
import type { Sessao } from './types';

type Tela =
    | 'Home'
    | 'Funcionarios'
    | 'Coordenadores'
    | 'Solicitacoes'
    | 'Coordenadas'
    | 'Bater o ponto'
    | 'Usuario';
type Portao =
    | { estado: 'carregando' }
    | { estado: 'pronto' }
    | { estado: 'erro'; mensagem: string };
type Redefinicao = { empresa: string; token: string };
type DadosTema = {
    preferenciaTema: PreferenciaTema;
    aoMudarTema: (preferencia: PreferenciaTema) => Promise<void>;
    tema: Tema;
};
type AcaoTema = (preferencia: PreferenciaTema) => Promise<void>;

const LARGURA_MENU = Dimensions.get('window').width * 0.7;

const layout = StyleSheet.create({
    barraSuperior: {
        height: 60,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 15,
        paddingTop: 10,
    },
    menuContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: 'row',
    },
    overlayFundo: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    overlayToque: {
        flex: 1,
    },
    menuLateral: {
        width: '70%',
        paddingTop: 60,
        paddingHorizontal: 20,
        height: '100%',
    },
    itemMenu: {
        paddingVertical: 15,
        alignItems: 'flex-start',
    },
    botaoAcao: {
        paddingVertical: 12,
        paddingHorizontal: 30,
        alignItems: 'center',
    },
    botaoModal: {
        paddingVertical: 10,
        paddingHorizontal: 10,
        marginTop: 10,
        alignItems: 'center',
    },
    modalContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalCaixa: {
        width: '90%',
    },
});

/**
 * Extrair empresa e token de redefinição da URL que abriu o app.
 *
 * @param {string} url URL recebida pelo deep link.
 * @returns {Redefinicao | null} Dados do link ou null quando falta o token.
 */
function parametrosDoLink(url: string): Redefinicao | null {
    const query = url.split('?')[1];
    if (!query) return null;

    const valores: Record<string, string> = {};
    for (const par of query.split('&')) {
        if (!par) continue;
        const [chave, valor = ''] = par.split('=');
        try {
            valores[decodeURIComponent(chave)] = decodeURIComponent(valor);
        } catch {
            valores[chave] = valor;
        }
    }

    if (!valores.token) return null;
    return { empresa: (valores.empresa || '').trim().toUpperCase(), token: valores.token };
}

/**
 * Ler o contexto de tema e entregar preferência, comando de troca e tokens ao conteúdo do app.
 *
 * @param {{ children: (dados: DadosTema) => React.ReactNode }} props Renderização com o tema resolvido.
 * @returns {JSX.Element} Conteúdo renderizado com os dados do tema.
 */
function ConsumidorTema({ children }: { children: (dados: DadosTema) => React.ReactNode }) {
    const { preferencia, aoMudarTema } = usePreferenciaTema();
    const tema = useTheme<Tema>();
    return <>{children({ preferenciaTema: preferencia, aoMudarTema, tema })}</>;
}

/**
 * Mostrar um item do menu lateral com o rótulo e a linha divisória do tema.
 *
 * @param {{ rotulo: string; onPress: () => void }} props Texto do item e ação de toque.
 * @returns {JSX.Element} Botão de texto seguido da linha divisória.
 */
function ItemMenu({ rotulo, onPress }: { rotulo: string; onPress: () => void }) {
    return (
        <>
            <Botao variant="texto" onPress={onPress} style={layout.itemMenu}>
                <Texto variant="corpo">{rotulo}</Texto>
            </Botao>
            <Linha />
        </>
    );
}

/**
 * Resolver a raiz do app: portão de carga da sessão, login, menu lateral e troca de telas.
 *
 * Enquanto a sessão gravada é lida, mostra o indicador de carga ou a tela de erro com
 * botão de tentar novamente. Sem sessão, entrega a HomeScreen; com sessão, libera o menu
 * lateral e as telas de ponto, funcionários, coordenadores, solicitações e usuário. O menu
 * de coordenador mostra o contador de pedidos pendentes, e o estado da sessão é mantido
 * aqui e regravado no SecureStore quando o nome muda.
 *
 * @returns {JSX.Element} Árvore da tela atual ou do portão.
 */
export default function App() {
    const [telaAtual, setTelaAtual] = useState<Tela>('Home');
    const [menuVisivel, setMenuVisivel] = useState(false);
    const [sessao, setSessao] = useState<Sessao | null>(null);
    const [modalSairVisivel, setModalSairVisivel] = useState(false);
    const [redefinicao, setRedefinicao] = useState<Redefinicao | null>(null);
    const [portao, setPortao] = useState<Portao>({ estado: 'carregando' });
    const [pendentes, setPendentes] = useState(0);

    const posicaoMenu = useRef(new Animated.Value(-LARGURA_MENU)).current;
    const opacidadeOverlay = useRef(new Animated.Value(0)).current;

    /** Ler a sessão gravada e abrir direto no ponto, ou marcar o portão como pronto ou com erro. */
    const carregarSessao = async () => {
        setPortao({ estado: 'carregando' });
        try {
            const s = await lerSessao();
            if (s) {
                setSessao(s);
                setTelaAtual('Bater o ponto');
            }
            setPortao({ estado: 'pronto' });
        } catch (e) {
            setPortao({ estado: 'erro', mensagem: mensagemDeErro(e) });
        }
    };

    useEffect(() => {
        /** Aplicar a URL recebida: gravar a empresa e abrir a tela de redefinição. */
        const aplicarLink = (url?: string | null) => {
            if (!url) return;
            const dados = parametrosDoLink(url);
            if (!dados) return;
            if (dados.empresa) salvarEmpresa(dados.empresa);
            setRedefinicao(dados);
        };
        Linking.getInitialURL().then(aplicarLink);
        const sub = Linking.addEventListener('url', ({ url }) => aplicarLink(url));
        return () => sub.remove();
    }, []);

    useEffect(() => {
        carregarSessao();
    }, []);

    /** Buscar o total de solicitações pendentes, zerando para funcionário ou em caso de falha. */
    const atualizarContagemSolicitacoes = async () => {
        if (!sessao || sessao.tipo !== 'coordenador') {
            setPendentes(0);
            return;
        }
        try {
            setPendentes((await api.contarSolicitacoes(sessao.token)).pendentes);
        } catch {
            setPendentes(0);
        }
    };

    useEffect(() => {
        void atualizarContagemSolicitacoes();
    }, [sessao?.token, sessao?.tipo]);

    /** Recarregar a sessão depois da falha no portão. */
    const tentarNovamente = () => {
        carregarSessao();
    };

    /** Atualizar a contagem e animar a entrada do menu lateral com o fundo escurecido. */
    const abrirMenu = () => {
        void atualizarContagemSolicitacoes();
        setMenuVisivel(true);
        Animated.parallel([
            Animated.timing(posicaoMenu, { toValue: 0, duration: 250, useNativeDriver: true }),
            Animated.timing(opacidadeOverlay, { toValue: 1, duration: 250, useNativeDriver: true }),
        ]).start();
    };

    /** Animar a saída do menu e só desmontar quando a animação termina. */
    const fecharMenu = () => {
        Animated.parallel([
            Animated.timing(posicaoMenu, { toValue: -LARGURA_MENU, duration: 200, useNativeDriver: true }),
            Animated.timing(opacidadeOverlay, { toValue: 0, duration: 200, useNativeDriver: true }),
        ]).start(() => setMenuVisivel(false));
    };

    /** Apagar a sessão do SecureStore e voltar para a HomeScreen deslogada. */
    const confirmarSaida = async () => {
        setModalSairVisivel(false);
        await limparSessao();
        setSessao(null);
        setTelaAtual('Home');
        fecharMenu();
    };

    /** Trocar a tela atual, recarregar o contador ao entrar em Solicitações e fechar o menu. */
    const irPara = (tela: Tela) => {
        if (tela === 'Solicitacoes') void atualizarContagemSolicitacoes();
        setTelaAtual(tela);
        fecharMenu();
    };

    /** Trocar o nome na sessão em memória e regravar a sessão no SecureStore. */
    const atualizarNomeSessao = (nome: string) => {
        setSessao((atual) => {
            if (!atual) return atual;
            const nova = { ...atual, nome };
            salvarSessao(nova);
            return nova;
        });
    };

    /** Limpar o link de redefinição e a sessão, voltando para a HomeScreen. */
    const aoConcluirRedefinicao = async () => {
        setRedefinicao(null);
        await limparSessao();
        setSessao(null);
        setTelaAtual('Home');
    };

    /** Guardar a sessão devolvida pelo login e abrir a tela de ponto. */
    const entrarComSessao = (dados: Sessao) => {
        setSessao(dados);
        setTelaAtual('Bater o ponto');
    };

    /** Escolher o que renderizar: redefinição de senha, login sem sessão ou a tela do menu. */
    const renderizarTela = (preferenciaTema: PreferenciaTema, aoMudarTema: AcaoTema) => {
        if (redefinicao) {
            return (
                <RedefinirSenhaScreen
                    empresa={redefinicao.empresa}
                    token={redefinicao.token}
                    aoConcluir={aoConcluirRedefinicao}
                />
            );
        }

        if (!sessao) {
            return <HomeScreen aoEntrar={entrarComSessao} />;
        }

        switch (telaAtual) {
            case 'Home':
                return (
                    <Tela alignItems="center" justifyContent="center">
                        <Texto variant="titulo" textAlign="center">
                            Bem-vindo(a), {sessao.nome}
                        </Texto>
                        <Texto variant="corpo" color="textoSuave" marginTop="s">
                            Use o menu para navegar.
                        </Texto>
                    </Tela>
                );
            case 'Funcionarios':
                return sessao.tipo === 'coordenador' ? (
                    <FuncionariosScreen token={sessao.token} />
                ) : null;
            case 'Coordenadores':
                return sessao.tipo === 'coordenador' ? (
                    <CoordenadoresScreen token={sessao.token} />
                ) : null;
            case 'Solicitacoes':
                return sessao.tipo === 'coordenador' ? (
                    <SolicitacoesScreen
                        token={sessao.token}
                        aoAtualizarContagem={atualizarContagemSolicitacoes}
                    />
                ) : null;
            case 'Bater o ponto':
                return <PontoScreen token={sessao.token} />;
            case 'Coordenadas':
                return sessao.tipo === 'coordenador' ? <CoordenadasScreen token={sessao.token} /> : null;
            case 'Usuario':
                return (
                    <UsuarioScreen
                        token={sessao.token}
                        aoAtualizarNome={atualizarNomeSessao}
                        preferenciaTema={preferenciaTema}
                        aoMudarTema={aoMudarTema}
                    />
                );
            default:
                return null;
        }
    };

    /** Renderizar o portão ou o app com o menu lateral e o modal de saída no tema resolvido. */
    const renderizarConteudo = (preferenciaTema: PreferenciaTema, aoMudarTema: AcaoTema, tema: Tema) => {
        if (portao.estado === 'carregando') {
            return (
                <Tela alignItems="center" justifyContent="center">
                    <ActivityIndicator size="large" color={tema.colors.primaria} />
                </Tela>
            );
        }

        if (portao.estado === 'erro') {
            return (
                <Tela alignItems="center" justifyContent="center" padding="l">
                    <Texto variant="subtitulo" color="texto" textAlign="center" marginBottom="s">
                        Não foi possível falar com o servidor
                    </Texto>
                    <Texto variant="corpo" color="textoSuave" textAlign="center" marginBottom="l">
                        {portao.mensagem}
                    </Texto>
                    <Botao variant="primario" onPress={tentarNovamente} style={layout.botaoAcao}>
                        <Texto variant="botao" textAlign="center">
                            Tentar novamente
                        </Texto>
                    </Botao>
                </Tela>
            );
        }

        return (
            <Tela>
                <Box style={layout.barraSuperior} backgroundColor="primaria">
                    <BotaoIcone
                        nome="menu"
                        tamanho={26}
                        cor="primariaTexto"
                        acessibilidade="Abrir menu"
                        onPress={abrirMenu}
                        hitSlop={{ top: 10, bottom: 30, left: 10, right: 10 }}
                    />
                    <Texto variant="rotulo" color="primariaTexto" marginLeft="s">
                        Klok
                    </Texto>
                </Box>

                <Box flex={1}>{renderizarTela(preferenciaTema, aoMudarTema)}</Box>

                {menuVisivel && (
                    <Box style={layout.menuContainer}>
                        <BoxAnimado
                            testID="menu-overlay"
                            style={[layout.overlayFundo, { opacity: opacidadeOverlay }]}
                        >
                            <Pressable style={layout.overlayToque} onPress={fecharMenu} />
                        </BoxAnimado>

                        <BoxAnimado
                            testID="menu-lateral"
                            backgroundColor="superficie"
                            style={[layout.menuLateral, { transform: [{ translateX: posicaoMenu }] }]}
                        >
                            <Texto variant="subtitulo" color="texto" marginBottom="m">
                                Menu
                            </Texto>

                            {sessao && (
                                <Texto variant="corpo" color="textoSuave" marginBottom="s">
                                    {sessao.nome}
                                </Texto>
                            )}

                            <ItemMenu rotulo="Início" onPress={() => irPara('Home')} />

                            {sessao?.tipo === 'coordenador' && (
                                <ItemMenu rotulo="Funcionários" onPress={() => irPara('Funcionarios')} />
                            )}

                            {sessao?.tipo === 'coordenador' && (
                                <ItemMenu rotulo="Coordenadores" onPress={() => irPara('Coordenadores')} />
                            )}

                            {sessao?.tipo === 'coordenador' && (
                                <ItemMenu
                                    rotulo={pendentes > 0 ? `Solicitações (${pendentes})` : 'Solicitações'}
                                    onPress={() => irPara('Solicitacoes')}
                                />
                            )}

                            {sessao?.tipo === 'coordenador' && (
                                <ItemMenu
                                    rotulo="Configuração de Coordenadas"
                                    onPress={() => irPara('Coordenadas')}
                                />
                            )}

                            {sessao && <ItemMenu rotulo="Bater o ponto" onPress={() => irPara('Bater o ponto')} />}

                            {sessao && <ItemMenu rotulo="Usuário" onPress={() => irPara('Usuario')} />}

                            {sessao && <ItemMenu rotulo="Sair" onPress={() => setModalSairVisivel(true)} />}
                        </BoxAnimado>
                    </Box>
                )}

                <Modal visible={modalSairVisivel} transparent={true} animationType="fade">
                    <BoxAnimado style={layout.modalContainer}>
                        <Cartao testID="modal-sair" variant="elevado" style={layout.modalCaixa}>
                            <Texto variant="subtitulo" color="texto" textAlign="center" marginBottom="m">
                                Tem certeza que deseja sair?
                            </Texto>

                            <Botao variant="perigo" onPress={confirmarSaida} style={layout.botaoModal}>
                                <Texto variant="botao" color="superficie" textAlign="center">
                                    Sim, sair
                                </Texto>
                            </Botao>

                            <Botao
                                variant="secundario"
                                onPress={() => setModalSairVisivel(false)}
                                style={layout.botaoModal}
                            >
                                <Texto variant="botao" color="texto" textAlign="center">
                                    Cancelar
                                </Texto>
                            </Botao>
                        </Cartao>
                    </BoxAnimado>
                </Modal>
            </Tela>
        );
    };

    return (
        <ProvedorTema>
            <ConsumidorTema>
                {({ preferenciaTema, aoMudarTema, tema }) =>
                    renderizarConteudo(preferenciaTema, aoMudarTema, tema)
                }
            </ConsumidorTema>
        </ProvedorTema>
    );
}
