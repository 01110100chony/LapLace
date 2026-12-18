import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  ProjectIdentityResult,
  ProjectRecord,
  ResumeSummary,
  TimelineResult,
} from "@laplace/contracts";
import { nodeKinds } from "../src/graph/model.ts";
import { projectGraph } from "../src/graph/projectGraph.ts";

const projectId = "1".repeat(64);
const bindingId = "2".repeat(64);
const worktreeId = "3".repeat(64);
const claimId = "5".repeat(64);
const claim2Id = "6".repeat(64);
const pinId = "7".repeat(64);
const rev1Id = "8".repeat(64);
const rev2Id = "9".repeat(64);
const sha256 = "a".repeat(64);

const scope = { projectId, bindingId, worktreeId };

const project: ProjectRecord = {
  id: projectId,
  name: "LapLace Test",
  root: "C:\\Repo",
};

const identity: ProjectIdentityResult = {
  scope,
  legacyProjectId: projectId,
  root: "C:\\Repo",
  verification: "verified",
  requiresConfirmation: false,
  worktrees: [],
  candidates: [],
};

const resume: ResumeSummary = {
  scope,
  projectName: "LapLace Test",
  root: "C:\\Repo",
  verification: "verified",
  computedAt: "2026-11-24T12:00:00.000Z",
  observation: {
    state: "fresh",
    attemptedAt: "2026-11-24T12:00:00.000Z",
    gap: null,
    observation: {
      branch: "main",
      head: "b".repeat(40),
      observedAt: "2026-11-24T12:00:00.000Z",
      changes: { staged: 0, unstaged: 0, untracked: 0, conflicted: 0 },
      source: "git.status",
      summaryVersion: 1,
    },
  },
  memory: { state: "empty", decision: null, conflicts: [] },
  activity: { lastCapture: null, lastExecution: null },
  nextAction: {
    advisory: true,
    kind: "record_decision",
    label: "Registrar decisão",
    rationale: "Nenhuma decisão registrada ainda.",
    blockedByConflict: false,
  },
};

test("nodeKinds inclui os novos tipos claim, pin e hypothesis", () => {
  assert.equal(nodeKinds.claim.label, "Afirmação");
  assert.equal(nodeKinds.pin.label, "Pin CAS");
  assert.equal(nodeKinds.hypothesis.label, "Hipótese");
});

test("projectGraph projeta afirmações F3, pins CAS e arestas do mesmo escopo e ignora escopo cruzado", () => {
  const timeline: TimelineResult = {
    scope,
    knownAt: "2026-11-24T12:00:00.000Z",
    validAt: null,
    claims: [
      {
        claimId,
        title: "Invariante F3",
        revision: {
          revisionId: rev1Id,
          claimId,
          segmentSeq: 1,
          txSeq: 1,
          content: "SQLite governa o binding.",
          author: "Autor",
          reason: "Prova inicial",
          authority: "human_promoted",
          visibility: "canonical_verified",
          conflictKey: null,
          conflictPolarity: null,
          validFrom: "2026-11-01T00:00:00.000Z",
          validTo: null,
          knownFrom: "2026-11-01T00:00:00.000Z",
          knownTo: null,
          supersedesRevisionId: null,
          evidenceRef: { kind: "pin", pinId },
          recordedAt: "2026-11-01T00:00:00.000Z",
        },
        resolvedEvidence: {
          state: "verified",
          source: "cas_pin",
          digest: sha256,
          gapReason: null,
          textPreview: "Prova CAS",
        },
      },
      {
        claimId: claim2Id,
        title: "Nota complementar",
        revision: {
          revisionId: rev2Id,
          claimId: claim2Id,
          segmentSeq: 1,
          txSeq: 2,
          content: "Manter histórico imutável.",
          author: "Autor",
          reason: "Complemento",
          authority: "human_local",
          visibility: "local_only",
          conflictKey: null,
          conflictPolarity: null,
          validFrom: "2026-11-02T00:00:00.000Z",
          validTo: null,
          knownFrom: "2026-11-02T00:00:00.000Z",
          knownTo: null,
          supersedesRevisionId: null,
          evidenceRef: null,
          recordedAt: "2026-11-02T00:00:00.000Z",
        },
        resolvedEvidence: {
          state: "none",
          source: "none",
          digest: null,
          gapReason: null,
          textPreview: null,
        },
      },
    ],
    edges: [
      {
        relationId: "rel-1",
        scope,
        fromId: claimId,
        toId: claim2Id,
        kind: "supports",
        signalKind: "confirmed_link",
        rationale: "Sustenta a continuidade",
        author: "Autor",
        knownAt: "2026-11-03T00:00:00.000Z",
      },
    ],
    signals: [],
    conflicts: [],
  };

  const graph = projectGraph(project, identity, resume, timeline);
  assert.ok(graph);
  assert.ok(
    graph.nodes.some(
      (n) => n.id === `claim:${claimId}` && n.target === "memory",
    ),
  );
  assert.ok(
    graph.nodes.some((n) => n.id === `pin:${pinId}` && n.kind === "pin"),
  );
  assert.ok(
    graph.edges.some(
      (e) =>
        e.id === "rel:rel-1" &&
        e.from === `claim:${claimId}` &&
        e.to === `claim:${claim2Id}` &&
        /Vínculo confirmado/.test(e.origin),
    ),
  );

  // Cross-scope timeline must be rejected silently by projectGraph.
  const foreignTimeline: TimelineResult = {
    ...timeline,
    scope: {
      projectId: "f".repeat(64),
      bindingId: "f".repeat(64),
      worktreeId: "f".repeat(64),
    },
  };
  const isolated = projectGraph(project, identity, resume, foreignTimeline);
  assert.ok(isolated);
  assert.equal(
    isolated.nodes.some((n) => n.kind === "claim" || n.kind === "pin"),
    false,
  );
});
