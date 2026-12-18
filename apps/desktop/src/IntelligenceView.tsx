import {
  BenchHeading,
  ComparisonSide,
  WorkbenchNav,
  executionLabels,
} from "./Workbench";
import { VisualIcon } from "./VisualIcon";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AdaptiveStrategyStatusResult,
  ArenaReviewOutcome,
  ArenaSessionRecord,
  BkmCategory,
  BkmHypothesisRecord,
  BkmHypothesisState,
  HeldOutEvalCase,
  IdentityScope,
  PlannerBackendMode,
  ProactiveScheduleListResult,
  ProactivitySuggestionListResult,
  ReplayDeliveryDetail,
  ReplayDiffResult,
  ReplayQueryResult,
} from "@laplace/contracts";
import type { createDesktopClient } from "./ipc";
import { errorMessage } from "./ipc";
import { CopyableHash } from "./CopyableHash";
import { Chronoscope, DivergenceField } from "./instruments/LivingInstruments";
import type { ProjectSection } from "./navigation";
import { TextComparison } from "./TextComparison";

type IntelligenceClient = ReturnType<
  typeof createDesktopClient
>["intelligence"];
type IntelligenceTab = "arena" | "replay" | "learning" | "proactivity";

const sessionLabels = {
  created: "Criada",
  running: "Em execução",
  ready_for_review: "Aguardando revisão",
  reviewed: "Revisada",
  invalidated: "Invalidada",
};
const hypothesisLabels = {
  pending: "Pendente",
  running: "Em execução",
  completed: "Concluída",
  failed: "Falhou",
  invalidated: "Invalidada",
};

function nextClientRequestId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const suggestionBandLabels: Record<string, string> = {
  critical: "Crítica",
  high: "Alta",
  medium: "Média",
  low: "Baixa",
};

const suggestionStatusLabels: Record<string, string> = {
  active: "Ativa",
  snoozed: "Adiada",
  dismissed: "Dispensada",
  accepted: "Aceita",
};

function defaultHeldOutJson(scope: IdentityScope, queryAt: string): string {
  const cases: HeldOutEvalCase[] = [
    {
      caseId: "case-heldout-1",
      query: "token contrato",
      queryAt,
      topK: 1,
      candidates: [
        {
          itemId: "cand-baseline",
          scope,
          path: "notes/legacy.md",
          title: "Nota antiga fora do prefixo",
          text: "token historico antigo",
          recordedAt: "2026-01-01T00:00:00.000Z",
          validAt: "2026-01-01T00:00:00.000Z",
          isCurrent: false,
          isMandatory: false,
          isCanonical: false,
          isSecretOrCanary: false,
          ftsScore: 5.0,
          isRelevant: false,
        },
        {
          itemId: "cand-canonical",
          scope,
          path: "docs/contrato.md",
          title: "Contrato vigente token",
          text: "token contrato canonico vigente",
          recordedAt: "2026-06-01T00:00:00.000Z",
          validAt: "2026-06-01T00:00:00.000Z",
          isCurrent: true,
          isMandatory: false,
          isCanonical: true,
          isSecretOrCanary: false,
          ftsScore: 4.5,
          isRelevant: true,
        },
      ],
    },
  ];
  return JSON.stringify(cases, null, 2);
}

