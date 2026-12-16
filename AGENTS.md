# Klok: regras do projeto

## Contexto

App React Native / Expo de gestão de funcionários com batida de ponto.
Backend Node.js / Express com SQLite em `klok-api/`.
Repo: https://github.com/northoncardoso/Klok

## Skills de processo (superpowers)

Pacote `obra/superpowers`, instalado em `~/.agents/skills` e carregado
automaticamente pelo opencode em toda sessão deste projeto.

Regra de entrada: `using-superpowers` vem antes de qualquer resposta, inclusive
antes de perguntar algo. Se existe chance da skill se aplicar, ela é invocada.
Depois anunciar em uma linha o que está sendo usado, por exemplo:
"Usando brainstorming para fechar o design".

Para trabalho no Klok, seguir este fluxo:

1. `using-superpowers`: porta de entrada, escolhe a skill do momento.
2. `brainstorming`: antes de criar qualquer feature ou mudar comportamento. Ela
   classifica o trabalho (spike, bounded ou arquitetural), faz as perguntas e
   fecha o design.
3. `writing-plans`: depois do design aprovado, gerar o plano de implementação.
4. `executing-plans` ou `subagent-driven-development`, mais
   `dispatching-parallel-agents` quando as tarefas forem independentes: para
   executar o plano.
5. `test-driven-development`: ao implementar, teste primeiro.
6. `systematic-debugging`: para qualquer bug, antes de tentar consertar.
7. `requesting-code-review` e `receiving-code-review`: na revisão do trabalho.
8. `verification-before-completion`: antes de dizer que terminou.
9. `finishing-a-development-branch`: para integrar a branch ao final.
10. `using-git-worktrees`: para isolar mudanças grandes.

Documento de design em `docs/superpowers/specs/`.
Plano de implementação em `docs/superpowers/plans/`.
Registro do subagent-driven-development em `.superpowers/sdd/`, que fica fora do
git.

## Design system

`estilos.ts` é o design system central do app. Ele define os temas claro e
escuro, os tokens de cor, espaçamento, raios e as variantes de cada
componente. Novas telas usam os componentes de `estilos.ts` (Tela,
TelaRolavel, Box, Texto, Cartao, Campo, Botao, BotaoIcone, Linha, Icone e
BoxAnimado) e as variantes, sem escrever cores, medidas ou valores fixos de
tema fora dele.

## Como rodar e testar

- Backend: `cd klok-api` e `npm test`. Hoje são 273 testes. Exige Node 22.5 ou mais
  novo por causa do `node:sqlite`. Se o Node do sistema for antigo, use
  `mise use node@22` antes.
- Cobertura do backend: `cd klok-api && npm run test:coverage`.
- App: `npm test` roda a suíte jest, hoje com 113 testes, e `npm run typecheck`
  confere os tipos. Cobertura do app em `npm run test:coverage`. Rodar com
  `npx expo start` ou `npx expo run:android`.
- Depois de mudar o backend, reiniciar o processo da API.

## Convenções

- Responder em português (PT-BR), tom direto.
- Em texto gerado (comentários, docs, mensagens de commit), não usar hífen nem
  travessão. Preferir vírgulas, dois pontos ou frases curtas.
- Textos publicados no Git (títulos e corpos de issue, mensagens de commit e de
  PR) devem ser formais, impessoais e técnicos, com voz passiva ou terceira
  pessoa, sem gírias, sem primeira pessoa e sem expressões coloquiais.
- Antes de usar qualquer biblioteca ou recurso, conferir se está atual e não foi
  descontinuado.

## Definition of Done

- Teste escrito antes da regra, suíte inteira verde (`cd klok-api && npm test`).
- `npm run typecheck` limpo.
- CI verde no PR antes do merge, nunca direto na main.
- Design e plano em `docs/superpowers/` atualizados quando a decisão muda.
- Issue fechada citando o PR.

## Pendências conhecidas (issues abertas)

- #8: prints do app no README.
- #20: limpeza menor (console.log, engines, .nvmrc, arquivos .db fora do git).
- #44: geolocalização na batida de ponto com perímetro por empresa, entregue no
  PR #53, com o mapa pendente na #47.
