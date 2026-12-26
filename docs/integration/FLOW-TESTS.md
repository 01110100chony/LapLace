# Verificação de continuidade · Windows x64

[Mapa de funções e roteiro humano](FLOW.md) · [English](CONTINUITY.md)

Diff sobre `9a489888fa45ebff56a2a9d8a2c6cd45fb29e34d`, branch `beta/retomada-verificavel`. Windows x64, PowerShell 7, Git 2.49.0.windows.1, Node 24.22.3, pnpm 11.19.0, Rust 1.95.0 GNU e WebView2 159.0.4402.78. Dados de Invoice-API criados em pasta temporária. Sem consulta paga ou projeto particular. Os testes de janela usam um processo Tauri de produção e o driver Playwright por CDP local. Cadastro e rejeição da pasta sem Git usam o IPC do serviço empacotado, com a janela fechada. A janela inicia de novo e usa sua própria ponte. O cenário P usa o diálogo nativo do Windows para cadastrar e relocalizar o checkout no GNU local. Os cenários T/R usam o cadastro IPC descrito acima.

## Reprodução

Use o checkout com histórico completo, os pré-requisitos do README e um identificador de teste sem catálogo. Não instale o pacote de QA sobre uma instalação pessoal.

```powershell
$env:RUSTUP_TOOLCHAIN='stable-x86_64-pc-windows-gnu'
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm format:check
pnpm test
pnpm build:web
node --test apps/local-service/test/flow-catalog.test.ts
pnpm --filter @laplace/desktop prepare:sidecar
cargo fmt --manifest-path apps/desktop/src-tauri/Cargo.toml --all -- --check
cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml --locked --target x86_64-pc-windows-gnu --features custom-protocol
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml --locked --target x86_64-pc-windows-gnu --workspace
cargo test --manifest-path apps/desktop/src-tauri/codex-job/Cargo.toml --locked --target x86_64-pc-windows-gnu
Push-Location apps/desktop
node node_modules/@tauri-apps/cli/tauri.js build --ci --no-sign --config '{"identifier":"br.laplace.flowqa1225"}' --target x86_64-pc-windows-gnu -- --locked
Pop-Location
npm install --prefix "$env:TEMP/laplace-driver" --ignore-scripts --no-audit --no-fund playwright@1.61.1
$env:NODE_PATH="$env:TEMP/laplace-driver/node_modules"
node apps/desktop/test/flow-browser.mjs
node scripts/flow-window.mjs picker
node scripts/flow-window.mjs task
node scripts/flow-window.mjs after
```

Para reproduzir a linha de base, copie somente o teste de janela para o mesmo caminho em um checkout separado de `9a48988`, compile ali com o identificador de QA e execute sem argumento. O driver não instala navegador. Cada execução recusa um catálogo existente e arquiva o perfil sintético em LocalAppData com sufixo de processo e data. Imagens locais ficam em `.validation/flow/<caso>`. O modo de instalação exige runner GitHub hospedado e descartável. O workflow instala o NSIS, executa os dois desfechos em perfis independentes e depois usa UI Automation. Consulte o job do próprio commit e o artefato `laplace-window-evidence` para o resultado MSVC. A configuração de CI por si só não comprova a instalação.

## Cenários

**S** significa `pnpm test`, incluindo TypeScript, contratos, Git e SQLite reais quando aplicáveis. **B** é `node apps/desktop/test/flow-browser.mjs` no Edge com componentes reais e clientes simulados. **P** executa `node scripts/flow-window.mjs picker` exclusivamente no executável GNU de QA local. **C** é o comando isolado de catálogo. **T** e **R** são os comandos de janela com argumentos `task` e `after`. Em cada linha o estado se aplica à execução descrita. A coluna final separa as demais verificações. Os arquivos de prova ficam em [desktop/test](../../apps/desktop/test), [local-service/test](../../apps/local-service/test) e [flow-window.mjs](../../scripts/flow-window.mjs).

