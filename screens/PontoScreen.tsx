import React, { useState, useEffect } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { Box, Botao, Cartao, TelaRolavel, Texto } from '../estilos';
import { api, mensagemDeErro } from '../api';
import {
    abrirConfiguracoesDeLocalizacao,
    abrirConfiguracoesDoApp,
    obterCoordenada,
} from '../localizacao';
import type { ProgressoLocalizacao } from '../localizacao';
import type { Ponto } from '../types';

const TOTAL_DE_TENTATIVAS = 4;

const layout = StyleSheet.create({
    conteudo: {
        flexGrow: 1,
        justifyContent: 'center',
        padding: 20,
    },
});

type PontoScreenProps = {
    token: string;
};

/**
 * Mostrar o relógio em tempo real, o botão de bater ponto e o histórico de batidas do usuário.
 * Recebe a prop token, usada como credencial nas chamadas à API.
 */
export default function PontoScreen({ token }: PontoScreenProps) {
    const [horaAtual, setHoraAtual] = useState(new Date());
    const [pontos, setPontos] = useState<Ponto[]>([]);
    const [carregando, setCarregando] = useState(false);
    const [tentativa, setTentativa] = useState(1);
    const [segundos, setSegundos] = useState(10);
    const [status, setStatus] = useState('');

    useEffect(() => {
        const intervalo = setInterval(() => setHoraAtual(new Date()), 1000);
        carregarPontos();
        return () => clearInterval(intervalo);
    }, [token]);

    /**
     * Buscar em GET /api/pontos/meus o histórico de quem está logado.
     * A falha é ignorada sem interromper a tela, porque o histórico é secundário.
     */
    const carregarPontos = async () => {
        try {
            const lista = await api.meusPontos(token);
            setPontos(lista);
        } catch {
            // Sem aviso: o histórico é secundário e a batida continua disponível.
        }
    };

    /** Formatar a hora no padrão HH:MM:SS. */
    const formatarHora = (data: Date) => {
        const h = String(data.getHours()).padStart(2, '0');
        const m = String(data.getMinutes()).padStart(2, '0');
        const s = String(data.getSeconds()).padStart(2, '0');
        return `${h}:${m}:${s}`;
    };

    /** Formatar a data no padrão DD/MM/AAAA. */
    const formatarData = (data: Date) => {
        const d = String(data.getDate()).padStart(2, '0');
        const mes = String(data.getMonth() + 1).padStart(2, '0');
        return `${d}/${mes}/${data.getFullYear()}`;
    };

    /** Converter a data ISO vinda da API em data e hora legíveis. */
    const formatarDataHoraISO = (iso: string) => {
        const data = new Date(iso);
        return `${formatarData(data)}  ${formatarHora(data)}`;
    };

    /** Atualizar o contador do botão a cada segundo da leitura do GPS. */
    const aoProgredir = (evento: ProgressoLocalizacao) => {
        if (evento.tipo !== 'tentativa') return;
        setTentativa(evento.numero);
        setSegundos(evento.segundosRestantes);
    };

    /**
     * Registrar a batida com POST /api/pontos e recarregar o histórico.
     *
     * A localização é obrigatória. Serviço desligado, permissão negada, permissão
     * aproximada e ausência de sinal depois de quatro tentativas bloqueiam a
     * batida. Enquanto lê o GPS, o botão mostra o número da tentativa e o
     * contador de dez segundos, o que também barra toque duplo.
     */
    const baterPonto = async () => {
        setCarregando(true);
        setTentativa(1);
        setSegundos(10);
        setStatus('Lendo o GPS...');

        try {
            const coordenada = await obterCoordenada(aoProgredir);

            if ('motivo' in coordenada) {
                if (coordenada.motivo === 'servico') {
                    setStatus('Localização desligada. Ponto não registrado.');
                    Alert.alert(
                        'Localização necessária',
                        'Ative o serviço de localização do aparelho para bater o ponto.',
                        [
                            { text: 'Cancelar', style: 'cancel' },
                            {
                                text: 'Abrir configurações',
                                onPress: () => abrirConfiguracoesDeLocalizacao(),
                            },
                        ]
                    );
                    return;
                }

                if (coordenada.motivo === 'permissao') {
                    setStatus('Permissão de localização necessária. Ponto não registrado.');
                    Alert.alert(
                        'Localização necessária',
                        'Permita o acesso à localização para bater o ponto.',
                        [
                            { text: 'Cancelar', style: 'cancel' },
                            {
                                text: 'Abrir configurações',
                                onPress: () => abrirConfiguracoesDoApp(),
                            },
                        ]
                    );
                    return;
                }

                if (coordenada.motivo === 'precisao') {
                    setStatus('Localização aproximada. Ative a localização precisa.');
                    Alert.alert(
                        'Localização precisa necessária',
                        'O Klok precisa da localização precisa para confirmar a batida de ponto.',
                        [
                            { text: 'Cancelar', style: 'cancel' },
                            {
                                text: 'Abrir configurações',
                                onPress: () => abrirConfiguracoesDoApp(),
                            },
                        ]
                    );
                    return;
                }

                setStatus('Ponto não registrado. Sem sinal de GPS.');
                Alert.alert(
                    'GPS sem sinal',
                    'Ponto não registrado. Não foi possível ler a localização depois de quatro tentativas.',
                    [
                        { text: 'Cancelar', style: 'cancel' },
                        { text: 'Tentar de novo', onPress: () => baterPonto() },
                    ]
                );
                return;
            }

            await api.baterPonto('batida', coordenada, token);
            setStatus(`Ponto batido às ${formatarHora(new Date())}.`);
            Alert.alert('Ponto Registrado', `Ponto batido às ${formatarHora(new Date())}`);
            await carregarPontos();
        } catch (e) {
            setStatus('Ponto não registrado. Tente de novo.');
            Alert.alert('Erro', mensagemDeErro(e));
        } finally {
            setCarregando(false);
        }
    };

    const textoDoBotao = !carregando
        ? 'Bater o Ponto'
        : tentativa > 1
          ? `Tentando de novo (${tentativa} de ${TOTAL_DE_TENTATIVAS})... ${segundos}s`
          : `Registrando... ${segundos}s`;

    return (
        <TelaRolavel contentContainerStyle={layout.conteudo}>
            <Texto variant="subtitulo" marginBottom="xs">
                {formatarData(horaAtual)}
            </Texto>
            <Texto variant="relogio" marginBottom="xl">
                {formatarHora(horaAtual)}
            </Texto>

            <Texto variant="legenda" textAlign="center" marginBottom="m">
                Bata o ponto dentro dos perímetros da sua empresa
            </Texto>

            <Botao
                variant="primario"
                alignSelf="center"
                paddingVertical="m"
                paddingHorizontal="xl"
                onPress={baterPonto}
                disabled={carregando}
            >
                <Texto variant="botao" textAlign="center">
                    {textoDoBotao}
                </Texto>
            </Botao>

            {status ? (
                <Texto variant="legenda" textAlign="center" marginTop="s" paddingHorizontal="m">
                    {status}
                </Texto>
            ) : null}

            <Box marginTop="xl" width="100%">
                <Texto variant="rotulo" marginBottom="s">
                    Histórico de pontos
                </Texto>
                {pontos.length === 0 ? (
                    <Texto variant="corpo" color="textoFraco">
                        Nenhum ponto registrado ainda.
                    </Texto>
                ) : (
                    pontos.map((p) => (
                        <Cartao key={p.id} variant="padrao" marginBottom="s">
                            <Texto variant="rotulo">{formatarDataHoraISO(p.dataHora)}</Texto>
                            <Texto variant="corpo" color="textoFraco">
                                {p.tipo}
                            </Texto>
                        </Cartao>
                    ))
                )}
            </Box>
        </TelaRolavel>
    );
}
