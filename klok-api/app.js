import express from 'express';
import helmet from 'helmet';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SignJWT } from 'jose';
import { OAuth2Client } from 'google-auth-library';
import {
    criarAutenticar,
    criarAutenticarAdmin,
    criarExigirCoordenador,
    criarResolverEmpresa,
    criarTratadorDeErros,
} from './middlewares.js';
import { criarRotaAuth } from './rotas/auth.js';
import { criarRotaFuncionarios } from './rotas/funcionarios.js';
import { criarRotaPontos } from './rotas/pontos.js';
import { criarRotaCoordenadores } from './rotas/coordenadores.js';
import { criarRotaSolicitacoes } from './rotas/solicitacoes.js';
import { criarRotaLocais } from './rotas/locais.js';
import { criarControladoresAuth } from './controladores/auth.js';
import { criarRotaAdmin } from './admin/rotas.js';
import { criarEnviarEmail } from './email.js';
import { criarAuditor } from './admin/auditoria.js';

const AUD_EMPRESA = 'klok-empresa';
const AUD_ADMIN = 'klok-admin';

/**
 * Montar o app Express com headers de segurança, limitadores, rotas da empresa,
 * painel administrativo e tratamento de erros.
 * Lança erro na inicialização quando a variável JWT_SECRET não está definida.
 * @param {object} deps dependências injetadas, como gerenciador, catalogo e enviarEmail
 * @returns {object} app do Express pronto para ouvir em uma porta
 */
