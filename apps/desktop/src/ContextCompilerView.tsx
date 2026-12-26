import { useFlow } from "./flow";
import { activeLocale, t as tr } from "./locale/index.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  compilerDefaultBudgetBytes,
  compilerMaxBudgetBytes,
  compilerMinBudgetBytes,
  type AuditedQueryRecord,
  type AuditReviewStatus,
  type CompiledContextPreview,
  type ContextPackageBundle,
  type ContextSnapshot,
  type HandoffEvaluationResult,
  type IdentityScope,
  type McpToolResponse,
  type PrecedenceTier,
  type SessionGrantRecord,
} from "@laplace/contracts";
import { errorMessage, type createDesktopClient } from "./ipc";
import { CopyableHash } from "./CopyableHash";
import {
  BudgetSpectrum,
  PreFlightAstrolabe,
} from "./instruments/LivingInstruments";

function nextSessionId() {
  return `session-${crypto.randomUUID().slice(0, 8)}`;
}

type CompilerClient = ReturnType<typeof createDesktopClient>["compiler"];

const tierLabels: Record<PrecedenceTier, string> = {
  invariant_canonical: tr("Invariante canônico"),
  project_preference: tr("Preferência do projeto"),
  personal_profile: tr("Perfil pessoal"),
};

const statusLabels: Record<
  CompiledContextPreview["publicManifest"]["status"],
  string
> = {
  ready: tr("Pronto para concessão"),
  mandatory_context_exceeded: tr("Obrigatório excede o orçamento"),
  conflict_suspended: tr("Suspenso por conflito material"),
  destination_blocked: tr("Destino desconhecido / bloqueado"),
};

const modeLabels: Record<AuditedQueryRecord["mode"], string> = {
  mock_development: tr("Mock local (desenvolvimento)"),
  unconfined_workspace_development: tr("Workspace Dev (não isolado)"),
  verified_isolated: tr("Isolado verificado (bloqueado até F4-M02)"),
};

