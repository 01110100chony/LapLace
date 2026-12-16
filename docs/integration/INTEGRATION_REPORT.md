# LapLace — Relatório de Integração e Convergência (`F0–F5 × Living Systems v1.1`)

> **[Candidato de dezembro](BETA.md)** — O PR 5 reconcilia a RC e a main. F1 compara a fonte ao reabrir e F2 confere o contexto antes de autorizar e disponibilizar o conteúdo. O restante deste documento descreve a RC histórica.

**Branch de integração:** `integration/f0-f5-living-systems-v1` (head de código funcional pós-Gate F: `c5b1d39`)  
**Data da consolidação:** 25/11/2026  
**Escopo:** Reconciliação completa de engenharia entre o tronco funcional **F0–F5** (`advanced_intelligence_f5` / `952b196`, schema SQLite **v16**), a correção de auditoria F4 (`4c8f9fb`), a direção visual **Living Systems v1.1** (`visual_v1_1` / `living_systems_lab_ui`), o domínio puro [`packages/core`](../../packages/core/package.json) (`ad967e1` como referência fundacional) e os contratos normativos da [Arquitetura Consolidada v2.1](../planning/ROADMAP.md#fonte-normativa).

---

## 1. Síntese Executiva e Veredito

O LapLace está consolidado nesta Release Candidate solo (`0.1.0`) na branch `integration/f0-f5-living-systems-v1` com **125/125 testes JS/TS aprovados** (`0` falhas, `0` ignorados), **14/14 testes unitários Rust GNU aprovados**, **smoke funcional do instalador Windows x64 GNU NSIS aprovado (`scripts/smoke-windows.ps1`, código `0`)** e **0 achados críticos** remanescentes após revisão adversarial independente (Gate F).

**Veredito técnico honesto:**

- **Apto para validação solo no desktop Windows x64 GNU** para todo o fluxo local-first/offline e simulado (`F0`, `F1`, `F2`, `F3`, `F4` com `mock_supervised` / `local_process_job`, `F5` com `Arena`, `Replay`, `BKM` e `Proatividade`, além de `KGraph` espacial e `PreviewLab` isolado).
- **Não promovido a homologação completa de produção** enquanto permanecerem abertas as condições externas obrigatórias:
  1. **`F4-M02.A2` (Bloqueio estrutural LPAC):** `codex_cli_isolated` (`verified_isolated` / `isolated_probe`) permanece **BLOQUEADO** por política fail-closed (`execution_backend_blocked`) devido à falha `0xc0000142` (`STATUS_DLL_INIT_FAILED`) em inicialização de processo filho LPAC no Windows GNU + `GetFinalPathNameByHandleW` erro `5` em `CODEX_HOME`.
  2. **`F1-M06.A1` / Issue `#1`:** Piloto real em dois projetos autorizados e walkthrough visual humano com o autor permanecem **PENDENTES** (a verificação automatizada via Chrome DevTools MCP no Gate E foi bloqueada por ausência de `DevToolsActivePort ENOENT`, delegando a inspeção visual ao binário desktop nativo instalado).
  3. **`F1-T14.A1` (CI Windows MSVC):** Execução hospedada em `.github/workflows/ci.yml` segue **PENDENTE** (sem `git push` ou PR autorizado nesta intervenção).
  4. **Capacidades externas reais não exercitadas neste ambiente:** consulta autenticada com `codex.exe` real externo (`codex_cli_workspace`, sinalizado explicitamente como `verified: false` no `boundaryStatus`), transferência de rede/GCM em `clone.start`, coleta empírica pós-held-out de `F5-M03` e modo daemon com aplicativo fechado (`F5-M04.A2`, estritamente bloqueado em `disabled_deferred`).

---

## 2. Reconciliação das Fontes e Commits de Convergência

| Origem / Gate                  | Referência / Commit                                    | Contribuição reconciliada na integração                                                                                                                                                                                                                                                                                                      |
| ------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tronco funcional F0–F5         | `952b196` (`advanced_intelligence_f5` sobre `03b20ad`) | Catálogo SQLite v16, contratos F0–F5, serviços F1–F5, ponte IPC Tauri/Rust v2, sidecar e `codex-job`.                                                                                                                                                                                                                                        |
| UI Living Systems v1.1         | `living_systems_lab_ui` / `visual_v1_1`                | Tokens, tipografia editorial, shell desktop, `SpectralField`, instrumentos compartilhados e `PreviewLab` sem IPC.                                                                                                                                                                                                                            |
| **Gate B** (Backend & Pipes)   | `c788975`                                              | Hardening do compilador F2 com projeção bitemporal F3, correções no `dirty-overlay-service`, timeouts Rust extendidos, `planner-supervisor` pipes limitados e `db` v16 íntegro.                                                                                                                                                              |
| **Gate C** (UI × Capabilities) | `ea39752`                                              | Convergência do shell Living Systems v1.1, `ProjectGraphView` espacial, conexão de instrumentos compartilhados (`RevisionStrata`, `LaneSwitch`, `SignalRibbon`, `WorkDisclosure`) aos workbenches operacionais F2–F5 e isolamento zero-IPC em `PreviewLab`.                                                                                  |
| **Gate D** (Regressões)        | `fa9b7f6`                                              | Novos testes de grafo/IPC em `@laplace/desktop` (`25/25`) e suíte integrada F0–F5 de ponta a ponta em `integration-convergence.test.ts`.                                                                                                                                                                                                     |
| **Gate F** (Segurança & Audit) | `c5b1d39`                                              | Correção integral dos achados da revisão adversarial: `safe-path.ts` (symlinks/junctions/ADS), bloqueio `.cmd`/`.bat`, redação `db_only` em conflitos F3→F2, timeouts MCP stdio, `codex_cli_workspace.verified = false`, trava de reexecução na Arena, diálogos nativos OS no host Rust (`main.rs`) e checkboxes explícitos nas views React. |
| **Gate G** (Docs & RC)         | Head atual (`docs/integration/*`, `STATUS.md`)         | Matrizes de conformidade/capacidade, evidências de QA, notas de lançamento e instalador NSIS permanente em `%LOCALAPPDATA%\Laplace`.                                                                                                                                                                                                         |

---

## 3. Convergência Arquitetural e Contratos Mantidos

1. **Fronteira pura em `packages/core`:** Preserva `"types": []`, zero acesso a `node:*`, filesystem, rede ou relógio não-determinístico (`18/18` testes unitários).
2. **Escopo e proveniência (`INV-01`, `INV-04`, `INV-12`):** Todas as operações novas F1–F5 trafegam `IdentityScope` (`projectId`, `bindingId`, `worktreeId`) de 64 hexadecimais, validado tanto no host Rust (`ipc.rs` / `valid_project_id`) quanto no SQLite do sidecar; seleções concorrentes no renderer descartam respostas atrasadas por geração/chave.
3. **Separação estrita Lab vs Operacional:** `PreviewLab.tsx` opera exclusivamente sobre fixtures estáticas em memória (`preview/fixtures.ts`), sem importação nem chamada a `ipc.ts`. Os mesmos instrumentos visuais (`RevisionStrata`, `LaneSwitch`, `LivingInstruments`) servem às superfícies reais conectadas aos serviços F2–F5.
4. **Hardening defesa em profundidade (Gate F, `c5b1d39`):**
   - Contenção de caminhos (`resolveContainmentPath` em [`safe-path.ts`](../../apps/local-service/src/safe-path.ts)) percorre segmento a segmento via `lstatSync` + `realpathSync.native`, rejeitando junctions, symlinks pendentes (dangling), traversal relativo, caminhos absolutos e ADS Windows (`:`). Aplicada em [`planner-supervisor.ts`](../../apps/local-service/src/planner-supervisor.ts), [`planner-service.ts`](../../apps/local-service/src/planner-service.ts), [`dirty-overlay-service.ts`](../../apps/local-service/src/dirty-overlay-service.ts), [`bitemporal-service.ts`](../../apps/local-service/src/bitemporal-service.ts) e [`pin-purge-service.ts`](../../apps/local-service/src/pin-purge-service.ts).
   - Confirmação dupla em operações de alto risco no desktop: checkboxes explícitos de intenção humana no React + caixas de diálogo nativas do sistema operacional no host Rust ([`main.rs`](../../apps/desktop/src-tauri/src/main.rs)) para `codex.start`, `memory.purgeStart`, `memory.exportExceptionGrant`, `memory.overlayReconstruct`, `planner.applyLocal` e `planner.verifierApprove`.
   - Timeouts estendidos (`125s`) em [`ipc.rs`](../../apps/desktop/src-tauri/src/ipc.rs) alinhados para operações longas (`QueryRun`, `VerifierRun`, `ExecutionStart`, `ApplyLocal`, `OverlayCapture`, `OverlayReconstruct`, `ArenaSessionRun`).

---

## 4. Divergências Registradas e Decisões

Nenhuma invariante `INV-01`–`INV-14` nem contrato `D1`–`D21` da v2.1 foi alterado silenciosamente durante a convergência:

- **Incompatibilidade observada (`codex_cli_workspace` status reportado em `boundaryStatus`):** Até `fa9b7f6`, `planner-service.ts` marcava `codex_cli_workspace.verified` como `helperAvailable`. No Gate F (`c5b1d39`), alinhou-se estritamente ao `INV-07` ajustando `verified: false` (mantendo `available: helperAvailable`), porque `laplace-codex-job.exe` em modo Workspace Dev controla término de árvore via Job Object Windows, mas **não** prova confinamento LPAC de filesystem/rede.
- **Limitação de ambiente (`Gate E` visual via Chrome DevTools):** A sonda via browser headless falhou no MCP Chrome DevTools (`DevToolsActivePort ENOENT` no perfil padrão do Chrome no host Windows), sem alterar perfis do navegador do usuário; a validação visual interativa fica documentada como pendência explícita no binário desktop instalado.

Para o detalhamento completo por invariante e decisão, consulte [ARCHITECTURE_CONFORMANCE_MATRIX.md](ARCHITECTURE_CONFORMANCE_MATRIX.md), [CAPABILITY_MATRIX.md](CAPABILITY_MATRIX.md) e [QA_EVIDENCE.md](QA_EVIDENCE.md).
