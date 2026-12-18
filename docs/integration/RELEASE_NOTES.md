# LapLace `0.1.0` — Notas da Release Candidate Integrada (`F0–F5 × Living Systems v1.1`)

> **[Candidato de dezembro](BETA.md)** — Ainda sem pré-release. O novo fluxo compara a versão da decisão ao disco. Uma aprovação anterior não basta para entregar uma fonte alterada. A aba Studio e os novos ensaios de supervisão são experimentais. O restante deste documento descreve a RC histórica.

**Branch:** `integration/f0-f5-living-systems-v1` (`c5b1d39` + documentação Gate G)  
**Alvo empacotado:** Windows x64 GNU (`x86_64-pc-windows-gnu`) via instalador NSIS sem assinatura  
**Instalador verificado (SHA-256):** `5EFA51D69F24CF3FADFDE4E4D6F5313A08B7AE2DF45D9A2AB383642809837BFD` (`29346970` bytes)  
**Instalação local para avaliação:** `%LOCALAPPDATA%\Laplace\laplace.exe`

---

## 1. O que está integrado nesta RC

Esta Release Candidate unifica todas as capacidades funcionais desenvolvidas de **F0 a F5** com a linguagem visual **Living Systems v1.1** e o domínio puro em `packages/core`:

- **F0/F1 — Retomada, Catálogo SQLite v16 & Identidade Tripla (`INV-12`):** Registro de checkouts locais e clones isolados (`laplace-git-job.exe`), inspeção Git somente leitura (`--no-optional-locks`), captura C01, busca C02 FTS5, `project.resume`, decisões versionadas, expurgo retomável e relocalização segura.
- **Living Systems v1.1 + `ProjectGraphView` + `PreviewLab`:** Shell editorial unificado (Noir/Astra/Quartz), campo espectral passivo, grafo espacial interativo de contexto e decisões (`KGraph`) e laboratório visual `PreviewLab` estritamente isolado sem IPC.
- **F2 — Context Compiler, Grants por Sessão & Canal MCP (`ContextCompilerView`):** Compilação determinística com precedência de camadas (`INV-09`), conflitos materiais visíveis (`INV-11`), grants ligados a `manifestDigest`, pacotes portáteis `ContextPackage` / reavaliação `Handoff`, canal stdio `mcp-gateway.cjs` auditável e comparação pareada de canais.
- **F3 — Memória Bitemporal `(V, K)`, CAS Externo, Inbox & DirtyOverlay (`MemoryWorkspaceView`):** Histórico imutável de afirmações e correções retroativas, pins CAS fora do Git com proteção da última prova (`pin_protected`), Inbox humana com scanner de segredos e recusa incondicional de `db_only`, e captura/reconstrução segura de overlays OCC.
- **F4 — Planejador Git, Pre-Flight, Worktrees Isoladas & Verificadores (`PlannerSupervisionView`):** Simulação passiva, drift check, `OperationGrant` proporcional à operação, execução supervisionada em worktree dedicada (`mock_supervised` e `local_process_job` via Job Object Windows), diff revisável sem aplicação automática, `applyLocal` com OCC duplo + backup preventivo + rollback, e verificadores assinados por `definitionDigest`.
- **F5 — Arena, Replay Bitemporal, BKM & Proatividade (`IntelligenceView`):** Comparação paralela de hipóteses sobre base única, viagem temporal `(V, K)` com tombstones sem ressurreição, hipóteses simbólicas anti-inflação e gate held-out reversível, e sugestões proativas passivas/agendamento opt-in com aplicativo aberto.
- **Hardening Gate F (`c5b1d39`):** Contenção contra junctions/symlinks/ADS (`safe-path.ts`), bloqueio `.cmd`/`.bat`, redação de conflitos `db_only`, checkboxes explícitos nas interfaces e diálogos nativos Windows no host Rust antes de ações críticas (`PurgeStart`, `ExportExceptionGrant`, `OverlayReconstruct`, `ApplyLocal`, `VerifierApprove`, `codex.start`).

---

## 2. Roteiro Recomendado para Avaliação Solo pelo Autor

1. **Abra o aplicativo instalado** em `%LOCALAPPDATA%\Laplace\laplace.exe` (via atalho ou terminal) e confira visualmente os temas/densidade no cockpit (`Home` → `Retomada` → `KGraph`).
2. **Teste o fluxo completo em uma cópia descartável de repositório Git** (evite usar inicialmente seus repositórios críticos antes do piloto `Issue #1`):
   - Cadastre o checkout, faça uma captura (`Contexto`) e indexe para testar busca FTS5 e `Compilador (F2)`.
   - Na aba `Memória (F3)`, registre uma afirmação bitemporal, crie um Pin CAS, capture um `DirtyOverlay` e inspecione a `Linha do tempo / KGraph`.
   - Na aba `Supervisão (F4)`, crie um plano `mock_supervised` (ou `local_process_job` com binário seguro), emita o `OperationGrant`, execute na worktree dedicada, revise o diff, aplique localmente (`applyLocal`) confirmando o diálogo nativo Windows e aprove/execute um verificador.
   - Na aba `Inteligência (F5)`, execute uma sessão `Arena` `mock_supervised` com 2 hipóteses, navegue no `Replay (V, K)`, teste o Gate Adaptativo BKM e configure uma janela opt-in de Proatividade.
3. **Verifique o `PreviewLab`** na navegação do app confirmando ausência de chamadas reais ao serviço e paridade visual com os instrumentos dos workbenches.

---

## 3. Limites, Não-Garantias e Próximos Desbloqueios

- **Não utilize em segredos sem isolamento LPAC:** `codex_cli_isolated` / `verified_isolated` permanece **bloqueado** (`execution_backend_blocked`, `0xc0000142`). O modo `codex_cli_workspace` reporta `verified: false` (Job Object sem confinamento de filesystem/rede).
- **Execução com app fechado desativada:** `appClosedMode` permanece travado em `disabled_deferred`.
- **Pendências fora do escopo offline:** Piloto guiado F1 (`Issue #1`), validação visual humana após bloqueio do Chrome DevTools (`ENOENT`), CI hospedado Windows MSVC (`.github/workflows/ci.yml`), piloto com Codex CLI real externo autenticado e coleta empírica pós-held-out de BKM.
