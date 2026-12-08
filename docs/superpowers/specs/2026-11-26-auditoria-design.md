# Auditoria de ações administrativas: especificação de design

Data: 2026-11-26

## Contexto

As ações sensíveis do Klok não deixam registro estruturado. Hoje existe apenas
log em texto, usado para depuração, sem empresa, autor, alvo, resultado e data
consultáveis. O painel de suporte já executa operações destrutivas, como apagar
empresa, restaurar backup, redefinir senha e impersonar coordenador, e não há
como reconstruir quem fez o quê.

Este documento especifica uma trilha de auditoria para apuração de incidentes e
suporte, conforme a issue #45.

## Objetivo geral

Registrar autor, empresa, ação, alvo, resultado e data das operações sensíveis,
com consulta no painel administrativo, sem guardar senha, token ou coordenada.

## Objetivos específicos

- Gravar a trilha em uma tabela única no catálogo global, com coluna de empresa.
- Registrar login e tentativa de login malsucedida de admin, coordenador e
  funcionário.
- Registrar impersonação de coordenador.
- Registrar criação, alteração, desativação, reativação e exclusão de empresa,
  além da abertura de empresa desativada no painel.
- Registrar criação de coordenador e redefinição de senha.
- Registrar aprovação e recusa de solicitação de cadastro.
- Registrar aprovação e recusa de pedido de perímetro.
- Registrar download de backup, restauração de backup e exportação em CSV.
- Registrar exclusão de funcionário.
- Oferecer consulta no painel com filtro por empresa, autor e período.
- Expurgar registros com mais de 180 dias.

## Não objetivos

- Registrar leitura de dados. A trilha cobre ações que mudam estado ou dão
  acesso, não consultas.
- Registrar batida de ponto, histórico de ponto e ações do funcionário comum
  além do login.
- Guardar o corpo das requisições, senha, token, coordenada ou qualquer outro
  segredo.
- Guardar endereço IP ou agente do navegador. A issue não pede e o dado
  aumentaria a exposição pessoal sem uso previsto.
- Exibir a trilha para o coordenador da empresa. A consulta fica restrita ao
  administrador do Klok.
- Alterar ou apagar registros pela interface. A trilha é somente de escrita e
  leitura.

## Anti objetivos

- Permitir que a falha de gravação da auditoria derrube uma operação já
  concluída.
- Registrar senha, token ou coordenada, mesmo em campo de detalhe.
- Deixar a trilha crescer sem limite.
- Registrar tentativa de login de forma que permita enumerar usuários pela
  resposta ao cliente.

## Restrições

- Node 22, `node:sqlite` e migrações versionadas por `PRAGMA user_version` no
  catálogo.
- Implementação orientada por testes, conforme `AGENTS.md`.
- Textos sem hífen e sem travessão.

## Alternativas consideradas

1. Tabela única no catálogo global, com coluna de empresa. Alternativa adotada.
   A consulta entre empresas fica simples e o registro sobrevive à exclusão da
   empresa, que é justamente uma das ações auditadas.
2. Tabela em cada banco de empresa, mais uma no catálogo para ações globais. A
   trilha acompanharia o backup, mas sumiria na exclusão da empresa e exigiria
   juntar vários bancos para consultar.
3. Apenas log em texto estruturado. Não permite filtro por empresa, autor e
   período nem garante retenção controlada.

## Decisão

Adotada a alternativa 1. Decisões complementares definidas em 2026-11-26:
retenção de 180 dias com expurgo automático, registro de todos os logins de
empresa e do painel, com sucesso e falha.

## Modelo de dados

Migração 3 no `catalogo.db`.

Tabela `auditoria`:

- `id`, chave primária.
- `empresa`, código da empresa; nulo em ação global, como login de admin.
- `autorTipo`, com os valores `admin`, `coordenador`, `funcionario` ou
  `anonimo`.
- `autorId`, id do autor quando conhecido; nulo em tentativa de login falha.
- `autor`, nome de usuário informado ou do autor autenticado.
- `acao`, código estável da ação, por exemplo `login.falha`.
- `alvo`, descrição curta do alvo, por exemplo o usuário do coordenador.
- `alvoId`, id do alvo quando existir.
- `resultado`, com os valores `sucesso` ou `falha`.
- `detalhe`, texto curto produzido pelo servidor, nunca o corpo da requisição.
- `criadoEm`, instante em ISO.