export function ContextCompilerView({
  scope,
  projectName,
  snapshot,
  client,
}: {
  scope: IdentityScope | null;
  projectName: string;
  snapshot: ContextSnapshot | undefined;
  client: CompilerClient;
}) {
  const { fromTask } = useFlow();
  const [objective, setObjective] = useState(
    fromTask
      ? fromTask.title + " · " + fromTask.taskId + "\n" + fromTask.objective
      : tr("Qual é a decisão vigente e quais fontes sustentam a retomada?"),
  );
  const [destinationChoice, setDestinationChoice] = useState("local_preview");
  const [customDestination, setCustomDestination] = useState(
    "destino_desconhecido",
  );
  const [budgetBytes, setBudgetBytes] = useState(compilerDefaultBudgetBytes);
  const [includeSnapshot, setIncludeSnapshot] = useState(true);
  const [projectPrefKey, setProjectPrefKey] = useState("");
  const [projectPrefContent, setProjectPrefContent] = useState("");
  const [personalPrefKey, setPersonalPrefKey] = useState("");
  const [personalPrefContent, setPersonalPrefContent] = useState("");

  const [sessionId, setSessionId] = useState(nextSessionId);
  const [humanConfirmed, setHumanConfirmed] = useState(false);
  const [unconfinedConfirmed, setUnconfinedConfirmed] = useState(false);
  const [handoffConfirmed, setHandoffConfirmed] = useState(false);
  const [mcpQuery, setMcpQuery] = useState(tr("decisão"));
  const [mcpOpaqueRef, setMcpOpaqueRef] = useState("");
  const [handoffJson, setHandoffJson] = useState("");

  const [preview, setPreview] = useState<CompiledContextPreview | null>(null);
  const [grants, setGrants] = useState<SessionGrantRecord[]>([]);
  const [selectedGrantId, setSelectedGrantId] = useState<string>("");
  const [mcpPreview, setMcpPreview] = useState<McpToolResponse | null>(null);
  const [bundle, setBundle] = useState<ContextPackageBundle | null>(null);
  const [handoffEval, setHandoffEval] =
    useState<HandoffEvaluationResult | null>(null);
  const [audits, setAudits] = useState<AuditedQueryRecord[]>([]);

  const [reviewDrafts, setReviewDrafts] = useState<
    Record<
      string,
      {
        status: Exclude<AuditReviewStatus, "pending">;
        reviewer: string;
        note: string;
        confirmed: boolean;
      }
    >
  >({});

  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const scopeKey = scope
    ? `${scope.projectId}:${scope.bindingId}:${scope.worktreeId}`
    : null;
  const activeScopeKeyRef = useRef<string | null>(scopeKey);
  const generationRef = useRef(0);

  const effectiveDestination =
    destinationChoice === "custom"
      ? customDestination.trim() || "destino_desconhecido"
      : destinationChoice;

  const isCurrentRequest = useCallback(
    (capturedScopeKey: string | null, capturedGen: number) =>
      activeScopeKeyRef.current === capturedScopeKey &&
      generationRef.current === capturedGen,
    [],
  );

  const refreshGrantsAndAudits = useCallback(
    async (
      targetScope: IdentityScope,
      capturedScopeKey: string | null,
      capturedGen: number,
    ) => {
      try {
        const [grantPage, auditPage] = await Promise.all([
          client.grantList(targetScope),
          client.auditList(targetScope),
        ]);
        if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
        setGrants(grantPage.items);
        setAudits(auditPage.items);
        const firstActive = grantPage.items.find(
          (item) => item.status === "active",
        );
        if (firstActive) {
          setSelectedGrantId((prev) =>
            grantPage.items.some((g) => g.grantId === prev)
              ? prev
              : firstActive.grantId,
          );
        }
      } catch {
        // Initial load may race with identity resolution; explicit actions surface errors.
      }
    },
    [client, isCurrentRequest],
  );

  useEffect(() => {
    activeScopeKeyRef.current = scopeKey;
    const nextGen = generationRef.current + 1;
    generationRef.current = nextGen;
    setSessionId(nextSessionId());
    setPreview(null);
    setGrants([]);
    setSelectedGrantId("");
    setMcpPreview(null);
    setMcpOpaqueRef("");
    setBundle(null);
    setHandoffJson("");
    setHandoffEval(null);
    setAudits([]);
    setReviewDrafts({});
    setProblem("");
    setHumanConfirmed(false);
    setUnconfinedConfirmed(false);
    setHandoffConfirmed(false);
    setBusy(false);
    if (!scope) return;
    void refreshGrantsAndAudits(scope, scopeKey, nextGen);
  }, [scope, scopeKey, refreshGrantsAndAudits]);

  async function handleCompile(event: React.FormEvent) {
    event.preventDefault();
    if (!scope || busy) return;
    const capturedScopeKey = scopeKey;
    const capturedGen = generationRef.current;
    setBusy(true);
    setProblem("");
    setPreview(null);
    setHumanConfirmed(false);
    setUnconfinedConfirmed(false);
    setMcpPreview(null);
    setBundle(null);
    setHandoffEval(null);
    try {
      const result = await client.compile({
        ...scope,
        objective,
        destinationId: effectiveDestination,
        budgetBytes,
        ...(includeSnapshot && snapshot && snapshot.status !== "invalidated"
          ? { contextId: snapshot.contextId }
          : {}),
        ...(projectPrefKey.trim() && projectPrefContent.trim()
          ? {
              projectPreferences: [
                {
                  key: projectPrefKey.trim(),
                  title: tr("Preferência {0}", projectPrefKey.trim()),
                  content: projectPrefContent.trim(),
                },
              ],
            }
          : {}),
        ...(personalPrefKey.trim() && personalPrefContent.trim()
          ? {
              personalPreferences: [
                {
                  key: personalPrefKey.trim(),
                  title: `Perfil ${personalPrefKey.trim()}`,
                  content: personalPrefContent.trim(),
                },
              ],
            }
          : {}),
      });
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setPreview(result);
    } catch (error) {
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setProblem(errorMessage(error));
    } finally {
      if (isCurrentRequest(capturedScopeKey, capturedGen)) setBusy(false);
    }
  }

  async function handleIssueGrant() {
    if (!scope || !preview || busy) return;
    const capturedScopeKey = scopeKey;
    const capturedGen = generationRef.current;
    setBusy(true);
    setProblem("");
    try {
      const issued = await client.grantIssue({
        ...scope,
        sessionId,
        manifestDigest: preview.manifestDigest,
        policyVersion: preview.publicManifest.policyVersion,
        destinationId: preview.publicManifest.destinationId,
        allowedOperations: [
          "summary",
          "search",
          "read",
          "package",
          "handoff",
          "query",
        ],
        humanConfirmed,
        ...(preview.destination.id === "codex_cli_workspace"
          ? { unconfinedConfirmed }
          : {}),
      });
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setSelectedGrantId(issued.grantId);
      setHumanConfirmed(false);
      await refreshGrantsAndAudits(scope, capturedScopeKey, capturedGen);
    } catch (error) {
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setProblem(errorMessage(error));
    } finally {
      if (isCurrentRequest(capturedScopeKey, capturedGen)) setBusy(false);
    }
  }

  async function handleRevokeGrant(grantId: string) {
    if (!scope || busy) return;
    const capturedScopeKey = scopeKey;
    const capturedGen = generationRef.current;
    setBusy(true);
    setProblem("");
    try {
      await client.grantRevoke({
        ...scope,
        grantId,
        reason: tr("Revogação explícita no cockpit F2"),
      });
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setSelectedGrantId("");
      setMcpPreview(null);
      setMcpOpaqueRef("");
      setBundle(null);
      setHandoffEval(null);
      setHandoffJson("");
      setHandoffConfirmed(false);
      setHumanConfirmed(false);
      setUnconfinedConfirmed(false);
      setPreview(null);
      setGrants((old) => old.filter((g) => g.grantId !== grantId));
      await refreshGrantsAndAudits(scope, capturedScopeKey, capturedGen);
    } catch (error) {
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setProblem(errorMessage(error));
    } finally {
      if (isCurrentRequest(capturedScopeKey, capturedGen)) setBusy(false);
    }
  }

  const activeGrant = grants.find(
    (item) =>
      item.grantId === selectedGrantId &&
      item.status === "active" &&
      item.manifestDigest === preview?.manifestDigest &&
      item.destinationId === effectiveDestination,
  );

  async function handleMcpCall(method: "summary" | "search" | "read") {
    if (!scope || !activeGrant || busy) return;
    if (method === "read" && !mcpOpaqueRef.trim()) {
      setProblem(tr("Informe ou selecione um opaqueRef para leitura via MCP."));
      return;
    }
    const capturedScopeKey = scopeKey;
    const capturedGen = generationRef.current;
    setBusy(true);
    setProblem("");
    try {
      const response = await client.mcpCall({
        ...scope,
        grantId: activeGrant.grantId,
        sessionId: activeGrant.sessionId,
        manifestDigest: activeGrant.manifestDigest,
        policyVersion: activeGrant.policyVersion,
        destinationId: activeGrant.destinationId,
        method,
        ...(method === "search" ? { query: mcpQuery.trim() || objective } : {}),
        ...(method === "read" ? { opaqueRef: mcpOpaqueRef.trim() } : {}),
      });
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setMcpPreview(response);
    } catch (error) {
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setProblem(errorMessage(error));
    } finally {
      if (isCurrentRequest(capturedScopeKey, capturedGen)) setBusy(false);
    }
  }

  async function handleExportPackage() {
    if (!scope || !activeGrant || busy) return;
    const capturedScopeKey = scopeKey;
    const capturedGen = generationRef.current;
    setBusy(true);
    setProblem("");
    setHandoffEval(null);
    try {
      const exported = await client.packageExport({
        ...scope,
        grantId: activeGrant.grantId,
        sessionId: activeGrant.sessionId,
        manifestDigest: activeGrant.manifestDigest,
        policyVersion: activeGrant.policyVersion,
        destinationId: activeGrant.destinationId,
        includeHandoff: true,
      });
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setBundle(exported);
      setHandoffJson(
        JSON.stringify(
          {
            destinationId: exported.contextPackage.destinationId,
            contextPackage: exported.contextPackage,
            ...(exported.handoff ? { handoff: exported.handoff } : {}),
          },
          null,
          2,
        ),
      );
    } catch (error) {
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setProblem(errorMessage(error));
    } finally {
      if (isCurrentRequest(capturedScopeKey, capturedGen)) setBusy(false);
    }
  }

  async function handleReevaluateHandoff() {
    if (!scope || busy) return;
    let parsed: {
      destinationId?: string;
      contextPackage?: ContextPackageBundle["contextPackage"];
      handoff?: ContextPackageBundle["handoff"];
    } | null = null;
    if (handoffJson.trim()) {
      try {
        parsed = JSON.parse(handoffJson) as typeof parsed;
      } catch (parseErr) {
        setProblem(
          tr(
            "JSON inválido no payload de handoff: {0}",
            parseErr instanceof Error ? parseErr.message : String(parseErr),
          ),
        );
        return;
      }
    } else if (bundle) {
      parsed = {
        destinationId: bundle.contextPackage.destinationId,
        contextPackage: bundle.contextPackage,
        handoff: bundle.handoff,
      };
    }
    if (!parsed || (!parsed.contextPackage && !parsed.handoff)) {
      setProblem(
        tr(
          "Exporte um pacote ou cole um JSON válido contendo contextPackage e/ou handoff.",
        ),
      );
      return;
    }
    if (!handoffConfirmed) {
      setProblem(
        tr(
          "Confirme explicitamente a reavaliação de Handoff no escopo antes de prosseguir.",
        ),
      );
      return;
    }
    const capturedScopeKey = scopeKey;
    const capturedGen = generationRef.current;
    setBusy(true);
    setProblem("");
    try {
      const evaluation = await client.handoffImport({
        ...scope,
        destinationId:
          parsed.destinationId ??
          parsed.contextPackage?.destinationId ??
          effectiveDestination,
        humanConfirmed: handoffConfirmed,
        ...(parsed.contextPackage
          ? { contextPackage: parsed.contextPackage }
          : {}),
        ...(parsed.handoff ? { handoff: parsed.handoff } : {}),
      });
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setHandoffEval(evaluation);
    } catch (error) {
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setProblem(errorMessage(error));
    } finally {
      if (isCurrentRequest(capturedScopeKey, capturedGen)) setBusy(false);
    }
  }

  async function handleRunAuditedQuery(
    channel: "mcp_stdio" | "context_package",
  ) {
    if (!scope || !activeGrant || busy) return;
    const capturedScopeKey = scopeKey;
    const capturedGen = generationRef.current;
    setBusy(true);
    setProblem("");
    try {
      await client.queryRun({
        ...scope,
        grantId: activeGrant.grantId,
        sessionId: activeGrant.sessionId,
        manifestDigest: activeGrant.manifestDigest,
        policyVersion: activeGrant.policyVersion,
        destinationId: activeGrant.destinationId,
        channel,
        ...(activeGrant.destinationId === "codex_cli_workspace"
          ? { unconfinedConfirmed }
          : {}),
      });
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      await refreshGrantsAndAudits(scope, capturedScopeKey, capturedGen);
    } catch (error) {
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setProblem(errorMessage(error));
      await refreshGrantsAndAudits(scope, capturedScopeKey, capturedGen);
    } finally {
      if (isCurrentRequest(capturedScopeKey, capturedGen)) setBusy(false);
    }
  }

  async function handleReviewAudit(auditId: string) {
    if (!scope || busy) return;
    const capturedScopeKey = scopeKey;
    const capturedGen = generationRef.current;
    const draft = reviewDrafts[auditId] ?? {
      status: "approved" as const,
      reviewer: tr("Autor Local"),
      note: tr("Citações verificadas no cockpit."),
      confirmed: false,
    };
    if (!draft.confirmed) {
      setProblem(
        tr("Confirme explicitamente a revisão humana antes de salvar."),
      );
      return;
    }
    setBusy(true);
    setProblem("");
    try {
      await client.auditReview({
        ...scope,
        auditId,
        status: draft.status,
        reviewer: draft.reviewer,
        note: draft.note,
        humanConfirmed: draft.confirmed,
      });
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      await refreshGrantsAndAudits(scope, capturedScopeKey, capturedGen);
    } catch (error) {
      if (!isCurrentRequest(capturedScopeKey, capturedGen)) return;
      setProblem(errorMessage(error));
    } finally {
      if (isCurrentRequest(capturedScopeKey, capturedGen)) setBusy(false);
    }
  }

  if (!scope) {
    return (
      <section className="panel" aria-labelledby="f2-compiler-heading">
        <h3 id="f2-compiler-heading">{tr("Contexto para o agente")}</h3>
        <p className="empty">
          {tr(
            "Confirme o vínculo do checkout na Visão geral para compilar e autorizar contexto com escopo verificado.",
          )}
        </p>
      </section>
    );
  }

  return (
    <section
      className="panel cockpit-stack"
      aria-labelledby="f2-compiler-heading"
    >
      <header className="section-heading">
        <div>
          <h3 id="f2-compiler-heading">
            {tr("Preparar contexto para o agente")}
          </h3>
          <p className="context-muted">
            {tr("Projeto") + " "}
            <strong>{projectName}</strong>
            {" " + tr("· sessão")} <code>{sessionId}</code>
          </p>
        </div>
      </header>

      <form
        className="cockpit-form"
        onSubmit={(e) => void handleCompile(e)}
        onChange={() => {
          setPreview(null);
          setHumanConfirmed(false);
          setUnconfinedConfirmed(false);
          setMcpPreview(null);
          setBundle(null);
          setHandoffConfirmed(false);
          setHandoffEval(null);
          setHandoffJson("");
          setSelectedGrantId("");
        }}
      >
        <fieldset disabled={busy} className="cockpit-form">
          <div className="cockpit-field">
            <label htmlFor="f2-objective">{tr("Objetivo / pergunta")}</label>
            <textarea
              id="f2-objective"
              rows={2}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              required
            />
          </div>

          <div className="cockpit-header-meta">
            <div className="cockpit-field">
              <label htmlFor="f2-destination">{tr("Destino")}</label>
              <select
                id="f2-destination"
                value={destinationChoice}
                onChange={(e) => setDestinationChoice(e.target.value)}
              >
                <option value="local_preview">
                  {tr("Preview local offline (sem envio externo)")}
                </option>
                <option value="codex_mock">
                  {tr("Codex Mock (desenvolvimento)")}
                </option>
                <option value="codex_cli_workspace">
                  {tr("Codex CLI · Workspace Dev (não isolado)")}
                </option>
                <option value="codex_cli_isolated">
                  {tr("Codex CLI · Isolado verificado (bloqueado até F4-M02)")}
                </option>
                <option value="custom">
                  {tr("Outro destino (testar bloqueio)")}
                </option>
              </select>
            </div>

            {destinationChoice === "custom" && (
              <div className="cockpit-field">
                <label htmlFor="f2-custom-dest">
                  {tr("ID do destino desconhecido")}
                </label>
                <input
                  id="f2-custom-dest"
                  value={customDestination}
                  onChange={(e) => setCustomDestination(e.target.value)}
                />
              </div>
            )}

            <div className="cockpit-field">
              <label htmlFor="f2-budget">{tr("Orçamento (bytes)")}</label>
              <input
                id="f2-budget"
                type="number"
                min={compilerMinBudgetBytes}
                max={compilerMaxBudgetBytes}
                value={budgetBytes}
                onChange={(e) =>
                  setBudgetBytes(
                    Number.parseInt(e.target.value || "0", 10) ||
                      compilerMinBudgetBytes,
                  )
                }
              />
            </div>
          </div>

          <div className="cockpit-actions">
            <button
              type="button"
              className="button"
              onClick={() => setBudgetBytes(512)}
            >
              512 B
            </button>
            <button
              type="button"
              className="button"
              onClick={() => setBudgetBytes(4096)}
            >
              4 KiB
            </button>
            <button
              type="button"
              className="button"
              onClick={() => setBudgetBytes(16384)}
            >
              16 KiB
            </button>
            {snapshot && snapshot.status !== "invalidated" && (
              <label className="cockpit-check">
                <input
                  type="checkbox"
                  checked={includeSnapshot}
                  onChange={(e) => setIncludeSnapshot(e.target.checked)}
                />
                {tr("Incluir captura ativa (")}
                {snapshot.contextId.slice(0, 8)})
              </label>
            )}
          </div>

          <details>
            <summary>
              {tr("Preferências opcionais (projeto / perfil pessoal)")}
            </summary>
            <div className="cockpit-form">
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f2-proj-key">
                    {tr("Chave preferência projeto")}
                  </label>
                  <input
                    id="f2-proj-key"
                    placeholder={tr("ex.: style-guide")}
                    value={projectPrefKey}
                    onChange={(e) => setProjectPrefKey(e.target.value)}
                  />
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f2-proj-val">{tr("Conteúdo projeto")}</label>
                  <input
                    id="f2-proj-val"
                    value={projectPrefContent}
                    onChange={(e) => setProjectPrefContent(e.target.value)}
                  />
                </div>
              </div>
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f2-prof-key">
                    {tr("Chave perfil pessoal")}
                  </label>
                  <input
                    id="f2-prof-key"
                    placeholder={tr("ex.: response-lang")}
                    value={personalPrefKey}
                    onChange={(e) => setPersonalPrefKey(e.target.value)}
                  />
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f2-prof-val">{tr("Conteúdo perfil")}</label>
                  <input
                    id="f2-prof-val"
                    value={personalPrefContent}
                    onChange={(e) => setPersonalPrefContent(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </details>

          <div className="cockpit-actions">
            <button type="submit" className="button primary" disabled={busy}>
              {tr("Compilar prévia local")}
            </button>
          </div>
        </fieldset>
      </form>

      {problem && (
        <p className="error-banner" role="alert">
          {problem}
        </p>
      )}

      {preview && (
        <div className="cockpit-evidence-box">
          <div className="cockpit-badges">
            <span
              className={`badge ${preview.publicManifest.status === "ready" ? "verified" : "error"}`}
            >
              {statusLabels[preview.publicManifest.status]}
            </span>
            <span
              className={`badge ${preview.destination.deliveryAllowed ? "verified" : "warning"}`}
            >
              {preview.destination.label}
            </span>
            <span className="badge">
              {tr("Política") + " "}
              <code>{preview.publicManifest.policyVersion}</code>
            </span>
            <span className="badge">
              {tr("Estratégia") + " "}
              <code>{preview.publicManifest.strategyVersion}</code>
            </span>
          </div>

          <p className="observed">
            {tr("Manifesto SHA-256")}{" "}
            <CopyableHash
              value={preview.manifestDigest}
              label={tr("Copiar digest do manifesto")}
            />{" "}
            · {preview.publicManifest.budget.selectedBytes} /{" "}
            {preview.publicManifest.budget.limitBytes} B (~
            {preview.publicManifest.budget.estimatedTokens}
            {" " + tr("tokens) · Obrigatório:") + " "}
            {preview.publicManifest.budget.mandatoryBytes} B
            {preview.publicManifest.budget.exceededByBytes > 0 &&
              ` · Excesso: ${preview.publicManifest.budget.exceededByBytes} B`}
          </p>

          <BudgetSpectrum
            budget={Math.max(
              1,
              Math.ceil(preview.publicManifest.budget.limitBytes / 4),
            )}
            usedTokens={preview.publicManifest.budget.estimatedTokens}
            requestedTokens={Math.max(
              preview.publicManifest.budget.estimatedTokens,
              Math.ceil(
                (preview.publicManifest.budget.selectedBytes +
                  preview.localOmissions.reduce((sum, o) => sum + o.bytes, 0)) /
                  4,
              ),
            )}
            omittedCount={preview.localOmissions.length}
            entries={[
              ...preview.localItems.map((item) => ({
                key: item.opaqueRef,
                kind:
                  item.tier === "invariant_canonical"
                    ? tr("Decisão")
                    : item.tier === "project_preference"
                      ? tr("Código")
                      : tr("Documento"),
                tokens: Math.max(1, Math.ceil(item.bytes / 4)),
                included: true,
              })),
              ...preview.localOmissions.map((o, idx) => ({
                key: `omit-${o.candidateId}-${idx}`,
                kind:
                  o.tier === "invariant_canonical"
                    ? tr("Decisão")
                    : o.tier === "project_preference"
                      ? tr("Código")
                      : tr("Documento"),
                tokens: Math.max(1, Math.ceil(o.bytes / 4)),
                included: false,
              })),
            ]}
          />

          <PreFlightAstrolabe
            title={tr("Conferir antes de autorizar")}
            detail={statusLabels[preview.publicManifest.status]}
            conditions={[
              {
                label: tr("Escopo"),
                value: `${scope.projectId.slice(0, 8)} · worktree verificada`,
                ok: true,
              },
              {
                label: tr("Destino"),
                value: preview.destination.deliveryAllowed
                  ? preview.destination.label
                  : `${preview.destination.label} (${preview.destination.blockReason ?? "bloqueado"})`,
                ok: preview.destination.deliveryAllowed,
              },
              {
                label: tr("Obrigatório"),
                value:
                  preview.publicManifest.budget.exceededByBytes === 0
                    ? tr(
                        "{0} B dentro do limite",
                        preview.publicManifest.budget.mandatoryBytes,
                      )
                    : tr(
                        "Excesso de {0} B",
                        preview.publicManifest.budget.exceededByBytes,
                      ),
                ok: preview.publicManifest.budget.exceededByBytes === 0,
              },
              {
                label: tr("Conflitos"),
                value: preview.publicManifest.recommendationSuspended
                  ? `${preview.publicManifest.conflicts.filter((c) => c.blocking).length} bloqueante(s)`
                  : `${preview.publicManifest.conflicts.length} registrado(s)`,
                ok: !preview.publicManifest.recommendationSuspended,
              },
            ]}
          />

          {preview.destination.blockReason && (
            <p className="service-error">
              {tr("Bloqueio de destino:")}{" "}
              <code>{preview.destination.blockReason}</code>
              {tr(". Preview local disponível; envio/grant bloqueados.")}
            </p>
          )}

          {preview.publicManifest.conflicts.length > 0 && (
            <ul className="cockpit-conflicts">
              {preview.publicManifest.conflicts.map((conflict, idx) => (
                <li
                  key={`${conflict.kind}-${idx}`}
                  className={`cockpit-conflict-item ${conflict.blocking ? "blocking" : ""}`}
                >
                  <strong>{conflict.kind}</strong>: {conflict.summary}
                </li>
              ))}
            </ul>
          )}

          {preview.mandatoryOverflowItems.length > 0 && (
            <div>
              <strong>{tr("Itens obrigatórios acima do orçamento")}</strong>
              <ul className="context-list">
                {preview.mandatoryOverflowItems.map((item) => (
                  <li key={item.candidateId}>
                    <code>{item.title}</code> · {item.bytes}
                    {" " + tr("B · versão")} <code>{item.version}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <strong>
              {tr("Itens selecionados (")}
              {preview.localItems.length})
            </strong>
            {preview.localItems.length === 0 ? (
              <p className="empty">
                {tr("Nenhum item entregável no manifesto.")}
              </p>
            ) : (
              <ul className="context-list">
                {preview.localItems.map((item) => (
                  <li key={item.opaqueRef}>
                    <code>{item.opaqueRef}</code> ·{" "}
                    <span className="badge">{tierLabels[item.tier]}</span> ·{" "}
                    {item.mandatory ? tr("obrigatório") : "opcional"} ·{" "}
                    <strong>{item.title}</strong> ({item.bytes} B ·{" "}
                    <code>{item.version}</code>)
                  </li>
                ))}
              </ul>
            )}
          </div>

          {preview.localOmissions.length > 0 && (
            <details>
              <summary>
                {tr("Omissões locais (")}
                {preview.localOmissions.length}
                {tr(") · divulgáveis no manifesto público:")}{" "}
                {preview.publicManifest.omissions
                  .filter((o) => o.disclosable)
                  .reduce((s, o) => s + o.count, 0)}
              </summary>
              <ul className="context-list">
                {preview.localOmissions.map((omission, idx) => (
                  <li key={`${omission.candidateId}-${idx}`}>
                    <code>{omission.reason}</code> ·{" "}
                    {omission.disclosable
                      ? tr("divulgável")
                      : "privado/omitido"}{" "}
                    · {omission.title}: {omission.detail}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {preview.publicManifest.status === "ready" &&
            preview.destination.deliveryAllowed && (
              <div className="cockpit-form">
                <strong>{tr("Autorização por sessão (SessionGrant)")}</strong>
                <label className="cockpit-check">
                  <input
                    type="checkbox"
                    checked={humanConfirmed}
                    onChange={(e) => setHumanConfirmed(e.target.checked)}
                  />
                  {tr(
                    "Confirmo emissão de SessionGrant restrito a este manifesto e destino",
                  )}
                </label>
                {preview.destination.id === "codex_cli_workspace" && (
                  <label className="cockpit-check">
                    <input
                      type="checkbox"
                      checked={unconfinedConfirmed}
                      onChange={(e) => setUnconfinedConfirmed(e.target.checked)}
                    />
                    {tr(
                      "Modo Workspace Dev (não isolado): autorizo leitura apenas com dados não sensíveis",
                    )}
                  </label>
                )}
                <div className="cockpit-actions">
                  <button
                    type="button"
                    className="button primary"
                    disabled={
                      busy ||
                      !humanConfirmed ||
                      (preview.destination.id === "codex_cli_workspace" &&
                        !unconfinedConfirmed)
                    }
                    onClick={() => void handleIssueGrant()}
                  >
                    {tr("Emitir SessionGrant")}
                  </button>
                </div>
              </div>
            )}
        </div>
      )}

      {grants.length > 0 && (
        <div className="cockpit-evidence-box">
          <strong>
            {tr("Concessões deste escopo (")}
            {grants.length})
          </strong>
          <p>
            {tr(
              "Para usar uma autorização, compile a mesma seleção e destino. Trocar de projeto revoga as autorizações ativas.",
            )}
          </p>
          <ul className="context-list">
            {grants.map((grant) => (
              <li key={grant.grantId} className="cockpit-actions">
                <span
                  className={`badge ${grant.status === "active" ? "verified" : "error"}`}
                >
                  {grant.status}
                </span>
                <code>{grant.grantId.slice(0, 8)}</code>
                {" " + tr("· manifesto")}{" "}
                <code>{grant.manifestDigest.slice(0, 12)}</code> ·{" "}
                <code>{grant.destinationId}</code>
                {" " + tr("· expira")}{" "}
                <time dateTime={grant.expiresAt}>
                  {new Date(grant.expiresAt).toLocaleTimeString(activeLocale)}
                </time>
                {grant.status === "active" && (
                  <>
                    <button
                      type="button"
                      className="button"
                      disabled={
                        busy || preview?.manifestDigest !== grant.manifestDigest
                      }
                      onClick={() => {
                        setSelectedGrantId(grant.grantId);
                        setMcpPreview(null);
                        setBundle(null);
                      }}
                    >
                      {selectedGrantId === grant.grantId
                        ? tr("Selecionado")
                        : tr("Selecionar")}
                    </button>
                    <button
                      type="button"
                      className="button"
                      disabled={busy}
                      onClick={() => void handleRevokeGrant(grant.grantId)}
                    >
                      {tr("Revogar grant")}
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>

          {activeGrant && (
            <div className="cockpit-form">
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f2-mcp-query">
                    {tr("Busca MCP (search)")}
                  </label>
                  <input
                    id="f2-mcp-query"
                    value={mcpQuery}
                    onChange={(e) => setMcpQuery(e.target.value)}
                  />
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f2-mcp-ref">
                    {tr("Referência opaca (read)")}
                  </label>
                  <input
                    id="f2-mcp-ref"
                    list="f2-opaque-refs"
                    placeholder={preview?.localItems[0]?.opaqueRef ?? "ctx-ref"}
                    value={mcpOpaqueRef}
                    onChange={(e) => setMcpOpaqueRef(e.target.value)}
                  />
                  {preview && preview.localItems.length > 0 && (
                    <datalist id="f2-opaque-refs">
                      {preview.localItems.map((item) => (
                        <option key={item.opaqueRef} value={item.opaqueRef}>
                          {item.title}
                        </option>
                      ))}
                    </datalist>
                  )}
                </div>
              </div>
              <div className="cockpit-actions">
                <button
                  type="button"
                  className="button"
                  disabled={busy}
                  onClick={() => void handleMcpCall("summary")}
                >
                  MCP summary
                </button>
                <button
                  type="button"
                  className="button"
                  disabled={busy}
                  onClick={() => void handleMcpCall("search")}
                >
                  MCP search
                </button>
                <button
                  type="button"
                  className="button"
                  disabled={busy}
                  onClick={() => void handleMcpCall("read")}
                >
                  MCP read
                </button>
                <button
                  type="button"
                  className="button"
                  disabled={busy}
                  onClick={() => void handleExportPackage()}
                >
                  {tr("Exportar ContextPackage + Handoff")}
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() => void handleRunAuditedQuery("mcp_stdio")}
                >
                  {tr("Consultar via MCP stdio")}
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() => void handleRunAuditedQuery("context_package")}
                >
                  {tr("Consultar via ContextPackage")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {mcpPreview && (
        <div className="cockpit-evidence-box">
          <strong>
            {tr("Resposta MCP (")}
            {mcpPreview.method})
          </strong>
          <pre className="cockpit-excerpt">
            {JSON.stringify(mcpPreview.payload, null, 2)}
          </pre>
        </div>
      )}

      <div className="cockpit-evidence-box">
        <strong>
          {tr("Importar &amp; Reavaliar ContextPackage / Handoff (INV-05)")}
        </strong>
        {bundle && (
          <p className="observed">
            {tr("Pacote exportado SHA-256")}{" "}
            <CopyableHash
              value={bundle.contextPackage.packageDigest}
              label={tr("Copiar packageDigest")}
            />{" "}
            · {bundle.contextPackage.items.length}
            {" " + tr("itens")}
            {bundle.handoff &&
              ` · Handoff ${bundle.handoff.handoffId.slice(0, 8)} (requiresReevaluation: ${String(bundle.handoff.requiresReevaluation)})`}
          </p>
        )}
        <div className="cockpit-field">
          <label htmlFor="f2-handoff-json">
            Payload JSON de ContextPackage / Handoff
          </label>
          <textarea
            id="f2-handoff-json"
            rows={4}
            placeholder={tr(
              "Exporte um pacote acima ou cole o JSON de um pacote externo para reavaliar no escopo atual.",
            )}
            value={handoffJson}
            onChange={(e) => setHandoffJson(e.target.value)}
          />
        </div>
        <label className="cockpit-checkbox">
          <input
            type="checkbox"
            checked={handoffConfirmed}
            onChange={(e) => setHandoffConfirmed(e.target.checked)}
          />
          {tr(
            "Confirmo reavaliar o Handoff / ContextPackage explicitamente no escopo atual",
          )}
        </label>
        <div className="cockpit-actions">
          <button
            type="button"
            className="button"
            disabled={
              busy || !handoffConfirmed || (!bundle && !handoffJson.trim())
            }
            onClick={() => void handleReevaluateHandoff()}
          >
            {tr("Reavaliar Handoff / Pacote no escopo")}
          </button>
        </div>
        {handoffEval && (
          <p className="observed">
            {tr("Avaliação:") + " "}
            <code>{handoffEval.evaluation}</code> · {handoffEval.reason} (
            <code>requiresNewGrant={String(handoffEval.requiresNewGrant)}</code>
            )
          </p>
        )}
      </div>

      {audits.length > 0 && (
        <div className="cockpit-evidence-box">
          <strong>
            {tr("Trilha auditada e comparação de canais (")}
            {audits.length})
          </strong>
          <ul className="cockpit-conflicts">
            {audits.map((audit) => {
              const draft = reviewDrafts[audit.auditId] ?? {
                status: "approved" as const,
                reviewer: tr("Autor Local"),
                note: tr("Citações verificadas."),
                confirmed: false,
              };
              return (
                <li key={audit.auditId} className="cockpit-conflict-item">
                  <div className="cockpit-badges">
                    <span className="badge">{audit.channel}</span>
                    <span className="badge">{modeLabels[audit.mode]}</span>
                    <span
                      className={`badge ${audit.state === "completed" ? "verified" : "error"}`}
                    >
                      {audit.state}
                      {audit.failureCode ? ` (${audit.failureCode})` : ""}
                    </span>
                    <span className="badge">
                      MCP: <code>{audit.mcpAdherence}</code> (
                      {audit.observedReads.length}
                      {" " + tr("chamadas ·")}{" "}
                      {
                        audit.observedReads.filter(
                          (r) =>
                            r.tool === "laplace_context_read" &&
                            r.outcome === "allowed",
                        ).length
                      }{" "}
                      {tr("leituras de fonte permitidas)")}
                    </span>
                  </div>
                  <p className="observed">
                    {tr("Entregue:")}{" "}
                    <CopyableHash
                      value={audit.delivered.digest}
                      label={tr("Copiar digest entregue")}
                    />{" "}
                    · {audit.delivered.bytes} B · refs:{" "}
                    {audit.delivered.opaqueRefs.join(", ") || "nenhuma"}
                  </p>
                  {audit.responseText && (
                    <pre className="cockpit-excerpt">{audit.responseText}</pre>
                  )}
                  <p className="observed">
                    {tr("Citações verificadas:")}{" "}
                    {audit.citations.declared
                      .map(
                        (c) =>
                          `${c.opaqueRef} (${c.verified ? "verificada" : "falhou"})`,
                      )
                      .join(", ") || "nenhuma"}{" "}
                    {tr("· Revisão:") + " "}
                    <code>{audit.review.status}</code>
                    {audit.review.note ? ` — ${audit.review.note}` : ""}
                  </p>
                  {audit.review.status === "pending" && (
                    <div className="cockpit-actions">
                      <select
                        aria-label={tr("Decisão da revisão")}
                        value={draft.status}
                        onChange={(e) =>
                          setReviewDrafts((prev) => ({
                            ...prev,
                            [audit.auditId]: {
                              ...draft,
                              status: e.target.value as Exclude<
                                AuditReviewStatus,
                                "pending"
                              >,
                            },
                          }))
                        }
                      >
                        <option value="approved">{tr("Aprovar")}</option>
                        <option value="rejected">{tr("Rejeitar")}</option>
                        <option value="needs_followup">
                          {tr("Necessita acompanhamento")}
                        </option>
                      </select>
                      <input
                        aria-label={tr("Nota da revisão")}
                        value={draft.note}
                        onChange={(e) =>
                          setReviewDrafts((prev) => ({
                            ...prev,
                            [audit.auditId]: {
                              ...draft,
                              note: e.target.value,
                            },
                          }))
                        }
                      />
                      <label className="context-checkbox">
                        <input
                          type="checkbox"
                          checked={draft.confirmed}
                          onChange={(e) =>
                            setReviewDrafts((prev) => ({
                              ...prev,
                              [audit.auditId]: {
                                ...draft,
                                confirmed: e.target.checked,
                              },
                            }))
                          }
                        />{" "}
                        {tr("Confirmo revisão humana")}
                      </label>
                      <button
                        type="button"
                        className="button"
                        disabled={busy || !draft.confirmed}
                        onClick={() => void handleReviewAudit(audit.auditId)}
                      >
                        {tr("Salvar revisão humana")}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
