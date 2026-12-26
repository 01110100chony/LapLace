# Studio no Windows

## Continuidade

Selecione código para preparar uma tarefa, consultar o agente ou guardar uma decisão. A linha inicial orienta a seleção do trecho capturado. Confira as linhas e o conteúdo da prévia antes de aprovar. O botão **Capturar e anexar** lê o arquivo inteiro salvo. O índice Git e o rascunho do CodeMirror são versões independentes. Consulte o [roteiro e a matriz](FLOW.md).

## Decisão para a RC

O Explorer de F4 observa a topologia Git e o Pre-Flight verifica a base de um plano. Antes deste incremento, para saber se outra worktree cadastrada também alterou um alvo, o autor precisava abrir Alterações Git em cada pasta, anotar nomes e cruzá-los com o plano. A aba **Studio** permite comparar as duas leituras e os alvos de um plano da pasta atual em uma única tela. Funciona também com uma só pasta, por exemplo para identificar quando um plano toca a fonte da decisão exibida na Retomada.

1. Abra a pasta principal. Se ainda não houver outra worktree cadastrada, use **Studio → Impacto → Cadastrar worktree** para escolher uma pasta vinculada. O Studio volta a consultar a identidade do projeto atual.
2. Em **Studio → Impacto**, selecione a outra pasta e escolha **Analisar alterações**. A seleção por si só não lê a outra worktree. Confira os horários e os dois HEADs.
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

O identificador do catálogo resolve a worktree no serviço. O serviço confere a identidade Git e reaproveita as regras de caminhos da captura, incluindo exclusões, links e projetos aninhados. O editor trabalha sobre arquivos regulares UTF-8 existentes de até 88 KiB, contando BOM e finais de linha. O recibo combina identidade, versão do arquivo, bytes e revisão Git. Salvar é explícito, refaz a inspeção e usa substituição com arquivo temporário no mesmo diretório. A última comparação reduz a janela de corrida externa, pois o sistema de arquivos não oferece uma operação condicional pelo hash. A gravação não executa comandos do projeto nem entrega contexto a um agente.

O incremento é aditivo e não migra SQLite. A reversão remove a superfície de edição e as duas operações. Arquivos já salvos permanecem na worktree para revisão via Git. Preferências locais de navegação podem ser apagadas sem afetar arquivos ou evidências.

### Do projeto ao código

**Ctrl+K** localiza projetos e ações de abertura no Studio. A área de trabalho filtra por nome, pasta ou branch observada. A Retomada abre o caminho atual de uma fonte verificada. Uma alteração local também pode ser aberta a partir de **Alterações Git** ou de **Impacto**.

**Ctrl+P** sugere abas, fontes verificadas, mudanças e itens admitidos na pasta digitada. Digite uma barra para navegar em subpastas ou informe o caminho relativo completo. As sugestões por pasta usam prefixo e respeitam a política de leitura. A lista Git indica quando é parcial. Atualize para observar alterações externas.