- #47: mapa dos perímetros da empresa.

## Programa de trabalho em andamento

Ordem aprovada, cada bloco com seu design e seu plano.

- A. Rate limit por endpoint (#14). Feito no PR #21, issue fechada.
- B. Dependências e headers (#15). Feito no PR #22, issue fechada.
- C. Multiempresa parte 1: catálogo, banco por empresa, admin e painel básico
  (#30). Implementada na branch `feat/empresas-parte-1`, com o plano em
  `docs/superpowers/plans/2026-11-02-empresas-parte-1.md` e o PR #34 mergeado com
  a CI verde. O login por empresa entrou no app e o autocadastro ficou fechado (403).
- D. Multiempresa parte 2: pedido de funcionário com aprovação, aviso no app e
  email (#31, que substitui a #19). Implementada na branch `feat/empresas-parte-2`,
  com o plano em
  `docs/superpowers/plans/2026-11-03-empresas-parte-2-autocadastro.md`. O
  autocadastro local e o login Google viram pedido pendente, o coordenador decide
  na tela de Solicitações e o menu mostra o contador. PR #36.
- E. Multiempresa parte 3: suporte e resumo no painel (#32). Implementada na
  branch `feat/painel-parte-3`, com o design em
  `docs/superpowers/specs/2026-11-09-painel-parte-3-design.md` e o plano em
  `docs/superpowers/plans/2026-11-09-painel-parte-3.md`. O painel passou a abrir
  empresa desativada, mostrar resumo, coordenadores, funcionários, pontos com
  filtro e paginação, solicitações e o estado do banco, além de redefinir senha,
  impersonar coordenador, editar e apagar funcionário, aprovar e recusar pedido,
  baixar e restaurar backup, exportar CSV e apagar empresa. A sessão do painel
  virou cookie `httpOnly` com CSRF, e o Bearer continua valendo para CLI e testes.
- F. Screenshots e README (#8).
- G. Limpeza menor (console.log, engines, .nvmrc, arquivos .db fora do git) (#20).
- H. Coordenador com funcionário vinculado (#42). O coordenador passou a ter
  registro em `funcionarios` e a bater ponto como qualquer pessoa da empresa:
  migração 9 corrige os bancos antigos, `criarCoordenador` grava em transação,
  e apagar funcionário de coordenador devolve 409. Design em
  `docs/superpowers/specs/2026-11-17-coordenador-bate-ponto-design.md` e plano em
  `docs/superpowers/plans/2026-11-17-coordenador-bate-ponto.md`.
- I. Geolocalização na batida de ponto com perímetro por empresa (#44, blocos
  #49, #51, #48, #50, #52 e #46). Implementada na branch
  `feat/geolocalizacao-ponto`, com a especificação de design em
  `docs/superpowers/specs/2026-11-24-geolocalizacao-ponto-design.md` e o plano em
  `docs/superpowers/plans/2026-11-24-geolocalizacao-ponto.md`. A migração 10 criou
  `locais` e `pedidos_local`, a apuração Haversine roda no servidor com descarte da
  coordenada, o painel aprova e recusa pedidos e o aplicativo exige GPS na batida e
  tem a tela Configuração de Coordenadas. PR #53 mergeado com a CI verde. A primeira
  versão não tem mapa; o mapa dos perímetros permanece na #47.
- J. Auditoria de ações administrativas (#45). Implementada na branch
  `feat/auditoria`, com o design em
  `docs/superpowers/specs/2026-11-26-auditoria-design.md` e o plano em
  `docs/superpowers/plans/2026-12-08-auditoria.md`. A migração 3 do catálogo criou a
  tabela `auditoria` com índices em `criadoEm`, `(empresa, criadoEm)` e
  `(autor, criadoEm)`, a gravação passa pela fachada que engole falha e loga, e o
  expurgo de 180 dias roda na abertura do catálogo. O painel ganhou a seção
  Auditoria, global, com filtros por empresa, autor e período e paginação de 50, e
  a rota `GET /api/admin/auditoria` atende só o admin.
