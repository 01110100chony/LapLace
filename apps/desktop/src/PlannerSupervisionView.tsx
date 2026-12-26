import { useFlow } from "./flow";
import { t as tr } from "./locale/index.ts";
import { BenchHeading, WorkbenchNav, executionLabels } from "./Workbench";
import { VisualIcon } from "./VisualIcon";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  BoundaryStatusResult,
  ExecutionDiffResult,
  GitPlanRecord,
  IdentityScope,
  OperationEffect,
  OperationGrantRecord,
  PlannerBackendMode,
  PlannerExploreResult,
  PlannerOperationKind,
  PreFlightCheckResult,
  SupervisedExecutionEventsResult,
  SupervisedExecutionRecord,
  VerifierDefinitionRecord,
  VerifierPrivilegeProfile,
  VerifierRunRecord,
} from "@laplace/contracts";
import type { createDesktopClient } from "./ipc";
import { errorMessage } from "./ipc";
import { CopyableHash } from "./CopyableHash";
import {
  AgentObservatory,
  GitTopology,
  PreFlightAstrolabe,
} from "./instruments/LivingInstruments";
import { TextComparison } from "./TextComparison";

const preflightLabels = {
  valid: tr("Base válida"),
  blocked: tr("Bloqueada"),
  invalidated_by_drift: tr("Base alterada"),
};
const riskLabels = { low: "baixo", medium: tr("médio"), high: "alto" };
const executionStateLabels = {
  running: tr("Em execução"),
  cancelling: tr("Cancelando"),
  completed: tr("Concluída"),
  failed: tr("Falhou"),
  cancelled: tr("Cancelada"),
  interrupted: tr("Interrompida"),
  timeout: tr("Tempo esgotado"),
};
const worktreeLabels = {
  active: tr("Worktree ativa"),
  retained_for_review: tr("Worktree preservada para revisão"),
  cleaned: tr("Worktree removida"),
  orphaned: tr("Worktree sem vínculo"),
};
const approvalLabels = {
  pending: tr("Aguardando aprovação"),
  approved: tr("Aprovado"),
  revoked_by_redefinition: tr("Alterado · requer nova aprovação"),
};
type PlannerTab = "plans" | "runs" | "checks";

type PlannerClient = ReturnType<typeof createDesktopClient>["planner"];