| ID  | Estado e execução                                                                                                                                                                                                 | Evidência                                                                          | Verificações complementares                                                                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| E01 | **aprovado** R/T · perfil limpo, pasta inválida por IPC, cadastro e reabertura. **aprovado** P · diálogo nativo, erro e nova seleção                                                                              | empty, first, not_repository e project.identity                                    | **não executado** clone GitHub                                                                                     |
| E02 | **aprovado** R/T · nomes iguais e restauração do motivo entre dois projetos. **aprovado** S · relocalização, troca rápida e escopo                                                                                | F1-T04, F1-T09, ipc.test.ts                                                        | **aprovado** P · relocalização no diálogo, reinício, identidade e Studio                                           |
| E03 | **aprovado** S · Git real com índice, disco, sem rastreio e cache. **aprovado** T · três contadores e pendência após atualização                                                                                  | git, continuidade E03 e F1-T09                                                     | **não executado** intervalo desde uma sessão humana antiga                                                         |
| E04 | **aprovado** R · motivo, ida ao editor, outra pasta, captura, aprovação e registro recuperado                                                                                                                     | draft, resume, history                                                             | **não executado** encerramento abrupto com texto sem salvar                                                        |
| E05 | **aprovado** T · seleção de api.ts no Studio inicia decisão. **aprovado** R · decisão do histórico no grafo, aba após reinício                                                                                    | studio, graph, history, save                                                       | **não executado** ida e volta da mesma seleção multilinha por todos os painéis                                     |
| E06 | **aprovado** T · uma tarefa ligada por texto, nenhuma tentativa automática, código igual, plano pré-preenchido                                                                                                    | task, plan, task.list, execution.latest                                            | **não executado** correção por agente externo                                                                      |
| E07 | **aprovado** R · dólares após reinício, dois motivos, duas fontes, sem novo alerta para a mesma versão                                                                                                            | history, decision.get, draft-diff                                                  | **não executado** concorrência com outro processo entre a conferência e a escrita                                  |
| E08 | **aprovado** R · adiar, tentar salvar com mudança adicional, manter texto, recapturar. **aprovado** T · salvar conflito local após a recusa do diff. **aprovado** S · arquivo ausente, editorial e fora do trecho | stale, f1-decisions-evidence.test.ts, sourceReview                                 | **não executado** indisponibilidade física da pasta durante a aprovação na janela                                  |
| E09 | **aprovado** S · pacote, revogação, destinatário, MCP e adaptador Mock. **aprovado** T/R · bloqueio em divergência, emissão e revogação com destino Mock                                                          | F2-M01 a M03, blocked, revoked                                                     | **não executado** consulta externa autenticada. **bloqueado** segundo provedor real                                |
| E10 | **aprovado** S · Mock, cancelar, repetir, plano, execução e revisão. **aprovado** T · reabrir resultado Mock e recusar diff                                                                                       | ipc.test.ts, F4-M01 a M03, result                                                  | **não executado** jornada inteira em um só processo. **bloqueado** execução isolada real                           |
| E11 | **aprovado** R · comparar sem gravar e Ctrl+S. **aprovado** S · Git, checkout sujo, branch, worktree, impacto                                                                                                     | draft-diff, save e testes do Studio                                                | **não executado** cadastrar a pasta pelo picker e trocar branch na janela                                          |
| E12 | **aprovado** B · mesmo verificador em dois alvos simulados, base divergente desativa o comando. **aprovado** S · duas propostas Mock, base e worktrees reais, comando real, base divergente recusada              | f5-arena-computation.test.ts, 0.29 resulta em 28 ou 29. F5-M01 verifica o original | **não executado** botão pareado com serviço real na janela e medição de desempenho                                 |
| E13 | **aprovado** B · aceitar, editar, ignorar e reabrir sugestão simulada sem promoção. **aprovado** S · regra local retém a condição Python/Rust, rejeita perguntas e hipóteses                                      | continuity.test.ts e F3-M03                                                        | **não executado** aceitar, editar e ignorar proposta de uma resposta real na janela                                |
| E14 | **aprovado** B · falha simulada no salvamento exige nova confirmação, conserva texto e permite repetir. **aprovado** S · falhas de serviço, bloqueio de modo isolado e reinício                                   | ipc.test.ts e F4-M02                                                               | **não executado** reconexão interativa após interrupção forçada do processo. **bloqueado** prova LPAC positiva     |
| E15 | **aprovado** R · Ctrl+K, Enter, Escape, Laboratório, mudança e persistência do inglês, Ctrl+S. **aprovado** S · rotas e tradução                                                                                  | en, save e continuity.test.ts                                                      | **não executado** percurso integral só com teclado ou leitor de tela                                               |
| E16 | **aprovado** C · cópia integral fechada de 9a48988, dois reinícios. **aprovado** S · migrações anteriores                                                                                                         | flow-catalog.test.ts compara escopo, catálogo, tarefa, revisões, fonte e motivo    | **não executado** migração de preferências WebView2 antigas. R verifica idioma e aba apenas dentro da versão atual |
| E17 | **aprovado** S · tombstones, recuperação, fonte compartilhada e replay. **aprovado** R · exclusão com confirmação, consulta ao grafo e reindexação da captura                                                     | deleted, f1-decisions-evidence.test.ts, F5-M02                                     | **não executado** todas as consultas de projeções pós-exclusão pela janela                                         |

