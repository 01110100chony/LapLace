import { activeLocale, t as tr } from "./locale/index.ts";
import { useEffect, useState } from "react";
import type {
  BindingVerificationState,
  ContextSnapshot,
  DecisionDetailResult,
  DecisionEvidenceInput,
  DecisionPurgeReceipt,
  EvidencePresentComparison,
  GitObservation,
  Project,
  ProjectIdentityResult,
  ProjectRecord,
  ResolvedEvidence,
  ResumeConflict,
  ResumeDecision,
  ResumeSummary,
} from "@laplace/contracts";
import { TextComparison } from "./TextComparison";
import { reviewExcerpt } from "./sourceReview";
import { errorMessage, type createDesktopClient } from "./ipc";
import { createLatestRequest } from "./workspace";
import { EmptyState } from "./WorkView";
import { VisualIcon } from "./VisualIcon";
import { EvidenceProof } from "./EvidenceProof";
const timeFormat = new Intl.DateTimeFormat(activeLocale, {
  dateStyle: "short",
  timeStyle: "medium",
});

function formatTimestamp(iso: string) {
  return <time dateTime={iso}>{timeFormat.format(new Date(iso))}</time>;
}

const verificationLabels: Record<BindingVerificationState, string> = {
  verified: tr("Vínculo verificado"),
  unverified_legacy: tr("Legado não confirmado"),
  ambiguous: tr("Vínculo ambíguo"),
  divergent: tr("Identidade divergente"),
  unavailable: tr("Checkout indisponível"),
};

const conflictLabels: Record<ResumeConflict["kind"], string> = {
  identity_divergent: tr("Identidade divergente"),
  identity_ambiguous: tr("Vínculo ambíguo"),
  legacy_unverified: tr("Projeto legado sem confirmação"),
  evidence_gap: tr("Lacuna na evidência"),
  working_conflict: tr("Conflito no índice Git"),
  git_unavailable: tr("Leitura Git indisponível"),
};

const comparisonLabels: Record<
  EvidencePresentComparison["comparison"],
  string
> = {
  matches: tr("Idêntico ao arquivo atual"),
  differs: tr("Difere do arquivo atual"),
  unavailable: tr("Indisponível"),
};

const presentStateLabels: Record<
  EvidencePresentComparison["present"]["state"],
  string
> = {
  available: tr("working tree disponível"),
  unavailable: tr("arquivo indisponível no working tree"),
  blocked_by_gap: tr("bloqueada por lacuna na prova histórica"),
};

const gapLabels: Record<string, string> = {
  folder_unavailable: tr("Pasta do checkout ausente ou inacessível"),
  not_repository: tr("A pasta não é um repositório Git válido"),
  identity_mismatch: tr("Checkout no disco difere da identidade cadastrada"),
  identity_unknown: tr("Identidade do checkout ainda não confirmada"),
  git_timeout: tr("Tempo limite excedido na consulta Git"),
  git_missing: tr("Executável Git ausente no ambiente"),
  git_failed: tr("Falha ao consultar estado do Git"),
};

const evidenceGapBadges: Record<string, string> = {
  no_source_attached: tr("Sem fonte anexada"),
  source_unavailable: tr("Fonte indisponível"),
  source_digest_mismatch: tr("Digest divergente"),
  source_omitted: tr("Fonte omitida"),
  source_cross_scope: tr("Outro projeto"),
};

const evidenceGapLabels: Record<string, string> = {
  no_source_attached: tr(
    "Sem fonte preservada vinculada (registro manual provisório)",
  ),
  source_unavailable: tr("Fonte histórica ou blob indisponível no catálogo"),
  source_digest_mismatch: tr(
    "O digest da fonte preservada falhou na verificação",
  ),
  source_omitted: tr("O arquivo selecionado foi omitido na captura original"),
  source_cross_scope: tr("Referência pertence a outro projeto"),
};

const coverageLabels: Record<string, string> = {
  full: "completa",
  partial: "parcial",
  none: "nenhuma",
};

function formatLineRange(firstLine: number, lastLine: number) {
  return firstLine === lastLine
    ? `Linha ${firstLine}`
    : `Linhas ${firstLine}–${lastLine}`;
}

type CapturedSourceOption = {
  label: string;
  value: string;
  ref: Exclude<DecisionEvidenceInput, null>;
};

