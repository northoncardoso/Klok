import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet } from 'react-native';
import { useTheme } from '@shopify/restyle';

import { api, mensagemDeErro } from '../api';
import {
    Botao,
    BotaoIcone,
    Box,
    Campo,
    Cartao,
    Icone,
    Tela,
    TelaRolavel,
    Texto,
} from '../estilos';
import type { Tema } from '../estilos';
import { obterCoordenada } from '../localizacao';
import type { MotivoFalha } from '../localizacao';
import type { Local, PedidoLocal, PedidoLocalCriar } from '../types';

const layout = StyleSheet.create({
    conteudo: {
        paddingBottom: 24,
    },
    cabecalho: {
        paddingHorizontal: 16,
        paddingTop: 12,
    },
    botaoNovo: {
        marginTop: 12,
        paddingVertical: 10,
    },
    linhaBotao: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    vazio: {
        marginTop: 24,
    },
    modalCaixa: {
        width: '90%',
    },
    campo: {
        marginBottom: 10,
    },
    botaoLocalizacao: {
        marginBottom: 8,
        paddingVertical: 10,
    },
    botao: {
        marginTop: 10,
    },
});

type CoordenadasScreenProps = {
    token: string;
};

type Modo = 'criar' | 'editar';

const ROTULO_TIPO: Record<PedidoLocal['tipo'], string> = {
    criar: 'criação',
    editar: 'edição',
    excluir: 'exclusão',
};

/**
 * Traduzir o motivo da falha de localização para o texto do aviso.
 *
 * @param {MotivoFalha} motivo Motivo devolvido por obterCoordenada.
 * @returns {string} Frase para o usuário.
 */
function textoDoMotivo(motivo: MotivoFalha): string {
    if (motivo === 'servico') return 'Ative o serviço de localização do aparelho.';
    if (motivo === 'permissao') return 'Permita o acesso à localização do aparelho.';
    if (motivo === 'precisao') return 'Ative a localização precisa do aparelho.';
    return 'Não foi possível ler o sinal do GPS. Tente de novo.';
}

/**
 * Formatar coordenada com cinco casas decimais para a tabela de perímetros.
 *
 * @param {number} valor Latitude ou longitude.
 * @returns {string} Valor formatado.
 */
function formatarCoordenada(valor: number): string {
    return Number(valor).toFixed(5);
}

/**
 * Exibir os perímetros da empresa e enviar pedidos de criação, edição e exclusão.
 *
 * A tela é restrita ao coordenador no menu. Toda ação gera pedido pendente, que
 * só altera o perímetro vigente depois da aprovação do administrador.
 *
 * @param {CoordenadasScreenProps} props Token do coordenador logado.
 * @returns {JSX.Element} Lista de perímetros e modal de criação ou edição.
 */
