import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import { cp, writeFile } from "node:fs/promises";
import { fixture, git } from "./fixtures/ipc-harness.ts";
import { prepareLegacySidecarRuntime } from "./fixtures/f1-legacy-catalog.ts";

test("E16 • catálogo 9a48988 reabre com vínculo, tarefa, fonte e justificativa", async (t) => {
  const env = await fixture(t);
  const { entry } = await prepareLegacySidecarRuntime(
    join(env.root, "baseline"),
    "9a489888fa45ebff56a2a9d8a2c6cd45fb29e34d",
  );
  const repo = await env.repository("Invoice");
  await writeFile(join(repo, "api.ts"), 'export const amountUnit = "cents";\n');
  git(repo, "add", ".");
  git(repo, "commit", "-qm", "base");
  const original = join(env.root, "original");
  const old = env.start(original, undefined, { entry });
  const { id: projectId } = await old.request("workspace.addLocal", {
    path: repo,
  });
  const { scope } = await old.request("project.identity", { projectId });
  const capture = await old.request("context.capture", {
    projectId,
    paths: ["api.ts"],
  });
  const file = capture.entries[0]!;
  assert(file.outcome === "included");
  await old.request("decision.record", {
    ...scope,
    requestId: "fixture-flow-v1",
    assertionId: null,
    expectedRevision: 0,
    content: "Valores em centavos",
    author: "Local",
    reason: "Contrato v1",
    humanConfirmed: true,
    promoteCanonical: true,
    evidence: {
      contextId: capture.contextId,
      path: file.path,
      sha256: file.sha256,
      chunk: 0,
    },
  });
  const decisions = await old.request("decision.list", scope);
  assert(decisions.active);
  const before = await old.request("decision.get", {
    ...scope,
    assertionId: decisions.active.assertionId,
  });
  await old.request("task.create", {
    projectId,
    taskId: "fixture-flow-task",
    title: "Verificar API",
    objective: "Preservar precisão",
    source: null,
  });
  const tasks = await old.request("task.list", { projectId, before: null });
  const catalog = await old.request("workspace.list");
  await old.close();
  await cp(original, env.dataDir, { recursive: true });
  for (let i = 0; i < 2; i++) {
    const current = env.start();
    assert.deepEqual(await current.request("workspace.list"), catalog);
    assert.deepEqual(
      (await current.request("project.identity", { projectId })).scope,
      scope,
    );
    assert.deepEqual(
      await current.request("task.list", { projectId, before: null }),
      tasks,
    );
    assert.deepEqual(await current.request("decision.list", scope), decisions);
    const after: typeof before = await current.request("decision.get", {
      ...scope,
      assertionId: decisions.active.assertionId,
    });
    assert.equal(after.revisions[0]?.reason, "Contrato v1");
    assert.deepEqual(
      after.revisions,
      before.revisions.map((revision) => ({
        ...revision,
        reason: "Contrato v1",
      })),
    );
    await current.close();
  }
});
