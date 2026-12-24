import { activeLocale, t as tr } from "../locale/index.ts";
import type {
  ProjectIdentityResult,
  ProjectRecord,
  ResumeSummary,
  TimelineResult,
} from "@laplace/contracts";
import type { GraphData, GraphEdge, GraphNode } from "./model";

const dateTime = new Intl.DateTimeFormat(activeLocale, {
  dateStyle: "short",
  timeStyle: "short",
});

function formatObservation(iso: string) {
  return dateTime.format(new Date(iso));
}

const proofCoverage = {
  full: tr("Integral"),
  partial: tr("Parcial"),
  none: tr("Ausente"),
} as const;

export function projectGraph(
  project: ProjectRecord,
  identity: ProjectIdentityResult | null,
  resume: ResumeSummary | null,
  timeline?: TimelineResult | null,
): GraphData | undefined {
  if (
    !identity ||
    !resume ||
    identity.legacyProjectId !== project.id ||
    resume.root !== project.root ||
    resume.scope.projectId !== identity.scope.projectId ||
    resume.scope.bindingId !== identity.scope.bindingId ||
    resume.scope.worktreeId !== identity.scope.worktreeId
  )
    return;

  const scope = resume.scope;
  const nodes: GraphNode[] = [
    {
      id: "project",
      kind: "project",
      label: project.name,
      x: 0,
      y: 0,
      target: "overview",
      facts: [
        { label: "Checkout", value: resume.root, mono: true },
        { label: "Worktree", value: scope.worktreeId, mono: true },
        { label: tr("Leitura"), value: formatObservation(resume.computedAt) },
      ],
    },
  ];
  const edges: GraphEdge[] = [];
  const observed = resume.observation.observation;
  if (observed) {
    nodes.push({
      id: "git",
      kind: "git",
      label: observed.branch ?? tr("HEAD destacado"),
      x: -270,
      y: -133,
      target: "working",
      facts: [
        {
          label: tr("Origem"),
          value:
            resume.observation.state === "cached"
              ? tr("Cache Git")
              : tr("Observação Git"),
        },
        {
          label: tr("Observado em"),
          value: formatObservation(observed.observedAt),
        },
        { label: "HEAD", value: observed.head ?? tr("Sem commit"), mono: true },
      ],
    });
    edges.push({
      id: "project-git",
      from: "project",
      to: "git",
      label: tr("tem leitura Git"),
      origin: tr("Observação do checkout vinculada na F1"),
    });
  }

  const decision = resume.memory.decision;
  const evidence = decision?.evidence;
  const ref = evidence?.ref;
  const decisionHere = decision?.projectId === scope.projectId;
  const sourceHere = decisionHere && ref?.projectId === scope.projectId;
  if (decisionHere && decision) {
    nodes.push({
      id: "decision",
      kind: "decision",
      label: tr("Decisão vigente"),
      description: decision.content,
      x: 276,
      y: -130,
      target: "overview",
      facts: [
        {
          label: tr("Autoridade"),
          value:
            decision.visibility === "canonical_verified"
              ? tr("Canônica verificada")
              : tr("Decisão local"),
        },
        { label: tr("Autor"), value: decision.author },
        { label: tr("Revisão"), value: String(decision.revision) },
        {
          label: tr("Registrada em"),
          value: formatObservation(decision.recordedAt),
        },
        {
          label: tr("Prova"),
          value:
            evidence?.state === "verified" && sourceHere
              ? tr("Vinculada")
              : tr("Lacuna de evidência"),
        },
      ],
    });
    edges.push({
      id: "project-decision",
      from: "project",
      to: "decision",
      label: tr("tem decisão"),
      origin: tr("Decisão humana selecionada para este vínculo"),
    });
  }
  if (sourceHere && ref && evidence) {
    nodes.push({
      id: "source",
      kind: "source",
      label: ref.path,
      x: 310,
      y: 126,
      target: evidence.state === "verified" ? "source" : undefined,
      facts: [
        {
          label: tr("Origem"),
          value:
            evidence.sourceOrigin === "context_search"
              ? tr("Índice C02")
              : evidence.sourceOrigin === "context_capture"
                ? tr("Captura C01")
                : tr("Origem indisponível"),
        },
        { label: tr("Cobertura"), value: proofCoverage[evidence.coverage] },
        {
          label: tr("Disponibilidade"),
          value:
            evidence.state === "verified"
              ? tr("Preservada na última leitura")
              : tr("Lacuna na última leitura"),
        },
        { label: tr("Captura"), value: ref.contextId, mono: true },
        ...(evidence.capturedAt
          ? [
              {
                label: tr("Capturada em"),
                value: formatObservation(evidence.capturedAt),
              },
            ]
          : []),
        { label: "SHA-256", value: ref.sha256, mono: true },
      ],
    });
    edges.push({
      id: "decision-source",
      from: "decision",
      to: "source",
      label: "referencia",
      origin: tr("Vínculo de evidência da revisão da decisão"),
    });
  }
  const capture = resume.activity.lastCapture;
  if (capture?.projectId === scope.projectId) {
    nodes.push({
      id: "capture",
      kind: "capture",
      label: tr("Última captura"),
      x: -88,
      y: 168,
      target: "context",
      facts: [
        { label: tr("Origem"), value: tr("Catálogo de capturas C01") },
        { label: tr("Captura"), value: capture.contextId, mono: true },
        {
          label: tr("Concluída em"),
          value: formatObservation(capture.completedAt),
        },
        {
          label: tr("Cobertura"),
          value:
            capture.status === "invalidated"
              ? tr("Invalidada")
              : tr(
                  "{0} incluídas · {1} omitidas",
                  capture.included,
                  capture.omitted,
                ),
        },
      ],
    });
    edges.push({
      id: "project-capture",
      from: "project",
      to: "capture",
      label: tr("tem captura"),
      origin: tr("Última captura registrada para o checkout"),
    });
    if (sourceHere && ref?.contextId === capture.contextId)
      edges.push({
        id: "capture-source",
        from: "capture",
        to: "source",
        label: tr("contém a fonte"),
        origin: tr("Identificador da captura na referência de evidência"),
      });
  }
  const execution = resume.activity.lastExecution;
  if (execution?.projectId === scope.projectId) {
    nodes.push({
      id: "task",
      kind: "task",
      label: tr("Tentativa simulada"),
      x: -303,
      y: 87,
      target: "tasks",
      facts: [
        { label: tr("Origem"), value: tr("Registro legado · execução Mock") },
        { label: tr("Estado"), value: execution.state },
        {
          label: tr("Registrada em"),
          value: formatObservation(execution.recordedAt),
        },
        { label: tr("Tentativa"), value: execution.executionId, mono: true },
      ],
    });
    edges.push({
      id: "project-task",
      from: "project",
      to: "task",
      label: tr("tem registro"),
      origin: tr("Última tentativa simulada do checkout"),
    });
  }
  const sameScope =
    timeline &&
    timeline.scope.projectId === scope.projectId &&
    timeline.scope.bindingId === scope.bindingId &&
    timeline.scope.worktreeId === scope.worktreeId;
  if (sameScope) {
    const claimNodeIds = new Map<string, string>();
    timeline.claims.forEach((entry, index) => {
      const claimNodeId = `claim:${entry.claimId}`;
      const rev = entry.revision;
      claimNodeIds.set(entry.claimId, claimNodeId);
      claimNodeIds.set(rev.revisionId, claimNodeId);
      const angle =
        (index / Math.max(1, timeline.claims.length)) * Math.PI * 1.4 - 0.7;
      const radius = 340 + (index % 2) * 56;
      const x = Math.round(Math.cos(angle) * radius);
      const y = Math.round(Math.sin(angle) * radius);
      nodes.push({
        id: claimNodeId,
        kind: "claim",
        label: entry.title,
        x,
        y,
        target: "memory",
        description: rev.content,
        facts: [
          {
            label: tr("Autoridade"),
            value:
              rev.authority === "human_promoted"
                ? tr("Promovida canônica")
                : "Local confirmada",
          },
          { label: tr("Visibilidade"), value: rev.visibility },
          {
            label: tr("Vigência desde"),
            value: formatObservation(rev.validFrom),
          },
          {
            label: tr("Registro em"),
            value: formatObservation(rev.knownFrom),
          },
          {
            label: tr("Evidência"),
            value:
              entry.resolvedEvidence.state === "verified"
                ? `Verificada (${entry.resolvedEvidence.source})`
                : entry.resolvedEvidence.state === "gap"
                  ? `Lacuna: ${entry.resolvedEvidence.gapReason ?? tr("indisponível")}`
                  : tr("Sem anexo"),
          },
          { label: tr("Revisão"), value: rev.revisionId, mono: true },
        ],
      });
      edges.push({
        id: `project-${claimNodeId}`,
        from: "project",
        to: claimNodeId,
        label:
          rev.authority === "human_promoted"
            ? tr("afirmação canônica")
            : tr("afirmação local"),
        origin: tr("Catálogo bitemporal F3"),
      });
      if (rev.evidenceRef?.kind === "pin") {
        const pinNodeId = `pin:${rev.evidenceRef.pinId}`;
        if (!nodes.some((item) => item.id === pinNodeId)) {
          nodes.push({
            id: pinNodeId,
            kind: "pin",
            label: `Pin ${rev.evidenceRef.pinId.slice(0, 8)}`,
            x: x + 92,
            y: y + 48,
            target: "memory",
            facts: [
              {
                label: tr("Pin CAS"),
                value: rev.evidenceRef.pinId,
                mono: true,
              },
              ...(entry.resolvedEvidence.digest
                ? [
                    {
                      label: "SHA-256",
                      value: entry.resolvedEvidence.digest,
                      mono: true,
                    },
                  ]
                : []),
              {
                label: tr("Estado"),
                value:
                  entry.resolvedEvidence.state === "verified"
                    ? tr("Íntegro")
                    : (entry.resolvedEvidence.gapReason ?? tr("Lacuna")),
              },
            ],
          });
        }
        edges.push({
          id: `${claimNodeId}-${pinNodeId}`,
          from: claimNodeId,
          to: pinNodeId,
          label: tr("lastreada por"),
          origin: tr("Anexo CAS F3"),
        });
      } else if (rev.evidenceRef?.kind === "context_excerpt") {
        const excerptNodeId = `excerpt:${rev.evidenceRef.contextId}:${rev.evidenceRef.chunk}`;
        if (!nodes.some((item) => item.id === excerptNodeId)) {
          nodes.push({
            id: excerptNodeId,
            kind: "source",
            label: rev.evidenceRef.path,
            x: x + 92,
            y: y + 48,
            target: "memory",
            facts: [
              {
                label: tr("Captura"),
                value: rev.evidenceRef.contextId,
                mono: true,
              },
              { label: "SHA-256", value: rev.evidenceRef.sha256, mono: true },
              {
                label: tr("Estado"),
                value:
                  entry.resolvedEvidence.state === "verified"
                    ? tr("Íntegro")
                    : (entry.resolvedEvidence.gapReason ?? tr("Lacuna")),
              },
            ],
          });
        }
        edges.push({
          id: `${claimNodeId}-${excerptNodeId}`,
          from: claimNodeId,
          to: excerptNodeId,
          label: tr("cita trecho"),
          origin: tr("Trecho preservado F3"),
        });
      }
    });
    const signalOriginLabels: Record<string, string> = {
      confirmed_link: tr("Vínculo confirmado"),
      objective_drift: tr("Alerta de desvio"),
      inference: tr("Inferência rastreada"),
      verifier_signal: tr("Sinal de verificador"),
    };
    timeline.edges.forEach((rel) => {
      const fromNode = claimNodeIds.get(rel.fromId);
      const toNode = claimNodeIds.get(rel.toId);
      if (fromNode && toNode && fromNode !== toNode) {
        edges.push({
          id: `rel:${rel.relationId}`,
          from: fromNode,
          to: toNode,
          label: rel.kind,
          origin: `${signalOriginLabels[rel.signalKind] ?? rel.signalKind} · ${rel.rationale}`,
        });
      }
    });
  }
  return { scope: { kind: "project", label: project.name }, nodes, edges };
}
