import assert from "node:assert/strict";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { openCatalog } from "../src/catalog.ts";
import { createDirtyOverlayService } from "../src/dirty-overlay-service.ts";
import { createPlannerService } from "../src/planner-service.ts";
import {
  PlannerSupervisor,
  resolveExecutablePath,
} from "../src/planner-supervisor.ts";
import { resolveContainmentPath } from "../src/safe-path.ts";
import { createSessionGrantService } from "../src/session-grant-store.ts";
import { fixture, git } from "./fixtures/ipc-harness.ts";

test(
  "Convergência F0-F5 + regressões Gate B: F3 claims no compilador F2, promoção canônica preservada, overlay D+untracked, Arena pontuada e Proatividade",
  { timeout: 60_000 },
  async (t) => {
    const env = await fixture(t);
    const repo = await env.repository("convergence-repo");
    const restoreDir = join(env.root, "disposable-restore");

    await writeFile(join(repo, "README.md"), "# Convergência\n", "utf8");
    await writeFile(join(repo, "recreated.txt"), "versao-base\n", "utf8");
    git(repo, "add", ".");
    git(repo, "commit", "--quiet", "-m", "Base");

    // Stage deletion (`D `) then recreate an untracked file at the same path.
    git(repo, "rm", "--quiet", "--cached", "recreated.txt");
    await writeFile(
      join(repo, "recreated.txt"),
      "versao-nova-untracked\n",
      "utf8",
    );

    const client = env.start(env.dataDir, "completed");
    const added = await client.request("workspace.addLocal", { path: repo });
    const identity = await client.request("project.identity", {
      projectId: added.id,
    });
    const scope = identity.scope;

    // Dirty overlay treats staged-delete + untracked recreation as `added`.
    const overlay = await client.request("memory.overlayCapture", {
      ...scope,
      label: "Overlay D+untracked",
    });
    const recreatedEntry = overlay.files.find(
      (entry) => entry.path === "recreated.txt",
    );
    assert.ok(recreatedEntry);
    assert.equal(recreatedEntry.kind, "added");
    const verifiedOverlay = await client.request("memory.overlayVerify", {
      ...scope,
      overlayId: overlay.overlayId,
    });
    assert.equal(verifiedOverlay.intact, true);
    const reconstructed = await client.request("memory.overlayReconstruct", {
      ...scope,
      overlayId: overlay.overlayId,
      targetDir: restoreDir,
      disposableTargetConfirmed: true,
    });
    assert.ok(reconstructed.verifiedCount >= 1);

    // Human promotion preserves `canonical_verified` on both claimRecord and inboxReview.
    const captured = await client.request("context.capture", {
      projectId: added.id,
      paths: ["README.md"],
    });
    await client.request("context.index", {
      projectId: added.id,
      contextId: captured.contextId,
      force: true,
    });

    const canonicalClaim = await client.request("memory.claimRecord", {
      ...scope,
      requestId: "req-conv-canon-1",
      title: "Invariante F3 para F2",
      content: "Usar SQLite como fonte de verdade do binding.",
      author: "Autor",
      reason: "Teste de convergência",
      promoteCanonical: true,
      conflictKey: "binding-truth",
      conflictPolarity: "require",
      validFrom: "2026-11-01T00:00:00.000Z",
      validTo: null,
      knownAt: "2026-11-24T12:00:00.000Z",
      evidenceRef: null,
    });
    assert.equal(canonicalClaim.revisions[0]!.visibility, "canonical_verified");

    const inboxSubmitted = await client.request("memory.inboxSubmit", {
      ...scope,
      title: "Proposta canônica via Inbox",
      content: "Registrar evidência junto da promoção.",
      targetKind: "claim",
      originLabel: "revisao-local",
    });
    const inboxApproved = await client.request("memory.inboxReview", {
      ...scope,
      proposalId: inboxSubmitted.proposalId,
      decision: "approve",
      reviewer: "Autor",
      note: "Promovido na revisão",
      promoteCanonical: true,
      humanConfirmed: true,
    });
    assert.ok(inboxApproved.createdClaim);
    assert.equal(
      inboxApproved.createdClaim.revisions[0]!.visibility,
      "canonical_verified",
    );

    // Active F3 projected claims appear inside F2 compiler candidates.
    const compiled = await client.request("compiler.compile", {
      ...scope,
      objective: "Verificar invariante F3 no compilador",
      destinationId: "codex_mock",
      budgetBytes: 4096,
      contextId: captured.contextId,
    });
    assert.ok(
      compiled.localItems.some(
        (item) =>
          item.title.includes("Invariante F3 para F2") &&
          item.tier === "invariant_canonical",
      ),
    );
    assert.equal(compiled.publicManifest.recommendationSuspended, false);

    // Canonical contradiction in F3 suspends recommendation in F2.
    await client.request("memory.claimRecord", {
      ...scope,
      requestId: "req-conv-canon-conflict",
      title: "Regra conflitante F3",
      content: "Não usar SQLite como fonte primária.",
      author: "Autor",
      reason: "Testar suspensão por conflito",
      promoteCanonical: true,
      conflictKey: "binding-truth",
      conflictPolarity: "forbid",
      validFrom: "2026-11-01T00:00:00.000Z",
      validTo: null,
      knownAt: "2026-11-24T12:00:00.000Z",
      evidenceRef: null,
    });
    const compiledConflict = await client.request("compiler.compile", {
      ...scope,
      objective: "Verificar conflito F3 no compilador",
      destinationId: "codex_mock",
      budgetBytes: 4096,
      contextId: captured.contextId,
    });
    assert.equal(compiledConflict.publicManifest.recommendationSuspended, true);

    // db_only stays strictly denied on export preview even for non-secret text; secret findings trigger blocked preview.
    const dbOnlyExport = await client.request("memory.exportPreview", {
      ...scope,
      destinationId: "codex_mock",
      items: [
        {
          itemId: "item-db-only",
          title: "Privado db_only",
          visibility: "db_only",
          content: "Informacao restrita local.",
        },
      ],
    });
    assert.equal(dbOnlyExport.hardDenied, true);
    assert.equal(dbOnlyExport.eligible, false);

    // LPAC isolated backend and isolated_probe verifier remain hard-blocked (INV-07).
    const blockedPlan = await client.request("planner.planCreate", {
      ...scope,
      requestId: "req-conv-lpac-blocked",
      title: "Plano LPAC bloqueado",
      objective: "Confirmar bloqueio de codex_cli_isolated",
      operationKind: "agent_supervised",
      backendMode: "codex_cli_isolated",
      targetPaths: ["README.md"],
    });
    assert.equal(blockedPlan.status, "blocked");
    await assert.rejects(
      client.request("planner.grantIssue", {
        ...scope,
        planId: blockedPlan.planId,
        expectedBaseDigest: blockedPlan.baseDigest,
        backendMode: "codex_cli_isolated",
        allowedEffects: ["create_worktree", "run_agent"],
        humanConfirmed: true,
      }),
      /execution_backend_blocked/,
    );
    const blockedVerifier = await client.request("planner.verifierDefine", {
      ...scope,
      definitionId: "verif-isolated-blocked",
      label: "Probe isolado",
      argv: [process.execPath, "--version"],
      cwdRelative: ".",
      envWhitelist: [],
      timeoutMs: 5000,
      privilegeProfile: "isolated_probe",
    });
    await client.request("planner.verifierApprove", {
      ...scope,
      definitionId: blockedVerifier.definitionId,
      expectedDefinitionDigest: blockedVerifier.definitionDigest,
      reviewer: "Autor",
      humanConfirmed: true,
    });
    await assert.rejects(
      client.request("planner.verifierRun", {
        ...scope,
        requestId: "req-conv-verif-blocked",
        definitionId: blockedVerifier.definitionId,
        expectedDefinitionDigest: blockedVerifier.definitionDigest,
      }),
      /execution_backend_blocked/,
    );

    // Arena with punctuated hypothesisId generates valid hashed requestIds and blocks re-run after review.
    const session = await client.request("arena.sessionCreate", {
      ...scope,
      requestId: "req-arena-conv-1",
      title: "Arena pontuada",
      objective: "Comparar hipóteses com IDs pontuados",
      backendMode: "mock_supervised",
      humanConfirmed: true,
      criteria: {
        sharedObjective: "Comparar saídas",
        items: [{ criterionId: "corr", label: "Corretude", weight: 1 }],
      },
      hypotheses: [
        {
          hypothesisId: "hyp.alpha:v1",
          label: "Alfa",
          summary: "Cria a.txt",
          targetPaths: ["a.txt"],
          proposedEdits: [{ path: "a.txt", action: "create", content: "A\n" }],
          mockBehavior: "complete",
        },
        {
          hypothesisId: "hyp.beta:v2",
          label: "Beta",
          summary: "Cria b.txt",
          targetPaths: ["b.txt"],
          proposedEdits: [{ path: "b.txt", action: "create", content: "B\n" }],
          mockBehavior: "complete",
        },
      ],
    });
    const ran = await client.request("arena.sessionRun", {
      ...scope,
      sessionId: session.sessionId,
      humanConfirmed: true,
    });
    assert.equal(ran.status, "ready_for_review");
    const reviewed = await client.request("arena.sessionReview", {
      ...scope,
      sessionId: session.sessionId,
      requestId: "req-arena-conv-rev",
      outcome: "winner_selected",
      winnerHypothesisId: "hyp.alpha:v1",
      reviewer: "Autor",
      rationale: "Alfa vencedora",
      reviewedHypothesisIds: ["hyp.alpha:v1", "hyp.beta:v2"],
      criterionScores: [
        { hypothesisId: "hyp.alpha:v1", criterionId: "corr", score: 9 },
        { hypothesisId: "hyp.beta:v2", criterionId: "corr", score: 6 },
      ],
      evidenceRefs: ran.hypotheses
        .map((h) => h.diffDigest)
        .filter((d): d is string => Boolean(d)),
      humanConfirmed: true,
    });
    assert.equal(reviewed.status, "reviewed");
    assert.equal(reviewed.appliedToLocal, false);

    await assert.rejects(
      client.request("arena.sessionRun", {
        ...scope,
        sessionId: session.sessionId,
        humanConfirmed: true,
      }),
      /arena_session_invalidated/,
    );

    // Proactivity evaluates passive signals, reactivates expired snooze, and enforces disabled_deferred.
    const evalRes = await client.request("proactivity.evaluate", scope);
    assert.ok(evalRes.suggestions.length >= 1);
    const firstSuggestion = evalRes.suggestions[0]!;
    assert.equal(firstSuggestion.autoExecutable, false);
    await client.request("proactivity.suggestionRespond", {
      ...scope,
      suggestionId: firstSuggestion.suggestionId,
      action: "snooze",
      snoozeUntil: "2020-01-01T00:00:00.000Z",
    });
    const afterExpiry = await client.request("proactivity.evaluate", scope);
    const reactivated = afterExpiry.suggestions.find(
      (s) => s.suggestionId === firstSuggestion.suggestionId,
    );
    assert.ok(reactivated);
    assert.equal(reactivated.status, "active");

    const schedule = await client.request("proactivity.scheduleUpsert", {
      ...scope,
      label: "Janela convergente",
      optInConfirmed: true,
      windowStartUtc: "00:00",
      windowEndUtc: "23:59",
      allowedDaysUtc: [0, 1, 2, 3, 4, 5, 6],
      minIntervalMinutes: 30,
      appClosedMode: "disabled_deferred",
      runWhenAppClosed: false,
    });
    assert.equal(schedule.appClosedMode, "disabled_deferred");
    assert.equal(schedule.optInActive, true);

    await client.close();
    await rm(restoreDir, { recursive: true, force: true });
  },
);

