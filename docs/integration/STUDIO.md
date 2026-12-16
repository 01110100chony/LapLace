# Studio no Windows

## Decisão para a RC

O Explorer de F4 observa a topologia Git e o Pre-Flight verifica a base de um plano. Antes deste incremento, para saber se outra worktree cadastrada também alterou um alvo, o autor precisava abrir Alterações Git em cada pasta, anotar nomes e cruzá-los com o plano. A aba **Studio** permite comparar as duas leituras e os alvos de um plano da pasta atual em uma única tela. Funciona também com uma só pasta, por exemplo para identificar quando um plano toca a fonte da decisão exibida na Retomada.

1. Adicione a pasta principal e uma worktree vinculada ao Workspace. Reabra o projeto depois de adicionar a segunda pasta.
2. Em **Studio**, selecione a outra pasta e escolha **Analisar alterações**. A seleção por si só não lê a outra worktree. Confira os horários e os dois HEADs.
3. Se houver plano salvo, selecione-o para destacar os alvos. Abra **Alterações Git** para inspecionar a pasta atual ou **Supervisão** para revalidar o plano. Repita a análise após modificar os arquivos.

O conjunto de pares vem de `project.identity`. Só entram outros registros verificados do mesmo projeto lógico e binding. A análise chama `working.list` para cada ID legado escolhido e `planner.planList` no escopo atual. O cliente valida IDs, o serviço confere a identidade do checkout, e a UI descarta resultados atrasados ao trocar de pasta. A projeção local considera os dois nomes de uma renomeação reportada pelo Git, os alvos e edições propostos e o caminho da fonte histórica verificada da decisão. Não grava snapshots, não inicia agentes e não altera o contrato ou o banco. Retirar a entrada da navegação e o componente reverte a mudança.

**Limite da prova.** O Git confirma conflitos de índice. Coincidências de caminho são sinais de revisão. O agrupamento ignora caixa para sinalizar possíveis colisões no Windows, com risco de agrupar nomes distintos em pastas sensíveis à caixa. Cada lista traz até 80 mudanças admitidas pela política, pode omitir caminhos e é datada separadamente. Não há instantâneo atômico entre pastas. Commits divergentes, dependências indiretas e conflitos semânticos exigem outras verificações. Uma comparação limpa não autoriza execução. Conceder acesso por um caminho arbitrário ou usar somente o HEAD comum incluiria clones sem vínculo comprovado.

## Produtos de referência

Levantamento documental de 16/12/2026. Os links descrevem comportamentos de seus respectivos projetos. Não foram instalados hooks, conectores ou serviços para este estudo.