function makeRequestId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ResumeCockpit({
  project,
  fallbackSummary,
  identity,
  resume,
  loading,
  relocate,
  confirmIdentity,
  contextClient,
  decisionClient,
  onResumeUpdated,
  onViewChanges,
  onViewGraph,
  onEditSource,
}: {
  project: ProjectRecord;
  fallbackSummary: GitObservation | undefined;
  identity: ProjectIdentityResult | null;
  resume: ResumeSummary | null;
  loading: boolean;
  relocate: () => void;
  confirmIdentity: () => Promise<Project>;
  contextClient: ReturnType<typeof createDesktopClient>["context"];
  decisionClient: ReturnType<typeof createDesktopClient>["decisions"];
  onResumeUpdated: () => void;
  onViewChanges: () => void;
  onViewGraph?: () => void;
  onEditSource?: (path: string) => void;
}) {
  const [actionLatest] = useState(() => createLatestRequest());
  const [sourcesLatest] = useState(() => createLatestRequest());
  const [evidenceState, setEvidenceState] = useState<{
    assertionId: string;
    revisionId: string;
    resolved: ResolvedEvidence;
  } | null>(null);
  const [compareState, setCompareState] = useState<{
    assertionId: string;
    revisionId: string;
    comparison: EvidencePresentComparison;
  } | null>(null);
  const [historyState, setHistoryState] = useState<{
    assertionId: string;
    revisionId: string;
    detail: DecisionDetailResult;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [purgeReceipt, setPurgeReceipt] = useState<DecisionPurgeReceipt | null>(
    null,
  );

  // Decision record/revision form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingDecision, setEditingDecision] = useState<ResumeDecision | null>(
    null,
  );
  const [content, setContent] = useState("");
  const [author, setAuthor] = useState(tr("Operador Local"));
  const [reason, setReason] = useState("");
  const [humanConfirmed, setHumanConfirmed] = useState(false);
  const [promoteCanonical, setPromoteCanonical] = useState(false);
  const [selectedSourceKey, setSelectedSourceKey] = useState("");
  const [sourceOptions, setSourceOptions] = useState<CapturedSourceOption[]>(
    [],
  );

  // Purge confirmation state
  const [purgeTarget, setPurgeTarget] = useState<ResumeDecision | null>(null);
  const [purgeConfirmed, setPurgeConfirmed] = useState(false);
  const [purgeReason, setPurgeReason] = useState(
    tr("Exclusão deliberada pelo usuário"),
  );

  useEffect(
    () => () => {
      actionLatest.invalidate();
      sourcesLatest.invalidate();
    },
    [actionLatest, sourcesLatest],
  );

  const verification: BindingVerificationState | null =
    resume?.verification ?? identity?.verification ?? null;
  const currentObs = resume?.observation;
  const displayGit: GitObservation | null =
    currentObs !== undefined
      ? currentObs.observation
      : (fallbackSummary ?? null);
  const activeDecision =
    resume?.memory.state === "available" ? resume.memory.decision : null;

  // Keep passive checks independent of the user's requests. Do not reuse a
  // comparison after switching scope or refreshing the same revision.
  const [check, setCheck] = useState<{
    resume: ResumeSummary;
    result: EvidencePresentComparison | null;
  } | null>(null);
  useEffect(() => {
    const ref = activeDecision?.evidence.ref;
    if (!resume || !ref || resume.verification !== "verified") return;
    let current = true;
    void decisionClient
      .comparePresent(resume.scope, {
        contextId: ref.contextId,
        path: ref.path,
        sha256: ref.sha256,
        chunk: ref.chunk,
      })
      .then(
        (result) => {
          if (current) setCheck({ resume, result });
        },
        () => {
          if (current) setCheck({ resume, result: null });
        },
      );
    return () => {
      current = false;
    };
  }, [activeDecision, decisionClient, resume]);

  async function loadCapturedSources() {
    setActionError(null);
    setSourcesLoading(true);
    await sourcesLatest.run(
      async () => {
        const history = await contextClient.list(project.id, null);
        const snapshots: ContextSnapshot[] = await Promise.all(
          history.items
            .slice(0, 5)
            .map((item) => contextClient.get(project.id, item.contextId)),
        );
        const options: CapturedSourceOption[] = [];
        for (const snap of snapshots) {
          for (const entry of snap.entries) {
            if (entry.outcome !== "included") continue;
            const ref = {
              contextId: snap.contextId,
              path: entry.path,
              sha256: entry.sha256,
              chunk: 0,
            };
            options.push({
              label: `${entry.path} · captura ${snap.contextId.slice(0, 8)} (${snap.status})`,
              value: `${snap.contextId}:${entry.path}:${entry.sha256}:0`,
              ref,
            });
          }
        }
        return options;
      },
      (options) => {
        setSourcesLoading(false);
        setSourceOptions(options);
      },
      (err) => {
        setSourcesLoading(false);
        setActionError(errorMessage(err));
      },
    );
  }

  function handleConfirmIdentity() {
    setBusyAction("confirm_identity");
    setActionError(null);
    void actionLatest.run(
      () => confirmIdentity(),
      () => {
        setBusyAction(null);
        onResumeUpdated();
      },
      (err) => {
        setBusyAction(null);
        setActionError(errorMessage(err));
      },
    );
  }

  function openForm(existing: ResumeDecision | null) {
    setEditingDecision(existing);
    setContent(existing?.content ?? "");
    setAuthor(existing?.author ?? tr("Operador Local"));
    setReason("");
    setHumanConfirmed(false);
    setPromoteCanonical(false);
    const existingRef = existing?.evidence.ref;
    setSelectedSourceKey(
      existingRef
        ? `${existingRef.contextId}:${existingRef.path}:${existingRef.sha256}:${existingRef.chunk}`
        : "",
    );
    setPurgeTarget(null);
    setActionError(null);
    setFormOpen(true);
    void loadCapturedSources();
  }

  function openPreview(decision: ResumeDecision) {
    if (!resume || !decision.evidence.ref) return;
    const ref = {
      contextId: decision.evidence.ref.contextId,
      path: decision.evidence.ref.path,
      sha256: decision.evidence.ref.sha256,
      chunk: decision.evidence.ref.chunk,
    };
    setBusyAction("preview");
    setActionError(null);
    void actionLatest.run(
      () => decisionClient.evidenceResolve(resume.scope, ref),
      (resolved) => {
        setBusyAction(null);
        setEvidenceState({
          assertionId: decision.assertionId,
          revisionId: decision.revisionId,
          resolved,
        });
      },
      (err) => {
        setBusyAction(null);
        setActionError(errorMessage(err));
      },
    );
  }

  function openCompare(decision: ResumeDecision) {
    if (!resume || !decision.evidence.ref) return;
    const ref = {
      contextId: decision.evidence.ref.contextId,
      path: decision.evidence.ref.path,
      sha256: decision.evidence.ref.sha256,
      chunk: decision.evidence.ref.chunk,
    };
    setBusyAction("compare");
    setActionError(null);
    void actionLatest.run(
      () => decisionClient.comparePresent(resume.scope, ref),
      (comparison) => {
        setBusyAction(null);
        setCheck({ resume, result: comparison });
        setCompareState({
          assertionId: decision.assertionId,
          revisionId: decision.revisionId,
          comparison,
        });
      },
      (err) => {
        setBusyAction(null);
        setActionError(errorMessage(err));
      },
    );
  }

  function openHistory(decision: ResumeDecision) {
    if (!resume) return;
    if (
      historyState &&
      historyState.assertionId === decision.assertionId &&
      historyState.revisionId === decision.revisionId
    ) {
      setHistoryState(null);
      return;
    }
    setBusyAction("history");
    setActionError(null);
    void actionLatest.run(
      () => decisionClient.get(resume.scope, decision.assertionId),
      (detail) => {
        setBusyAction(null);
        setHistoryState({
          assertionId: decision.assertionId,
          revisionId: decision.revisionId,
          detail,
        });
      },
      (err) => {
        setBusyAction(null);
        setActionError(errorMessage(err));
      },
    );
  }

  function submitDecision(event: React.FormEvent) {
    event.preventDefault();
    if (!resume) return;
    const trimmedContent = content.trim();
    const trimmedAuthor = author.trim();
    const trimmedReason = reason.trim();
    if (!trimmedContent || !trimmedAuthor || !trimmedReason) {
      setActionError(
        tr("Preencha decisão, autor e motivo sem texto em branco."),
      );
      return;
    }
    const picked =
      sourceOptions.find((item) => item.value === selectedSourceKey)?.ref ??
      (editingDecision?.evidence.ref &&
      `${editingDecision.evidence.ref.contextId}:${editingDecision.evidence.ref.path}:${editingDecision.evidence.ref.sha256}:${editingDecision.evidence.ref.chunk}` ===
        selectedSourceKey
        ? {
            contextId: editingDecision.evidence.ref.contextId,
            path: editingDecision.evidence.ref.path,
            sha256: editingDecision.evidence.ref.sha256,
            chunk: editingDecision.evidence.ref.chunk,
          }
        : null);

    setBusyAction("record");
    setActionError(null);
    setPurgeReceipt(null);
    void actionLatest.run(
      () =>
        decisionClient.record({
          ...resume.scope,
          requestId: makeRequestId("dec"),
          assertionId: editingDecision?.assertionId ?? null,
          expectedRevision: editingDecision?.revision ?? 0,
          content: trimmedContent,
          author: trimmedAuthor,
          reason: trimmedReason,
          humanConfirmed,
          promoteCanonical,
          evidence: picked,
        }),
      () => {
        setBusyAction(null);
        setFormOpen(false);
        setEvidenceState(null);
        setCompareState(null);
        setHistoryState(null);
        onResumeUpdated();
      },
      (err) => {
        setBusyAction(null);
        setActionError(errorMessage(err));
      },
    );
  }

  function submitPurge(event: React.FormEvent) {
    event.preventDefault();
    if (!resume || !purgeTarget) return;
    const trimmedReason = purgeReason.trim();
    if (!trimmedReason) {
      setActionError(tr("Informe o motivo do expurgo."));
      return;
    }
    setBusyAction("purge");
    setActionError(null);
    void actionLatest.run(
      () =>
        decisionClient.purge({
          ...resume.scope,
          assertionId: purgeTarget.assertionId,
          expectedRevision: purgeTarget.revision,
          confirmedScope: purgeConfirmed,
          reason: trimmedReason,
        }),
      (receipt) => {
        setBusyAction(null);
        setPurgeReceipt(receipt);
        setPurgeTarget(null);
        setPurgeConfirmed(false);
        setEvidenceState(null);
        setCompareState(null);
        setHistoryState(null);
        setFormOpen(false);
        onResumeUpdated();
      },
      (err) => {
        setBusyAction(null);
        setActionError(errorMessage(err));
      },
    );
  }

  const showingEvidence =
    activeDecision &&
    evidenceState?.assertionId === activeDecision.assertionId &&
    evidenceState?.revisionId === activeDecision.revisionId
      ? evidenceState.resolved
      : null;
  const manualCompare =
    activeDecision &&
    compareState?.assertionId === activeDecision.assertionId &&
    compareState?.revisionId === activeDecision.revisionId
      ? compareState.comparison
      : null;
  const checked = check && check.resume === resume ? check : null;
  const comparison = checked?.result;
  const showingCompare =
    comparison &&
    (comparison.comparison !== "matches" || comparison === manualCompare)
      ? comparison
      : null;
  const excerpt = comparison?.historical.excerpt;
  const signal =
    comparison?.comparison === "differs" &&
    comparison.present.text !== null &&
    comparison.present.state === "available" &&
    excerpt
      ? reviewExcerpt(
          comparison.present.path,
          excerpt.text,
          comparison.present.text,
        )
      : null;
  function review(action: "keep" | "correct" | "contest") {
    if (
      !activeDecision ||
      !comparison ||
      comparison.present.state !== "available"
    )
      return;
    if (action === "contest") {
      openForm(activeDecision);
      setContent(tr("Conflito confirmado —") + " " + activeDecision.content);
      setReason(
        tr(
          "Fonte incompatível com a decisão anterior. Suspender uso até correção.",
        ),
      );
      return;
    }
    const { path, sha256 } = comparison.present;
    setBusyAction("capture");
    void actionLatest.run(
      async () => {
        const snapshot = await contextClient.capture(project.id, [path]);
        const entry = snapshot.entries.find((item) => item.path === path);
        if (entry?.outcome !== "included" || entry.sha256 !== sha256)
          throw new Error("changed");
        return snapshot.contextId;
      },
      (contextId) => {
        setBusyAction(null);
        openForm(activeDecision);
        setSelectedSourceKey(`${contextId}:${path}:${sha256}:0`);
        setReason(
          action === "keep"
            ? tr("Decisão mantida após conferência da nova fonte.")
            : tr("Correção após mudança da fonte."),
        );
      },
      () => {
        setBusyAction(null);
        setActionError(
          tr(
            "Não foi possível preservar a versão exibida. Compare de novo antes de revisar.",
          ),
        );
      },
    );
  }
  const showingHistory =
    activeDecision &&
    historyState?.assertionId === activeDecision.assertionId &&
    historyState?.revisionId === activeDecision.revisionId
      ? historyState.detail
      : null;

  return (
    <div className="resume-surface">
      <div className="cockpit-strip">
        <div className="cockpit-header-meta resume-binding">
          {verification ? (
            <span className={`badge ${verification}`}>
              {verificationLabels[verification]}
            </span>
          ) : (
            <span className="badge">
              {loading
                ? tr("Verificando vínculo…")
                : tr("Vínculo indisponível")}
            </span>
          )}
          {resume && resume.projectName !== project.name && (
            <span className="badge">
              {tr("Projeto lógico:") + " "}
              {resume.projectName}
            </span>
          )}
          {identity && identity.worktrees.length > 1 && (
            <span className="badge">
              {identity.worktrees.length}
              {" " + tr("worktrees no repositório")}
            </span>
          )}
          {verification === "unverified_legacy" && (
            <button
              className="text-button"
              disabled={busyAction !== null}
              onClick={handleConfirmIdentity}
            >
              {tr("Confirmar vínculo do checkout")}
            </button>
          )}
          {(verification === "unavailable" ||
            verification === "divergent" ||
            verification === "ambiguous" ||
            currentObs?.state === "cached" ||
            currentObs?.state === "unavailable") && (
            <button className="text-button" onClick={relocate}>
              {tr("Relocalizar pasta")}
            </button>
          )}
        </div>
      </div>

      {verification === "ambiguous" &&
        identity &&
        identity.candidates.length > 0 && (
          <section className="panel" aria-live="polite">
            <h2>{tr("Candidatos de vínculo no mesmo repositório")}</h2>
            <p className="observed">
              {tr(
                "Mais de um checkout compartilha o mesmo diretório Git comum. Confirme ou relocalize explicitamente o checkout desejado.",
              )}
            </p>
            <ul className="cockpit-conflicts">
              {identity.candidates.map((candidate, index) => (
                <li
                  key={`${candidate.root}-${index}`}
                  className="cockpit-conflict-item"
                >
                  <code>{candidate.root}</code> ·{" "}
                  {candidate.isMain
                    ? tr("worktree principal")
                    : tr("worktree vinculada")}
                </li>
              ))}
            </ul>
          </section>
        )}

      {actionError && (
        <div className="error-banner" role="alert">
          <strong>{actionError}</strong>
        </div>
      )}

      {purgeReceipt && (
        <section className="panel" aria-live="polite">
          <h2>{tr("Expurgo F1 concluído")}</h2>
          <p>
            {tr("Estado:") + " "}
            <code>{purgeReceipt.status}</code> · Tombstone:{" "}
            <code>{purgeReceipt.tombstoneId.slice(0, 12)}</code>
            {" " + tr("· Capturas compartilhadas preservadas:")}{" "}
            {purgeReceipt.preservedSharedBlobs ? "sim" : tr("não")}
            {" " + tr("· Escopo:")} <code>{purgeReceipt.scopeBoundary}</code>.
          </p>
        </section>
      )}

      <section
        className="resume-directive"
        aria-labelledby="next-action-heading"
      >
        <div className="directive-label">
          <VisualIcon name="activity" />
          <h2 id="next-action-heading">{tr("Próxima ação")}</h2>
          <span className="badge advisory">{tr("Sugestão")}</span>
        </div>
        {resume ? (
          <>
            <h3>{resume.nextAction.label}</h3>
            <p className="next-action-rationale">
              {resume.nextAction.rationale}
            </p>
            {!resume.nextAction.blockedByConflict &&
              resume.nextAction.kind === "inspect_changes" && (
                <button
                  type="button"
                  className="text-button directive-action"
                  onClick={onViewChanges}
                >
                  {tr("Ver alterações") + " "}
                  <VisualIcon name="forward" />
                </button>
              )}
            {!resume.nextAction.blockedByConflict &&
              resume.nextAction.kind === "record_decision" && (
                <button
                  type="button"
                  className="text-button directive-action"
                  onClick={() => openForm(null)}
                >
                  {tr("Registrar decisão") + " "}
                  <VisualIcon name="forward" />
                </button>
              )}
            {resume.nextAction.blockedByConflict && (
              <p className="badge warning">
                {tr("Sugestão dependente suspensa por conflito material")}
              </p>
            )}
            {resume.memory.conflicts.length > 0 && (
              <ul className="cockpit-conflicts">
                {resume.memory.conflicts.map(
                  (conflict: ResumeConflict, idx: number) => (
                    <li
                      key={`${conflict.kind}-${idx}`}
                      className={`cockpit-conflict-item ${conflict.blocking ? "blocking" : ""}`}
                    >
                      <strong>
                        {conflictLabels[conflict.kind] ?? conflict.kind}
                      </strong>
                      : {conflict.summary}
                    </li>
                  ),
                )}
              </ul>
            )}
          </>
        ) : (
          <p className="work-message" role="status">
            {loading
              ? tr("Compondo retomada…")
              : tr("Retomada indisponível para este checkout.")}
          </p>
        )}
      </section>

      <div
        className={
          resume ? "checkout-ledger" : "checkout-ledger without-decision"
        }
      >
        {resume && (
          <section
            className="ledger-region decision-sheet"
            aria-labelledby="decision-heading"
          >
            <div className="work-panel-heading">
              <h2 id="decision-heading">
                <VisualIcon name="decision" />
                {" " + tr("Decisão registrada")}
              </h2>
              <button
                className="button"
                onClick={() => openForm(activeDecision)}
              >
                {activeDecision ? tr("Nova revisão") : tr("Registrar decisão")}
              </button>
            </div>

            {!activeDecision ? (
              <EmptyState icon="file" title={tr("Nenhuma decisão vigente")}>
                {tr(
                  "Registre uma decisão local e, se houver, vincule uma fonte preservada.",
                )}
              </EmptyState>
            ) : (
              <div className="cockpit-stack decision-details">
                <div className="cockpit-badges">
                  <span className="badge">
                    {tr("Revisão #")}
                    {activeDecision.revision}
                  </span>
                  <span
                    className={`badge ${activeDecision.visibility === "canonical_verified" ? "verified" : ""}`}
                  >
                    {activeDecision.visibility === "canonical_verified"
                      ? tr("Promovida por você")
                      : "Local"}
                  </span>
                  <span
                    className={`badge ${activeDecision.evidence.state === "verified" ? "verified" : "warning"}`}
                  >
                    {activeDecision.evidence.state === "verified"
                      ? tr("Captura íntegra")
                      : (evidenceGapBadges[activeDecision.evidence.gap] ??
                        `Lacuna (${activeDecision.evidence.gap})`)}
                  </span>
                </div>

                <blockquote className="cockpit-decision-body">
                  {activeDecision.content}
                </blockquote>
                {activeDecision.evidence.ref && (
                  <div className="cockpit-evidence-box" role="status">
                    <strong>
                      {verification !== "verified"
                        ? tr("Sem prova atual do checkout")
                        : !checked
                          ? tr("Conferindo fonte…")
                          : comparison?.comparison === "matches"
                            ? tr("Fonte idêntica à captura")
                            : !signal
                              ? tr(
                                  "Sem prova atual · confira o caminho e o vínculo",
                                )
                              : signal.kind === "possible"
                                ? tr(
                                    "Possível incompatibilidade · revise o trecho",
                                  )
                                : tr("Fonte alterada · impacto incerto")}
                    </strong>
                    {signal && (
                      <>
                        <p>
                          {signal.kind === "editorial"
                            ? tr("A diferença visível parece editorial.")
                            : signal.kind === "outside"
                              ? tr(
                                  "O trecho exibido não mudou. Confira o restante do arquivo.",
                                )
                              : tr(
                                  "O texto mudou. Só você pode confirmar um conflito.",
                                )}
                        </p>
                        {signal.kind !== "outside" && excerpt && (
                          <pre>{`L${excerpt.firstLine + signal.index} − ${signal.oldLine ?? "∅"}\n   + ${signal.newLine ?? "∅"}`}</pre>
                        )}
                        <p>
                          {tr(
                            "Manter ou corrigir cria uma captura local do arquivo. Confira a fonte e autorize a revisão antes de salvar.",
                          )}
                        </p>
                        <div className="cockpit-actions">
                          <button
                            className="button"
                            disabled={!!busyAction}
                            onClick={() => review("keep")}
                          >
                            {tr("Manter decisão")}
                          </button>
                          <button
                            className="button"
                            disabled={!!busyAction}
                            onClick={() => review("correct")}
                          >
                            {tr("Corrigir decisão")}
                          </button>
                          <button
                            className="button"
                            disabled={!!busyAction}
                            onClick={() => review("contest")}
                          >
                            {tr("Registrar conflito local")}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                <p className="observed">
                  {tr("Autor:") + " "}
                  <strong>{activeDecision.author}</strong>
                  {" " + tr("· Autoridade:")}{" "}
                  {activeDecision.authority === "human_promoted"
                    ? tr("promoção humana")
                    : tr("registro humano local")}{" "}
                  {tr("· Vigência:") + " "}
                  {formatTimestamp(activeDecision.effectiveAt)}
                  {" " + tr("· Registro:") + " "}
                  {formatTimestamp(activeDecision.recordedAt)}
                </p>

                {activeDecision.evidence.ref && (
                  <p className="observed">
                    {tr("Fonte vinculada:")}{" "}
                    <code>{activeDecision.evidence.ref.path}</code>
                    {" " + tr("· captura")}{" "}
                    <code>
                      {activeDecision.evidence.ref.contextId.slice(0, 12)}
                    </code>{" "}
                    · SHA-256{" "}
                    <code>
                      {activeDecision.evidence.ref.sha256.slice(0, 12)}
                    </code>{" "}
                    {tr("· cobertura:")}{" "}
                    {coverageLabels[activeDecision.evidence.coverage] ??
                      activeDecision.evidence.coverage}
                  </p>
                )}

                {activeDecision.evidence.state === "gap" && (
                  <p className="observed">
                    {evidenceGapLabels[activeDecision.evidence.gap] ??
                      activeDecision.evidence.gap}
                  </p>
                )}

                <div className="cockpit-actions">
                  <button
                    className="button primary"
                    disabled={
                      !activeDecision.evidence.ref || busyAction !== null
                    }
                    onClick={() => openPreview(activeDecision)}
                  >
                    {tr("Abrir prova histórica")}
                  </button>
                  <button
                    className="button"
                    disabled={
                      !activeDecision.evidence.ref || busyAction !== null
                    }
                    onClick={() => openCompare(activeDecision)}
                  >
                    {tr("Comparar com o presente")}
                  </button>
                  {activeDecision.revision > 1 && (
                    <button
                      className="button"
                      disabled={busyAction !== null}
                      onClick={() => openHistory(activeDecision)}
                    >
                      {showingHistory
                        ? tr("Ocultar histórico")
                        : tr(
                            "Histórico ({0} revisões)",
                            activeDecision.revision,
                          )}
                    </button>
                  )}
                </div>
                {onEditSource &&
                  activeDecision.evidence.state === "verified" &&
                  activeDecision.evidence.ref.projectId ===
                    resume?.scope.projectId && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        onEditSource(activeDecision.evidence.ref!.path)
                      }
                    >
                      <VisualIcon name="code" />
                      {" " + tr("Abrir arquivo atual no Studio")}
                    </button>
                  )}
                {onViewGraph && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={onViewGraph}
                  >
                    <VisualIcon name="graph" />
                    {" " + tr("Localizar decisão no KGraph")}
                  </button>
                )}
                <details className="decision-maintenance">
                  <summary>{tr("Manutenção da decisão")}</summary>
                  <button
                    className="text-button decision-danger"
                    disabled={busyAction !== null}
                    onClick={() => {
                      setPurgeTarget(activeDecision);
                      setPurgeConfirmed(false);
                      setFormOpen(false);
                      setActionError(null);
                    }}
                  >
                    {tr("Excluir decisão (expurgo F1)")}
                  </button>
                </details>

                {showingHistory && (
                  <div className="cockpit-evidence-box">
                    <strong>
                      {tr("Histórico de revisões (")}
                      {showingHistory.revisions.length})
                    </strong>
                    <ul className="cockpit-conflicts">
                      {showingHistory.revisions.map((rev) => (
                        <li
                          key={rev.revisionId}
                          className="cockpit-conflict-item"
                        >
                          <strong>
                            {tr("Revisão #")}
                            {rev.revision}
                          </strong>{" "}
                          (
                          {rev.status === "active"
                            ? tr("vigente")
                            : tr("substituída")}{" "}
                          ·{" "}
                          {rev.visibility === "canonical_verified"
                            ? tr("canônica verificada")
                            : "local"}
                          ) · {rev.author} · {formatTimestamp(rev.recordedAt)}
                          <div>{rev.content}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {showingEvidence && <EvidenceProof proof={showingEvidence} />}

                {showingCompare && (
                  <details
                    className="cockpit-evidence-box"
                    open={!!manualCompare}
                  >
                    <summary>
                      {tr("Comparação histórico × presente:")}{" "}
                      {comparisonLabels[showingCompare.comparison] ??
                        showingCompare.comparison}
                    </summary>
                    <p className="observed">
                      {tr("Passado:")}{" "}
                      {showingCompare.historical.evidence.capturedAt
                        ? formatTimestamp(
                            showingCompare.historical.evidence.capturedAt,
                          )
                        : tr("indisponível")}
                      {showingCompare.historical.excerpt && (
                        <>
                          {" "}
                          (
                          {formatLineRange(
                            showingCompare.historical.excerpt.firstLine,
                            showingCompare.historical.excerpt.lastLine,
                          )}
                          )
                        </>
                      )}{" "}
                      {tr("· Presente:")}{" "}
                      {formatTimestamp(showingCompare.present.checkedAt)} (
                      {presentStateLabels[showingCompare.present.state] ??
                        showingCompare.present.state}
                      )
                    </p>
                    {showingCompare.present.state === "available" &&
                    showingCompare.historical.excerpt ? (
                      <>
                        {showingCompare.comparison === "differs" &&
                          showingCompare.historical.excerpt.text ===
                            showingCompare.present.text && (
                            <p className="observed">
                              {tr(
                                "O arquivo completo no working tree difere da captura histórica (SHA-256 distinto), embora o trecho vinculado (",
                              )}
                              {formatLineRange(
                                showingCompare.historical.excerpt.firstLine,
                                showingCompare.historical.excerpt.lastLine,
                              )}
                              {tr(") permaneça idêntico.")}
                            </p>
                          )}
                        <TextComparison
                          before={showingCompare.historical.excerpt.text}
                          after={showingCompare.present.text}
                        />
                      </>
                    ) : (
                      <p>
                        {tr(
                          "Não foi possível comparar com o working tree atual (",
                        )}
                        {presentStateLabels[showingCompare.present.state] ??
                          showingCompare.present.state}
                        {tr(
                          "). A prova histórica não foi substituída pelo arquivo vivo.",
                        )}
                      </p>
                    )}
                  </details>
                )}
              </div>
            )}

            {purgeTarget && (
              <form className="cockpit-form" onSubmit={submitPurge}>
                <strong>{tr("Confirmar expurgo local da decisão F1")}</strong>
                <p className="observed">
                  {tr("Remove todas as revisões e vínculos da afirmação")}{" "}
                  <code>{purgeTarget.assertionId.slice(0, 12)}</code>
                  {tr(", preservando capturas C01/C02 compartilhadas.")}
                </p>
                <label className="cockpit-field">
                  {tr("Motivo do expurgo")}
                  <input
                    value={purgeReason}
                    onChange={(e) => setPurgeReason(e.target.value)}
                    required
                  />
                </label>
                <label className="cockpit-check">
                  <input
                    type="checkbox"
                    checked={purgeConfirmed}
                    onChange={(e) => setPurgeConfirmed(e.target.checked)}
                  />
                  {tr(
                    "Confirmo o expurgo definitivo desta decisão neste escopo F1",
                  )}
                </label>
                <div className="cockpit-actions">
                  <button
                    type="submit"
                    className="button primary"
                    disabled={!purgeConfirmed || busyAction !== null}
                  >
                    {tr("Confirmar exclusão")}
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => setPurgeTarget(null)}
                  >
                    {tr("Cancelar")}
                  </button>
                </div>
              </form>
            )}

            {formOpen && (
              <form className="cockpit-form" onSubmit={submitDecision}>
                <strong>
                  {editingDecision
                    ? tr("Registrar revisão #{0}", editingDecision.revision + 1)
                    : tr("Registrar decisão humana")}
                </strong>
                <label className="cockpit-field">
                  {tr("Decisão")}
                  <textarea
                    rows={3}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    required
                  />
                </label>
                <label className="cockpit-field">
                  {tr("Autor")}
                  <input
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    required
                  />
                </label>
                <label className="cockpit-field">
                  {tr("Motivo")}
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                  />
                </label>
                <label className="cockpit-field">
                  {tr("Fonte preservada (C01)")}
                  <select
                    value={selectedSourceKey}
                    disabled={sourcesLoading}
                    onChange={(e) => {
                      setSelectedSourceKey(e.target.value);
                      if (!e.target.value) setPromoteCanonical(false);
                    }}
                  >
                    <option value="">
                      {sourcesLoading
                        ? tr("Carregando capturas C01…")
                        : tr("Sem fonte (provisória)")}
                    </option>
                    {editingDecision?.evidence.ref &&
                      !sourceOptions.some(
                        (o) =>
                          o.value ===
                          `${editingDecision.evidence.ref!.contextId}:${editingDecision.evidence.ref!.path}:${editingDecision.evidence.ref!.sha256}:${editingDecision.evidence.ref!.chunk}`,
                      ) && (
                        <option
                          value={`${editingDecision.evidence.ref.contextId}:${editingDecision.evidence.ref.path}:${editingDecision.evidence.ref.sha256}:${editingDecision.evidence.ref.chunk}`}
                        >
                          {editingDecision.evidence.ref.path} (atual)
                        </option>
                      )}
                    {sourceOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {!sourcesLoading && sourceOptions.length === 0 && (
                    <small className="observed">
                      {tr(
                        "Nenhuma captura C01 disponível ainda. Para vincular uma prova verificada, capture arquivos na aba Contexto.",
                      )}
                    </small>
                  )}
                </label>
                <label className="cockpit-check">
                  <input
                    type="checkbox"
                    checked={humanConfirmed}
                    onChange={(e) => setHumanConfirmed(e.target.checked)}
                  />
                  {tr("Confirmo autoria e aprovação humana desta revisão")}
                </label>
                <label className="cockpit-check">
                  <input
                    type="checkbox"
                    checked={promoteCanonical}
                    disabled={!selectedSourceKey}
                    onChange={(e) => setPromoteCanonical(e.target.checked)}
                  />
                  {tr(
                    "Promover para decisão canônica verificada (requer fonte preservada)",
                  )}
                </label>
                <div className="cockpit-actions">
                  <button
                    type="submit"
                    className="button primary"
                    disabled={!humanConfirmed || busyAction !== null}
                  >
                    {tr("Salvar decisão")}
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => setFormOpen(false)}
                  >
                    {tr("Cancelar")}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
        <section
          className="ledger-region git-register"
          aria-labelledby="repo-heading"
        >
          <div className="work-panel-heading">
            <h2 id="repo-heading">{tr("Repositório Git")}</h2>
            {currentObs?.state === "fresh" && (
              <span className="badge fresh">{tr("Leitura atual do Git")}</span>
            )}
            {currentObs?.state === "cached" && (
              <span className="badge cached">{tr("Cache datado")}</span>
            )}
            {currentObs?.state === "unavailable" && (
              <span className="badge unavailable">
                {tr("Git indisponível")}
              </span>
            )}
          </div>
          {displayGit && (
            <>
              <dl className="repo-info checkout-details">
                <div>
                  <dt>Branch</dt>
                  <dd>
                    <code>{displayGit.branch ?? tr("HEAD destacado")}</code>
                  </dd>
                </div>
                <div>
                  <dt>HEAD</dt>
                  <dd>
                    {displayGit.head ? (
                      <code>{displayGit.head}</code>
                    ) : (
                      tr("Sem commits")
                    )}
                  </dd>
                </div>
              </dl>
              <dl className="change-counts checkout-counts">
                <div>
                  <dt>{tr("Preparadas")}</dt>
                  <dd>{displayGit.changes.staged}</dd>
                </div>
                <div>
                  <dt>{tr("Não preparadas")}</dt>
                  <dd>{displayGit.changes.unstaged}</dd>
                </div>
                <div>
                  <dt>{tr("Não rastreadas")}</dt>
                  <dd>{displayGit.changes.untracked}</dd>
                </div>
                {displayGit.changes.conflicted > 0 && (
                  <div>
                    <dt>{tr("Em conflito")}</dt>
                    <dd>{displayGit.changes.conflicted}</dd>
                  </div>
                )}
              </dl>
            </>
          )}
          <div className="checkout-footer">
            {displayGit ? (
              <p className="observed" role="status">
                {currentObs?.state === "fresh" ? (
                  <>
                    {tr("Observado em") + " "}
                    {formatTimestamp(displayGit.observedAt)}
                  </>
                ) : currentObs?.state === "cached" ? (
                  <>
                    {tr("Última leitura do Git em cache (")}
                    {formatTimestamp(displayGit.observedAt)}
                    {tr(") · Tentativa atual em") + " "}
                    {formatTimestamp(currentObs.attemptedAt)} (
                    {gapLabels[currentObs.gap] ?? currentObs.gap})
                  </>
                ) : (
                  <>
                    {tr("Cache preliminar ·") + " "}
                    {formatTimestamp(displayGit.observedAt)}
                  </>
                )}
              </p>
            ) : currentObs?.state === "unavailable" ? (
              <p className="observed" role="status">
                {tr("Sem leitura Git anterior. Tentativa em")}{" "}
                {formatTimestamp(currentObs.attemptedAt)}:{" "}
                {gapLabels[currentObs.gap] ?? currentObs.gap}.
              </p>
            ) : (
              <p className="work-message" role="status">
                {loading
                  ? tr("Consultando retomada e Git…")
                  : tr("Nenhuma leitura Git disponível.")}
              </p>
            )}
            <button
              type="button"
              className="text-button view-changes"
              onClick={onViewChanges}
            >
              {tr("Ver alterações Git") + " "}
              <VisualIcon name="forward" />
            </button>
          </div>
        </section>

        {resume && (
          <section
            className="ledger-region activity-rail"
            aria-labelledby="activity-heading"
          >
            <h2 id="activity-heading">{tr("Atividade registrada")}</h2>
            {!resume.activity.lastCapture && !resume.activity.lastExecution ? (
              <p className="observed empty-activity">
                {tr("Nenhuma captura C01 ou execução anterior registrada.")}
              </p>
            ) : (
              <ul className="activity-list">
                {resume.activity.lastCapture && (
                  <li>
                    <div className="activity-header">
                      <h3>{tr("Última captura C01")}</h3>
                      <time dateTime={resume.activity.lastCapture.completedAt}>
                        {formatTimestamp(
                          resume.activity.lastCapture.completedAt,
                        )}
                      </time>
                    </div>
                    <p>
                      <code>
                        {resume.activity.lastCapture.contextId.slice(0, 12)}
                      </code>
                      {" · "}
                      {tr("Estado")}{" "}
                      <code>{resume.activity.lastCapture.status}</code>
                      {" · "}
                      {resume.activity.lastCapture.included}
                      {" " + tr("incluído(s),")}{" "}
                      {resume.activity.lastCapture.omitted} omitido(s)
                    </p>
                  </li>
                )}
                {resume.activity.lastExecution && (
                  <li>
                    <div className="activity-header">
                      <h3>{tr("Última tentativa simulada (Mock)")}</h3>
                      <time dateTime={resume.activity.lastExecution.recordedAt}>
                        {formatTimestamp(
                          resume.activity.lastExecution.recordedAt,
                        )}
                      </time>
                    </div>
                    <p>
                      {tr("Tarefa") + " "}
                      <code>{resume.activity.lastExecution.taskId}</code>{" "}
                      {tr("· estado")}{" "}
                      <code>{resume.activity.lastExecution.state}</code>
                      {resume.activity.lastExecution.reviewChoice && (
                        <>
                          {" · "}
                          {tr("revisão da tentativa:")}{" "}
                          <code>
                            {resume.activity.lastExecution.reviewChoice}
                          </code>
                        </>
                      )}
                    </p>
                    <p>{tr("Registro legado de execução simulada.")}</p>
                  </li>
                )}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