test(
  "PlannerSupervisor drena saída >80 KiB sem deadlock e sanitiza variáveis secretas de ambiente",
  { timeout: 60_000 },
  async (t) => {
    const env = await fixture(t);
    const repo = await env.repository("pipe-drain-repo");
    await writeFile(join(repo, "app.txt"), "base\n", "utf8");
    git(repo, "add", ".");
    git(repo, "commit", "--quiet", "-m", "Base");

    const client = env.start();
    const added = await client.request("workspace.addLocal", { path: repo });
    const identity = await client.request("project.identity", {
      projectId: added.id,
    });
    const scope = identity.scope;
    await client.close();

    const directCatalog = openCatalog(env.dataDir);
    const withCatalog = <T>(op: (store: typeof directCatalog) => T): T =>
      op(directCatalog);
    const grants = createSessionGrantService({ withCatalog });
    const dirtyOverlay = createDirtyOverlayService({
      withCatalog,
      contextOptions: () => ({
        signal: new AbortController().signal,
        protectedRoots: [env.dataDir],
        exclusions: [],
      }),
      dataDir: env.dataDir,
    });

    const supervisor = new PlannerSupervisor({
      withCatalog,
      grants,
      dataDir: env.dataDir,
      mcpEntry: "mcp-stdio.ts",
      env: {
        ...process.env,
        OPENAI_API_KEY: "sk-canary-should-not-leak",
        GH_TOKEN: "ghp_canary_should_not_leak",
        AWS_SECRET_ACCESS_KEY: "aws-canary-should-not-leak",
        CUSTOM_SAFE_FLAG: "kept",
      },
      protectedRoots: () => [env.dataDir, repo],
    });

    try {
      const planner = createPlannerService({
        withCatalog,
        dirtyOverlayService: dirtyOverlay,
        supervisor,
        protectedRoots: () => [env.dataDir, repo],
      });

      const plan = await planner.planCreate({
        ...scope,
        requestId: "req-pipe-plan",
        title: "Drenagem >80KiB",
        objective: "Garantir ausência de deadlock em pipes e leak de env",
        operationKind: "worktree_edit",
        backendMode: "local_process_job",
        targetPaths: ["app.txt"],
      });
      const grant = await planner.grantIssue({
        ...scope,
        planId: plan.planId,
        expectedBaseDigest: plan.baseDigest,
        backendMode: "local_process_job",
        allowedEffects: ["create_worktree", "write_worktree", "run_agent"],
        humanConfirmed: true,
      });

      const script = [
        "const fs = require('node:fs');",
        "const leaked = ['OPENAI_API_KEY','GH_TOKEN','AWS_SECRET_ACCESS_KEY'].filter((k) => Boolean(process.env[k]));",
        "if (leaked.length) { console.error('LEAKED:' + leaked.join(',')); process.exit(42); }",
        "process.stdout.write('X'.repeat(50 * 1024));",
        "process.stderr.write('Y'.repeat(40 * 1024));",
        "fs.writeFileSync('env-check.txt', 'safe:' + (process.env.CUSTOM_SAFE_FLAG || 'missing'));",
      ].join(" ");

      const exec = await planner.executionStart({
        ...scope,
        requestId: "req-pipe-start",
        planId: plan.planId,
        grantId: grant.grantId,
        expectedBaseDigest: plan.baseDigest,
        commandArgv: [process.execPath, "-e", script],
      });
      await supervisor.waitForCompletion(scope, exec.executionId);

      const finalExec = directCatalog.f4.getExecution(scope, exec.executionId)!;
      assert.equal(finalExec.state, "completed");

      const events = planner.executionEvents(scope, exec.executionId, 0);
      assert.ok(
        events.events.some(
          (ev) => ev.type === "message" && ev.summary.includes("stdout:"),
        ),
      );
      assert.ok(
        events.events.some(
          (ev) => ev.type === "message" && ev.summary.includes("stderr:"),
        ),
      );
      await planner.worktreeCleanup({
        ...scope,
        executionId: exec.executionId,
        humanConfirmed: true,
      });
    } finally {
      await supervisor.close();
      directCatalog.close();
    }
  },
);

