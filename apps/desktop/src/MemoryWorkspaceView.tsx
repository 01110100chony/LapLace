import { t as tr } from "./locale/index.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CasPinRecord,
  ClaimDetailResult,
  DirtyOverlaySummary,
  ExportAuditRecord,
  ExportExceptionRecord,
  ExportPreviewResult,
  GcReport,
  IdentityScope,
  InboxProposalRecord,
  MemoryVisibility,
  OverlayReconstructResult,
  OverlayVerifyResult,
  PinVerifyResult,
  PurgeJobRecord,
  RelationKind,
  TimelineResult,
  TimelineSignalKind,
} from "@laplace/contracts";
import { CopyableHash } from "./CopyableHash";
import {
  ConflictComparison,
  RevisionStrata,
} from "./instruments/LivingInstruments";
import { errorMessage, type createDesktopClient } from "./ipc";
import { EmptyState, WorkDisclosure, WorkHeading } from "./WorkView";

type MemoryClient = ReturnType<typeof createDesktopClient>["memory"];

const signalLabels: Record<TimelineSignalKind, string> = {
  confirmed_link: tr("Ligação confirmada"),
  objective_drift: tr("Deriva objetiva / lacuna"),
  inference: tr("Inferência (derivada)"),
  verifier_signal: tr("Sinal do verificador"),
};

const signalBadgeClass: Record<TimelineSignalKind, string> = {
  confirmed_link: "verified",
  objective_drift: "warning",
  inference: "",
  verifier_signal: "error",
};

