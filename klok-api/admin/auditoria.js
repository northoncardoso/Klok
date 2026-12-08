/**
 * Montar a fachada de gravação da auditoria. A falha de gravação vai para o log
 * e nunca muda a resposta da operação que já foi concluída.
 * @param {object} deps catálogo com registrarAuditoria e função de log
 * @returns {Function} auditar(dados) tolerante a falha
 */
export function criarAuditor({ catalogo, registrar = console.error }) {
    return function auditar(dados) {
        try {
            return catalogo.registrarAuditoria(dados);
        } catch (erro) {
            registrar(`[klok] falha ao gravar auditoria: ${erro?.message ?? erro}`);
            return null;
        }
    };
}