export default function CoordenadasScreen({ token }: CoordenadasScreenProps) {
    const tema = useTheme<Tema>();
    const [locais, setLocais] = useState<Local[]>([]);
    const [pendentes, setPendentes] = useState<PedidoLocal[]>([]);
    const [carregando, setCarregando] = useState(true);

    const [modalVisivel, setModalVisivel] = useState(false);
    const [modo, setModo] = useState<Modo>('criar');
    const [localEditando, setLocalEditando] = useState<Local | null>(null);
    const [nome, setNome] = useState('');
    const [raio, setRaio] = useState('150');
    const [latitude, setLatitude] = useState('');
    const [longitude, setLongitude] = useState('');
    const [lendoGps, setLendoGps] = useState(false);
    const [enviando, setEnviando] = useState(false);

    useEffect(() => {
        carregar();
    }, [token]);

    /**
     * Buscar em GET /api/locais os perímetros ativos e os pedidos pendentes.
     * Se falhar, mostra um Alert e mantém a lista anterior.
     */
    const carregar = async () => {
        setCarregando(true);
        try {
            const dados = await api.listarLocais(token);
            setLocais(Array.isArray(dados?.locais) ? dados.locais : []);
            setPendentes(Array.isArray(dados?.pendentes) ? dados.pendentes : []);
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setCarregando(false);
        }
    };

    /** Limpar os campos e abrir o modal no modo de criação. */
    const abrirCriacao = () => {
        setModo('criar');
        setLocalEditando(null);
        setNome('');
        setRaio('150');
        setLatitude('');
        setLongitude('');
        setModalVisivel(true);
    };

    /**
     * Preencher o modal com os valores do perímetro escolhido e abrir no modo de edição.
     *
     * @param {Local} local Perímetro selecionado.
     */
    const abrirEdicao = (local: Local) => {
        setModo('editar');
        setLocalEditando(local);
        setNome(local.nome);
        setRaio(String(local.raioMetros));
        setLatitude(String(local.latitude));
        setLongitude(String(local.longitude));
        setModalVisivel(true);
    };

    /** Fechar o modal sem enviar pedido. */
    const fecharModal = () => {
        if (enviando) return;
        setModalVisivel(false);
    };

    /**
     * Ler a coordenada atual do aparelho e preencher os campos de latitude e longitude.
     * O coordenador deve estar na sede para o valor sair correto.
     */
    const usarLocalizacaoAtual = async () => {
        setLendoGps(true);
        try {
            const coordenada = await obterCoordenada();
            if ('motivo' in coordenada) {
                Alert.alert('Localização indisponível', textoDoMotivo(coordenada.motivo));
                return;
            }
            setLatitude(String(coordenada.latitude));
            setLongitude(String(coordenada.longitude));
        } finally {
            setLendoGps(false);
        }
    };

    /**
     * Enviar o pedido para a API, recarregar a lista e fechar o modal.
     *
     * @param {PedidoLocalCriar} dados Pedido de criação, edição ou exclusão.
     */
    const salvarPedido = async (dados: PedidoLocalCriar) => {
        setEnviando(true);
        try {
            await api.pedirLocal(dados, token);
            await carregar();
            setModalVisivel(false);
            Alert.alert(
                'Pedido enviado',
                'O pedido aguarda a aprovação do administrador. O perímetro atual continua valendo até lá.'
            );
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setEnviando(false);
        }
    };

    /** Validar o formulário e pedir confirmação antes de enviar o pedido. */
    const confirmarSalvar = () => {
        const nomeLimpo = nome.trim();
        const numeroRaio = Number(raio);
        const lat = Number(latitude.replace(',', '.'));
        const lon = Number(longitude.replace(',', '.'));

        if (!nomeLimpo) {
            Alert.alert('Atenção', 'Informe o nome do perímetro.');
            return;
        }
        if (!Number.isInteger(numeroRaio) || numeroRaio < 100 || numeroRaio > 150) {
            Alert.alert('Atenção', 'O raio precisa ficar entre 100 e 150 metros.');
            return;
        }
        if (
            !latitude.trim() ||
            !longitude.trim() ||
            !Number.isFinite(lat) ||
            lat < -90 ||
            lat > 90 ||
            !Number.isFinite(lon) ||
            lon < -180 ||
            lon > 180
        ) {
            Alert.alert('Atenção', 'Informe latitude e longitude válidas.');
            return;
        }

        const dados: PedidoLocalCriar =
            modo === 'criar'
                ? { tipo: 'criar', nome: nomeLimpo, latitude: lat, longitude: lon, raioMetros: numeroRaio }
                : {
                      tipo: 'editar',
                      localId: localEditando?.id ?? null,
                      nome: nomeLimpo,
                      latitude: lat,
                      longitude: lon,
                      raioMetros: numeroRaio,
                  };

        Alert.alert(
            'Confirmar pedido',
            `Enviar pedido de ${modo === 'criar' ? 'criação' : 'edição'} do perímetro ${nomeLimpo}? A alteração só vale depois da aprovação do administrador.`,
            [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Enviar', onPress: () => void salvarPedido(dados) },
            ]
        );
    };

    /**
     * Pedir confirmação e enviar o pedido de exclusão do perímetro escolhido.
     *
     * @param {Local} local Perímetro que será removido depois da aprovação.
     */
    const confirmarExclusao = (local: Local) => {
        Alert.alert(
            'Excluir perímetro',
            `Enviar pedido de exclusão do perímetro ${local.nome}? O local continua valendo até a aprovação do administrador.`,
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Enviar pedido',
                    style: 'destructive',
                    onPress: () =>
                        void salvarPedido({
                            tipo: 'excluir',
                            localId: local.id,
                            nome: local.nome,
                            latitude: local.latitude,
                            longitude: local.longitude,
                            raioMetros: local.raioMetros,
                        }),
                },
            ]
        );
    };

    /**
     * Descobrir o pedido pendente de um perímetro, para mostrar a situação no cartão.
     *
     * @param {number} localId Identificador do perímetro.
     * @returns {PedidoLocal | undefined} Pedido pendente do local, quando existir.
     */
    const pedidoDoLocal = (localId: number): PedidoLocal | undefined =>
        pendentes.find((pedido) => pedido.localId === localId);

    const pedidoDeCriacao = pendentes.find((pedido) => pedido.tipo === 'criar');

    if (carregando) {
        return (
            <Tela alignItems="center" justifyContent="center">
                <ActivityIndicator size="large" color={tema.colors.primaria} />
            </Tela>
        );
    }

    return (
        <TelaRolavel contentContainerStyle={layout.conteudo}>
            <Box style={layout.cabecalho}>
                <Texto variant="legenda">
                    Os perímetros definem onde a batida de ponto é considerada dentro da empresa. Toda alteração
                    passa pela aprovação do administrador.
                </Texto>

                <Botao
                    variant="primario"
                    onPress={abrirCriacao}
                    style={layout.botaoNovo}
                >
                    <Box style={layout.linhaBotao}>
                        <Icone nome="add" tamanho={22} cor="primariaTexto" />
                        <Texto variant="botao" marginLeft="s">
                            Novo perímetro
                        </Texto>
                    </Box>
                </Botao>

                {pedidoDeCriacao && (
                    <Box
                        backgroundColor="avisoFundo"
                        padding="m"
                        marginTop="s"
                    >
                        <Texto variant="rotulo" color="avisoTexto">
                            Pedido de criação pendente
                        </Texto>
                        <Texto variant="corpo" color="avisoTexto">
                            {pedidoDeCriacao.nome}
                        </Texto>
                    </Box>
                )}
            </Box>

            {locais.length === 0 ? (
                <Texto variant="legenda" textAlign="center" style={layout.vazio}>
                    Nenhum perímetro cadastrado.
                </Texto>
            ) : (
                locais.map((local) => {
                    const pendente = pedidoDoLocal(local.id);
                    return (
                        <Cartao
                            key={local.id}
                            variant="elevado"
                            marginHorizontal="m"
                            marginTop="s"
                        >
                            <Box flexDirection="row" alignItems="center">
                                <Box flex={1}>
                                    <Texto variant="rotulo">{local.nome}</Texto>
                                    <Texto variant="legenda">
                                        {formatarCoordenada(local.latitude)}, {formatarCoordenada(local.longitude)}
                                    </Texto>
                                    <Texto variant="legenda">Raio de {local.raioMetros} metros</Texto>
                                </Box>

                                <BotaoIcone
                                    nome="pencil"
                                    tamanho={22}
                                    cor="primariaSuave"
                                    acessibilidade={`Editar ${local.nome}`}
                                    onPress={() => abrirEdicao(local)}
                                />

                                <BotaoIcone
                                    nome="trash"
                                    tamanho={22}
                                    cor="erro"
                                    acessibilidade={`Excluir ${local.nome}`}
                                    onPress={() => confirmarExclusao(local)}
                                />
                            </Box>

                            {pendente && (
                                <Texto variant="legenda" color="aviso" marginTop="s">
                                    Pedido de {ROTULO_TIPO[pendente.tipo]} pendente de aprovação.
                                </Texto>
                            )}
                        </Cartao>
                    );
                })
            )}

            <Modal visible={modalVisivel} transparent={true} animationType="slide">
                <Box flex={1} justifyContent="center" alignItems="center">
                    <Cartao variant="elevado" style={layout.modalCaixa}>
                        <Texto variant="rotulo" marginBottom="s">
                            {modo === 'criar' ? 'Novo Perímetro' : 'Editar Perímetro'}
                        </Texto>

                        <Campo
                            variant="padrao"
                            placeholder="Nome do perímetro"
                            value={nome}
                            onChangeText={setNome}
                            style={layout.campo}
                        />
                        <Campo
                            variant="padrao"
                            placeholder="Raio em metros (100 a 150)"
                            value={raio}
                            onChangeText={setRaio}
                            style={layout.campo}
                            keyboardType="number-pad"
                        />

                        <Botao
                            variant="secundario"
                            onPress={usarLocalizacaoAtual}
                            disabled={lendoGps || enviando}
                            style={layout.botaoLocalizacao}
                        >
                            <Box style={layout.linhaBotao}>
                                <Icone nome="locate" tamanho={20} cor="primaria" />
                                <Texto variant="botao" color="primaria" marginLeft="s">
                                    {lendoGps ? 'Lendo localização...' : 'Usar minha localização atual'}
                                </Texto>
                            </Box>
                        </Botao>

                        <Campo
                            variant="padrao"
                            placeholder="Latitude"
                            value={latitude}
                            onChangeText={setLatitude}
                            style={layout.campo}
                            keyboardType="numbers-and-punctuation"
                            autoCapitalize="none"
                        />
                        <Campo
                            variant="padrao"
                            placeholder="Longitude"
                            value={longitude}
                            onChangeText={setLongitude}
                            style={layout.campo}
                            keyboardType="numbers-and-punctuation"
                            autoCapitalize="none"
                        />

                        <Botao
                            variant="primario"
                            onPress={confirmarSalvar}
                            disabled={enviando}
                            style={layout.botao}
                        >
                            <Texto variant="botao" textAlign="center">
                                {enviando ? 'Enviando...' : 'Enviar pedido'}
                            </Texto>
                        </Botao>

                        <Botao
                            variant="secundario"
                            onPress={fecharModal}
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