export function MemoryWorkspaceView({
  projectId,
  projectName,
  scope,
  client,
  onOpenGraph,
}: {
  projectId: string;
  projectName: string;
  scope: IdentityScope | null;
  client: MemoryClient;
  onOpenGraph?: (focusNodeId?: string) => void;
}) {
  const scopeKey = scope
    ? `${projectId}:${scope.projectId}:${scope.bindingId}:${scope.worktreeId}`
    : null;
  const scopeKeyRef = useRef<string | null>(scopeKey);
  const generationRef = useRef(0);

  const [knownAt, setKnownAt] = useState(() => new Date().toISOString());
  const [validAt, setValidAt] = useState("");
  const [activeSignals, setActiveSignals] = useState<TimelineSignalKind[]>([
    "confirmed_link",
    "objective_drift",
    "inference",
    "verifier_signal",
  ]);
  const [timeline, setTimeline] = useState<TimelineResult | null>(null);

  const [claimTitle, setClaimTitle] = useState("");
  const [claimContent, setClaimContent] = useState("");
  const [claimReason, setClaimReason] = useState("");
  const [claimConflictKey, setClaimConflictKey] = useState("");
  const [claimPinId, setClaimPinId] = useState("");
  const [claimValidFrom, setClaimValidFrom] = useState(
    "2026-01-01T00:00:00.000Z",
  );
  const [claimValidTo, setClaimValidTo] = useState("");
  const [lastClaim, setLastClaim] = useState<ClaimDetailResult | null>(null);

  const [correctClaimId, setCorrectClaimId] = useState("");
  const [correctContent, setCorrectContent] = useState("");
  const [correctFrom, setCorrectFrom] = useState("2026-01-10T00:00:00.000Z");
  const [correctTo, setCorrectTo] = useState("2026-01-20T00:00:00.000Z");
  const [correctReason] = useState(tr("Correção parcial retroativa"));

  const [relFromId, setRelFromId] = useState("");
  const [relToId, setRelToId] = useState("");
  const [relKind, setRelKind] = useState<RelationKind>("supports");
  const [relSignalKind, setRelSignalKind] =
    useState<TimelineSignalKind>("confirmed_link");
  const [relRationale, setRelRationale] = useState("");

  const [pinLabel, setPinLabel] = useState("");
  const [pinInlineContent, setPinInlineContent] = useState("");
  const [pinsData, setPinsData] = useState<{
    quotaBytes: number;
    usedBytes: number;
    items: CasPinRecord[];
  } | null>(null);
  const [pinVerifyResult, setPinVerifyResult] =
    useState<PinVerifyResult | null>(null);
  const [selectedRevisionId, setSelectedRevisionId] = useState<string>("");
  const [claimPromoteCanonical, setClaimPromoteCanonical] = useState(false);
  const [inboxConfirmed, setInboxConfirmed] = useState(false);
  const [exportExceptionConfirmed, setExportExceptionConfirmed] =
    useState(false);
  const [pinDestructiveConfirmed, setPinDestructiveConfirmed] = useState(false);
  const [gcReport, setGcReport] = useState<GcReport | null>(null);
  const [purgeJob, setPurgeJob] = useState<PurgeJobRecord | null>(null);
  const [purgeReason, setPurgeReason] = useState(
    tr("Expurgo explícito solicitado pelo autor"),
  );

  const [inboxTitle, setInboxTitle] = useState("");
  const [inboxContent, setInboxContent] = useState("");
  const [inboxOrigin, setInboxOrigin] = useState("sessao-local");
  const [inboxItems, setInboxItems] = useState<InboxProposalRecord[]>([]);

  const [exportDest, setExportDest] = useState("codex_mock");
  const [exportVisibility, setExportVisibility] =
    useState<MemoryVisibility>("local_only");
  const [exportContent, setExportContent] = useState("");
  const [exportPreview, setExportPreview] =
    useState<ExportPreviewResult | null>(null);
  const [exportException, setExportException] =
    useState<ExportExceptionRecord | null>(null);
  const [exportAudit, setExportAudit] = useState<ExportAuditRecord | null>(
    null,
  );

  const [overlayLabel, setOverlayLabel] = useState(tr("Checkpoint local"));
  const [overlays, setOverlays] = useState<DirtyOverlaySummary[]>([]);
  const [overlayVerify, setOverlayVerify] =
    useState<OverlayVerifyResult | null>(null);
  const [targetDir, setTargetDir] = useState("");
  const [disposableConfirmed, setDisposableConfirmed] = useState(false);
  const [reconstructResult, setReconstructResult] =
    useState<OverlayReconstructResult | null>(null);

  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    scopeKeyRef.current = scopeKey;
    generationRef.current += 1;
    setTimeline(null);
    setPinsData(null);
    setInboxItems([]);
    setOverlays([]);
    setLastClaim(null);
    setSelectedRevisionId("");
    setPinVerifyResult(null);
    setClaimPromoteCanonical(false);
    setInboxConfirmed(false);
    setExportExceptionConfirmed(false);
    setPinDestructiveConfirmed(false);
    setGcReport(null);
    setPurgeJob(null);
    setExportPreview(null);
    setExportException(null);
    setExportAudit(null);
    setOverlayVerify(null);
    setReconstructResult(null);
    setProblem("");
  }, [scopeKey]);

  const isCurrentRequest = useCallback(
    (capturedScope: string | null, capturedGen: number) =>
      scopeKeyRef.current === capturedScope &&
      generationRef.current === capturedGen,
    [],
  );

  const refreshAll = useCallback(
    async (
      targetScope: IdentityScope,
      capturedScope: string | null,
      capturedGen: number,
      queryKnownAt?: string,
    ) => {
      const k = queryKnownAt ?? new Date().toISOString();
      const [tl, pins, inbox, ovs] = await Promise.all([
        client.timeline({
          ...targetScope,
          knownAt: k,
          validAt: validAt.trim() || null,
          signalKinds: activeSignals,
        }),
        client.pinList(targetScope),
        client.inboxList(targetScope),
        client.overlayList(targetScope),
      ]);
      if (!isCurrentRequest(capturedScope, capturedGen)) return;
      setTimeline(tl);
      setPinsData({
        quotaBytes: pins.quotaBytes,
        usedBytes: pins.usedBytes,
        items: pins.items,
      });
      setInboxItems(inbox.items);
      setOverlays(ovs.items);
    },
    [activeSignals, client, isCurrentRequest, validAt],
  );

  useEffect(() => {
    if (!scope || !scopeKey) return;
    const capturedScope = scopeKey;
    const capturedGen = generationRef.current;
    void refreshAll(scope, capturedScope, capturedGen).catch((error) => {
      if (isCurrentRequest(capturedScope, capturedGen)) {
        setProblem(errorMessage(error));
      }
    });
  }, [isCurrentRequest, refreshAll, scope, scopeKey]);

  async function runScoped(action: (s: IdentityScope) => Promise<void>) {
    if (!scope || !scopeKey || busy) return;
    const capturedScope = scopeKey;
    const capturedGen = generationRef.current;
    setBusy(true);
    setProblem("");
    try {
      await action(scope);
    } catch (error) {
      if (isCurrentRequest(capturedScope, capturedGen)) {
        setProblem(errorMessage(error));
      }
    } finally {
      if (isCurrentRequest(capturedScope, capturedGen)) setBusy(false);
    }
  }

  if (!scope) {
    return (
      <section className="investigation-surface" aria-label={tr("Memória F3")}>
        <WorkHeading
          id="f3-memory-heading"
          icon="archive"
          title={tr("Memória durável, CAS & Overlays · {0}", projectName)}
        />
        <EmptyState
          icon="archive"
          title={tr("Identidade de checkout pendente")}
        >
          {tr(
            "Confirme o vínculo do checkout na aba Retomada antes de registrar revisões bitemporais, pins CAS ou Dirty Overlays.",
          )}
        </EmptyState>
      </section>
    );
  }

  return (
    <section
      className="investigation-surface"
      aria-labelledby="f3-memory-heading"
    >
      <WorkHeading
        id="f3-memory-heading"
        icon="archive"
        title={tr("Memória durável, CAS & Dirty Overlays (F3)")}
        actions={
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() =>
              void runScoped(async (s) => {
                const nowIso = new Date().toISOString();
                setKnownAt(nowIso);
                await refreshAll(
                  s,
                  scopeKeyRef.current,
                  generationRef.current,
                  nowIso,
                );
              })
            }
          >
            {tr("Atualizar projeção (Agora)")}
          </button>
        }
      />

      {problem && (
        <p className="error-banner" role="alert">
          {problem}
        </p>
      )}

      <div className="work-grid investigation-grid">
        <div className="investigation-main">
          <section className="panel cockpit-stack">
            <header className="section-heading">
              <h3>{tr("Linha do tempo bitemporal (V/K) & Sinais KGRAPH")}</h3>
              <span className="badge">
                {timeline
                  ? tr("{0} visíveis", timeline.claims.length)
                  : tr("Carregando")}
              </span>
            </header>

            <div className="cockpit-header-meta">
              <div className="cockpit-field">
                <label htmlFor="f3-known-at">{tr("Conhecido em (K)")}</label>
                <input
                  id="f3-known-at"
                  value={knownAt}
                  onChange={(e) => setKnownAt(e.target.value)}
                />
              </div>
              <div className="cockpit-field">
                <label htmlFor="f3-valid-at">
                  {tr("Válido em (V, opcional)")}
                </label>
                <input
                  id="f3-valid-at"
                  placeholder={tr("Vazio = todos os intervalos")}
                  value={validAt}
                  onChange={(e) => setValidAt(e.target.value)}
                />
              </div>
            </div>

            <div className="cockpit-actions">
              {(Object.keys(signalLabels) as TimelineSignalKind[]).map(
                (kind) => (
                  <label key={kind} className="cockpit-check">
                    <input
                      type="checkbox"
                      checked={activeSignals.includes(kind)}
                      onChange={(e) =>
                        setActiveSignals((prev) =>
                          e.target.checked
                            ? [...prev, kind]
                            : prev.filter((item) => item !== kind),
                        )
                      }
                    />
                    {signalLabels[kind]}
                  </label>
                ),
              )}
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={() =>
                  void runScoped((s) =>
                    refreshAll(
                      s,
                      scopeKeyRef.current,
                      generationRef.current,
                      knownAt,
                    ),
                  )
                }
              >
                {tr("Consultar timeline (K/V)")}
              </button>
            </div>

            {timeline && timeline.conflicts.length > 0 && (
              <div className="cockpit-stack">
                {timeline.conflicts.map((conflict, idx) => {
                  const leftEntry = timeline.claims.find(
                    (c) => c.revision.revisionId === conflict.revisionIds[0],
                  );
                  const rightEntry = timeline.claims.find(
                    (c) => c.revision.revisionId === conflict.revisionIds[1],
                  );
                  return (
                    <ConflictComparison
                      key={`${conflict.conflictKey}-${idx}`}
                      title={`Conflito · ${conflict.conflictKey}`}
                      detail={conflict.summary}
                      leftTitle={
                        leftEntry
                          ? `${leftEntry.title} (tx#${leftEntry.revision.txSeq})`
                          : (conflict.revisionIds[0] ?? tr("Revisão A"))
                      }
                      leftBody={
                        leftEntry
                          ? leftEntry.revision.content
                          : tr("Revisão fora do recorte atual V/K.")
                      }
                      leftFooter={
                        leftEntry && (
                          <small>
                            {leftEntry.revision.authority} ·{" "}
                            {leftEntry.revision.visibility}
                          </small>
                        )
                      }
                      rightTitle={
                        rightEntry
                          ? `${rightEntry.title} (tx#${rightEntry.revision.txSeq})`
                          : (conflict.revisionIds[1] ?? tr("Revisão B"))
                      }
                      rightBody={
                        rightEntry
                          ? rightEntry.revision.content
                          : tr("Revisão fora do recorte atual V/K.")
                      }
                      rightFooter={
                        rightEntry && (
                          <small>
                            {rightEntry.revision.authority} ·{" "}
                            {rightEntry.revision.visibility}
                          </small>
                        )
                      }
                    />
                  );
                })}
              </div>
            )}

            {timeline && timeline.claims.length > 0 ? (
              <ul className="work-list">
                {timeline.claims.map((entry) => (
                  <li className="work-list-row" key={entry.revision.revisionId}>
                    <div>
                      <strong>{entry.title}</strong>{" "}
                      <CopyableHash
                        value={entry.claimId}
                        length={8}
                        label={tr("Copiar claimId")}
                      />
                      <p>{entry.revision.content}</p>
                      <small>
                        V:[{entry.revision.validFrom},{" "}
                        {entry.revision.validTo ?? "∞"}) · K:[
                        {entry.revision.knownFrom},{" "}
                        {entry.revision.knownTo ?? "∞"}
                        {tr(") · autor:")} {entry.revision.author}
                      </small>
                      {onOpenGraph && (
                        <div>
                          <button
                            type="button"
                            className="text-button"
                            onClick={() =>
                              onOpenGraph(`claim:${entry.claimId}`)
                            }
                          >
                            {tr("Localizar no KGraph")}
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="cockpit-badges">
                      <span
                        className={`badge ${
                          entry.resolvedEvidence.state === "verified"
                            ? "verified"
                            : entry.resolvedEvidence.state === "gap"
                              ? "warning"
                              : ""
                        }`}
                      >
                        {entry.resolvedEvidence.state === "verified"
                          ? tr("Prova CAS/contexto verificada")
                          : entry.resolvedEvidence.state === "gap"
                            ? `Lacuna: ${entry.resolvedEvidence.gapReason ?? "gap"}`
                            : tr("Sem prova anexada")}
                      </span>
                      <span className="badge">{entry.revision.visibility}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty">
                {tr("Nenhuma afirmação visível neste instante bitemporal.")}
              </p>
            )}

            {timeline && timeline.edges.length > 0 && (
              <div className="cockpit-evidence-box">
                <h4>
                  {tr("Relações KGRAPH visíveis (")}
                  {timeline.edges.length})
                </h4>
                <ul className="work-list">
                  {timeline.edges.map((edge) => (
                    <li className="work-list-row" key={edge.relationId}>
                      <div>
                        <span
                          className={`badge ${signalBadgeClass[edge.signalKind]}`}
                        >
                          {signalLabels[edge.signalKind]}
                        </span>{" "}
                        <code>{edge.kind}</code> ·{" "}
                        <code>{edge.fromId.slice(0, 8)}</code> →{" "}
                        <code>{edge.toId.slice(0, 8)}</code>
                        <p>{edge.rationale}</p>
                      </div>
                      <small>{edge.knownAt}</small>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {timeline && timeline.signals.length > 0 && (
              <div className="cockpit-evidence-box">
                <h4>
                  {tr("Sinais KGRAPH (")}
                  {timeline.signals.length})
                </h4>
                <ul className="work-list">
                  {timeline.signals.map((sig) => (
                    <li className="work-list-row" key={sig.signalId}>
                      <div>
                        <span
                          className={`badge ${signalBadgeClass[sig.signalKind]}`}
                        >
                          {signalLabels[sig.signalKind]}
                        </span>{" "}
                        {sig.summary}
                      </div>
                      <small>{sig.recordedAt}</small>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="panel cockpit-stack">
            <header className="section-heading">
              <h3>{tr("Caixa de Entrada & Exportação Governada (F3-M03)")}</h3>
              <span className="badge">
                {inboxItems.length}
                {" " + tr("propostas")}
              </span>
            </header>

            <form
              className="cockpit-form"
              onSubmit={(e) => {
                e.preventDefault();
                void runScoped(async (s) => {
                  await client.inboxSubmit({
                    ...s,
                    title: inboxTitle,
                    content: inboxContent,
                    targetKind: "claim",
                    originLabel: inboxOrigin,
                  });
                  setInboxTitle("");
                  setInboxContent("");
                  await refreshAll(
                    s,
                    scopeKeyRef.current,
                    generationRef.current,
                    knownAt,
                  );
                });
              }}
            >
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f3-inbox-title">
                    {tr("Título da proposta")}
                  </label>
                  <input
                    id="f3-inbox-title"
                    value={inboxTitle}
                    onChange={(e) => setInboxTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f3-inbox-origin">{tr("Origem")}</label>
                  <input
                    id="f3-inbox-origin"
                    value={inboxOrigin}
                    onChange={(e) => setInboxOrigin(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="cockpit-field">
                <label htmlFor="f3-inbox-content">
                  {tr("Conteúdo candidato")}
                </label>
                <textarea
                  id="f3-inbox-content"
                  rows={2}
                  value={inboxContent}
                  onChange={(e) => setInboxContent(e.target.value)}
                  required
                />
              </div>
              <div className="cockpit-actions">
                <button type="submit" className="button" disabled={busy}>
                  {tr("Enviar para Inbox")}
                </button>
              </div>
            </form>

            {inboxItems.length > 0 && (
              <>
                <label className="cockpit-check">
                  <input
                    type="checkbox"
                    checked={inboxConfirmed}
                    onChange={(e) => setInboxConfirmed(e.target.checked)}
                  />
                  {tr(
                    "Confirmo decisão humana explícita (promover/rejeitar) na Caixa de Entrada",
                  )}
                </label>
                <ul className="work-list">
                  {inboxItems.map((item) => (
                    <li className="work-list-row" key={item.proposalId}>
                      <div>
                        <strong>{item.title}</strong>{" "}
                        <span className="badge">{item.status}</span>{" "}
                        <span className="badge">
                          dup ×{item.duplicateCount}
                        </span>
                        <p>{item.content}</p>
                        <small>
                          {tr("Origens:") + " "}
                          {item.origins.join(", ")}
                        </small>
                      </div>
                      {item.status === "pending" && (
                        <div className="cockpit-actions">
                          <button
                            type="button"
                            className="button primary"
                            disabled={busy || !inboxConfirmed}
                            onClick={() =>
                              void runScoped(async (s) => {
                                await client.inboxReview({
                                  ...s,
                                  proposalId: item.proposalId,
                                  decision: "approve",
                                  reviewer: tr("Autor Local"),
                                  note: tr("Aprovado pelo cockpit F3."),
                                  promoteCanonical: true,
                                  humanConfirmed: inboxConfirmed,
                                });
                                setInboxConfirmed(false);
                                await refreshAll(
                                  s,
                                  scopeKeyRef.current,
                                  generationRef.current,
                                  knownAt,
                                );
                              })
                            }
                          >
                            {tr("Promover (humano)")}
                          </button>
                          <button
                            type="button"
                            className="button"
                            disabled={busy || !inboxConfirmed}
                            onClick={() =>
                              void runScoped(async (s) => {
                                await client.inboxReview({
                                  ...s,
                                  proposalId: item.proposalId,
                                  decision: "reject",
                                  reviewer: tr("Autor Local"),
                                  note: tr("Rejeitado pelo cockpit F3."),
                                  humanConfirmed: inboxConfirmed,
                                });
                                setInboxConfirmed(false);
                                await refreshAll(
                                  s,
                                  scopeKeyRef.current,
                                  generationRef.current,
                                  knownAt,
                                );
                              })
                            }
                          >
                            {tr("Rejeitar")}
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}

            <div className="cockpit-form">
              {timeline && timeline.claims.length > 0 && (
                <div className="cockpit-field">
                  <label htmlFor="f3-exp-claim">
                    {tr("Carregar afirmação existente (opcional)")}
                  </label>
                  <select
                    id="f3-exp-claim"
                    defaultValue=""
                    onChange={(e) => {
                      const chosen = timeline.claims.find(
                        (c) => c.claimId === e.target.value,
                      );
                      if (chosen) {
                        setExportContent(chosen.revision.content);
                        setExportVisibility(chosen.revision.visibility);
                        setExportPreview(null);
                      }
                    }}
                  >
                    <option value="">
                      {tr("Selecionar afirmação da timeline…")}
                    </option>
                    {timeline.claims.map((c) => (
                      <option key={c.claimId} value={c.claimId}>
                        {c.title} ({c.revision.visibility})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f3-exp-dest">{tr("Destino")}</label>
                  <select
                    id="f3-exp-dest"
                    value={exportDest}
                    onChange={(e) => setExportDest(e.target.value)}
                  >
                    <option value="local_preview">local_preview</option>
                    <option value="codex_mock">codex_mock</option>
                  </select>
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f3-exp-vis">{tr("Visibilidade")}</label>
                  <select
                    id="f3-exp-vis"
                    value={exportVisibility}
                    onChange={(e) =>
                      setExportVisibility(e.target.value as MemoryVisibility)
                    }
                  >
                    <option value="canonical_verified">
                      canonical_verified
                    </option>
                    <option value="local_only">local_only</option>
                    <option value="db_only">
                      {tr("db_only (sempre bloqueado)")}
                    </option>
                  </select>
                </div>
              </div>
              <div className="cockpit-field">
                <label htmlFor="f3-exp-content">{tr("Item candidato")}</label>
                <textarea
                  id="f3-exp-content"
                  rows={2}
                  value={exportContent}
                  onChange={(e) => setExportContent(e.target.value)}
                />
              </div>
              <div className="cockpit-actions">
                <button
                  type="button"
                  className="button"
                  disabled={busy || !exportContent.trim()}
                  onClick={() =>
                    void runScoped(async (s) => {
                      const prev = await client.exportPreview({
                        ...s,
                        destinationId: exportDest,
                        items: [
                          {
                            itemId: "item-ui-1",
                            title: tr("Item de exportação F3"),
                            visibility: exportVisibility,
                            content: exportContent,
                          },
                        ],
                      });
                      setExportPreview(prev);
                      setExportException(null);
                      setExportAudit(null);
                    })
                  }
                >
                  {tr("Pré-visualizar & escanear segredos")}
                </button>
                {exportPreview &&
                  !exportPreview.hardDenied &&
                  exportPreview.requiresException && (
                    <>
                      <label className="cockpit-checkbox">
                        <input
                          type="checkbox"
                          checked={exportExceptionConfirmed}
                          onChange={(e) =>
                            setExportExceptionConfirmed(e.target.checked)
                          }
                        />
                        {tr("Confirmo exceção explícita de exportação para")}{" "}
                        <code>{exportPreview.destinationId}</code>
                      </label>
                      <button
                        type="button"
                        className="button"
                        disabled={busy || !exportExceptionConfirmed}
                        onClick={() =>
                          void runScoped(async (s) => {
                            const exc = await client.exportExceptionGrant({
                              ...s,
                              bundleDigest: exportPreview.bundleDigest,
                              destinationId: exportPreview.destinationId,
                              policyVersion: exportPreview.policyVersion,
                              reviewer: tr("Autor Local"),
                              reason: tr("Exceção escopada via cockpit"),
                              humanConfirmed: exportExceptionConfirmed,
                            });
                            setExportException(exc);
                            setExportExceptionConfirmed(false);
                          })
                        }
                      >
                        {tr("Conceder exceção escopada")}
                      </button>
                    </>
                  )}
                <button
                  type="button"
                  className="button primary"
                  disabled={busy || !exportPreview}
                  onClick={() =>
                    void runScoped(async (s) => {
                      if (!exportPreview) return;
                      const res = await client.exportExecute({
                        ...s,
                        destinationId: exportPreview.destinationId,
                        policyVersion: exportPreview.policyVersion,
                        items: [
                          {
                            itemId: "item-ui-1",
                            title: tr("Item de exportação F3"),
                            visibility: exportVisibility,
                            content: exportContent,
                          },
                        ],
                        ...(exportException
                          ? { exceptionId: exportException.exceptionId }
                          : {}),
                      });
                      setExportAudit(res);
                    })
                  }
                >
                  {tr("Executar exportação auditada")}
                </button>
              </div>
              {exportPreview && (
                <div className="cockpit-evidence-box">
                  <span
                    className={`badge ${
                      exportPreview.hardDenied
                        ? "error"
                        : exportPreview.eligible || exportException
                          ? "verified"
                          : "warning"
                    }`}
                  >
                    {exportPreview.reason}
                  </span>{" "}
                  <CopyableHash
                    value={exportPreview.bundleDigest}
                    label={tr("Copiar bundleDigest")}
                  />
                  {exportPreview.findings.length > 0 && (
                    <ul className="work-list">
                      {exportPreview.findings.map((finding, idx) => (
                        <li key={`${finding.itemId}-${finding.pattern}-${idx}`}>
                          <span className="badge error">
                            {finding.severity}
                          </span>{" "}
                          <code>{finding.pattern}</code>
                          {" " + tr("em")} <code>{finding.itemId}</code>
                        </li>
                      ))}
                    </ul>
                  )}
                  {exportAudit && (
                    <p>
                      {tr("Auditado em") + " "}
                      {exportAudit.executedAt} ·{" "}
                      <CopyableHash
                        value={exportAudit.exportId}
                        length={8}
                        label={tr("Copiar exportId")}
                      />
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="investigation-inspector">
          <WorkDisclosure
            icon="overview"
            title={tr("Registrar / Corrigir Afirmação & KGRAPH")}
            detail={tr("Histórico V/K imutável e ligações tipadas")}
          >
            <form
              className="cockpit-form"
              onSubmit={(e) => {
                e.preventDefault();
                void runScoped(async (s) => {
                  const rec = await client.claimRecord({
                    ...s,
                    requestId: crypto.randomUUID(),
                    title: claimTitle,
                    content: claimContent,
                    author: tr("Autor Local"),
                    reason: claimReason || "Registro no cockpit",
                    promoteCanonical: claimPromoteCanonical,
                    conflictKey: claimConflictKey.trim() || undefined,
                    conflictPolarity: claimConflictKey.trim()
                      ? "require"
                      : undefined,
                    validFrom: claimValidFrom,
                    validTo: claimValidTo.trim() || null,
                    knownAt,
                    evidenceRef: claimPinId.trim()
                      ? { kind: "pin", pinId: claimPinId.trim() }
                      : null,
                  });
                  setLastClaim(rec);
                  setCorrectClaimId(rec.claimId);
                  await refreshAll(
                    s,
                    scopeKeyRef.current,
                    generationRef.current,
                    knownAt,
                  );
                });
              }}
            >
              <div className="cockpit-field">
                <label htmlFor="f3-claim-title">{tr("Título")}</label>
                <input
                  id="f3-claim-title"
                  value={claimTitle}
                  onChange={(e) => setClaimTitle(e.target.value)}
                  required
                />
              </div>
              <div className="cockpit-field">
                <label htmlFor="f3-claim-content">{tr("Afirmação")}</label>
                <textarea
                  id="f3-claim-content"
                  rows={2}
                  value={claimContent}
                  onChange={(e) => setClaimContent(e.target.value)}
                  required
                />
              </div>
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f3-valid-from">{tr("Válido de (V)")}</label>
                  <input
                    id="f3-valid-from"
                    value={claimValidFrom}
                    onChange={(e) => setClaimValidFrom(e.target.value)}
                    required
                  />
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f3-valid-to">
                    {tr("Válido até (opcional)")}
                  </label>
                  <input
                    id="f3-valid-to"
                    value={claimValidTo}
                    onChange={(e) => setClaimValidTo(e.target.value)}
                  />
                </div>
              </div>
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f3-conflict-key">
                    {tr("Chave conflito")}
                  </label>
                  <input
                    id="f3-conflict-key"
                    value={claimConflictKey}
                    onChange={(e) => setClaimConflictKey(e.target.value)}
                  />
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f3-pin-id">{tr("ID Pin CAS")}</label>
                  <input
                    id="f3-pin-id"
                    value={claimPinId}
                    onChange={(e) => setClaimPinId(e.target.value)}
                  />
                </div>
              </div>
              <div className="cockpit-field">
                <label htmlFor="f3-claim-reason">{tr("Justificativa")}</label>
                <input
                  id="f3-claim-reason"
                  value={claimReason}
                  onChange={(e) => setClaimReason(e.target.value)}
                />
              </div>
              <label className="cockpit-checkbox">
                <input
                  type="checkbox"
                  checked={claimPromoteCanonical}
                  onChange={(e) => setClaimPromoteCanonical(e.target.checked)}
                />
                {tr(
                  "Promover como decisão canônica (requer intenção humana explícita)",
                )}
              </label>
              <button type="submit" className="button primary" disabled={busy}>
                {tr("Registrar afirmação bitemporal")}
              </button>
            </form>

            {lastClaim && (
              <div className="cockpit-stack">
                <p className="context-muted">
                  {tr("Última afirmação:")}{" "}
                  <CopyableHash
                    value={lastClaim.claimId}
                    length={8}
                    label={tr("Copiar claimId")}
                  />{" "}
                  ({lastClaim.activeCount}
                  {" " + tr("segmentos ativos)")}
                </p>
                {lastClaim.revisions.length > 0 && (
                  <RevisionStrata
                    title={`Estratigrafia · ${lastClaim.title}`}
                    revisions={lastClaim.revisions.map((rev) => ({
                      key: rev.revisionId,
                      indexLabel: `tx#${rev.txSeq}`,
                      description: `${rev.content.slice(0, 48)}${rev.content.length > 48 ? "…" : ""}`,
                    }))}
                    selectedKey={
                      selectedRevisionId || lastClaim.revisions[0]!.revisionId
                    }
                    onSelect={setSelectedRevisionId}
                  />
                )}
              </div>
            )}

            <form
              className="cockpit-form"
              onSubmit={(e) => {
                e.preventDefault();
                void runScoped(async (s) => {
                  const updated = await client.claimCorrect({
                    ...s,
                    requestId: crypto.randomUUID(),
                    claimId: correctClaimId,
                    content: correctContent,
                    author: tr("Revisor Local"),
                    reason: correctReason,
                    correctFrom,
                    correctTo: correctTo.trim() || null,
                    knownAt: new Date().toISOString(),
                  });
                  setLastClaim(updated);
                  await refreshAll(
                    s,
                    scopeKeyRef.current,
                    generationRef.current,
                    new Date().toISOString(),
                  );
                });
              }}
            >
              <div className="cockpit-field">
                <label htmlFor="f3-corr-id">
                  {tr("ID afirmação (correção)")}
                </label>
                <input
                  id="f3-corr-id"
                  value={correctClaimId}
                  onChange={(e) => setCorrectClaimId(e.target.value)}
                  required
                />
              </div>
              <div className="cockpit-field">
                <label htmlFor="f3-corr-content">
                  {tr("Conteúdo corrigido")}
                </label>
                <input
                  id="f3-corr-content"
                  value={correctContent}
                  onChange={(e) => setCorrectContent(e.target.value)}
                  required
                />
              </div>
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f3-corr-from">{tr("Início janela")}</label>
                  <input
                    id="f3-corr-from"
                    value={correctFrom}
                    onChange={(e) => setCorrectFrom(e.target.value)}
                    required
                  />
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f3-corr-to">{tr("Fim janela")}</label>
                  <input
                    id="f3-corr-to"
                    value={correctTo}
                    onChange={(e) => setCorrectTo(e.target.value)}
                  />
                </div>
              </div>
              <button type="submit" className="button" disabled={busy}>
                {tr("Aplicar correção parcial §7")}
              </button>
            </form>

            <form
              className="cockpit-form"
              onSubmit={(e) => {
                e.preventDefault();
                void runScoped(async (s) => {
                  await client.relationRecord({
                    ...s,
                    fromId: relFromId,
                    toId: relToId,
                    kind: relKind,
                    signalKind: relSignalKind,
                    rationale: relRationale,
                    author: tr("Autor Local"),
                  });
                  await refreshAll(
                    s,
                    scopeKeyRef.current,
                    generationRef.current,
                    new Date().toISOString(),
                  );
                });
              }}
            >
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f3-rel-from">{tr("Origem ID")}</label>
                  <input
                    id="f3-rel-from"
                    value={relFromId}
                    onChange={(e) => setRelFromId(e.target.value)}
                    required
                  />
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f3-rel-to">{tr("Alvo ID")}</label>
                  <input
                    id="f3-rel-to"
                    value={relToId}
                    onChange={(e) => setRelToId(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="cockpit-header-meta">
                <div className="cockpit-field">
                  <label htmlFor="f3-rel-kind">{tr("Relação")}</label>
                  <select
                    id="f3-rel-kind"
                    value={relKind}
                    onChange={(e) => setRelKind(e.target.value as RelationKind)}
                  >
                    <option value="supports">supports</option>
                    <option value="supersedes">supersedes</option>
                    <option value="contradicts">contradicts</option>
                    <option value="derived_from">derived_from</option>
                    <option value="references_evidence">
                      references_evidence
                    </option>
                  </select>
                </div>
                <div className="cockpit-field">
                  <label htmlFor="f3-rel-signal">{tr("Sinal KGRAPH")}</label>
                  <select
                    id="f3-rel-signal"
                    value={relSignalKind}
                    onChange={(e) =>
                      setRelSignalKind(e.target.value as TimelineSignalKind)
                    }
                  >
                    <option value="confirmed_link">confirmed_link</option>
                    <option value="objective_drift">objective_drift</option>
                    <option value="inference">inference</option>
                    <option value="verifier_signal">verifier_signal</option>
                  </select>
                </div>
              </div>
              <div className="cockpit-field">
                <label htmlFor="f3-rel-rationale">
                  {tr("Justificativa relação")}
                </label>
                <input
                  id="f3-rel-rationale"
                  value={relRationale}
                  onChange={(e) => setRelRationale(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="button" disabled={busy}>
                {tr("Gravar ligação KGRAPH")}
              </button>
            </form>
          </WorkDisclosure>

          <WorkDisclosure
            icon="archive"
            title={tr("CAS Administrado, Pins, GC & Expurgo")}
            detail={
              pinsData
                ? `${pinsData.usedBytes} / ${pinsData.quotaBytes} bytes`
                : tr("Proteção e coleta")
            }
          >
            <form
              className="cockpit-form"
              onSubmit={(e) => {
                e.preventDefault();
                void runScoped(async (s) => {
                  await client.pinCreate({
                    ...s,
                    label: pinLabel,
                    source: { kind: "inline", content: pinInlineContent },
                  });
                  setPinLabel("");
                  setPinInlineContent("");
                  await refreshAll(
                    s,
                    scopeKeyRef.current,
                    generationRef.current,
                    knownAt,
                  );
                });
              }}
            >
              <div className="cockpit-field">
                <label htmlFor="f3-pin-label">{tr("Rótulo do pin CAS")}</label>
                <input
                  id="f3-pin-label"
                  value={pinLabel}
                  onChange={(e) => setPinLabel(e.target.value)}
                  required
                />
              </div>
              <div className="cockpit-field">
                <label htmlFor="f3-pin-inline">
                  {tr("Prova inline para fixar")}
                </label>
                <textarea
                  id="f3-pin-inline"
                  rows={2}
                  value={pinInlineContent}
                  onChange={(e) => setPinInlineContent(e.target.value)}
                  required
                />
              </div>
              <div className="cockpit-actions">
                <button
                  type="submit"
                  className="button primary"
                  disabled={busy}
                >
                  {tr("Criar Pin CAS")}
                </button>
                <button
                  type="button"
                  className="button"
                  disabled={busy || !pinDestructiveConfirmed}
                  onClick={() =>
                    void runScoped(async (s) => {
                      const report = await client.gcRun({
                        ...s,
                        humanConfirmed: pinDestructiveConfirmed,
                      });
                      setPinDestructiveConfirmed(false);
                      setGcReport(report);
                      await refreshAll(
                        s,
                        scopeKeyRef.current,
                        generationRef.current,
                        knownAt,
                      );
                    })
                  }
                >
                  {tr("Executar GC protegido")}
                </button>
              </div>
              <label className="cockpit-check">
                <input
                  type="checkbox"
                  checked={pinDestructiveConfirmed}
                  onChange={(e) => setPinDestructiveConfirmed(e.target.checked)}
                />
                {tr(
                  "Confirmo operações destrutivas em CAS (GC / liberar pin / expurgar)",
                )}
              </label>
            </form>

            {gcReport && (
              <p className="context-muted">
                {tr("GC: removidos") + " "}
                {gcReport.deletedDigests.length}
                {" " + tr("órfãos · protegidos") + " "}
                {gcReport.protectedCount} digests.
              </p>
            )}

            {pinVerifyResult && (
              <div className="cockpit-evidence-box">
                <span
                  className={`badge ${
                    pinVerifyResult.state === "verified" ? "verified" : "error"
                  }`}
                >
                  {tr("Verificação CAS:") + " "}
                  {pinVerifyResult.state}
                </span>{" "}
                {pinVerifyResult.digest && (
                  <CopyableHash
                    value={pinVerifyResult.digest}
                    label={tr("Copiar digest CAS")}
                  />
                )}
                <small>
                  {" "}
                  · {pinVerifyResult.bytes ?? 0} B
                  {pinVerifyResult.gapReason
                    ? ` · lacuna: ${pinVerifyResult.gapReason}`
                    : ""}
                </small>
                {pinVerifyResult.textPreview && (
                  <pre className="cockpit-excerpt">
                    {pinVerifyResult.textPreview}
                  </pre>
                )}
              </div>
            )}

            {pinsData && pinsData.items.length > 0 && (
              <ul className="work-list">
                {pinsData.items.map((pin) => (
                  <li className="work-list-row" key={pin.pinId}>
                    <div>
                      <strong>{pin.label}</strong>{" "}
                      <CopyableHash
                        value={pin.pinId}
                        length={8}
                        label={tr("Copiar pinId")}
                      />
                      <small>
                        {" "}
                        · {pin.bytes} B · {pin.status}
                      </small>
                    </div>
                    <div className="cockpit-actions">
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() =>
                          void runScoped(async (s) => {
                            const verified = await client.pinVerify({
                              ...s,
                              pinId: pin.pinId,
                            });
                            setPinVerifyResult(verified);
                            await refreshAll(
                              s,
                              scopeKeyRef.current,
                              generationRef.current,
                              knownAt,
                            );
                          })
                        }
                      >
                        {tr("Verificar")}
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy || !pinDestructiveConfirmed}
                        onClick={() =>
                          void runScoped(async (s) => {
                            await client.pinRelease({
                              ...s,
                              pinId: pin.pinId,
                              humanConfirmed: pinDestructiveConfirmed,
                            });
                            setPinDestructiveConfirmed(false);
                            await refreshAll(
                              s,
                              scopeKeyRef.current,
                              generationRef.current,
                              knownAt,
                            );
                          })
                        }
                      >
                        {tr("Liberar")}
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy || !pinDestructiveConfirmed}
                        onClick={() =>
                          void runScoped(async (s) => {
                            const job = await client.purgeStart({
                              ...s,
                              targetKind: "pin",
                              targetId: pin.pinId,
                              reason: purgeReason,
                              humanConfirmed: pinDestructiveConfirmed,
                              maxSteps: 1,
                            });
                            setPinDestructiveConfirmed(false);
                            setPurgeJob(job);
                            await refreshAll(
                              s,
                              scopeKeyRef.current,
                              generationRef.current,
                              knownAt,
                            );
                          })
                        }
                      >
                        {tr("Expurgar (etapa 1)")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="cockpit-field">
              <label htmlFor="f3-purge-reason">{tr("Motivo expurgo")}</label>
              <input
                id="f3-purge-reason"
                value={purgeReason}
                onChange={(e) => setPurgeReason(e.target.value)}
              />
            </div>

            {purgeJob && (
              <div className="cockpit-evidence-box">
                <p>
                  {tr("Expurgo") + " "}
                  <code>{purgeJob.purgeId.slice(0, 8)}</code>
                  {" " + tr("· estágio")} <strong>{purgeJob.stage}</strong> (
                  {purgeJob.state})
                </p>
                {purgeJob.state === "in_progress" && (
                  <button
                    type="button"
                    className="button"
                    disabled={busy}
                    onClick={() =>
                      void runScoped(async (s) => {
                        const done = await client.purgeResume(
                          s,
                          purgeJob.purgeId,
                        );
                        setPurgeJob(done);
                        await refreshAll(
                          s,
                          scopeKeyRef.current,
                          generationRef.current,
                          knownAt,
                        );
                      })
                    }
                  >
                    {tr("Retomar expurgo até concluir")}
                  </button>
                )}
              </div>
            )}
          </WorkDisclosure>

          <WorkDisclosure
            icon="git"
            title={tr("Dirty Overlays Fiéis & Reconstrução OCC (F3-M04)")}
            detail={`${overlays.length} capturados`}
          >
            <div className="cockpit-form">
              <div className="cockpit-field">
                <label htmlFor="f3-overlay-label">
                  {tr("Rótulo do overlay")}
                </label>
                <input
                  id="f3-overlay-label"
                  value={overlayLabel}
                  onChange={(e) => setOverlayLabel(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="button primary"
                disabled={busy || !overlayLabel.trim()}
                onClick={() =>
                  void runScoped(async (s) => {
                    await client.overlayCapture({ ...s, label: overlayLabel });
                    await refreshAll(
                      s,
                      scopeKeyRef.current,
                      generationRef.current,
                      knownAt,
                    );
                  })
                }
              >
                {tr("Capturar Dirty Overlay (read-only + OCC)")}
              </button>
            </div>

            <div className="cockpit-form">
              <div className="cockpit-field">
                <label htmlFor="f3-target-dir">
                  {tr("Destino descartável absoluto (reconstrução)")}
                </label>
                <input
                  id="f3-target-dir"
                  placeholder="C:\Temp\laplace-overlay-restore"
                  value={targetDir}
                  onChange={(e) => setTargetDir(e.target.value)}
                />
              </div>
              <label className="cockpit-check">
                <input
                  type="checkbox"
                  checked={disposableConfirmed}
                  onChange={(e) => setDisposableConfirmed(e.target.checked)}
                />
                {tr(
                  "Confirmo que o destino é descartável e externo ao repositório e catálogo",
                )}
              </label>
            </div>

            {overlays.length > 0 && (
              <ul className="work-list">
                {overlays.map((ov) => (
                  <li className="work-list-row" key={ov.overlayId}>
                    <div>
                      <strong>{ov.label}</strong>{" "}
                      <code>{ov.overlayId.slice(0, 8)}</code>
                      <small>
                        {" "}
                        · {ov.fileCount}
                        {" " + tr("arquivos ·") + " "}
                        {ov.gapCount}
                        {" " + tr("lacunas")}
                      </small>
                    </div>
                    <div className="cockpit-actions">
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() =>
                          void runScoped(async (s) => {
                            const res = await client.overlayVerify({
                              ...s,
                              overlayId: ov.overlayId,
                            });
                            setOverlayVerify(res);
                          })
                        }
                      >
                        {tr("Verificar CAS")}
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() =>
                          void runScoped(async (s) => {
                            const rec = await client.overlayReconstruct({
                              ...s,
                              overlayId: ov.overlayId,
                              targetDir,
                              disposableTargetConfirmed: disposableConfirmed,
                            });
                            setReconstructResult(rec);
                          })
                        }
                      >
                        {tr("Reconstruir")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {overlayVerify && (
              <p className="context-muted">
                {tr("Verificação CAS:")}{" "}
                <strong>
                  {overlayVerify.intact ? tr("Íntegro") : "Falha/Ausente"}
                </strong>{" "}
                ({overlayVerify.checkedBlobs}
                {" " + tr("blobs checados)")}
              </p>
            )}
            {reconstructResult && (
              <p className="context-muted">
                {tr("Reconstrução:") + " "}
                {reconstructResult.verifiedCount}
                {" " + tr("gravados ·")} {reconstructResult.deletedCount}
                {" " + tr("removidos ·")} {reconstructResult.skippedCount}
                {" " + tr("lacunas")}
              </p>
            )}
          </WorkDisclosure>
        </aside>
      </div>
    </section>
  );
}