test(
  "Gate F: contenção de symlinks/junctions/ADS, bloqueio .cmd/.bat, redação db_only no compilador e bloqueio de reexecução na Arena",
  { timeout: 60_000 },
  async (t) => {
    const env = await fixture(t);
    const repo = await env.repository("gate-f-security");
    const outsideDir = join(env.root, "outside-target");
    await mkdir(outsideDir, { recursive: true });
    await writeFile(join(repo, "app.txt"), "base\n", "utf8");
    git(repo, "add", ".");
    git(repo, "commit", "--quiet", "-m", "Base Gate F");

    // 1. resolveExecutablePath rejeita scripts .cmd / .bat.
    await assert.rejects(
      resolveExecutablePath("malicious.cmd", process.env),
      /planner_invalid_input/,
    );
    await assert.rejects(
      resolveExecutablePath("C:\\tools\\evil.BAT", process.env),
      /planner_invalid_input/,
    );

    // 2. resolveContainmentPath rejeita ADS (:) e junction intermediária.
    assert.throws(
      () =>
        resolveContainmentPath(
          repo,
          "app.txt:hidden_ads",
          () => new Error("containment_blocked"),
        ),
      /containment_blocked/,
    );
    const junctionPath = join(repo, "linked-dir");
    await symlink(outsideDir, junctionPath, "junction");
    assert.throws(
      () =>
        resolveContainmentPath(
          repo,
          join("linked-dir", "escape.txt"),
          () => new Error("containment_blocked"),
        ),
      /containment_blocked/,
    );
    await rm(junctionPath, { recursive: true, force: true });

    // 3. Compilador redige claims db_only conflitantes e Arena bloqueia reexecução após ready_for_review.
    const client = env.start(env.dataDir, "completed");
    const added = await client.request("workspace.addLocal", { path: repo });
    const identity = await client.request("project.identity", {
      projectId: added.id,
    });
    const scope = identity.scope;

    await writeFile(join(repo, "dirty.txt"), "sujo\n", "utf8");
    const overlay = await client.request("memory.overlayCapture", {
      ...scope,
      label: "Gate F overlay",
    });
    const linkTarget = join(env.root, "overlay-junction-target");
    await symlink(outsideDir, linkTarget, "junction");
    await assert.rejects(
      client.request("memory.overlayReconstruct", {
        ...scope,
        overlayId: overlay.overlayId,
        targetDir: linkTarget,
        disposableTargetConfirmed: true,
      }),
      /overlay_unsafe_target/,
    );

    const secretKey = "segredo-privado-db-only-gatef";
    await client.request("memory.claimRecord", {
      ...scope,
      requestId: "req-claim-pub-gatef",
      title: "Contrato Público",
      content: "Usar porta 3000",
      visibility: "local_only",
      author: "Autor",
      reason: "Regra pública",
      promoteCanonical: true,
      conflictKey: secretKey,
      conflictPolarity: "require",
      validFrom: "2026-01-01T00:00:00.000Z",
      knownAt: "2026-01-01T00:00:00.000Z",
    });
    await client.request("memory.claimRecord", {
      ...scope,
      requestId: "req-claim-priv-gatef",
      title: "Restrição Interna Secreta",
      content: "Segredo confidencial token-db-only",
      visibility: "db_only",
      author: "Autor",
      reason: "Sigilo absoluto",
      promoteCanonical: true,
      conflictKey: secretKey,
      conflictPolarity: "forbid",
      validFrom: "2026-01-01T00:00:00.000Z",
      knownAt: "2026-01-02T00:00:00.000Z",
    });

    const compiled = await client.request("compiler.compile", {
      ...scope,
      objective: "Compilar contexto com conflito privado oculto",
      destinationId: "codex_mock",
      budgetBytes: 8192,
    });
    assert.equal(compiled.publicManifest.recommendationSuspended, true);
    assert.ok(compiled.publicManifest.conflicts.some((c) => c.blocking));
    assert.ok(!JSON.stringify(compiled.publicManifest).includes(secretKey));
    assert.ok(
      !JSON.stringify(compiled.publicManifest).includes(
        "Restrição Interna Secreta",
      ),
    );

    const session = await client.request("arena.sessionCreate", {
      ...scope,
      requestId: "req-arena-gatef",
      title: "Gate F Arena",
      objective: "Impedir reexecucao",
      backendMode: "mock_supervised",
      humanConfirmed: true,
      criteria: {
        sharedObjective: "Comparar",
        items: [{ criterionId: "c1", label: "Qualidade", weight: 1 }],
      },
      hypotheses: [
        {
          hypothesisId: "ha",
          label: "A",
          summary: "A",
          targetPaths: ["a.txt"],
          proposedEdits: [{ path: "a.txt", action: "create", content: "A\n" }],
          mockBehavior: "complete",
        },
        {
          hypothesisId: "hb",
          label: "B",
          summary: "B",
          targetPaths: ["b.txt"],
          proposedEdits: [{ path: "b.txt", action: "create", content: "B\n" }],
          mockBehavior: "complete",
        },
      ],
    });
    const ran = await client.request("arena.sessionRun", {
      ...scope,
      sessionId: session.sessionId,
      humanConfirmed: true,
    });
    assert.equal(ran.status, "ready_for_review");
    await assert.rejects(
      client.request("arena.sessionRun", {
        ...scope,
        sessionId: session.sessionId,
        humanConfirmed: true,
      }),
      /arena_session_invalidated/,
    );
  },
);