No [CodeMirror 6](https://codemirror.net/), **Ctrl+F** abre busca e substituição e **Ctrl+G** leva a uma linha. Pressione **Esc** antes de **Tab** para mover o foco para fora do editor. O realce cobre JS/TS e JSX/TSX, JSON, HTML, CSS, Markdown, Python e Rust. Até oito abas por worktree. Histórico de edição, cursor e rolagem ficam na memória do Studio e só são reaproveitados para a mesma revisão e o mesmo texto. A janela pede confirmação antes de descartar edições pendentes. Uma queda pode perder rascunhos.

**Comparar** mostra o rascunho contra o arquivo aberto. **Fonte da decisão** compara o trecho da captura original com a leitura datada do disco, sem incluir o rascunho. A decisão continua exigindo revisão humana na Retomada. **Impacto** consulta mudanças em disco sob demanda. Nenhuma dessas leituras inicia um agente.

### Uso na bancada

1. Cadastre o projeto pelo Workspace e abra **Studio**. Selecione uma worktree verificada na bancada ou clique no nome da branch para abrir **Branches e worktrees**. Crie uma branch no HEAD, escolha essa branch em **Criar worktree de uma branch existente**, indique o nome da nova pasta e selecione a pasta-pai.
2. No explorador, navegue pelas pastas ou filtre pelo início do nome. Abra o arquivo, edite e use **Salvar** ou **Ctrl+S** dentro do editor. A comparação do rascunho usa a versão aberta como base.
3. Se a revisão mudou ou o destino ficou indisponível, copie o rascunho se precisar conciliá-lo com a edição externa. **Reler** solicita confirmação antes de substituir um rascunho. Arquivos com finais de linha mistos aparecem em modo de leitura.
4. Entre em **Git e diff** para revisar o que o Git observou no disco e no índice. Use **Contexto Codex** para chegar ao fluxo existente de seleção e consentimento.
5. Ao reabrir o aplicativo com o mesmo checkout selecionado, a bancada restaura suas abas de arquivos e relê o disco. O texto ainda em rascunho fica na memória da janela. Salve antes de fechar.

Para trocar a branch de uma worktree existente, escolha **Trocar para branch existente**, informe a branch local e confirme. A troca exige o checkout limpo. Consulte **Git e diff** quando houver alterações. A criação de worktree usa uma branch livre e uma subpasta com nome simples, sem espaços.

### Decisão ADE-02 · Criar branch local

A bancada permite selecionar worktrees cadastradas, mas a criação de uma branch ainda exige trocar de ferramenta. A primeira operação de escrita Git cria uma ref local a partir do HEAD que o autor conferiu. O serviço resolve a pasta cadastrada, confirma a identidade, valida o nome com Git e recusa uma base diferente daquela exibida. A chamada usa o executor Git que desativa hooks e não solicita checkout, atualização remota nem execução de filtros. Git recusa nomes existentes e governa a escrita da ref.

Criar também a worktree envolve destino escolhido, checkout, regras de filtros e recuperação de criação parcial. A criação de ref entrega uma operação que pode ser verificada isoladamente. O contrato IPC é aditivo e dispensa migração. Retirar a operação e o comando da bancada reverte a interface. As refs criadas continuam no repositório para revisão pelo autor.

### Decisão ADE-03 · Troca de branch local

A troca usa o mesmo identificador do catálogo e exige a branch e o HEAD observados na bancada. O serviço recusa mudanças rastreadas ou não rastreadas, operações Git em andamento, checkout com gitlinks, filtros e configurações incluídas. O Git recebe apenas uma branch local existente, com hooks desativados, sem recursão em submódulos, sem sobrescrever arquivos ignorados e com a proteção nativa contra branch em uso por outra worktree. A inspeção anterior não é um bloqueio contra editores externos. Git continua sendo responsável por proteger os caminhos na hora de aplicar o checkout.

Consideramos executar `switch` sem inspeção e deixar o Git carregar alterações locais compatíveis. A troca supervisionada recusa esse transporte para manter a revisão associada à worktree e à branch observadas. A reversão remove o comando e a operação IPC. A branch selecionada permanece observável por Git e o usuário pode trocar de volta após rever o estado.

### Decisão ADE-04 · Criar worktree vinculada

A criação usa uma branch local já existente, um nome de subpasta e a pasta-pai escolhida no seletor nativo. O serviço confirma a identidade da origem e recusa destino existente, pai dentro de checkout cadastrado ou do catálogo, filtros, configurações incluídas e submódulos no commit de destino. O comando Git nativo protege branches em uso e recebe uma pasta nova. O serviço lê o resultado e confirma identidade comum, branch e HEAD antes de cadastrar.

Uma criação concluída com falha no cadastro devolve o caminho para adoção pelo Workspace. Falha, cancelamento ou timeout não disparam nova tentativa nem remoção automática de uma pasta que possa conter trabalho. A alternativa de clonar duplicaria o repositório e perderia o vínculo comprovado. A reversão remove o comando e o IPC e mantém as worktrees e os registros legítimos para revisão.

As opções abaixo são propostas, sem promessas de disponibilidade na RC. Todas exigem uma decisão específica antes de ampliar permissões ou persistência.

- **Recuperação.** Avaliar recuperação de rascunhos com consentimento e retenção explícitos. O teste ADE-01 cobre escritores sequenciais com observações sobrepostas, substituição por link e permissão de gravação. Exclusão mútua com processos externos e recuperação de uma queda durante a publicação exigem ensaios próprios.
- **Terminal.** Uma sessão nativa requer [ConPTY](https://learn.microsoft.com/en-us/windows/console/creating-a-pseudoconsole-session) com canais próprios de entrada e saída, redimensionamento e encerramento da árvore de processos. [xterm.js](https://xtermjs.org/docs/guides/security/) pode renderizar o fluxo. Saída, sequências de controle e links precisam de tratamento como dados não confiáveis. O terminal interativo tem a autoridade do usuário e não demonstra confinamento. Ensaiar colagem multilinha, Unicode, saturação de saída e fechamento forçado. Não persistir teclas nem variáveis de ambiente.
- **Codex e outros agentes.** Validar o [App Server](https://developers.openai.com/codex/app-server/) por stdio com schema da versão instalada, além do adaptador de consulta existente. O [protocolo de retomada e aprovação](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md) prevê eventos pendentes na reconexão. Guardar associação local entre thread, escopo, destino, revisão do manifesto e última operação confirmada. Reconciliar IDs antes de continuar. Após interrupção, exibir resultado desconhecido e pedir confirmação em vez de repetir comandos. Cada provedor precisa declarar capacidades comprovadas, incluindo cancelamento, citações observáveis e retomada. Inspecionar resposta a revogação, troca de conta e duplicação de eventos.
- **Especificações vivas e Arena.** Derivar uma verificação da decisão humana só após aprovação explícita do critério, comando, ambiente e orçamento. Executar em worktrees de mesma base, fixar o teste antes da geração dos patches e validar seu digest fora delas. Um teste editado pelo próprio agente deixa o aceite inconclusivo. Usar como controles um comentário inócuo, uma mudança de unidade e um patch que altera o teste. Comparar saídas, custos e resultados registrados. Reaproveitar falhas por caminho, versão da regra e base, exibindo a tentativa que originou o aviso e permitindo marcar uma causa superada. Medir reincidência e alertas falsos contra busca lexical antes de ativar recomendações.

## Reprodução

Na raiz, execute `node --test --test-concurrency=1 apps/desktop/test/studio-editor.test.ts apps/desktop/test/studio-impact.test.ts` com as dependências instaladas. O ensaio usa Git, SQLite e o sidecar TypeScript reais em uma pasta descartável, sem WebView. Cria duas worktrees, um plano com backend simulado sem executar agente, uma alteração no índice, outra no disco e um arquivo sem sobreposição. Compara o HEAD e índice das duas pastas e as refs compartilhadas antes e depois da leitura. Move a outra pasta para verificar a recusa da leitura seguinte. O teste unitário adicional cobre renomeação, caixa, conflito de índice e resultado limitado com DTOs sintéticos.