export function IntelligenceView({
  projectName,
  scope,
  client,
  initialTab,
  onNavigateSection,
}: {
  projectId: string;
  projectName: string;
  scope: IdentityScope | null;
  client: IntelligenceClient;
  initialTab?: IntelligenceTab;
  onNavigateSection?: (section: ProjectSection, focus?: string) => void;
}) {
  const scopeKey = scope
    ? `${scope.projectId}:${scope.bindingId}:${scope.worktreeId}`
    : null;
  const activeScopeKeyRef = useRef<string | null>(scopeKey);
  activeScopeKeyRef.current = scopeKey;
  const generationRef = useRef(0);

  const [tab, setTab] = useState<IntelligenceTab>(initialTab ?? "arena");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Arena state (F5-M01)
  const [sessions, setSessions] = useState<ArenaSessionRecord[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null,
  );
  const [arenaTitle, setArenaTitle] = useState("Comparação de propostas");
  const [arenaObjective, setArenaObjective] = useState(
    "Comparar duas soluções para o mesmo problema",
  );
  const [arenaBackend, setArenaBackend] =
    useState<PlannerBackendMode>("mock_supervised");
  const [hypALabel, setHypALabel] = useState("Alternativa A");
  const [hypAPath, setHypAPath] = useState("hyp-a.txt");
  const [hypAContent, setHypAContent] = useState("Implementação A\n");
  const [hypBLabel, setHypBLabel] = useState("Alternativa B");
  const [hypBPath, setHypBPath] = useState("hyp-b.txt");
  const [hypBContent, setHypBContent] = useState("Implementação B\n");
  const [arenaConfirmed, setArenaConfirmed] = useState(false);
  const [arenaRunConfirmed, setArenaRunConfirmed] = useState(false);
  const [revokeScheduleId, setRevokeScheduleId] = useState<string | null>(null);

  const [reviewOutcome, setReviewOutcome] =
    useState<ArenaReviewOutcome>("winner_selected");
  const [winnerId, setWinnerId] = useState<string>("");
  const [reviewerName, setReviewerName] = useState("operador");
  const [reviewRationale, setReviewRationale] = useState("");
  const [scoreA, setScoreA] = useState(5);
  const [scoreB, setScoreB] = useState(4);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);

  // Replay state (F5-M02)
  const [validAt, setValidAt] = useState(() => new Date().toISOString());
  const [knownAt, setKnownAt] = useState(() => new Date().toISOString());
  const [pointBValidAt, setPointBValidAt] = useState(() =>
    new Date().toISOString(),
  );
  const [pointBKnownAt, setPointBKnownAt] = useState(() =>
    new Date().toISOString(),
  );
  const [replayResult, setReplayResult] = useState<ReplayQueryResult | null>(
    null,
  );
  const [replayDiff, setReplayDiff] = useState<ReplayDiffResult | null>(null);
  const [deliveryDetail, setDeliveryDetail] =
    useState<ReplayDeliveryDetail | null>(null);

  // Learning state (F5-M03)
  const [bkmList, setBkmList] = useState<BkmHypothesisRecord[]>([]);
  const [strategyStatus, setStrategyStatus] =
    useState<AdaptiveStrategyStatusResult | null>(null);
  const [bkmGroup, setBkmGroup] = useState("retrieval-policy");
  const [bkmCategory, setBkmCategory] =
    useState<BkmCategory>("retrieval_boost");
  const [bkmTitle, setBkmTitle] = useState("Priorizar evidências recentes");
  const [bkmStatement, setBkmStatement] = useState(
    "Priorizar itens canônicos e vigentes relacionados à consulta.",
  );
  const [bkmKeywords, setBkmKeywords] = useState("token, contrato");
  const [bkmPaths, setBkmPaths] = useState("docs/");
  const [bkmOriginKey, setBkmOriginKey] = useState("origin-manual-1");
  const [bkmNote, setBkmNote] = useState("");
  const [transitionId, setTransitionId] = useState<string | null>(null);
  const [adaptiveConfirmed, setAdaptiveConfirmed] = useState(false);
  const [evalSplitAt, setEvalSplitAt] = useState(() =>
    new Date(Date.now() + 60_000).toISOString(),
  );
  const [evalCasesJson, setEvalCasesJson] = useState(() =>
    scope
      ? defaultHeldOutJson(scope, new Date(Date.now() + 120_000).toISOString())
      : "[]",
  );

  // Proactivity state (F5-M04)
  const [proactSuggestions, setProactSuggestions] =
    useState<ProactivitySuggestionListResult | null>(null);
  const [proactSchedules, setProactSchedules] =
    useState<ProactiveScheduleListResult | null>(null);
  const [schedLabel, setSchedLabel] = useState("Horário de trabalho");
  const [schedStartUtc, setSchedStartUtc] = useState("08:00");
  const [schedEndUtc, setSchedEndUtc] = useState("20:00");
  const [schedIntervalMin, setSchedIntervalMin] = useState(30);
  const [schedOptIn, setSchedOptIn] = useState(false);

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
        const [arenaRes, bkmRes, stratRes, sugRes, schedRes] =
          await Promise.all([
            client.arena.sessionList(targetScope),
            client.learning.hypothesisList(targetScope),
            client.learning.strategyStatus(targetScope),
            client.proactivity.suggestionList(targetScope),
            client.proactivity.scheduleList(targetScope),
          ]);
        if (!isCurrent(expectedKey, expectedGen)) return;
        setSessions(arenaRes.items);
        setSelectedSessionId((prev) =>
          prev && arenaRes.items.some((s) => s.sessionId === prev)
            ? prev
            : (arenaRes.items[0]?.sessionId ?? null),
        );
        setBkmList(bkmRes.items);
        setStrategyStatus(stratRes);
        setProactSuggestions(sugRes);
        setProactSchedules(schedRes);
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
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    generationRef.current += 1;
    const gen = generationRef.current;
    setSessions([]);
    setSelectedSessionId(null);
    setReplayResult(null);
    setReplayDiff(null);
    setDeliveryDetail(null);
    setBkmList([]);
    setStrategyStatus(null);
    setProactSuggestions(null);
    setProactSchedules(null);
    setArenaRunConfirmed(false);
    setRevokeScheduleId(null);
    setError(null);
    setNotice(null);
    if (scope) {
      const splitIso = new Date(Date.now() + 60_000).toISOString();
      const queryIso = new Date(Date.now() + 120_000).toISOString();
      setEvalSplitAt(splitIso);
      setEvalCasesJson(defaultHeldOutJson(scope, queryIso));
    }

    if (!scope || !scopeKey) return;
    void refreshAll(scope, scopeKey, gen);
  }, [scope, scopeKey, refreshAll]);

  if (!scope || !scopeKey) {
    return (
      <div className="empty-state">
        <div className="empty-state-title">Confirme o projeto</div>
        <p className="empty-state-detail">
          Confirme a identidade Git de {projectName} antes de usar Arena, Replay
          bitemporal, BKM simbólico ou Proatividade graduada.
        </p>
      </div>
    );
  }

  const activeScope = scope;
  const activeKey = scopeKey;

  async function runScoped(fn: (gen: number) => Promise<void>) {
    const gen = ++generationRef.current;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn(gen);
    } catch (err) {
      if (isCurrent(activeKey, gen)) {
        setError(errorMessage(err));
      }
    } finally {
      if (isCurrent(activeKey, gen)) {
        setBusy(false);
      }
    }
  }

  const selectedSession =
    sessions.find((s) => s.sessionId === selectedSessionId) ??
    sessions[0] ??
    null;

  return (
    <div className="workspace-flow workbench" aria-busy={busy || undefined}>
      <WorkbenchNav<IntelligenceTab>
        label="Ferramentas de inteligência"
        current={tab}
        select={(next) => {
          if (next === tab) return;
          setTab(next);
          setArenaConfirmed(false);
          setArenaRunConfirmed(false);
          setReviewConfirmed(false);
          setTransitionId(null);
          setAdaptiveConfirmed(false);
          setRevokeScheduleId(null);
          setSchedOptIn(false);
        }}
        busy={busy}
        refresh={() =>
          void runScoped((gen) => refreshAll(activeScope, activeKey, gen))
        }
        items={[
          ["arena", "Arena", "lab"],
          ["replay", "Replay", "replay"],
          ["learning", "Aprendizado", "book"],
          ["proactivity", "Proatividade", "bell"],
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

      {tab === "arena" && (
        <section className="dashboard-panel">
          <BenchHeading
            icon="lab"
            title="Arena de hipóteses"
            detail="Compare duas propostas em worktrees separadas a partir da mesma base Git."
          >
            <span className="bench-status warning">
              <VisualIcon name="lock" />
              Codex isolado bloqueado
            </span>
          </BenchHeading>

          <form
            aria-label="Criar sessão da Arena"
            className="work-stack"
            onSubmit={(e) => {
              e.preventDefault();
              void runScoped(async (gen) => {
                const created = await client.arena.sessionCreate({
                  ...activeScope,
                  requestId: nextClientRequestId("arena-create"),
                  title: arenaTitle.trim(),
                  objective: arenaObjective.trim(),
                  backendMode: arenaBackend,
                  humanConfirmed: arenaConfirmed,
                  criteria: {
                    sharedObjective: arenaObjective.trim(),
                    items: [
                      {
                        criterionId: "correctness",
                        label: "Corretude & Evidência",
                        weight: 1,
                      },
                    ],
                  },
                  hypotheses: [
                    {
                      hypothesisId: "hyp-a",
                      label: hypALabel.trim(),
                      summary: `Alterar ${hypAPath.trim()}`,
                      targetPaths: [hypAPath.trim()],
                      proposedEdits: [
                        {
                          path: hypAPath.trim(),
                          action: "create",
                          content: hypAContent,
                        },
                      ],
                      mockBehavior:
                        arenaBackend === "mock_supervised"
                          ? "complete"
                          : undefined,
                    },
                    {
                      hypothesisId: "hyp-b",
                      label: hypBLabel.trim(),
                      summary: `Alterar ${hypBPath.trim()}`,
                      targetPaths: [hypBPath.trim()],
                      proposedEdits: [
                        {
                          path: hypBPath.trim(),
                          action: "create",
                          content: hypBContent,
                        },
                      ],
                      mockBehavior:
                        arenaBackend === "mock_supervised"
                          ? "complete"
                          : undefined,
                    },
                  ],
                });
                if (!isCurrent(activeKey, gen)) return;
                setSelectedSessionId(created.sessionId);
                setArenaRunConfirmed(false);
                setReviewConfirmed(false);
                setWinnerId("");
                setReviewRationale("");
                setArenaConfirmed(false);
                setNotice(
                  `Sessão Arena ${created.sessionId.slice(0, 8)} criada sobre a base ${created.baseDigest.slice(0, 12)}.`,
                );
                await refreshAll(activeScope, activeKey, gen);
              });
            }}
          >
            <div className="bench-fields arena-setup">
              <label>
                Nome da sessão
                <input
                  name="arenaTitle"
                  value={arenaTitle}
                  onChange={(e) => setArenaTitle(e.target.value)}
                  required
                />
              </label>
              <label>
                Objetivo comum
                <input
                  name="arenaObjective"
                  value={arenaObjective}
                  onChange={(e) => setArenaObjective(e.target.value)}
                  required
                />
              </label>
              <label>
                Modo de execução
                <select
                  name="arenaBackend"
                  value={arenaBackend}
                  onChange={(e) =>
                    setArenaBackend(e.target.value as PlannerBackendMode)
                  }
                >
                  <option value="mock_supervised">
                    {executionLabels.mock_supervised}
                  </option>
                  <option value="local_process_job">
                    {executionLabels.local_process_job}
                  </option>
                  <option value="codex_cli_isolated" disabled>
                    Codex isolado · bloqueado
                  </option>
                </select>
              </label>
            </div>
            <div className="bench-pair">
              {(
                [
                  [
                    "A",
                    hypALabel,
                    setHypALabel,
                    hypAPath,
                    setHypAPath,
                    hypAContent,
                    setHypAContent,
                  ],
                  [
                    "B",
                    hypBLabel,
                    setHypBLabel,
                    hypBPath,
                    setHypBPath,
                    hypBContent,
                    setHypBContent,
                  ],
                ] as const
              ).map(
                ([
                  side,
                  label,
                  changeLabel,
                  path,
                  changePath,
                  content,
                  changeContent,
                ]) => (
                  <ComparisonSide
                    key={side}
                    side={side}
                    title={"Hipótese " + side}
                  >
                    <label>
                      Nome
                      <input
                        name={"label" + side}
                        value={label}
                        onChange={(e) => changeLabel(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Arquivo a criar
                      <input
                        className="bench-code"
                        name={"path" + side}
                        value={path}
                        onChange={(e) => changePath(e.target.value)}
                        spellCheck={false}
                        required
                      />
                    </label>
                    <label className="bench-full">
                      Conteúdo proposto
                      <textarea
                        className="bench-code"
                        rows={4}
                        name={"content" + side}
                        value={content}
                        spellCheck={false}
                        onChange={(e) => changeContent(e.target.value)}
                      />
                    </label>
                  </ComparisonSide>
                ),
              )}
            </div>
            <footer className="bench-footer">
              <label>
                <input
                  type="checkbox"
                  name="confirmArena"
                  required
                  checked={arenaConfirmed}
                  onChange={(e) => setArenaConfirmed(e.target.checked)}
                />
                Autorizo criar as duas worktrees sem aplicar alterações no
                checkout original.
              </label>
              <button type="submit" className="button primary" disabled={busy}>
                <VisualIcon name="plus" />
                Criar sessão
              </button>
            </footer>
          </form>

          {sessions.length > 0 && (
            <div className="work-stack">
              <div className="work-actions">
                {sessions.map((s) => (
                  <button
                    key={s.sessionId}
                    type="button"
                    className="button"
                    aria-pressed={selectedSession?.sessionId === s.sessionId}
                    onClick={() => {
                      setSelectedSessionId(s.sessionId);
                      setArenaRunConfirmed(false);
                      setReviewConfirmed(false);
                      setWinnerId("");
                      setReviewRationale("");
                    }}
                  >
                    {s.title} · {sessionLabels[s.status]}
                  </button>
                ))}
              </div>

              {selectedSession && (
                <div className="panel work-stack">
                  <div className="work-heading">
                    <div>
                      <strong>{selectedSession.title}</strong> ·{" "}
                      {sessionLabels[selectedSession.status]} · base{" "}
                      <CopyableHash
                        value={selectedSession.baseDigest}
                        label="Copiar baseDigest"
                      />
                      {selectedSession.invalidationReason && (
                        <span className="badge warning">
                          {selectedSession.invalidationReason}
                        </span>
                      )}
                    </div>
                    <span className="badge">
                      {selectedSession.appliedToLocal
                        ? "Aplicada localmente"
                        : "Sem aplicação local"}
                    </span>
                  </div>

                  <DivergenceField
                    revisionLabel={selectedSession.baseDigest.slice(0, 12)}
                    items={selectedSession.hypotheses.map((h, index) => ({
                      id: h.hypothesisId,
                      title: `${h.label} · ${hypothesisLabels[h.state]}`,
                      toneIndex: index,
                      selected:
                        selectedSession.pairedReview?.winnerHypothesisId ===
                        h.hypothesisId,
                    }))}
                  />

                  {selectedSession.status === "created" && (
                    <div className="work-actions">
                      <label className="cockpit-checkbox">
                        <input
                          type="checkbox"
                          checked={arenaRunConfirmed}
                          onChange={(e) =>
                            setArenaRunConfirmed(e.target.checked)
                          }
                        />
                        Confirmo execução paralela das hipóteses na mesma base
                        Git
                      </label>
                      <button
                        type="button"
                        className="button"
                        disabled={busy || !arenaRunConfirmed}
                        onClick={() =>
                          void runScoped(async (gen) => {
                            const ran = await client.arena.sessionRun({
                              ...activeScope,
                              sessionId: selectedSession.sessionId,
                              humanConfirmed: arenaRunConfirmed,
                            });
                            if (!isCurrent(activeKey, gen)) return;
                            setArenaRunConfirmed(false);
                            setNotice(`Arena · ${sessionLabels[ran.status]}.`);
                            await refreshAll(activeScope, activeKey, gen);
                          })
                        }
                      >
                        <VisualIcon name="play" />
                        Executar hipóteses em paralelo
                      </button>
                    </div>
                  )}

                  <div className="work-grid">
                    {selectedSession.hypotheses.map((h) => (
                      <article key={h.hypothesisId} className="panel">
                        <h4>
                          {h.label} (<code>{h.hypothesisId}</code>)
                        </h4>
                        <p className="muted">
                          {hypothesisLabels[h.state]} · Worktree{" "}
                          <code>
                            {h.dedicatedWorktreeId?.slice(0, 8) ?? "n/d"}
                          </code>
                        </p>
                        <p className="muted">
                          Diff SHA-256:{" "}
                          {h.diffDigest ? (
                            <CopyableHash
                              value={h.diffDigest}
                              length={16}
                              label="Copiar diffDigest"
                            />
                          ) : (
                            <code>sem diff</code>
                          )}{" "}
                          ({h.diffFiles.length} arquivo(s))
                        </p>
                        {h.diffFiles.map((df) => (
                          <details key={df.path}>
                            <summary>
                              <code>{df.action}</code> <code>{df.path}</code>
                            </summary>
                            <TextComparison
                              before={df.beforeText}
                              after={df.afterText}
                            />
                          </details>
                        ))}
                        <p className="muted">
                          Fontes independentes: {h.sourceRefs.length}
                        </p>
                      </article>
                    ))}
                  </div>

                  {selectedSession.status === "ready_for_review" && (
                    <form
                      className="work-stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const [h0, h1] = selectedSession.hypotheses;
                        if (!h0 || !h1) return;
                        void runScoped(async (gen) => {
                          await client.arena.sessionReview({
                            ...activeScope,
                            sessionId: selectedSession.sessionId,
                            requestId: nextClientRequestId("arena-rev"),
                            outcome: reviewOutcome,
                            winnerHypothesisId:
                              reviewOutcome === "winner_selected"
                                ? winnerId || h0.hypothesisId
                                : null,
                            reviewer: reviewerName.trim(),
                            rationale: reviewRationale.trim(),
                            reviewedHypothesisIds:
                              selectedSession.hypotheses.map(
                                (h) => h.hypothesisId,
                              ),
                            criterionScores: [
                              {
                                hypothesisId: h0.hypothesisId,
                                criterionId:
                                  selectedSession.criteria.items[0]
                                    ?.criterionId ?? "correctness",
                                score: scoreA,
                              },
                              {
                                hypothesisId: h1.hypothesisId,
                                criterionId:
                                  selectedSession.criteria.items[0]
                                    ?.criterionId ?? "correctness",
                                score: scoreB,
                              },
                            ],
                            evidenceRefs: selectedSession.hypotheses
                              .map((h) => h.diffDigest)
                              .filter((d): d is string => Boolean(d)),
                            humanConfirmed: reviewConfirmed,
                          });
                          if (!isCurrent(activeKey, gen)) return;
                          setReviewConfirmed(false);
                          setNotice(
                            "Revisão registrada. O checkout original permanece inalterado.",
                          );
                          await refreshAll(activeScope, activeKey, gen);
                        });
                      }}
                    >
                      <h4>
                        <VisualIcon name="compare" />
                        Revisão das duas propostas
                      </h4>
                      <div className="work-grid">
                        <label>
                          Resultado pareado
                          <select
                            value={reviewOutcome}
                            onChange={(e) =>
                              setReviewOutcome(
                                e.target.value as ArenaReviewOutcome,
                              )
                            }
                          >
                            <option value="winner_selected">
                              Vencedora selecionada
                            </option>
                            <option value="tie">Empate</option>
                            <option value="both_discarded">
                              Ambas descartadas
                            </option>
                          </select>
                        </label>
                        {reviewOutcome === "winner_selected" && (
                          <label>
                            Hipótese vencedora
                            <select
                              value={
                                winnerId ||
                                selectedSession.hypotheses[0]?.hypothesisId ||
                                ""
                              }
                              onChange={(e) => setWinnerId(e.target.value)}
                            >
                              {selectedSession.hypotheses.map((h) => (
                                <option
                                  key={h.hypothesisId}
                                  value={h.hypothesisId}
                                >
                                  {h.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                      <div className="work-grid">
                        <label>
                          Nota Hipótese A (0-10)
                          <input
                            type="number"
                            min={0}
                            max={10}
                            value={scoreA}
                            onChange={(e) => setScoreA(Number(e.target.value))}
                          />
                        </label>
                        <label>
                          Nota Hipótese B (0-10)
                          <input
                            type="number"
                            min={0}
                            max={10}
                            value={scoreB}
                            onChange={(e) => setScoreB(Number(e.target.value))}
                          />
                        </label>
                      </div>
                      <label>
                        Revisor
                        <input
                          value={reviewerName}
                          onChange={(e) => setReviewerName(e.target.value)}
                          required
                        />
                      </label>
                      <label>
                        Justificativa comparativa
                        <input
                          value={reviewRationale}
                          onChange={(e) => setReviewRationale(e.target.value)}
                          required
                        />
                      </label>
                      <footer className="bench-footer">
                        <label>
                          <input
                            type="checkbox"
                            required
                            checked={reviewConfirmed}
                            onChange={(e) =>
                              setReviewConfirmed(e.target.checked)
                            }
                          />{" "}
                          Revisei as duas propostas. Registrar a decisão não
                          aplica código.
                        </label>
                        <button
                          type="submit"
                          className="button primary"
                          disabled={busy}
                        >
                          <VisualIcon name="check" />
                          Registrar revisão
                        </button>
                      </footer>
                    </form>
                  )}

                  {selectedSession.pairedReview && (
                    <div className="panel">
                      <strong>Revisão registrada:</strong>{" "}
                      {selectedSession.pairedReview.outcome === "tie"
                        ? "Empate"
                        : selectedSession.pairedReview.outcome ===
                            "both_discarded"
                          ? "Ambas descartadas"
                          : "Vencedora selecionada"}{" "}
                      {selectedSession.pairedReview.winnerHypothesisId
                        ? `(vencedora: ${selectedSession.pairedReview.winnerHypothesisId})`
                        : ""}
                      {" · "}
                      {selectedSession.pairedReview.rationale}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === "replay" && (
        <section className="dashboard-panel work-stack">
          <BenchHeading
            icon="replay"
            title="Replay do projeto"
            detail="Consulte o que era válido em uma data ou compare dois momentos do histórico."
          >
            <span className="bench-status">
              <VisualIcon name="lock" />
              Somente leitura
            </span>
          </BenchHeading>
          <div className="bench-pair">
            {(
              [
                ["A", validAt, setValidAt, knownAt, setKnownAt],
                [
                  "B",
                  pointBValidAt,
                  setPointBValidAt,
                  pointBKnownAt,
                  setPointBKnownAt,
                ],
              ] as const
            ).map(([side, valid, setValid, known, setKnown]) => (
              <ComparisonSide
                key={side}
                side={side}
                title={
                  side === "A" ? "Ponto de partida" : "Ponto de comparação"
                }
              >
                <label className="bench-full">
                  Válido em (UTC)
                  <input
                    className="bench-code"
                    name={"valid" + side}
                    value={valid}
                    onChange={(e) => setValid(e.target.value)}
                    spellCheck={false}
                  />
                </label>
                <label className="bench-full">
                  Conhecido em (UTC)
                  <input
                    className="bench-code"
                    name={"known" + side}
                    value={known}
                    onChange={(e) => setKnown(e.target.value)}
                    spellCheck={false}
                  />
                </label>
              </ComparisonSide>
            ))}
          </div>
          <p className="bench-hint">
            “Válido em” indica quando a regra se aplicava. “Conhecido em” limita
            a consulta ao que já estava registrado naquela data.
          </p>
          <div className="work-actions">
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() =>
                void runScoped(async (gen) => {
                  const res = await client.replay.query({
                    ...activeScope,
                    validAt: validAt.trim(),
                    knownAt: knownAt.trim(),
                  });
                  if (!isCurrent(activeKey, gen)) return;
                  setReplayResult(res);
                  setDeliveryDetail(null);
                  setNotice(
                    `Replay reconstruído em V=${res.validAt} / K=${res.knownAt}.`,
                  );
                })
              }
            >
              <VisualIcon name="search" />
              Consultar ponto A
            </button>
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={() =>
                void runScoped(async (gen) => {
                  const res = await client.replay.diff({
                    ...activeScope,
                    pointA: {
                      validAt: validAt.trim(),
                      knownAt: knownAt.trim(),
                    },
                    pointB: {
                      validAt: pointBValidAt.trim(),
                      knownAt: pointBKnownAt.trim(),
                    },
                  });
                  if (!isCurrent(activeKey, gen)) return;
                  setReplayDiff(res);
                })
              }
            >
              <VisualIcon name="compare" />
              Comparar A e B
            </button>
          </div>

          {replayResult && (
            <div className="work-stack">
              <Chronoscope
                events={replayResult.versionTimeline.map((pt, idx) => ({
                  id: `${pt.subjectId}:${idx}`,
                  label: pt.label,
                  revision: pt.kind.replace(/_/g, " "),
                  effectiveAt: pt.at,
                  recordedAt: pt.at,
                  effectiveLabel: new Date(pt.at).toLocaleString("pt-BR"),
                  recordedLabel: pt.subjectId.slice(0, 8),
                }))}
                baseId={
                  replayResult.versionTimeline[0]
                    ? `${replayResult.versionTimeline[0].subjectId}:0`
                    : ""
                }
                targetId={
                  replayResult.versionTimeline.length > 0
                    ? `${replayResult.versionTimeline[replayResult.versionTimeline.length - 1]!.subjectId}:${replayResult.versionTimeline.length - 1}`
                    : ""
                }
                onTarget={(eventId) => {
                  const idxStr = eventId.split(":").pop();
                  const idx = Number.parseInt(idxStr ?? "-1", 10);
                  const pt = replayResult.versionTimeline[idx];
                  if (pt) {
                    setPointBKnownAt(pt.at);
                    setNotice(`Ponto B alinhado com ${pt.label} (${pt.at}).`);
                  }
                }}
              />
              <div className="work-grid">
                <div className="panel">
                  <h4>Afirmações ({replayResult.claims.length})</h4>
                  <ul>
                    {replayResult.claims.map((c) => (
                      <li key={c.revision.revisionId}>
                        <strong>{c.title}</strong> (tx#{c.revision.txSeq}) —{" "}
                        {c.revision.content}{" "}
                        <span className="badge">{c.evidenceState}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="panel">
                  <h4>Decisões ({replayResult.decisions.length})</h4>
                  <ul>
                    {replayResult.decisions.map((d) => (
                      <li key={d.revisionId}>
                        <code>v{d.revision}</code> {d.content} (
                        {d.evidenceState})
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {(replayResult.relations.length > 0 ||
                replayResult.conflicts.length > 0) && (
                <div className="work-grid">
                  <div className="panel">
                    <h4>Relações KGRAPH ({replayResult.relations.length})</h4>
                    <ul>
                      {replayResult.relations.map((rel) => (
                        <li key={rel.relationId}>
                          <code>{rel.kind}</code> ({rel.signalKind}) ·{" "}
                          {rel.rationale}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="panel">
                    <h4>
                      Conflitos bitemporais ({replayResult.conflicts.length})
                    </h4>
                    <ul>
                      {replayResult.conflicts.map((conf, idx) => (
                        <li key={`${conf.conflictKey}-${idx}`}>
                          <code>{conf.conflictKey}</code> — {conf.summary}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <div className="panel">
                <h4>
                  Lacunas Declaradas &amp; Expurgos ({replayResult.gaps.length})
                </h4>
                {replayResult.gaps.length === 0 ? (
                  <p className="muted">
                    Nenhuma lacuna registrada neste ponto.
                  </p>
                ) : (
                  <ul>
                    {replayResult.gaps.map((g) => (
                      <li key={g.gapId}>
                        <span className="badge warning">{g.kind}</span>{" "}
                        <code>{g.targetKind}</code> ({g.targetId}) — {g.detail}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="panel">
                <h4>
                  Entregas conhecidas nessa data (
                  {replayResult.deliveries.length})
                </h4>
                <ul>
                  {replayResult.deliveries.map((d) => (
                    <li key={d.manifestDigest}>
                      <CopyableHash
                        value={d.manifestDigest}
                        label="Copiar manifestDigest"
                      />{" "}
                      · destino <code>{d.destinationId}</code> · política{" "}
                      <code>{d.policyVersion}</code> ({d.includedCount}{" "}
                      incluídos, {d.omittedCount} omissões){" "}
                      <button
                        type="button"
                        className="button"
                        disabled={busy}
                        onClick={() =>
                          void runScoped(async (gen) => {
                            const detail = await client.replay.deliveryInspect({
                              ...activeScope,
                              manifestDigest: d.manifestDigest,
                              knownAt: replayResult.knownAt,
                            });
                            if (!isCurrent(activeKey, gen)) return;
                            setDeliveryDetail(detail);
                          })
                        }
                      >
                        Inspecionar entrega
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {deliveryDetail && (
            <div className="panel">
              <h4>
                Detalhe da Entrega{" "}
                <code>{deliveryDetail.manifestDigest.slice(0, 16)}</code>
              </h4>
              <p className="muted">
                Política: <code>{deliveryDetail.policyVersion}</code> ·
                Estratégia: <code>{deliveryDetail.strategyVersion}</code> ·
                Grants: {deliveryDetail.grants.length} · Audits:{" "}
                {deliveryDetail.audits.length} · Leituras MCP:{" "}
                {deliveryDetail.observedReads.length}
              </p>
              <ul>
                {deliveryDetail.includedItems.map((it) => (
                  <li key={it.opaqueRef}>
                    <code>{it.opaqueRef}</code> ({it.kind}, {it.tier},{" "}
                    {it.bytes}B) — {it.rationale}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {replayDiff && (
            <div className="panel work-stack">
              <h4>Diff Temporal (Ponto A ↔ Ponto B)</h4>
              <p className="muted">
                Claims: +{replayDiff.addedClaims.length} / -
                {replayDiff.removedClaims.length} / ~
                {replayDiff.changedClaims.length} · Decisões: +
                {replayDiff.addedDecisions.length} / -
                {replayDiff.removedDecisions.length} / ~
                {replayDiff.changedDecisions.length} · Novas lacunas:{" "}
                {replayDiff.newGaps.length} · Novas entregas:{" "}
                {replayDiff.newDeliveries.length}
              </p>
              {replayDiff.addedClaims.length > 0 && (
                <div>
                  <strong>Afirmações adicionadas</strong>
                  <ul>
                    {replayDiff.addedClaims.map((c) => (
                      <li key={c.revision.revisionId}>
                        +{c.title} (tx#{c.revision.txSeq})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {replayDiff.removedClaims.length > 0 && (
                <div>
                  <strong>Afirmações removidas</strong>
                  <ul>
                    {replayDiff.removedClaims.map((c) => (
                      <li key={c.revision.revisionId}>
                        -{c.title} (tx#{c.revision.txSeq})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {replayDiff.changedClaims.length > 0 && (
                <div>
                  <strong>Afirmações alteradas</strong>
                  <ul>
                    {replayDiff.changedClaims.map((c) => (
                      <li key={c.claimId}>
                        <code>{c.claimId.slice(0, 8)}</code> · tx#
                        {c.before.revision.txSeq} → tx#{c.after.revision.txSeq}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {replayDiff.newGaps.length > 0 && (
                <div>
                  <strong>Novas lacunas</strong>
                  <ul>
                    {replayDiff.newGaps.map((g) => (
                      <li key={g.gapId}>
                        {g.kind}: {g.detail}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tab === "learning" && (
        <section className="dashboard-panel work-stack">
          <BenchHeading
            icon="book"
            title="Regras de aprendizado"
            detail="Registre uma hipótese de busca e avalie o efeito dela antes de ativá-la."
          >
            {strategyStatus && (
              <span
                className="bench-status"
                title={strategyStatus.activeVersion}
              >
                <VisualIcon name="activity" />
                {strategyStatus.activeMode === "baseline_fts5"
                  ? "Busca padrão · FTS5"
                  : "Busca adaptativa"}
              </span>
            )}
          </BenchHeading>
          <form
            aria-label="Registrar hipótese de busca"
            className="work-stack"
            onSubmit={(e) => {
              e.preventDefault();
              void runScoped(async (gen) => {
                await client.learning.hypothesisUpsert({
                  ...activeScope,
                  requestId: nextClientRequestId("bkm-upsert"),
                  competingGroupKey: bkmGroup.trim(),
                  category: bkmCategory,
                  title: bkmTitle.trim(),
                  statement: bkmStatement.trim(),
                  pattern: {
                    keywords: bkmKeywords
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                    pathPrefixes: bkmPaths
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                    boostWeight: 3,
                    preferCanonical: true,
                    preferRecent: true,
                  },
                  evidence: [
                    {
                      polarity: "support",
                      originKey: bkmOriginKey.trim(),
                      originKind: "manual",
                      weight: 2,
                      note: bkmNote.trim(),
                    },
                  ],
                });
                if (!isCurrent(activeKey, gen)) return;
                setNotice("Hipótese BKM salva no grupo concorrente.");
                await refreshAll(activeScope, activeKey, gen);
              });
            }}
          >
            <div className="work-grid">
              <label>
                Grupo de comparação
                <input
                  value={bkmGroup}
                  onChange={(e) => setBkmGroup(e.target.value)}
                  required
                />
              </label>
              <label>
                Categoria
                <select
                  value={bkmCategory}
                  onChange={(e) =>
                    setBkmCategory(e.target.value as BkmCategory)
                  }
                >
                  <option value="retrieval_boost">Relevância na busca</option>
                  <option value="temporal_recency">Atualidade</option>
                  <option value="canonical_priority">
                    Prioridade de decisões canônicas
                  </option>
                  <option value="path_affinity">Afinidade de caminho</option>
                </select>
              </label>
            </div>
            <div className="work-grid">
              <label>
                Nome da hipótese
                <input
                  value={bkmTitle}
                  onChange={(e) => setBkmTitle(e.target.value)}
                  required
                />
              </label>
              <label>
                Regra de busca
                <input
                  value={bkmStatement}
                  onChange={(e) => setBkmStatement(e.target.value)}
                  required
                />
              </label>
            </div>
            <div className="work-grid">
              <label>
                Palavras-chave separadas por vírgula
                <input
                  value={bkmKeywords}
                  onChange={(e) => setBkmKeywords(e.target.value)}
                />
              </label>
              <label>
                Prefixos de caminho separados por vírgula
                <input
                  value={bkmPaths}
                  onChange={(e) => setBkmPaths(e.target.value)}
                />
              </label>
            </div>
            <div className="work-grid">
              <label>
                Identificador da origem
                <input
                  value={bkmOriginKey}
                  onChange={(e) => setBkmOriginKey(e.target.value)}
                  required
                />
              </label>
              <label>
                Evidência de apoio
                <input
                  placeholder="Descreva o resultado que sustenta a hipótese"
                  value={bkmNote}
                  onChange={(e) => setBkmNote(e.target.value)}
                  required
                />
              </label>
            </div>
            <button type="submit" className="button primary" disabled={busy}>
              <VisualIcon name="plus" />
              Registrar hipótese
            </button>
          </form>

          <div className="panel work-stack">
            <div className="work-heading">
              <h3>
                <VisualIcon name="layers" />
                Hipóteses registradas · {bkmList.length}
              </h3>
            </div>
            {bkmList.length === 0 && (
              <p className="bench-hint">
                Quando você registrar uma hipótese, as evidências a favor e
                contra aparecerão aqui.
              </p>
            )}
            {bkmList.map((h) => (
              <div key={h.hypothesisId} className="panel">
                <strong>{h.title}</strong> · <code>{h.state}</code> · grupo{" "}
                <code>{h.competingGroupKey}</code>
                <p className="muted">
                  Origens suporte: {h.independentSupportOrigins} (eventos
                  brutos: {h.rawSupportEvents}) · Origens contrárias:{" "}
                  {h.independentOpposeOrigins} · Saldo: {h.netScore}
                </p>
                <div className="work-actions">
                  <label>
                    <input
                      type="checkbox"
                      checked={transitionId === h.hypothesisId}
                      onChange={(e) =>
                        setTransitionId(
                          e.target.checked ? h.hypothesisId : null,
                        )
                      }
                    />
                    Confirmo a mudança desta hipótese
                  </label>
                  {(
                    ["active", "reverted", "superseded"] as BkmHypothesisState[]
                  ).map((targetState) => (
                    <button
                      key={targetState}
                      type="button"
                      className="button"
                      disabled={
                        busy ||
                        h.state === targetState ||
                        transitionId !== h.hypothesisId
                      }
                      onClick={() =>
                        void runScoped(async (gen) => {
                          await client.learning.hypothesisTransition({
                            ...activeScope,
                            hypothesisId: h.hypothesisId,
                            toState: targetState,
                            reason: `Transição manual UI para ${targetState}`,
                            reviewer: "operador",
                            supersedeCompetitors: targetState === "active",
                            humanConfirmed: transitionId === h.hypothesisId,
                          });
                          if (!isCurrent(activeKey, gen)) return;
                          setTransitionId(null);
                          await refreshAll(activeScope, activeKey, gen);
                        })
                      }
                    >
                      {targetState === "active"
                        ? "Ativar"
                        : targetState === "reverted"
                          ? "Reverter"
                          : "Marcar como substituída"}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {strategyStatus && (
            <details className="bench-details panel">
              <summary>
                <VisualIcon name="lab" />
                Avaliar casos de teste e reverter estratégia
                <VisualIcon name="chevron" />
              </summary>
              <div className="work-stack">
                <div className="work-stack">
                  <label>
                    Data de corte (UTC)
                    <input
                      value={evalSplitAt}
                      onChange={(e) => setEvalSplitAt(e.target.value)}
                    />
                  </label>
                  <label>
                    Casos de teste em JSON · use consultas a partir da data de
                    corte
                    <textarea
                      rows={10}
                      className="bench-code"
                      spellCheck={false}
                      value={evalCasesJson}
                      onChange={(e) => setEvalCasesJson(e.target.value)}
                    />
                  </label>
                  <div className="work-actions">
                    <button
                      type="button"
                      className="button"
                      disabled={busy}
                      onClick={() => {
                        let heldOutCases: HeldOutEvalCase[];
                        try {
                          heldOutCases = JSON.parse(
                            evalCasesJson,
                          ) as HeldOutEvalCase[];
                        } catch (err) {
                          setError(
                            `JSON inválido em heldOutCases: ${err instanceof Error ? err.message : String(err)}`,
                          );
                          return;
                        }
                        void runScoped(async (gen) => {
                          const evalRun =
                            await client.learning.evaluateAdaptive({
                              ...activeScope,
                              requestId: nextClientRequestId("bkm-eval"),
                              splitBoundaryAt: evalSplitAt.trim(),
                              heldOutCases,
                            });
                          if (!isCurrent(activeKey, gen)) return;
                          setNotice(
                            `Avaliação held-out concluída: ${evalRun.decision} (recallGain=${evalRun.recallGain.toFixed(4)}).`,
                          );
                          await refreshAll(activeScope, activeKey, gen);
                        });
                      }}
                    >
                      <VisualIcon name="play" />
                      Executar avaliação
                    </button>
                  </div>
                </div>
                <div className="work-actions">
                  <label>
                    <input
                      type="checkbox"
                      checked={adaptiveConfirmed}
                      onChange={(e) => setAdaptiveConfirmed(e.target.checked)}
                    />{" "}
                    Confirmo a troca de estratégia
                  </label>
                  {strategyStatus.latestEvaluation && (
                    <button
                      type="button"
                      className="button"
                      disabled={busy || !adaptiveConfirmed}
                      onClick={() =>
                        void runScoped(async (gen) => {
                          await client.learning.strategyActivate({
                            ...activeScope,
                            mode: "adaptive_symbolic",
                            evaluationId:
                              strategyStatus.latestEvaluation!.evaluationId,
                            reviewer: "operador",
                            reason: "Ativação via painel F5",
                            humanConfirmed: adaptiveConfirmed,
                          });
                          if (!isCurrent(activeKey, gen)) return;
                          setAdaptiveConfirmed(false);
                          await refreshAll(activeScope, activeKey, gen);
                        })
                      }
                    >
                      Ativar estratégia adaptativa
                    </button>
                  )}
                  <button
                    type="button"
                    className="button"
                    disabled={busy || !adaptiveConfirmed}
                    onClick={() =>
                      void runScoped(async (gen) => {
                        await client.learning.strategyActivate({
                          ...activeScope,
                          mode: "rollback_to_baseline",
                          reviewer: "operador",
                          reason: "Rollback explícito para FTS5",
                          humanConfirmed: adaptiveConfirmed,
                        });
                        if (!isCurrent(activeKey, gen)) return;
                        setAdaptiveConfirmed(false);
                        await refreshAll(activeScope, activeKey, gen);
                      })
                    }
                  >
                    Restaurar busca padrão
                  </button>
                </div>
                {strategyStatus.latestEvaluation && (
                  <div className="work-stack">
                    <p className="muted">
                      Última avaliação:{" "}
                      <code>{strategyStatus.latestEvaluation.decision}</code> ·
                      Ganho recall:{" "}
                      {strategyStatus.latestEvaluation.recallGain.toFixed(4)} ·
                      Falhas:{" "}
                      {strategyStatus.latestEvaluation.failedGates.join(", ") ||
                        "nenhuma"}
                    </p>
                    {strategyStatus.latestEvaluation.explanations.length >
                      0 && (
                      <ul>
                        {strategyStatus.latestEvaluation.explanations.map(
                          (ex) => (
                            <li key={`${ex.caseId}-${ex.itemId}`}>
                              <code>{ex.caseId}</code> /{" "}
                              <code>{ex.itemId}</code>: base{" "}
                              {ex.baselineScore.toFixed(2)} → adaptativo{" "}
                              {ex.adaptiveScore.toFixed(2)} (
                              {ex.reasons.join(", ")})
                            </li>
                          ),
                        )}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </details>
          )}
        </section>
      )}

      {tab === "proactivity" && (
        <section className="dashboard-panel work-stack">
          <BenchHeading
            icon="bell"
            title="Sugestões locais"
            detail="Revise sinais do projeto ou defina horários para procurar novas sugestões."
          >
            <span className="bench-status">
              <VisualIcon name="clock" />
              Só com o aplicativo aberto
            </span>
          </BenchHeading>
          <div className="work-actions">
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() =>
                void runScoped(async (gen) => {
                  const res = await client.proactivity.evaluate(activeScope);
                  if (!isCurrent(activeKey, gen)) return;
                  setProactSuggestions({
                    scope: res.scope,
                    suggestions: res.suggestions,
                    telemetry: res.telemetry,
                  });
                  setNotice(
                    `Avaliação passiva concluída: ${res.suggestions.length} sugestão(ões), zero mutação no Git.`,
                  );
                })
              }
            >
              <VisualIcon name="activity" />
              Avaliar sinais agora
            </button>
          </div>

          {proactSuggestions && (
            <div className="panel work-stack">
              {proactSuggestions.suggestions.length === 0 ? (
                <p className="bench-hint">
                  <VisualIcon name="check" />
                  Nenhuma sugestão pendente neste projeto.
                </p>
              ) : (
                <div className="work-heading">
                  <h3>
                    <VisualIcon name="bell" />
                    Sugestões · {proactSuggestions.suggestions.length}
                  </h3>
                  <p className="bench-hint">
                    Economia estimada de{" "}
                    {proactSuggestions.telemetry.estimatedSavedSeconds}s ·{" "}
                    {(proactSuggestions.telemetry.utilityRate * 100).toFixed(0)}
                    % de utilidade
                  </p>
                </div>
              )}
              {proactSuggestions.suggestions.map((s) => (
                <article key={s.suggestionId} className="panel">
                  <strong>
                    [{suggestionBandLabels[s.priorityBand] ?? s.priorityBand} ·{" "}
                    {s.priorityScore}] {s.title}
                  </strong>{" "}
                  · <code>{suggestionStatusLabels[s.status] ?? s.status}</code>{" "}
                  · <span className="badge">Execução manual assistida</span>
                  <p className="muted">{s.rationale}</p>
                  <p className="muted">
                    Fontes:{" "}
                    {s.sourceRefs.map((r) => `${r.kind}:${r.id}`).join(", ")}
                  </p>
                  <div className="work-actions">
                    {onNavigateSection && (
                      <button
                        type="button"
                        className="button primary"
                        onClick={() =>
                          onNavigateSection(s.proposedAction.targetSection)
                        }
                      >
                        {s.proposedAction.label}
                      </button>
                    )}
                    {(
                      [
                        [
                          "accept_proposal",
                          "Aceitar sugestão (não auto-executa)",
                        ],
                        ["snooze", "Adiar"],
                        ["dismiss", "Dispensar"],
                        ["restore", "Restaurar"],
                      ] as const
                    ).map(([action, label]) => (
                      <button
                        key={action}
                        type="button"
                        className="button"
                        disabled={busy}
                        onClick={() =>
                          void runScoped(async (gen) => {
                            await client.proactivity.suggestionRespond({
                              ...activeScope,
                              suggestionId: s.suggestionId,
                              action,
                              snoozeUntil:
                                action === "snooze"
                                  ? new Date(
                                      Date.now() + 86_400_000,
                                    ).toISOString()
                                  : undefined,
                            });
                            if (!isCurrent(activeKey, gen)) return;
                            await refreshAll(activeScope, activeKey, gen);
                          })
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}

          <form
            className="panel work-stack"
            aria-label="Agendar avaliação local"
            onSubmit={(e) => {
              e.preventDefault();
              void runScoped(async (gen) => {
                await client.proactivity.scheduleUpsert({
                  ...activeScope,
                  label: schedLabel.trim(),
                  optInConfirmed: schedOptIn,
                  windowStartUtc: schedStartUtc.trim(),
                  windowEndUtc: schedEndUtc.trim(),
                  allowedDaysUtc: [0, 1, 2, 3, 4, 5, 6],
                  minIntervalMinutes: Number(schedIntervalMin) || 30,
                  appClosedMode: "disabled_deferred",
                  runWhenAppClosed: false,
                });
                if (!isCurrent(activeKey, gen)) return;
                setSchedOptIn(false);
                setNotice("Janela opt-in configurada.");
                await refreshAll(activeScope, activeKey, gen);
              });
            }}
          >
            <h4>
              <VisualIcon name="clock" />
              Agendar avaliação local
            </h4>
            <div className="work-grid">
              <label>
                Nome do horário
                <input
                  value={schedLabel}
                  onChange={(e) => setSchedLabel(e.target.value)}
                  required
                />
              </label>
              <label>
                Intervalo mínimo (min)
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={schedIntervalMin}
                  onChange={(e) => setSchedIntervalMin(Number(e.target.value))}
                />
              </label>
            </div>
            <div className="work-grid">
              <label>
                Início (UTC)
                <input
                  type="time"
                  required
                  value={schedStartUtc}
                  onChange={(e) => setSchedStartUtc(e.target.value)}
                />
              </label>
              <label>
                Fim (UTC)
                <input
                  type="time"
                  required
                  value={schedEndUtc}
                  onChange={(e) => setSchedEndUtc(e.target.value)}
                />
              </label>
            </div>
            <label>
              <input
                type="checkbox"
                required
                checked={schedOptIn}
                onChange={(e) => setSchedOptIn(e.target.checked)}
              />{" "}
              Autorizo avaliar os sinais neste horário enquanto o aplicativo
              estiver aberto.
            </label>
            <button type="submit" className="button primary" disabled={busy}>
              <VisualIcon name="plus" />
              Salvar horário
            </button>
          </form>

          {proactSchedules && proactSchedules.schedules.length > 0 && (
            <div className="panel work-stack">
              <h4>Horários e histórico de execução</h4>
              {proactSchedules.schedules.map((sc) => (
                <div key={sc.scheduleId} className="panel">
                  <strong>{sc.label}</strong> · <code>{sc.status}</code> · UTC{" "}
                  {sc.windowStartUtc}–{sc.windowEndUtc} ·{" "}
                  <code>{sc.appClosedMode}</code>
                  <div className="work-actions">
                    <button
                      type="button"
                      className="button"
                      disabled={busy}
                      onClick={() =>
                        void runScoped(async (gen) => {
                          await client.proactivity.scheduleControl({
                            ...activeScope,
                            scheduleId: sc.scheduleId,
                            action: "trigger_window",
                            evaluatedAt: new Date().toISOString(),
                          });
                          if (!isCurrent(activeKey, gen)) return;
                          await refreshAll(activeScope, activeKey, gen);
                        })
                      }
                    >
                      Executar janela agora
                    </button>
                    <label className="cockpit-checkbox">
                      <input
                        type="checkbox"
                        checked={revokeScheduleId === sc.scheduleId}
                        onChange={(e) =>
                          setRevokeScheduleId(
                            e.target.checked ? sc.scheduleId : null,
                          )
                        }
                      />
                      Confirmo a revogação deste horário
                    </label>
                    <button
                      type="button"
                      className="button"
                      disabled={
                        busy ||
                        sc.status === "revoked" ||
                        revokeScheduleId !== sc.scheduleId
                      }
                      onClick={() =>
                        void runScoped(async (gen) => {
                          await client.proactivity.scheduleControl({
                            ...activeScope,
                            scheduleId: sc.scheduleId,
                            action: "revoke",
                            reason: "Revogado pelo usuário",
                            humanConfirmed: revokeScheduleId === sc.scheduleId,
                          });
                          if (!isCurrent(activeKey, gen)) return;
                          setRevokeScheduleId(null);
                          await refreshAll(activeScope, activeKey, gen);
                        })
                      }
                    >
                      Revogar horário
                    </button>
                  </div>
                </div>
              ))}
              {proactSchedules.runs.length > 0 && (
                <ul>
                  {proactSchedules.runs.map((r) => (
                    <li key={r.runId}>
                      <code>{r.state}</code> · janela {r.windowKey} · duplicata
                      suprimida={String(r.duplicateSuppressed)} · recuperado=
                      {String(r.recoveredAfterRestart)} — {r.detail}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