Índices em `criadoEm`, em `(empresa, criadoEm)` e em `(autor, criadoEm)`.

## Ações registradas

Códigos de `acao` e o que cada um registra:

- `login.sucesso` e `login.falha`, para login de empresa, local e Google.
- `login.admin.sucesso` e `login.admin.falha`, para o painel.
- `admin.impersonar`.
- `empresa.criar`, `empresa.renomear`, `empresa.desativar`,
  `empresa.reativar` e `empresa.apagar`.
- `empresa.abrir_desativada`, quando o painel consulta empresa desativada.
- `coordenador.criar` e `coordenador.senha`.
- `solicitacao.aprovar` e `solicitacao.recusar`.
- `local.aprovar` e `local.recusar`.
- `backup.baixar`, `backup.restaurar` e `csv.exportar`.
- `funcionario.excluir`.

A alteração de coordenador não existe como rota hoje. Quando existir, deverá
usar `coordenador.alterar`.

Tentativa de login falha registra a empresa tentada, o usuário informado, o
resultado `falha` e um detalhe categórico, como `senha`, `inexistente`,
`pendente` ou `desativada`. A resposta ao cliente continua igual à atual, sem
distinguir usuário inexistente de senha errada.

## Gravação

- A gravação acontece depois do efeito da operação, no mesmo controlador que
  executa a ação.
- Falha de gravação não muda a resposta da operação já concluída. O erro vai
  para o log da API. Devolver erro depois de uma exclusão concluída induziria o
  cliente a repetir uma ação destrutiva.
- A gravação usa a conexão do catálogo, serializada pelo `node:sqlite`.
- O detalhe é montado pelo servidor a partir de campos conhecidos. Nenhum
  caminho repassa o corpo da requisição.

## API do painel

- `GET /api/admin/auditoria` lista a trilha, restrita ao admin.
- Filtros opcionais: `empresa`, `autor`, `de`, `ate` e `pagina`.
- `de` e `ate` aceitam data no formato `AAAA-MM-DD`, com o período inclusivo.
- Paginação de 50 registros por página, do mais recente para o mais antigo.
- Resposta com `itens`, `total` e `paginas`.
- Filtro de autor casa por trecho do nome de usuário, sem diferenciar
  maiúsculas de minúsculas.

## Painel administrativo

- Seção Auditoria na tela inicial do painel, fora do bloco de empresa em
  atendimento, porque a consulta é global.
- Filtros de empresa, autor e período, com botão de filtrar e limpar.
- Tabela com data, empresa, autor, ação, alvo e resultado.
- Paginação igual à dos pontos.
- A trilha não aparece para coordenador nem no aplicativo.

## Retenção e expurgo

- Retenção de 180 dias.
- O expurgo roda na abertura do catálogo, antes de qualquer consulta, apagando
  os registros com `criadoEm` anterior ao limite.
- O expurgo é silencioso e não bloqueia a abertura em caso de falha.

## Privacidade e LGPD

- A trilha guarda nome de usuário e horário de acesso, que são dados pessoais.
  A finalidade é segurança da informação e apuração de incidentes.
- Senha, token, coordenada e conteúdo de requisição não entram na trilha.
- O prazo de 180 dias limita a guarda.
- A consulta é restrita ao administrador do Klok.

## Testes

- Migração 3 cria a tabela e os índices, e é idempotente.
- Login com sucesso e com falha grava a linha correspondente, com empresa e
  autor.
- Falha de login não altera a resposta atual e não grava senha.
- Impersonação grava autor admin, empresa e alvo.
- Cada ação do painel do escopo grava o código correspondente.
- Falha de gravação não muda a resposta da operação.
- Consulta filtra por empresa, autor e período, com paginação.
- Consulta exige admin e responde 401 sem token.
- Expurgo apaga registros além de 180 dias e preserva os demais.
- Nenhuma linha contém senha, token ou coordenada.

## Itens sob responsabilidade da implementação

Nomes dos testes, redação das mensagens, ordem visual das colunas e disposição
dos filtros.

## Sequência de entrega

Entrega única, em uma branch, com migração do catálogo, gravação nas ações,
rota de consulta, seção do painel e testes.
