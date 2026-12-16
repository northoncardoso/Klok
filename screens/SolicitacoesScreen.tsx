import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { api, mensagemDeErro } from '../api';
import { Botao, Box, Cartao, TelaRolavel, Texto } from '../estilos';
import type { Solicitacao } from '../types';

const layout = StyleSheet.create({
    conteudo: {
        paddingBottom: 24,
    },
    botaoAtualizar: {
        alignSelf: 'center',
        marginVertical: 24,
        paddingVertical: 12,
        paddingHorizontal: 20,
    },
    linhaBotoes: {
        gap: 10,
    },
    botaoAcao: {
        flex: 1,
        paddingVertical: 10,
    },
});

type Props = {
    token: string;
    aoAtualizarContagem: () => Promise<void>;
};

type Acao = 'aprovar' | 'recusar';

/**
 * Listar os pedidos de cadastro pendentes e deixar o coordenador aprovar ou recusar cada um.
 * Recebe token, usado como credencial; e aoAtualizarContagem, chamada para refrescar o contador do menu.
 */
export default function SolicitacoesScreen({ token, aoAtualizarContagem }: Props) {
    const [lista, setLista] = useState<Solicitacao[]>([]);
    const [carregando, setCarregando] = useState(false);
    const [agindo, setAgindo] = useState<number | null>(null);

    /**
     * Buscar em GET /api/solicitacoes, filtrando por status pendente, e guardar no estado.
     * Enquanto busca, o botão de atualizar mostra "Atualizando...". Se falhar, um Alert mostra a mensagem.
     */
    const carregar = async () => {
        setCarregando(true);
        try {
            setLista(await api.listarSolicitacoes('pendente', token));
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
     * Chamar o contador do menu e engolir a falha, porque a decisão já foi tomada e não pode ficar escondida.
     */
    const atualizarContagem = async () => {
        try {
            await aoAtualizarContagem();
        } catch {
            // A contagem é só um atalho visual: falhar aqui não pode esconder a
            // decisão que já foi feita.
        }
    };

    /**
     * Enviar POST para a rota de aprovar ou de recusar do pedido escolhido.
     * A guarda de agindo barra toque duplo, e todos os botões ficam cinzas e desabilitados durante a ação.
     * Depois, recarrega a lista e a contagem mesmo quando dá erro, para refletir o estado real.
     * Se falhar, o Alert mostra a mensagem do servidor, como pedido já decidido por outro coordenador.
     */
    const agir = async (id: number, acao: Acao) => {
        if (agindo !== null) return;
        setAgindo(id);
        try {
            if (acao === 'aprovar') await api.aprovarSolicitacao(id, token);
            else await api.recusarSolicitacao(id, token);
        } catch (e) {
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setAgindo(null);
            // Recarrega nos dois casos: se outro coordenador já decidiu, a lista
            // precisa refletir o estado real em vez de repetir o botão.
            await carregar();
            await atualizarContagem();
        }
    };

    /**
     * Abrir um Alert de confirmação com o nome do solicitante antes de decidir o pedido.
     */
    const confirmar = (pedido: Solicitacao, acao: Acao) => {
        const titulo = acao === 'aprovar' ? 'Aprovar pedido' : 'Recusar pedido';
        const texto =
            acao === 'aprovar'
                ? `Liberar o acesso de ${pedido.nome}?`
                : `Recusar o pedido de ${pedido.nome}? Ele não vai conseguir entrar.`;
        Alert.alert(titulo, texto, [
            { text: 'Cancelar', style: 'cancel' },
            { text: acao === 'aprovar' ? 'Aprovar' : 'Recusar', onPress: () => agir(pedido.id, acao) },
        ]);
    };

    return (
        <TelaRolavel contentContainerStyle={layout.conteudo}>
            <Botao
                variant="secundario"
                onPress={carregar}
                disabled={carregando}
                style={layout.botaoAtualizar}
            >
                <Texto variant="botao" color="texto" textAlign="center">
                    {carregando ? 'Atualizando...' : 'Atualizar pedidos'}
                </Texto>
            </Botao>

            {lista.length === 0 && !carregando && (
                <Texto variant="corpo" color="textoFraco" textAlign="center" marginTop="l">
                    Nenhum pedido pendente.
                </Texto>
            )}

            {lista.map((pedido) => {
                const emAndamento = agindo === pedido.id;
                const bloqueado = agindo !== null;
                return (
                    <Cartao
                        key={pedido.id}
                        variant="elevado"
                        marginHorizontal="m"
                        marginTop="s"
                    >
                        <Texto variant="rotulo">{pedido.nome}</Texto>
                        <Texto variant="legenda">
                            {pedido.usuario ? `@${pedido.usuario}` : 'conta Google'}
                        </Texto>
                        <Texto variant="legenda">{pedido.email}</Texto>
                        {!!pedido.numero && <Texto variant="legenda">{pedido.numero}</Texto>}
                        <Box flexDirection="row" marginTop="s" style={layout.linhaBotoes}>
                            <Botao
                                variant="primario"
                                onPress={() => confirmar(pedido, 'aprovar')}
                                disabled={bloqueado}
                                style={layout.botaoAcao}
                            >
                                <Texto variant="botao" textAlign="center">
                                    {emAndamento ? 'Aguarde...' : 'Aprovar'}
                                </Texto>
                            </Botao>
                            <Botao
                                variant="perigo"
                                onPress={() => confirmar(pedido, 'recusar')}
                                disabled={bloqueado}
                                style={layout.botaoAcao}
                            >
                                <Texto variant="botao" color="superficie" textAlign="center">
                                    {emAndamento ? 'Aguarde...' : 'Recusar'}
                                </Texto>
                            </Botao>
                        </Box>
                    </Cartao>
                );
            })}
        </TelaRolavel>
    );
}