| Referência                                                                                           | Utilidade observada na documentação                                                 | Escolha para o LapLace                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Orca](https://orca.dev/)                                                                            | Coordena agentes em worktrees, com chat, terminal e revisão.                        | Manter a pasta, o plano e a evidência visíveis no mesmo fluxo. O primeiro incremento reduz a troca entre pastas antes de delegar.                                                    |
| [Entire](https://github.com/entireio/cli/blob/main/docs/architecture/sessions-and-checkpoints.md)    | Relaciona sessões e checkpoints com commits. Uma sessão pode atravessar worktrees.  | Associar cada tentativa, diff e teste à própria worktree. Evitar distribuir transcrições privadas via refs Git por padrão.                                                           |
| [ProjectMem](https://github.com/riponcm/projectmem)                                                  | Recupera tentativas malsucedidas e avisa quando o histórico do arquivo citado muda. | Reaproveitar o sinal de risco, com evidência local e revisão humana. Uma alteração de comentário não prova que a decisão perdeu validade. Não instalar hooks no repositório pessoal. |
| [GitHub Copilot](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent) | Expõe registros da sessão e revisão via pull request.                               | Distinguir registro de execução, aprovação do diff e verificação independente em base conhecida. Preservar a revisão offline.                                                        |

## Viabilidade e próximos experimentos

### Decisão ADE-01 · Editor local

Em `8b6b06c`, Alterações Git permite revisar versões capturadas, mas abrir um arquivo limpo para editar ainda exige sair do LapLace. A extensão mínima adiciona `working.openFile` e `working.saveFile` ao grupo IPC existente. A alternativa de instalar um editor com servidor de linguagens ampliaria dependências, leitura e execução no checkout antes de provar o ciclo de edição.

O identificador do catálogo resolve a worktree no serviço. O serviço confere a identidade Git e reaproveita as regras de caminhos da captura, incluindo exclusões, links e projetos aninhados. O editor trabalha sobre arquivos regulares UTF-8 existentes de até 12 KiB. O recibo combina identidade, versão do arquivo, bytes e revisão Git. Salvar é explícito, refaz a inspeção e usa substituição com arquivo temporário no mesmo diretório. A última comparação reduz a janela de corrida externa, pois o sistema de arquivos não oferece uma operação condicional pelo hash. A gravação não executa comandos do projeto nem entrega contexto a um agente.

O incremento é aditivo e não migra SQLite. A reversão remove a superfície de edição e as duas operações. Arquivos já salvos permanecem na worktree para revisão via Git. Preferências locais de navegação podem ser apagadas sem afetar arquivos ou evidências.

### Uso na bancada

1. Cadastre o projeto e as worktrees existentes pelo Workspace. Abra **Studio** e selecione a worktree verificada no seletor da bancada.
2. No explorador, navegue pelas pastas ou filtre pelo início do nome. Abra o arquivo, edite e use **Salvar** ou **Ctrl+S** dentro do editor. A comparação do rascunho usa a versão aberta como base.
3. Se a revisão mudou ou o destino ficou indisponível, copie o rascunho se precisar conciliá-lo com a edição externa. **Reler do disco** solicita confirmação antes de substituir um rascunho. Arquivos com finais de linha mistos aparecem em modo de leitura.
4. Entre em **Git e diff** para revisar o que o Git observou no disco e no índice. Use **Contexto Codex** para chegar ao fluxo existente de seleção e consentimento.
5. Ao reabrir o aplicativo com o mesmo checkout selecionado, a bancada restaura suas abas de arquivos e relê o disco. O texto ainda em rascunho fica na memória da janela. Salve antes de fechar.

As opções abaixo são propostas, sem promessas de disponibilidade na RC. Todas exigem uma decisão específica antes de ampliar permissões ou persistência.

- **Editor avançado.** Medir latência e cobertura do editor UTF-8 antes de avaliar [CodeMirror 6](https://codemirror.net/), sintaxe e arquivos maiores. O teste ADE-01 cobre escritores sequenciais com observações sobrepostas, substituição por link e permissão de gravação. Exclusão mútua com processos externos e recuperação de uma queda durante a publicação exigem ensaios próprios.
- **Terminal.** Uma sessão nativa requer [ConPTY](https://learn.microsoft.com/en-us/windows/console/creating-a-pseudoconsole-session) com canais próprios de entrada e saída, redimensionamento e encerramento da árvore de processos. [xterm.js](https://xtermjs.org/docs/guides/security/) pode renderizar o fluxo. Saída, sequências de controle e links precisam de tratamento como dados não confiáveis. O terminal interativo tem a autoridade do usuário e não demonstra confinamento. Ensaiar colagem multilinha, Unicode, saturação de saída e fechamento forçado. Não persistir teclas nem variáveis de ambiente.
- **Codex e outros agentes.** Validar o [App Server](https://developers.openai.com/codex/app-server/) por stdio com schema da versão instalada, além do adaptador de consulta existente. O [protocolo de retomada e aprovação](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md) prevê eventos pendentes na reconexão. Guardar associação local entre thread, escopo, destino, revisão do manifesto e última operação confirmada. Reconciliar IDs antes de continuar. Após interrupção, exibir resultado desconhecido e pedir confirmação em vez de repetir comandos. Cada provedor precisa declarar capacidades comprovadas, incluindo cancelamento, citações observáveis e retomada. Inspecionar resposta a revogação, troca de conta e duplicação de eventos.
- **Especificações vivas e Arena.** Derivar uma verificação da decisão humana só após aprovação explícita do critério, comando, ambiente e orçamento. Executar em worktrees de mesma base, fixar o teste antes da geração dos patches e validar seu digest fora delas. Um teste editado pelo próprio agente deixa o aceite inconclusivo. Usar como controles um comentário inócuo, uma mudança de unidade e um patch que altera o teste. Comparar saídas, custos e resultados registrados. Reaproveitar falhas por caminho, versão da regra e base, exibindo a tentativa que originou o aviso e permitindo marcar uma causa superada. Medir reincidência e alertas falsos contra busca lexical antes de ativar recomendações.

## Reprodução

Na raiz, execute `node --test apps/desktop/test/studio-impact.test.ts` com as dependências instaladas. O ensaio usa Git, SQLite e o sidecar TypeScript reais em uma pasta descartável, sem WebView. Cria duas worktrees, um plano com backend simulado sem executar agente, uma alteração no índice, outra no disco e um arquivo sem sobreposição. Compara o HEAD e índice das duas pastas e as refs compartilhadas antes e depois da leitura. Move a outra pasta para verificar a recusa da leitura seguinte. O teste unitário adicional cobre renomeação, caixa, conflito de índice e resultado limitado com DTOs sintéticos.