## Execução local

| Verificação                                                                       | Saída                                                                       | Duração de parede        |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------ |
| pnpm lint                                                                         | 0                                                                           | 14,48 s                  |
| pnpm typecheck                                                                    | 0                                                                           | 38,41 s                  |
| pnpm format:check                                                                 | 0                                                                           | 16,33 s                  |
| pnpm test                                                                         | 0 · 145, sem skips. 9 contratos, 18 core, 7 agentes, 39 desktop, 72 serviço | 265,11 s                 |
| C · catálogo adicionado após a suíte acima                                        | 0 · 1 teste adicional                                                       | 24,17 s                  |
| pnpm build:web                                                                    | 0 · aviso de chunk grande do Vite                                           | 8,97 s                   |
| cargo fmt, check, test workspace e codex-job GNU                                  | 0 · 8 + 4 testes                                                            | 490,51 s para o conjunto |
| Tauri GNU release sem instalador, QA2                                             | 0                                                                           | 375,98 s                 |
| Tauri GNU com NSIS, antes do ajuste de largura da prévia                          | 0 · 28,29 MiB, sem instalação local                                         | 312,01 s                 |
| Tauri GNU sem instalador após o ajuste de espaço, mesmo comando com `--no-bundle` | 0                                                                           | 189,02 s                 |
| B · componentes no Edge                                                           | 0                                                                           | 7,82 s                   |
| Desktop após o ajuste, `pnpm --filter @laplace/desktop test`                      | 0 · 39                                                                      | 73,75 s                  |
| T · janela                                                                        | 0                                                                           | 64,64 s                  |
| R · janela                                                                        | 0                                                                           | 57,45 s                  |

O NSIS GNU de teste tem SHA-256 `45a269b52b4eb3bbd39e4752dd2e7870a823f52804cda65c849394b6d2f0541e`. As medidas acima referem-se ao serviço de `136a10c` e à interface até `651a27e`. O instalador precede o ajuste do espaço da consulta e do manifesto e a atualização da pendência ao voltar de Tarefas. O perfil local de uso pessoal foi preservado.

A preparação do sidecar faz parte do beforeBuildCommand do Tauri. O Playwright local veio do cache 1.67.0-alpha-2026-12-17. O runner fixa 1.61.1. Os totais não somam execuções repetidas. As primeiras falhas incluíram cinco git_timeout sob carga concorrente de compilação (377,17 s, saída 1). A repetição isolada passou sem alterar limites do Git. A prova do catálogo ganhou tipo explícito após falha de inferência. A segunda compilação com a janela aberta encontrou arquivo em uso (erro 5, 40,79 s). O teste passou a separar a cópia em execução do destino da compilação, aguardar a liberação do cache WebView2, distinguir bloqueio de autorização elegível e reindexar a fonte para consultar seu trecho.

Amostras adicionais incluem [Git](../screenshots/flow/git.png), [pendência Mock](../screenshots/flow/pending.png), [plano](../screenshots/flow/plan.png), [comparação do rascunho](../screenshots/flow/draft-diff.png), [bloqueio de uma autorização](../screenshots/flow/blocked.png), [exclusão](../screenshots/flow/deleted.png) e [grafo depois da exclusão](../screenshots/flow/purged-graph.png).

## Regressão encontrada na revisão

Na extensão do cenário T, o botão de revisar a fonte continuava ausente depois de recusar o diff (saída 1 em 69,70 s). O resumo ainda recomendava uma revisão concluída. A volta a Retomar agora reconcilia a leitura com o catálogo e o Git, conservando o estado anterior durante a consulta. Na repetição, o teste exigiu a substituição de Abrir tarefa por Revisar mudança, registrou o [conflito local](../screenshots/flow/conflict.png) e conferiu a decisão persistida, a recusa e o arquivo intacto. GNU sem instalador em 182,44 s e janela T em 66,50 s, ambos com saída 0. O cenário R passou novamente em 56,54 s. O teste unitário de prioridade também cobre timeout. O passo seguinte atualizou os termos em inglês e removeu uma ação repetida. Para o código de `b441342`, lint, typecheck e build web passaram em 27,99 s, 33,54 s e 12,30 s, respectivamente, com saída 0. O teste de janela, o teste de componentes e o fluxo de instalação estão versionados em `f4f3f5d`.

