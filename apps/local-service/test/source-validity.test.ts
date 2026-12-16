import assert from "node:assert/strict";
import { writeFile, rename, unlink } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { fixture, git } from "./fixtures/ipc-harness.ts";

test("A fonte muda entre prévia, aprovação e entrega, inclusive após reinício", async (t) => {
  const env = await fixture(t);
  const root = await env.repository("units");
  const file = join(root, "api.ts");
  const original = 'export const unit = "centavos";\n';
  await writeFile(file, original);
  git(root, "add", "api.ts");
  git(root, "commit", "-qm", "units");
  let client = env.start(env.dataDir);
  const project = await client.request("workspace.addLocal", { path: root });
  const { scope } = await client.request("project.identity", {
    projectId: project.id,
  });
  const capture = async () => {
    const snap = await client.request("context.capture", {
      projectId: project.id,
      paths: ["api.ts"],
    });
    const entry = snap.entries[0];
    assert.ok(entry?.outcome === "included");
    return {
      contextId: snap.contextId,
      path: entry.path,
      chunk: 0,
      sha256: entry.sha256,
    };
  };
  const evidence = await capture();
  const decision = await client.request("decision.record", {
    ...scope,
    requestId: "review-units-0001",
    assertionId: null,
    expectedRevision: 0,
    content: "A API aceita valores em centavos.",
    author: "Engenharia",
    reason: "Contrato",
    humanConfirmed: true,
    promoteCanonical: true,
    evidence,
  });
  const compile = () =>
    client.request("compiler.compile", {
      ...scope,
      objective: "Conferir contrato da API",
      destinationId: "codex_mock",
      budgetBytes: 8192,
    });
  const preview = await compile();
  assert.equal(preview.publicManifest.status, "ready");
  const auth = {
    ...scope,
    sessionId: "review-session",
    destinationId: "codex_mock",
    manifestDigest: preview.manifestDigest,
    policyVersion: preview.publicManifest.policyVersion,
  };
  const approve = () =>
    client.request("compiler.grantIssue", {
      ...auth,
      allowedOperations: ["package", "read", "summary"],
      humanConfirmed: true,
    });
  const grant = await approve();
  const deliver = () =>
    client.request("compiler.packageExport", {
      ...auth,
      grantId: grant.grantId,
      includeHandoff: false,
    });
  assert.ok((await deliver()).contextPackage.items.length);
  await client.close();
  await writeFile(file, original.replace("centavos", "reais"));
  client = env.start(env.dataDir);
  await assert.rejects(
    client.request("compiler.mcpCall", {
      ...auth,
      grantId: grant.grantId,
      method: "summary",
    }),
    { message: "codex_selection_invalid" },
  );
  await assert.rejects(deliver(), { message: "codex_selection_invalid" });
  await assert.rejects(approve(), { message: "codex_selection_invalid" });
  assert.equal((await compile()).publicManifest.status, "conflict_suspended");
  await rename(file, join(root, "moved.ts"));
  await assert.rejects(deliver(), { message: "codex_selection_invalid" });
  await writeFile(file, original + "// novo comentário\n");
  await assert.rejects(deliver(), { message: "codex_selection_invalid" });
  const updated = await capture();
  await client.request("decision.record", {
    ...scope,
    requestId: "review-units-0002",
    assertionId: decision.assertionId,
    expectedRevision: 1,
    content: decision.content,
    author: "Engenharia",
    reason: "Mantida após revisão",
    humanConfirmed: true,
    promoteCanonical: true,
    evidence: updated,
  });
  assert.equal((await compile()).publicManifest.status, "ready");
  await writeFile(file, original);
  await assert.rejects(deliver(), { message: "codex_selection_invalid" });
  await unlink(file);
  assert.equal((await compile()).publicManifest.status, "conflict_suspended");
  const other = await env.repository("other");
  await client.request("workspace.addLocal", { path: other });
  await client.request("project.select", { projectId: project.id });
  await assert.rejects(deliver(), { message: "grant_revoked" });
  await client.request("decision.purge", {
    ...scope,
    assertionId: decision.assertionId,
    expectedRevision: 2,
    confirmedScope: true,
    reason: "Expurgo das cópias compiladas",
  });
  await client.close();
  const db = new DatabaseSync(env.database, { readOnly: true });
  try {
    assert.equal(
      db
        .prepare(
          "SELECT 1 FROM f2_compiled_manifests WHERE instr(payloads_json,?)>0",
        )
        .get(decision.content),
      undefined,
    );
  } finally {
    db.close();
  }
});