export function criarApp({ gerenciador, catalogo, clienteGoogle, enviarEmail, limiteAuth, registrar }) {
    const segredo = process.env.JWT_SECRET;
    if (!segredo) {
        throw new Error('JWT_SECRET não definido. Configure a variável de ambiente antes de subir a API.');
    }
    const SECRETO = new TextEncoder().encode(segredo);
    const googleClient = clienteGoogle ?? new OAuth2Client(process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB);

    // Cada rota tem o próprio balde. Assim um cadastro em excesso não tranca o
    // login, e uma tentativa de força bruta não gasta a cota de outra rota.
    /**
     * Criar um limitador de requisições em memória, por chave, que responde 429
     * com o tempo restante de espera e limpa registros vencidos ao passar de 10 mil chaves.
     * @param {object} opcoes janela em milissegundos, máximo de requisições, mensagem de erro e função de chave
     * @returns {Function} middleware do Express
     */
    function criarLimitador({ janelaMs = 15 * 60 * 1000, max = 20, mensagem, chave = (req) => req.ip }) {
        const registros = new Map();
        return (req, res, next) => {
            const agora = Date.now();
            const identificador = chave(req);
            let registro = registros.get(identificador);
            if (!registro || agora > registro.ate) {
                registro = { cont: 1, ate: agora + janelaMs };
                registros.set(identificador, registro);
                if (registros.size >= 10000) {
                    for (const [chaveAntiga, valor] of registros) {
                        if (agora > valor.ate) registros.delete(chaveAntiga);
                    }
                }
                return next();
            }
            if (registro.cont >= max) {
                const faltam = Math.max(1, Math.ceil((registro.ate - agora) / 1000));
                res.setHeader('Retry-After', String(faltam));
                return res.status(429).json({
                    erro: mensagem,
                    tentarEmSegundos: faltam,
                });
            }
            registro.cont += 1;
            next();
        };
    }

    /**
     * Montar a chave do limitador de login com IP, código da empresa e usuário normalizado,
     * para que tentativas contra uma empresa não consumam a cota de outra.
     * @param {object} req requisição do Express com body.usuario e body.empresa
     * @returns {string}
     */
    function chaveLogin(req) {
        const usuario =
            req.body && typeof req.body.usuario === 'string' ? req.body.usuario.trim().toLowerCase() : '';
        const empresa =
            req.body && typeof req.body.empresa === 'string' ? req.body.empresa.trim().toUpperCase() : '';
        return `${req.ip}|${empresa}|${usuario}`;
    }

    const MENSAGEM_LOGIN = 'Muitas tentativas de login. Aguarde alguns minutos e tente de novo.';
    const MENSAGEM_CADASTRO = 'Muitos cadastros deste endereço. Aguarde um pouco e tente de novo.';
    const MENSAGEM_GENERICA = 'Muitas requisições. Aguarde alguns minutos e tente de novo.';

    const limitadores = {
        login: criarLimitador({ max: limiteAuth ?? 10, janelaMs: 15 * 60 * 1000, mensagem: MENSAGEM_LOGIN, chave: chaveLogin }),
        loginIp: criarLimitador({ max: 60, janelaMs: 15 * 60 * 1000, mensagem: MENSAGEM_LOGIN }),
        registrar: criarLimitador({ max: 10, janelaMs: 60 * 60 * 1000, mensagem: MENSAGEM_CADASTRO }),
        google: criarLimitador({ max: 20, janelaMs: 15 * 60 * 1000, mensagem: MENSAGEM_GENERICA }),
        esqueci: criarLimitador({ max: 5, janelaMs: 60 * 60 * 1000, mensagem: MENSAGEM_GENERICA }),
        redefinir: criarLimitador({ max: 20, janelaMs: 15 * 60 * 1000, mensagem: MENSAGEM_GENERICA }),
        paginaRedefinicao: criarLimitador({ max: 30, janelaMs: 15 * 60 * 1000, mensagem: MENSAGEM_GENERICA }),
        adminLogin: criarLimitador({ max: 10, janelaMs: 15 * 60 * 1000, mensagem: MENSAGEM_LOGIN }),
    };

    /**
     * Assinar o JWT de um funcionário ou coordenador, com a empresa e a versão da senha.
     * @param {object} usuario registro do usuário no banco da empresa
     * @param {string} empresa código da empresa em maiúsculas
     * @returns {Promise<string>} token HS256 com validade de 12 horas
     */
    async function gerarTokenEmpresa(usuario, empresa) {
        // A versão da senha viaja no token para que a troca de senha possa
        // revogar as sessões anteriores, sem precisar de lista de revogação.
        return new SignJWT({
            sub: String(usuario.id),
            tipo: usuario.tipo,
            v: Number(usuario.senhaVersao) || 0,
            empresa,
        })
            .setProtectedHeader({ alg: 'HS256' })
            .setAudience(AUD_EMPRESA)
            .setIssuedAt()
            .setExpirationTime('12h')
            .sign(SECRETO);
    }

    /**
     * Assinar o JWT do admin do catálogo, com a versão da senha para permitir revogação.
     * @param {object} admin registro do admin no catálogo
     * @returns {Promise<string>} token HS256 com validade de 12 horas
     */
    async function gerarTokenAdmin(admin) {
        return new SignJWT({
            sub: String(admin.id),
            v: Number(admin.senhaVersao) || 0,
        })
            .setProtectedHeader({ alg: 'HS256' })
            .setAudience(AUD_ADMIN)
            .setIssuedAt()
            .setExpirationTime('12h')
            .sign(SECRETO);
    }

    const autenticar = criarAutenticar({ gerenciador, segredo: SECRETO });
    const autenticarAdmin = criarAutenticarAdmin({ catalogo, segredo: SECRETO });
    const resolverEmpresa = criarResolverEmpresa({ gerenciador });
    const exigirCoordenador = criarExigirCoordenador();
    const enviarEmailFinal = enviarEmail ?? criarEnviarEmail();
    // A falha de gravação da auditoria vai para o log e não muda a resposta da
    // operação que já foi concluída.
    const auditar = criarAuditor({ catalogo, registrar: registrar ?? console.error });

    /** Indicar se a API roda em produção, o que liga o HSTS e endurece os headers. */
    const ehProducao = () => process.env.NODE_ENV === 'production';

    const app = express();
    app.disable('x-powered-by');
    // O helmet cobre os headers de seguranca e a CSP. O HSTS fica so em producao,
    // porque em desenvolvimento a API roda em HTTP e o header nao faz sentido.
    app.use(
        helmet({
            frameguard: { action: 'deny' },
            hsts: ehProducao() ? undefined : false,
        })
    );
    app.use(express.json({ limit: '32kb' }));
    app.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    const deps = {
        gerenciador,
        catalogo,
        googleClient,
        gerarTokenEmpresa,
        gerarTokenAdmin,
        limitadores,
        autenticar,
        autenticarAdmin,
        resolverEmpresa,
        exigirCoordenador,
        enviarEmail: enviarEmailFinal,
        registrar,
        auditar,
    };

    app.use('/api/auth', criarRotaAuth(deps));
    app.use('/api/admin', criarRotaAdmin(deps));
    app.use('/api/funcionarios', criarRotaFuncionarios(deps));
    app.use('/api/pontos', criarRotaPontos(deps));
    app.use('/api/coordenadores', criarRotaCoordenadores(deps));
    app.use('/api/solicitacoes', criarRotaSolicitacoes(deps));
    app.use('/api/locais', criarRotaLocais(deps));
    app.get(
        '/redefinir-senha/:empresa/:token',
        limitadores.paginaRedefinicao,
        resolverEmpresa,
        criarControladoresAuth(deps).paginaRedefinicao
    );

    // O painel é HTML, JS e CSS sem build. A rota explícita vem antes do
    // estático para `/admin` responder o index sem redirecionar para `/admin/`.
    const painelDir = fileURLToPath(new URL('./admin/painel', import.meta.url));
    app.get('/admin', (req, res) => res.sendFile(join(painelDir, 'index.html')));
    app.use(
        '/admin',
        express.static(painelDir, {
            // O painel é interno e guarda a sessão em cookie: nada de cache.
            /** Impedir que o navegador guarde em cache os arquivos estáticos do painel. */
            setHeaders: (res) => res.setHeader('Cache-Control', 'no-store'),
        })
    );

    app.use('/api', (req, res) => {
        res.status(404).json({ erro: 'Rota não encontrada' });
    });

    app.use(criarTratadorDeErros());

    return app;
}