## Repetição sobre o aplicativo publicado em `3e3b4dc`

O comando `pnpm test` passou em 299,35 s com 146 testes e zero ignorados, incluindo o catálogo C. O NSIS GNU com identificador descartável passou em 210,54 s, com 28,30 MiB e SHA-256 `f119de4d9b9a8dc5ff1b52ecf00eec3dd5d95365dde2811165c5364227379479`. T e R voltaram a passar em 53,31 s e 64,01 s e, com a porta dinâmica do WebView2, em 60,93 s e 66,50 s. Todos tiveram saída 0. O seletor nativo P passou em 29,17 s com saída 0. Confira a [pasta inválida](../screenshots/flow/invalid.png), o [cadastro](../screenshots/flow/registered.png), o [projeto relocalizado](../screenshots/flow/relocated.png) e o [arquivo reaberto](../screenshots/flow/moved-studio.png). A asserção compara o caminho canônico, o ID selecionado, o número de projetos e a identidade completa antes e depois da mudança.

A [primeira execução MSVC](https://github.com/01110100chony/LapLace_ADE/actions/runs/51886849542) passou na suíte, nos testes Rust, no build do NSIS, no teste do Edge e na instalação com verificação do serviço. A conexão ao WebView2 instalado falhou com ECONNREFUSED. A automação seguinte solicita uma porta dinâmica e aguarda o endpoint criado pelo WebView2 no perfil sintético. Consulte a [execução da revisão correspondente](https://github.com/01110100chony/LapLace_ADE/actions/workflows/ci.yml?query=branch%3Abeta%2Fretomada-verificavel) para a conclusão desse teste. A janela MSVC só está aprovada se a etapa de verificação instalada passou no próprio commit.

## Revisão visual

| Estado            | Antes                                             | Depois                                     |
| ----------------- | ------------------------------------------------- | ------------------------------------------ |
| Primeira abertura | [Workspace](../screenshots/flow/before-empty.png) | [Workspace](../screenshots/flow/empty.png) |
| Formulário        | [Antes](../screenshots/flow/before-draft.png)     | [Agora](../screenshots/flow/draft.png)     |
| Retomar           | [Antes](../screenshots/flow/before-resume.png)    | [Agora](../screenshots/flow/resume.png)    |
| Dois caminhos     | [Antes](../screenshots/flow/before-review.png)    | [Agora](../screenshots/flow/review.png)    |
| Studio            | [Antes](../screenshots/flow/before-studio.png)    | [Agora](../screenshots/flow/studio.png)    |

Mesmo projeto sintético em 1366 × 768, PT-BR. Os hashes e horários variam porque cada repositório é novo. A versão atual inclui um segundo projeto de nome longo e 36 arquivos auxiliares. A imagem inicial anterior registra o carregamento. O driver espera a conexão na versão atual. Também há [erro recuperável](../screenshots/flow/stale.png), [histórico](../screenshots/flow/history.png), [grafo](../screenshots/flow/graph.png), [tarefa](../screenshots/flow/task.png), [resultado simulado](../screenshots/flow/result.png) e [inglês](../screenshots/flow/en.png).

Ajustes após inspeção no WebView2 incluíram remover a sobreposição do painel de atividade sobre o histórico, corrigir uma data renderizada como objeto, conter a largura da lista de projetos e recuperar o foco ao abrir o formulário. O script verifica a largura do documento na retomada a [440 × 480](../screenshots/flow/resume-440.png), [1920 × 1080](../screenshots/flow/resume-1920.png) e [1093 × 614 com fator 1,25](../screenshots/flow/resume-1093.png). São métricas emuladas pelo Chromium. A escala física do Windows não mudou. As demais telas não têm pares em todas as escalas. A revisão não equivale a uma auditoria WCAG.

O detector da [ui-humanizer](https://github.com/gabrielgreco1/skills/tree/main/ui-humanizer) rodou antes e depois com `python -I scripts/audit.py <raiz>/apps/desktop/src` a partir da pasta da skill. Apontou 24 ocorrências de gradientes e máscaras antes e 22 depois. As marcas de serifada (2), borda (10), raio (1) e grade (1) permaneceram. O detector conta regras CSS, inclusive regras sobrescritas. Mantivemos a identidade do LapLace e reduzimos a competição entre o cabeçalho e a revisão. O Studio permanece o editor CodeMirror real.
