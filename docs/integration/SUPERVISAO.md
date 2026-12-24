# Supervisão, recuperação e Arena no Windows

## Decisão de engenharia

Na integração `949c06b`, três regressões adicionais falharam antes da correção. A leitura do catálogo por um segundo processo marcou uma execução ativa como interrompida. Uma falha simulada no segundo arquivo fez a reversão do primeiro sobrescrever os bytes que um editor havia acabado de salvar. E um arquivo rastreado que cresceu para 12.289 bytes produziu um diff em vez de declarar a falta de cobertura. A leitura do código mostrou que o limite de 12 KiB convertia ausência de bytes em exclusão.

A correção mínima seria esconder o botão de aplicar quando a prévia fosse incompleta. Isso deixaria a mesma falha acessível por IPC e não protegeria o intervalo entre a leitura e o efeito. Uma alternativa de maior alcance, com diário transacional por arquivo e recuperação após desligamento, exigiria um esquema novo, migração e protocolo de retenção. Nesta etapa mantivemos IPC v2 e SQLite v16. O serviço exige cobertura de ambos os lados do diff, revalida os efeitos por arquivo e preserva a edição externa durante a reversão. A proposta segue a v2.1, §§ 9, 12, 16 e 17, em especial INV-02/04/07/08/13. Para voltar à revisão anterior, o catálogo permanece legível. Evite usar o aplicador antigo.

## Percursos e provas

| Aceite       | Caminho real                                                                                                          | Resultado e fronteira                                                                                                                                                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F4-M01       | `PlannerSupervisionView` → cliente → `planner_request` → `planner.planCreate`, `planner.planPreflight` → Git e SQLite | O plano observa HEAD, branch, índice e estado do disco. O supervisor verifica a base de novo.                                                                                                                                                                                      |
| F4-M02.A1    | `planner.executionStart` → `PlannerSupervisor` → worktree Git e eventos F4 → `executionEvents`                        | O segundo leitor respeita o PID vivo. Com morte do sidecar, a reabertura preserva a tentativa interrompida sem repetir o efeito. O teste de queda usa um mock suspenso. O teste de cancelamento usa um processo Node local.                                                        |
| F4-M03.A1/A2 | `diffGet` → `diffReview` → `applyLocal` → backup de overlay, validação e registro F4                                  | Aprovar a revisão e aplicar são ações separadas. A aplicação verifica digest, bytes, revisão, autorização, HEAD, branch e índice. Conflito antes da escrita ou reversão incompleta registra `aborted_conflict`. Neste último caso `appliedPaths` identifica o que requer inspeção. |
| F4-M03.A3    | `verifierDefine` → `verifierApprove` → `verifierRun` → processo, saída limitada e registro SQLite                     | Um ID de execução com worktree limpa ou ausente bloqueia a chamada. Reutilizar um ID de requisição com outro alvo ou definição não reaproveita a aprovação anterior.                                                                                                               |
| F5-M01       | `IntelligenceView` → `intelligence_request` → `arena.sessionRun` → F4 → `sessionReview`                               | As alternativas rodam em sequência em worktrees separadas, com base e critérios comuns. A tela cria edições propostas. A suíte adicional usa o IPC do sidecar para executar programas e um verificador comum em cada worktree. A revisão humana segue obrigatória.                 |

## Limites de confiança e recuperação

O limite de captura F4 continua em 12 KiB por arquivo. Um destino grande ou não regular impede a publicação do diff. Preserve a worktree e compare-a manualmente antes de limpá-la. Examine novamente qualquer exclusão registrada por uma versão anterior. A aplicação faz comparações otimistas e publicação por arquivo. Ainda pode haver uma corrida com outro processo entre a última comparação e a operação do sistema de arquivos. Não há transação atômica para vários arquivos, garantia de restauração de ACLs ou recuperação automática de gravação interrompida pela queda do processo. Em caso de conflito, pare as escritas, compare os caminhos pendentes e a worktree preservada com o backup e revise cada alteração antes de repetir. Se o PID tiver sido reciclado, a identificação conservadora pode adiar a reconciliação.

Worktree separa o diretório de trabalho. Um processo local continua tendo as permissões do usuário. O perfil de verificação não constitui sandbox. A modalidade estrita permanece bloqueada e estes testes não demonstram confinamento, execução por IA ou sucesso da janela distribuída.

## Experimento de aceitação independente

No Windows x64 com Node 24.22.3, o ensaio `f5-arena-computation.test.ts` exercitou uma base Git descartável e o protocolo JSONL do próprio serviço. As duas variantes geraram uma função JavaScript em suas respectivas worktrees por processos locais e ambas retornaram código zero. A mesma definição aprovada de verificador executou uma tabela externa de entradas sobre cada implementação.

| Variante            | Saída para 0, 0,29 e 12,34 reais em centavos | Veredito               |
| ------------------- | -------------------------------------------- | ---------------------- |
| `Math.trunc(100*x)` | 0, 28, 1234                                  | Reprovada              |
| `Math.round(100*x)` | 0, 29, 1234                                  | Aprovada nesta amostra |

Em uma execução de desenvolvimento, o par levou 23,03 s e os dois verificadores levaram 447 e 202 ms pelo IPC. O teste inteiro levou 29,10 s e recuperou os dois registros após reinício e limpeza das worktrees. O checkout original manteve HEAD, índice, refs e status. Este caso de ponto flutuante é um contraexemplo reproduzível, sem pretensão de validar todas as entradas ou recomendar uma política monetária.

O serviço exige o efeito `run_agent` também para iniciar um processo local com argumentos. O teste usa o sidecar diretamente. A ponte da janela recusa novos argumentos arbitrários até existir confirmação nativa do comando exato. A tela não disponibiliza este experimento como ação automática.

**Falhas observadas.** Sob concorrência com builds, houve expiração de comandos Git e do tempo global de testes. Isso expôs uma falha adicional. Após exceção em uma hipótese, a Arena mantinha `running` indefinidamente. O serviço agora associa a execução antes de aguardar, invalida a sessão em caso de erro e grava o motivo na hipótese em uma transação. A transição para `running` é condicional para impedir dois lançamentos. Uma queda abrupta de todo o processo ainda pode deixar a sessão F5 sem fechamento. Consulte a tentativa F4 retida e crie outra sessão após revisar os efeitos. Não há retomada automática da Arena.

Para repetir, na pasta `apps/local-service`, execute `node --test --test-concurrency=1 test/f4-*.test.ts test/f5-arena*.test.ts`. As fixtures são locais. A simulação de timeout na Arena não substitui os ensaios de processo local real.