export function PlannerSupervisionView({
  projectName,
  scope,
  client,
}: {
  projectId: string;
  projectName: string;
  scope: IdentityScope | null;
  client: PlannerClient;
}) {
  const scopeKey = scope
    ? `${scope.projectId}:${scope.bindingId}:${scope.worktreeId}`
    : null;
  const activeScopeKeyRef = useRef<string | null>(scopeKey);
  activeScopeKeyRef.current = scopeKey;
  const generationRef = useRef(0);

  const [tab, setTab] = useState<PlannerTab>("plans");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [boundary, setBoundary] = useState<BoundaryStatusResult | null>(null);
  const [exploration, setExploration] = useState<PlannerExploreResult | null>(
    null,
  );
  const [plans, setPlans] = useState<GitPlanRecord[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [preflight, setPreflight] = useState<PreFlightCheckResult | null>(null);
  const [grants, setGrants] = useState<OperationGrantRecord[]>([]);
  const [executions, setExecutions] = useState<SupervisedExecutionRecord[]>([]);
  const [eventsView, setEventsView] =
    useState<SupervisedExecutionEventsResult | null>(null);
  const [diffView, setDiffView] = useState<ExecutionDiffResult | null>(null);
  const [verifiers, setVerifiers] = useState<VerifierDefinitionRecord[]>([]);
  const [verifierRuns, setVerifierRuns] = useState<VerifierRunRecord[]>([]);

  // Plan builder state
  const { fromTask } = useFlow();
  const [planTitle, setPlanTitle] = useState(fromTask?.title ?? "");
  const [planObjective, setPlanObjective] = useState(
    fromTask ? fromTask.taskId + " · " + fromTask.objective : "",
  );
  const [operationKind, setOperationKind] =
    useState<PlannerOperationKind>("worktree_edit");
  const [backendMode, setBackendMode] =
    useState<PlannerBackendMode>("mock_supervised");
  const [targetPathsText, setTargetPathsText] = useState(
    fromTask ? "" : "README.md",
  );
  const [targetBranch, setTargetBranch] = useState("");
  const [proposedContent, setProposedContent] = useState("");
  const [sessionGrantId, setSessionGrantId] = useState("");

  // Review / Apply controls (distinct human confirmations)
  const [grantConfirmed, setGrantConfirmed] = useState(false);
  const [confirmedAction, setConfirmedAction] = useState<string | null>(null);
  const [diffReviewConfirmed, setDiffReviewConfirmed] = useState(false);
  const [confirmedVerifier, setConfirmedVerifier] = useState<string | null>(
    null,
  );
  const [reviewer, setReviewer] = useState("operador");
  const [reviewNote, setReviewNote] = useState("");
  const [applyConfirmed, setApplyConfirmed] = useState(false);
  const [targetExecutionId, setTargetExecutionId] = useState("");

  // Verifier form state
  const [verId, setVerId] = useState("verif-local");
  const [verLabel, setVerLabel] = useState(tr("Verificador local"));
  const [verArgvText, setVerArgvText] = useState("node --version");
  const [verCwdRelative, setVerCwdRelative] = useState(".");
  const [verEnvWhitelist, setVerEnvWhitelist] = useState("NODE_ENV");
  const [verTimeoutMs, setVerTimeoutMs] = useState(15_000);
  const [verProfile, setVerProfile] =
    useState<VerifierPrivilegeProfile>("readonly_check");

  const isCurrent = (expectedKey: string | null, expectedGen: number) =>
    activeScopeKeyRef.current === expectedKey &&
    generationRef.current === expectedGen;

  const refreshAll = useCallback(
    async (
      targetScope: IdentityScope,
      expectedKey: string,
      expectedGen: number,
    ) => {
      setBusy(true);
      setError(null);
      try {
        const [bStatus, pList, gList, eList, vList] = await Promise.all([
          client.boundaryStatus(targetScope),
          client.planList(targetScope),
          client.grantList(targetScope),
          client.executionList(targetScope),
          client.verifierList(targetScope),
        ]);
        if (!isCurrent(expectedKey, expectedGen)) return;
        setBoundary(bStatus);
        setPlans(pList.items);
        setSelectedPlanId((prev) =>
          prev && pList.items.some((p) => p.planId === prev)
            ? prev
            : (pList.items[0]?.planId ?? null),
        );
        setGrants(gList.items);
        setExecutions(eList.items);
        setVerifiers(vList.items);
        setVerifierRuns(vList.runs);
      } catch (err) {
        if (isCurrent(expectedKey, expectedGen)) {
          setError(errorMessage(err));
        }
      } finally {
        if (isCurrent(expectedKey, expectedGen)) {
          setBusy(false);
        }
      }
    },
    [client],
  );

  useEffect(() => {
    generationRef.current += 1;
    const currentGen = generationRef.current;
    setError(null);
    setNotice(null);
    setBoundary(null);
    setExploration(null);
    setPlans([]);
    setSelectedPlanId(null);
    setPreflight(null);
    setGrants([]);
    setExecutions([]);
    setEventsView(null);
    setDiffView(null);
    setVerifiers([]);
    setVerifierRuns([]);
    setGrantConfirmed(false);
    setConfirmedAction(null);
    setDiffReviewConfirmed(false);
    setConfirmedVerifier(null);
    setApplyConfirmed(false);
    setTargetExecutionId("");

    if (scope && scopeKey) {
      void refreshAll(scope, scopeKey, currentGen);
    }
  }, [scopeKey, scope, refreshAll]);

  if (!scope || !scopeKey) {
    return (
      <section className="dashboard-panel" aria-live="polite">
        <header className="dashboard-heading">
          <h2>{tr("Supervisão e Planejador Git")}</h2>
        </header>
        <p className="muted">
          {tr("Selecione e verifique a identidade do projeto") + " "}
          {projectName}
          {" " +
            tr(
              "antes de abrir o planejador, concessões de operação ou verificadores.",
            )}
        </p>
      </section>
    );
  }

  const activeScope = scope;
  const activeKey = scopeKey;
  const selectedPlan = plans.find((p) => p.planId === selectedPlanId) ?? null;
  const planReview =
    selectedPlan &&
    diffView &&
    executions.some(
      (exec) =>
        exec.planId === selectedPlan.planId &&
        exec.executionId === diffView.executionId,
    )
      ? diffView.latestReview
      : null;

  async function runScoped(action: (gen: number) => Promise<void>) {
    const gen = ++generationRef.current;
    const key = activeKey;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action(gen);
    } catch (err) {
      if (isCurrent(key, gen)) setError(errorMessage(err));
    } finally {
      if (isCurrent(key, gen)) setBusy(false);
    }
  }

  async function handleExplore(gen: number) {
    const res = await client.explore({ ...activeScope });
    if (!isCurrent(activeKey, gen)) return;
    setExploration(res);
    setNotice(tr("Estado Git observado de forma passiva."));
  }

  async function handlePlanCreate(gen: number) {
    const paths = targetPathsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const edits =
      proposedContent && paths[0]
        ? [
            {
              path: paths[0],
              action: "modify" as const,
              content: proposedContent,
            },
          ]
        : undefined;
    const created = await client.planCreate({
      ...activeScope,
      requestId: crypto.randomUUID(),
      title: planTitle.trim() || tr("Plano supervisionado"),
      objective:
        planObjective.trim() ||
        tr("Executar alteração isolada em worktree dedicada"),
      operationKind,
      backendMode,
      targetBranch: targetBranch.trim() || null,
      targetPaths: paths.length > 0 ? paths : ["README.md"],
      ...(edits ? { proposedEdits: edits } : {}),
      ...(backendMode.startsWith("codex_cli_") && sessionGrantId.trim()
        ? { sessionGrantId: sessionGrantId.trim() }
        : {}),
    });
    if (!isCurrent(activeKey, gen)) return;
    setSelectedPlanId(created.planId);
    setGrantConfirmed(false);
    setNotice(
      tr(
        "Plano criado · risco {0} · {1}.",
        riskLabels[created.riskLevel],
        preflightLabels[created.preflightStatus],
      ),
    );
    await refreshAll(activeScope, activeKey, gen);
  }

  async function handlePreflight(planId: string, gen: number) {
    const res = await client.planPreflight({ ...activeScope, planId });
    if (!isCurrent(activeKey, gen)) return;
    setPreflight(res);
    setNotice(preflightLabels[res.status]);
    await refreshAll(activeScope, activeKey, gen);
  }

  async function handleIssueGrant(plan: GitPlanRecord, gen: number) {
    if (!grantConfirmed) return;
    const effects: OperationEffect[] =
      plan.operationKind === "verifier_only"
        ? ["run_verifier"]
        : plan.operationKind === "worktree_edit" ||
            plan.operationKind === "branch_patch"
          ? ["create_worktree", "write_worktree", "apply_local"]
          : [
              "create_worktree",
              "write_worktree",
              "run_agent",
              "run_verifier",
              "apply_local",
            ];
    await client.grantIssue({
      ...activeScope,
      planId: plan.planId,
      expectedBaseDigest: plan.baseDigest,
      backendMode: plan.backendMode,
      allowedEffects: effects,
      humanConfirmed: grantConfirmed,
    });
    if (!isCurrent(activeKey, gen)) return;
    setGrantConfirmed(false);
    setNotice(
      tr("Autorização emitida. Confira o plano antes de iniciar a execução."),
    );
    setTab("runs");
    await refreshAll(activeScope, activeKey, gen);
  }

  async function handleStartExecution(
    plan: GitPlanRecord,
    grant: OperationGrantRecord,
    gen: number,
  ) {
    const exec = await client.executionStart({
      ...activeScope,
      requestId: crypto.randomUUID(),
      planId: plan.planId,
      grantId: grant.grantId,
      expectedBaseDigest: plan.baseDigest,
      ...(plan.backendMode === "mock_supervised"
        ? { mockBehavior: "complete" as const }
        : {}),
      ...(plan.sessionGrantId ? { sessionGrantId: plan.sessionGrantId } : {}),
    });
    if (!isCurrent(activeKey, gen)) return;
    setNotice(tr("Execução iniciada em {0}.", exec.dedicatedRoot));
    await refreshAll(activeScope, activeKey, gen);
  }

  async function handleReview(choice: "approved" | "rejected", gen: number) {
    if (!diffView || !diffReviewConfirmed) return;
    const rev = diffView.latestReview?.revision ?? 0;
    await client.diffReview({
      ...activeScope,
      requestId: crypto.randomUUID(),
      executionId: diffView.executionId,
      expectedDiffDigest: diffView.diffDigest,
      expectedRevision: rev,
      choice,
      reviewer: reviewer.trim() || "operador",
      note: reviewNote.trim() || `Revisão ${choice}`,
      humanConfirmed: diffReviewConfirmed,
    });
    if (!isCurrent(activeKey, gen)) return;
    setDiffReviewConfirmed(false);
    const updated = await client.diffGet(activeScope, diffView.executionId);
    if (!isCurrent(activeKey, gen)) return;
    setDiffView(updated);
    setNotice(
      tr("Revisão registrada ({0}, aplicado localmente: não).", choice),
    );
  }

  async function handleApplyLocal(gen: number) {
    if (!diffView || !applyConfirmed) return;
    const exec = executions.find((e) => e.executionId === diffView.executionId);
    if (!exec) return;
    const applied = await client.applyLocal({
      ...activeScope,
      requestId: crypto.randomUUID(),
      executionId: diffView.executionId,
      grantId: exec.grantId,
      expectedDiffDigest: diffView.diffDigest,
      applyConfirmed: true,
    });
    if (!isCurrent(activeKey, gen)) return;
    setApplyConfirmed(false);
    setNotice(
      tr(
        "Aplicação local concluída ({0} arquivo(s), overlay backup: {1}).",
        applied.appliedPaths.length,
        applied.backupOverlayId ?? "n/d",
      ),
    );
    const updated = await client.diffGet(activeScope, diffView.executionId);
    if (!isCurrent(activeKey, gen)) return;
    setDiffView(updated);
  }

  async function handleDefineVerifier(gen: number) {
    const argv = verArgvText.trim().split(/\s+/).filter(Boolean);
    const envList = verEnvWhitelist
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const def = await client.verifierDefine({
      ...activeScope,
      definitionId: verId.trim(),
      label: verLabel.trim(),
      argv,
      cwdRelative: verCwdRelative.trim() || ".",
      envWhitelist: envList,
      timeoutMs: Number(verTimeoutMs) || 15_000,
      privilegeProfile: verProfile,
    });
    if (!isCurrent(activeKey, gen)) return;
    setNotice(
      tr(
        "Verificador salvo · {0} · {1}.",
        approvalLabels[def.approvalStatus],
        def.definitionDigest.slice(0, 12),
      ),
    );
    await refreshAll(activeScope, activeKey, gen);
  }

  return (
    <div className="workspace-flow workbench" aria-busy={busy || undefined}>
      <WorkbenchNav<PlannerTab>
        label={tr("Ferramentas de supervisão")}
        current={tab}
        select={(next) => {
          if (next === tab) return;
          setConfirmedAction(null);
          setConfirmedVerifier(null);
          setGrantConfirmed(false);
          setApplyConfirmed(false);
          setDiffReviewConfirmed(false);
          setTab(next);
        }}
        busy={busy}
        refresh={() =>
          void runScoped((gen) => refreshAll(activeScope, activeKey, gen))
        }
        items={[
          ["plans", tr("Planejamento"), "git"],
          ["runs", tr("Execuções"), "agent"],
          ["checks", tr("Verificadores"), "terminal"],
        ]}
      />
      {error && (
        <div className="error-banner" role="alert">
          <strong>{error}</strong>
        </div>
      )}
      {notice && (
        <p className="panel" role="status">
          {notice}
        </p>
      )}

      {boundary && (
        <details className="bench-details bench-boundary">
          <summary>
            <VisualIcon name="shield" />
            <strong>{tr("Ambiente de execução")}</strong>
            <span
              className={
                boundary.strictBackendAllowed && boundary.lpacVerified
                  ? "bench-status"
                  : tr("bench-status warning")
              }
            >
              <VisualIcon name="lock" />
              {boundary.strictBackendAllowed && boundary.lpacVerified
                ? tr("Isolamento verificado")
                : tr("Isolamento estrito bloqueado")}
            </span>
            <span className="boundary-summary">{tr("Diagnóstico")}</span>
            <VisualIcon name="chevron" />
          </summary>
          <div className="work-stack">
            <ul className="boundary-modes">
              {boundary.backends.map((mode) => (
                <li key={mode.mode}>
                  <strong>{executionLabels[mode.mode]}</strong>
                  <span
                    className={
                      mode.available
                        ? "bench-status"
                        : tr("bench-status warning")
                    }
                  >
                    <VisualIcon name={mode.available ? "check" : "lock"} />
                    {mode.available ? tr("Disponível") : tr("Bloqueado")}
                  </span>
                  {mode.blockedReason &&
                    mode.blockedReason !== boundary.lpacDetail && (
                      <small>{mode.blockedReason}</small>
                    )}
                </li>
              ))}
            </ul>
            <p>
              {tr("Serviço nativo de supervisão ·")}{" "}
              {boundary.supervisionHelperAvailable
                ? tr("Disponível")
                : tr("Ausente")}
            </p>
            <code>LPAC · {boundary.lpacDetail}</code>
          </div>
        </details>
      )}
      {tab === "plans" && (
        <section className="dashboard-panel">
          <BenchHeading
            icon="git"
            title={tr("Planejar alteração")}
            detail={tr(
              "Defina o escopo e confira a base Git antes de autorizar qualquer execução.",
            )}
          >
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void runScoped(handleExplore)}
            >
              <VisualIcon name="search" />
              {tr("Inspecionar checkout")}
            </button>
          </BenchHeading>
          {exploration && (
            <div className="panel">
              <p>
                <strong>HEAD:</strong>{" "}
                <code>{exploration.base.head ?? "(unborn)"}</code> ·{" "}
                <strong>Branch:</strong>{" "}
                <code>{exploration.base.branch ?? "(detached)"}</code> ·{" "}
                <strong>{tr("Worktrees dedicadas ativas:")}</strong>{" "}
                {exploration.dedicatedWorktreeCount}
              </p>
              <p className="muted">
                {tr("Arquivos alterados:") + " "}
                {exploration.dirtyPaths.length}
                {" " + tr("· Conflitos:")} {exploration.conflictedPaths.length}
              </p>
            </div>
          )}

          <form
            className="work-stack"
            aria-label={tr("Criar plano Git")}
            onSubmit={(e) => {
              e.preventDefault();
              void runScoped(handlePlanCreate);
            }}
          >
            <div className="bench-fields plan-fields">
              <label>
                {tr("Título do plano")}
                <input
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                  placeholder={tr("Atualizar a documentação")}
                />
              </label>
              <label>
                {tr("Objetivo")}
                <input
                  value={planObjective}
                  onChange={(e) => setPlanObjective(e.target.value)}
                  placeholder={tr("O que precisa mudar?")}
                />
              </label>
              <label>
                {tr("Tipo de operação")}
                <select
                  value={operationKind}
                  onChange={(e) =>
                    setOperationKind(e.target.value as PlannerOperationKind)
                  }
                >
                  <option value="worktree_edit">
                    {tr("Editar em outra worktree")}
                  </option>
                  <option value="branch_patch">
                    {tr("Preparar patch em branch")}
                  </option>
                  <option value="agent_supervised">
                    {tr("Supervisionar agente")}
                  </option>
                  <option value="verifier_only">
                    {tr("Executar verificador")}
                  </option>
                </select>
              </label>
              <label>
                {tr("Modo de execução")}
                <select
                  value={backendMode}
                  onChange={(e) =>
                    setBackendMode(e.target.value as PlannerBackendMode)
                  }
                >
                  {(Object.keys(executionLabels) as PlannerBackendMode[]).map(
                    (mode) => {
                      const available = boundary?.backends.find(
                        (item) => item.mode === mode,
                      )?.available;
                      const blocked =
                        available === false ||
                        (mode === "codex_cli_isolated" &&
                          (!boundary?.lpacVerified ||
                            !boundary.strictBackendAllowed));
                      return (
                        <option key={mode} value={mode} disabled={blocked}>
                          {executionLabels[mode]}
                          {blocked ? " · bloqueado" : ""}
                        </option>
                      );
                    },
                  )}
                </select>
              </label>
              <label>
                {tr("Arquivos separados por vírgula")}
                <input
                  className="bench-code"
                  spellCheck={false}
                  value={targetPathsText}
                  onChange={(e) => setTargetPathsText(e.target.value)}
                />
              </label>
              <label>
                {tr("Branch de destino (opcional)")}
                <input
                  className="bench-code"
                  placeholder={tr("Usar a base atual")}
                  spellCheck={false}
                  value={targetBranch}
                  onChange={(e) => setTargetBranch(e.target.value)}
                />
              </label>
            </div>
            <label>
              {backendMode === "mock_supervised"
                ? tr("Conteúdo simulado")
                : tr("Conteúdo proposto")}{" "}
              {tr("para o primeiro arquivo (opcional)")}
              <textarea
                rows={3}
                className="bench-code"
                spellCheck={false}
                placeholder={tr("Cole aqui o conteúdo que deseja testar")}
                value={proposedContent}
                onChange={(e) => setProposedContent(e.target.value)}
              />
            </label>
            {backendMode.startsWith("codex_cli_") && (
              <label>
                {tr("Autorização de contexto do Codex")}
                <input
                  className="bench-code"
                  placeholder={tr("ID da autorização emitida em Contexto")}
                  value={sessionGrantId}
                  onChange={(e) => setSessionGrantId(e.target.value)}
                />
              </label>
            )}
            <footer className="bench-footer">
              <p className="bench-hint">
                <VisualIcon name="shield" />
                {backendMode === "codex_cli_workspace"
                  ? tr("Workspace Dev não oferece isolamento verificado.")
                  : tr("Criar o plano não altera os arquivos do checkout.")}
              </p>
              <button type="submit" className="button primary" disabled={busy}>
                <VisualIcon name="plus" />
                {tr("Simular e criar plano")}
              </button>
            </footer>
          </form>

          {plans.length > 0 && (
            <div
              className="work-actions saved-plans"
              role="group"
              aria-label={tr("Planos salvos")}
            >
              <h3>
                <VisualIcon name="layers" />
                {tr("Planos salvos")}
              </h3>
              {plans.map((p) => (
                <button
                  key={p.planId}
                  type="button"
                  className="button"
                  aria-pressed={selectedPlan?.planId === p.planId}
                  onClick={() => {
                    setSelectedPlanId(p.planId);
                    setGrantConfirmed(false);
                  }}
                >
                  {p.title}
                </button>
              ))}
            </div>
          )}

          {selectedPlan && (
            <div className="plan-review work-stack">
              <div className="work-actions">
                <strong>{selectedPlan.title}</strong>
                <span className="bench-status">
                  {executionLabels[selectedPlan.backendMode]}
                </span>
                <span>
                  {tr("Risco") + " "}
                  {riskLabels[selectedPlan.riskLevel]}
                </span>
                <CopyableHash
                  value={selectedPlan.baseDigest}
                  label={tr("Copiar identificador da base")}
                />
              </div>
              <div className="plan-visuals">
                <GitTopology
                  title={tr("Origem e worktree")}
                  baseLabel={selectedPlan.base.branch ?? tr("Checkout base")}
                  branchLabel={
                    selectedPlan.targetBranch ?? tr("Worktree dedicada")
                  }
                  binding={
                    !selectedPlan.conflicts.some(
                      (c) => c.kind === "drift_detected" && c.blocking,
                    )
                  }
                  reviewed={planReview?.choice === "approved"}
                  steps={[
                    {
                      id: "preconditions",
                      shortLabel: tr("Vínculo"),
                      name: tr("Precondições do plano"),
                      selected: selectedPlan.preconditions.every(
                        (p) => p.satisfied,
                      ),
                    },
                    {
                      id: "preflight",
                      shortLabel: "Pre-Flight",
                      name: tr("Comparação base ↔ disco"),
                      selected:
                        preflight?.planId === selectedPlan.planId
                          ? preflight.executionAllowed
                          : selectedPlan.preflightStatus === "valid",
                    },
                    {
                      id: "review",
                      shortLabel: tr("Revisão"),
                      name: tr("Revisão humana do diff"),
                      selected: Boolean(planReview),
                    },
                  ]}
                />
                <PreFlightAstrolabe
                  title={tr("Verificações de segurança")}
                  detail={
                    preflightLabels[
                      preflight?.planId === selectedPlan.planId
                        ? preflight.status
                        : selectedPlan.preflightStatus
                    ]
                  }
                  conditions={(preflight?.planId === selectedPlan.planId
                    ? preflight.preconditions
                    : selectedPlan.preconditions
                  ).map((cond) => ({
                    label: cond.label,
                    value: cond.detail,
                    ok: cond.satisfied,
                  }))}
                />
              </div>
              <label className="cockpit-check">
                <input
                  type="checkbox"
                  checked={grantConfirmed}
                  onChange={(e) => setGrantConfirmed(e.target.checked)}
                />
                {tr(
                  "Autorizo as operações deste plano apenas para a base Git indicada acima.",
                )}
              </label>
              <div className="work-actions">
                <button
                  type="button"
                  className="button"
                  disabled={busy}
                  onClick={() =>
                    void runScoped((gen) =>
                      handlePreflight(selectedPlan.planId, gen),
                    )
                  }
                >
                  <VisualIcon name="refresh" />
                  {tr("Verificar base Git")}
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={
                    busy || selectedPlan.status !== "ready" || !grantConfirmed
                  }
                  onClick={() =>
                    void runScoped((gen) => handleIssueGrant(selectedPlan, gen))
                  }
                >
                  <VisualIcon name="shield" />
                  {tr("Emitir autorização")}
                </button>
              </div>
              {preflight?.planId === selectedPlan.planId &&
                preflight.driftDetected && (
                  <p role="alert">
                    <strong>{tr("Alterações na base Git")}</strong> ·{" "}
                    {preflight.driftReasons.join(", ")}
                  </p>
                )}
            </div>
          )}
        </section>
      )}

      {tab === "runs" && (
        <>
          <section className="dashboard-panel">
            <BenchHeading
              icon="agent"
              title={tr("Agentes e worktrees")}
              detail={tr(
                "Inicie um plano autorizado ou acompanhe o que já foi executado.",
              )}
            />
            {plans.length > 0 && (
              <label>
                {tr("Plano selecionado")}
                <select
                  value={selectedPlan?.planId ?? ""}
                  onChange={(e) => {
                    setSelectedPlanId(e.target.value);
                    setGrantConfirmed(false);
                  }}
                >
                  {plans.map((p) => (
                    <option key={p.planId} value={p.planId}>
                      {p.title} · {executionLabels[p.backendMode]} ·{" "}
                      {p.planId.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!grants.some(
              (g) => g.planId === selectedPlan?.planId && g.status === "active",
            ) && (
              <div className="bench-footer">
                <p className="bench-hint">
                  {selectedPlan
                    ? tr("Este plano ainda não tem uma autorização ativa.")
                    : tr("Crie um plano para iniciar uma execução.")}
                </p>
                <button
                  type="button"
                  className="button"
                  onClick={() => setTab("plans")}
                >
                  <VisualIcon name="git" />
                  {tr("Abrir planejamento")}
                </button>
              </div>
            )}
            {selectedPlan && (
              <div className="work-actions">
                {grants
                  .filter(
                    (g) =>
                      g.planId === selectedPlan.planId && g.status === "active",
                  )
                  .map((grant) => (
                    <div key={grant.grantId} className="work-actions">
                      <button
                        type="button"
                        className="button primary"
                        disabled={busy}
                        onClick={() =>
                          void runScoped((gen) =>
                            handleStartExecution(selectedPlan, grant, gen),
                          )
                        }
                      >
                        <VisualIcon name="play" />
                        {tr("Executar com autorização") + " "}
                        {grant.grantId.slice(0, 8)}
                      </button>
                      <button
                        type="button"
                        className="button"
                        disabled={busy}
                        onClick={() =>
                          void runScoped(async (gen) => {
                            await client.grantRevoke({
                              ...activeScope,
                              grantId: grant.grantId,
                              reason: tr("Revogado pelo operador na UI"),
                            });
                            await refreshAll(activeScope, activeKey, gen);
                          })
                        }
                      >
                        {tr("Revogar autorização")}
                      </button>
                    </div>
                  ))}
              </div>
            )}

            <ul>
              {executions.map((exec) => (
                <li key={exec.executionId} className="panel">
                  <div className="work-actions">
                    <strong>{executionStateLabels[exec.state]}</strong>
                    <code>{exec.executionId.slice(0, 8)}</code>
                    <span>{executionLabels[exec.backendMode]}</span>
                    <span>{worktreeLabels[exec.worktreeStatus]}</span>
                    {exec.recoveredAfterRestart
                      ? tr(" (recuperado após reinício)")
                      : ""}
                  </div>
                  <div className="work-actions">
                    <button
                      type="button"
                      className="button"
                      disabled={busy}
                      onClick={() =>
                        void runScoped(async (gen) => {
                          const ev = await client.executionEvents(
                            activeScope,
                            exec.executionId,
                            0,
                          );
                          if (isCurrent(activeKey, gen)) setEventsView(ev);
                        })
                      }
                    >
                      <VisualIcon name="activity" />
                      {" " + tr("Eventos")}
                    </button>
                    {(exec.state === "running" ||
                      exec.state === "cancelling") && (
                      <>
                        <label className="cockpit-checkbox">
                          <input
                            type="checkbox"
                            checked={
                              confirmedAction === "cancel:" + exec.executionId
                            }
                            onChange={(e) =>
                              setConfirmedAction(
                                e.target.checked
                                  ? "cancel:" + exec.executionId
                                  : null,
                              )
                            }
                          />
                          {tr("Confirmo o cancelamento desta execução")}
                        </label>
                        <button
                          type="button"
                          className="button"
                          disabled={
                            busy ||
                            confirmedAction !== "cancel:" + exec.executionId
                          }
                          onClick={() =>
                            void runScoped(async (gen) => {
                              await client.executionCancel({
                                ...activeScope,
                                executionId: exec.executionId,
                                humanConfirmed:
                                  confirmedAction ===
                                  "cancel:" + exec.executionId,
                              });
                              if (isCurrent(activeKey, gen)) {
                                setConfirmedAction(null);
                              }
                              await refreshAll(activeScope, activeKey, gen);
                            })
                          }
                        >
                          {tr("Cancelar execução")}
                        </button>
                      </>
                    )}
                    {exec.diffDigest && (
                      <button
                        type="button"
                        className="button"
                        disabled={busy}
                        onClick={() =>
                          void runScoped(async (gen) => {
                            const df = await client.diffGet(
                              activeScope,
                              exec.executionId,
                            );
                            if (isCurrent(activeKey, gen)) {
                              setDiffReviewConfirmed(false);
                              setApplyConfirmed(false);
                              setReviewNote("");
                              setDiffView(df);
                            }
                          })
                        }
                      >
                        <VisualIcon name="compare" />
                        {tr("Revisar alterações")}
                      </button>
                    )}
                    {exec.worktreeStatus !== "cleaned" &&
                      exec.state !== "running" &&
                      exec.state !== "cancelling" && (
                        <>
                          <label className="cockpit-checkbox">
                            <input
                              type="checkbox"
                              checked={
                                confirmedAction ===
                                "cleanup:" + exec.executionId
                              }
                              onChange={(e) =>
                                setConfirmedAction(
                                  e.target.checked
                                    ? "cleanup:" + exec.executionId
                                    : null,
                                )
                              }
                            />
                            {tr("Confirmo limpeza da worktree dedicada")}
                          </label>
                          <button
                            type="button"
                            className="button"
                            disabled={
                              busy ||
                              confirmedAction !== "cleanup:" + exec.executionId
                            }
                            onClick={() =>
                              void runScoped(async (gen) => {
                                await client.worktreeCleanup({
                                  ...activeScope,
                                  executionId: exec.executionId,
                                  humanConfirmed:
                                    confirmedAction ===
                                    "cleanup:" + exec.executionId,
                                });
                                if (isCurrent(activeKey, gen)) {
                                  setConfirmedAction(null);
                                }
                                await refreshAll(activeScope, activeKey, gen);
                              })
                            }
                          >
                            {tr("Limpar worktree")}
                          </button>
                        </>
                      )}
                  </div>
                </li>
              ))}
            </ul>

            {(eventsView || executions.length > 0) && (
              <AgentObservatory
                title={tr("Observatório da execução selecionada")}
                attemptLabel={tr(
                  "Execução {0}",
                  (eventsView?.execution ?? executions[0])!.executionId.slice(
                    0,
                    8,
                  ),
                )}
                stateLabel={
                  executionStateLabels[
                    (eventsView?.execution ?? executions[0])!.state
                  ]
                }
                blocked={
                  (eventsView?.execution ?? executions[0])!.state ===
                    "failed" ||
                  (eventsView?.execution ?? executions[0])!.state === "timeout"
                }
                events={
                  eventsView
                    ? eventsView.events.map((ev) => ({
                        key: String(ev.seq),
                        label: `#${ev.seq} [${ev.type}] ${ev.summary}`,
                      }))
                    : [
                        {
                          key: "summary",
                          label: `${executionLabels[executions[0]!.backendMode]} · ${worktreeLabels[executions[0]!.worktreeStatus]}`,
                        },
                      ]
                }
              />
            )}

            {eventsView && (
              <div className="panel">
                <strong>
                  {tr("Eventos (")}
                  {eventsView.execution.executionId.slice(0, 8)}):
                </strong>
                <ul>
                  {eventsView.events.map((ev) => (
                    <li key={ev.seq}>
                      #{ev.seq} [{ev.type}] {ev.summary}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {diffView && (
            <section className="dashboard-panel">
              <BenchHeading
                icon="compare"
                title={tr("Revisar alterações")}
                detail={tr(
                  "A revisão e a aplicação no checkout exigem confirmações separadas.",
                )}
              />
              <p>
                <strong>SHA-256 Diff:</strong>{" "}
                <CopyableHash
                  value={diffView.diffDigest}
                  label={tr("Copiar diffDigest")}
                />{" "}
                · <strong>{tr("Revisão atual:")}</strong>{" "}
                {diffView.latestReview
                  ? `${diffView.latestReview.choice} (rev ${diffView.latestReview.revision})`
                  : "pendente"}
              </p>
              <ul>
                {diffView.files.map((f) => (
                  <li key={f.path}>
                    <code>{f.action}</code> <code>{f.path}</code> (
                    {f.afterBytes ?? 0} bytes, {f.afterCrlf ? "CRLF" : "LF"})
                    {(f.beforeText !== null || f.afterText !== null) && (
                      <details>
                        <summary>
                          {tr("Comparar texto (")}
                          {f.path})
                        </summary>
                        <TextComparison
                          before={f.beforeText}
                          after={f.afterText}
                        />
                      </details>
                    )}
                  </li>
                ))}
              </ul>
              <div className="field-group">
                <label>
                  {tr("Revisor")}
                  <input
                    value={reviewer}
                    onChange={(e) => setReviewer(e.target.value)}
                  />
                </label>
                <label>
                  {tr("Nota de revisão")}
                  <input
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                  />
                </label>
              </div>
              <label className="cockpit-checkbox">
                <input
                  type="checkbox"
                  checked={diffReviewConfirmed}
                  onChange={(e) => setDiffReviewConfirmed(e.target.checked)}
                />
                {tr("Revisei as alterações deste diff.")}
              </label>
              <div className="work-actions">
                <button
                  type="button"
                  className="button primary"
                  disabled={busy || !diffReviewConfirmed}
                  onClick={() =>
                    void runScoped((gen) => handleReview("approved", gen))
                  }
                >
                  <VisualIcon name="check" />
                  {tr("Aprovar sem aplicar")}
                </button>
                <button
                  type="button"
                  className="button"
                  disabled={busy || !diffReviewConfirmed}
                  onClick={() =>
                    void runScoped((gen) => handleReview("rejected", gen))
                  }
                >
                  <VisualIcon name="close" />
                  {tr("Recusar alterações")}
                </button>
              </div>
              <div className="panel work-stack">
                <label>
                  <input
                    type="checkbox"
                    checked={applyConfirmed}
                    onChange={(e) => setApplyConfirmed(e.target.checked)}
                  />{" "}
                  {tr(
                    "Autorizo salvar uma cópia preventiva e aplicar o diff aprovado na worktree de origem.",
                  )}
                </label>
                <button
                  type="button"
                  className="button primary"
                  disabled={
                    busy ||
                    !applyConfirmed ||
                    diffView.latestReview?.choice !== "approved"
                  }
                  onClick={() => void runScoped(handleApplyLocal)}
                >
                  <VisualIcon name="git" />
                  {tr("Aplicar na origem")}
                </button>
                {diffView.latestApply && (
                  <p className="muted">
                    {tr("Última aplicação:") + " "}
                    <code>{diffView.latestApply.status}</code> · backup overlay{" "}
                    <code>{diffView.latestApply.backupOverlayId ?? "n/d"}</code>
                  </p>
                )}
              </div>
            </section>
          )}
        </>
      )}
      {tab === "checks" && (
        <section className="dashboard-panel">
          <BenchHeading
            icon="terminal"
            title={tr("Verificadores")}
            detail={tr(
              "Defina o comando e seus limites. Cada versão precisa de aprovação antes de ser executada.",
            )}
          />
          <form
            className="work-stack"
            aria-label={tr("Configurar verificador")}
            onSubmit={(e) => {
              e.preventDefault();
              void runScoped(handleDefineVerifier);
            }}
          >
            <div className="bench-fields verifier-fields">
              <label>
                {tr("Identificador")}
                <input
                  value={verId}
                  onChange={(e) => setVerId(e.target.value)}
                />
              </label>
              <label>
                {tr("Nome do verificador")}
                <input
                  value={verLabel}
                  onChange={(e) => setVerLabel(e.target.value)}
                />
              </label>
              <label>
                {tr("Comando e argumentos")}
                <input
                  value={verArgvText}
                  onChange={(e) => setVerArgvText(e.target.value)}
                />
              </label>
              <label>
                {tr("Diretório relativo")}
                <input
                  value={verCwdRelative}
                  onChange={(e) => setVerCwdRelative(e.target.value)}
                />
              </label>
              <label>
                {tr("Variáveis de ambiente permitidas")}
                <input
                  value={verEnvWhitelist}
                  onChange={(e) => setVerEnvWhitelist(e.target.value)}
                />
              </label>
              <label>
                {tr("Tempo limite (ms)")}
                <input
                  type="number"
                  value={verTimeoutMs}
                  onChange={(e) => setVerTimeoutMs(Number(e.target.value))}
                />
              </label>
              <label>
                {tr("Permissões")}
                <select
                  value={verProfile}
                  onChange={(e) =>
                    setVerProfile(e.target.value as VerifierPrivilegeProfile)
                  }
                >
                  <option value="readonly_check">
                    {tr("Somente leitura")}
                  </option>
                  <option value="workspace_build_test">
                    {tr("Compilação e testes")}
                  </option>
                  <option value="isolated_probe" disabled>
                    {tr("Teste isolado · bloqueado")}
                  </option>
                </select>
              </label>
            </div>
            <button type="submit" className="button primary" disabled={busy}>
              <VisualIcon name="check" />
              {tr("Salvar verificador")}
            </button>
          </form>

          {executions.length > 0 && (
            <label className="cockpit-field">
              {tr("Alvo de execução do verificador (opcional)")}
              <select
                value={targetExecutionId}
                onChange={(e) => setTargetExecutionId(e.target.value)}
              >
                <option value="">{tr("Checkout de origem (escopo)")}</option>
                {executions.map((exec) => (
                  <option key={exec.executionId} value={exec.executionId}>
                    {tr("Worktree dedicada") + " "}
                    {exec.executionId.slice(0, 8)} (
                    {executionStateLabels[exec.state]})
                  </option>
                ))}
              </select>
            </label>
          )}

          <ul>
            {verifiers.map((v) => {
              const key = v.definitionId + ":" + v.definitionDigest;
              const confirmed = confirmedVerifier === key;
              return (
                <li key={v.definitionId} className="panel">
                  <div className="work-actions">
                    <strong>{v.label}</strong>
                    <code>{v.definitionId}</code>
                    <span
                      className={
                        v.approvalStatus === "approved"
                          ? "bench-status"
                          : tr("bench-status warning")
                      }
                    >
                      <VisualIcon
                        name={
                          v.approvalStatus === "approved" ? "check" : "lock"
                        }
                      />
                      {approvalLabels[v.approvalStatus]}
                    </span>
                    <CopyableHash
                      value={v.definitionDigest}
                      label={tr("Copiar hash da definição")}
                    />
                  </div>
                  <div className="bench-verifier">
                    <code>
                      {v.argv.map((arg) => JSON.stringify(arg)).join(" ")}
                    </code>
                    <span>
                      {tr("Pasta") + " "}
                      <code>{v.cwdRelative}</code>
                      {" " + tr("· Variáveis")}{" "}
                      <code>{v.envWhitelist.join(", ") || "nenhuma"}</code> ·{" "}
                      {v.timeoutMs} ms · <code>{v.privilegeProfile}</code>
                    </span>
                  </div>
                  <div className="work-actions">
                    <label className="cockpit-checkbox">
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(e) =>
                          setConfirmedVerifier(e.target.checked ? key : null)
                        }
                      />
                      {tr(
                        "Conferi o comando, a pasta, as variáveis e as permissões",
                      )}
                    </label>
                    <button
                      type="button"
                      className="button"
                      disabled={busy || !confirmed}
                      onClick={() =>
                        void runScoped(async (gen) => {
                          await client.verifierApprove({
                            ...activeScope,
                            definitionId: v.definitionId,
                            expectedDefinitionDigest: v.definitionDigest,
                            reviewer: reviewer.trim() || "operador",
                            humanConfirmed: confirmed,
                          });
                          if (isCurrent(activeKey, gen)) {
                            setConfirmedVerifier(null);
                          }
                          await refreshAll(activeScope, activeKey, gen);
                        })
                      }
                    >
                      <VisualIcon name="shield" />
                      {tr("Aprovar esta versão")}
                    </button>
                    <button
                      type="button"
                      className="button primary"
                      disabled={busy || v.approvalStatus !== "approved"}
                      onClick={() =>
                        void runScoped(async (gen) => {
                          const run = await client.verifierRun({
                            ...activeScope,
                            requestId: crypto.randomUUID(),
                            definitionId: v.definitionId,
                            expectedDefinitionDigest: v.definitionDigest,
                            ...(targetExecutionId
                              ? { executionId: targetExecutionId }
                              : {}),
                          });
                          if (!isCurrent(activeKey, gen)) return;
                          setNotice(
                            tr(
                              "Verificador terminou: {0} (exit={1}).",
                              run.state,
                              run.exitCode ?? "null",
                            ),
                          );
                          await refreshAll(activeScope, activeKey, gen);
                        })
                      }
                    >
                      <VisualIcon name="play" />
                      {tr("Executar verificador")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {verifierRuns.length > 0 && (
            <div className="panel">
              <strong>{tr("Execuções recentes de verificadores:")}</strong>
              <ul>
                {verifierRuns.map((r) => (
                  <li key={r.runId}>
                    <code>{r.definitionId}</code> · {r.state} (exit=
                    {r.exitCode ?? "null"}, {r.durationMs}ms)
                    {r.stdoutExcerpt ? (
                      <pre className="cockpit-excerpt">{r.stdoutExcerpt}</pre>
                    ) : null}
                    {r.stderrExcerpt ? (
                      <pre className="cockpit-excerpt">{r.stderrExcerpt}</pre>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
