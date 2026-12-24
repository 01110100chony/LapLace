import assert from "node:assert/strict";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import type { WorkingChange, WorkingList } from "@laplace/contracts";
import {
  fixture,
  git,
  gitReadOnly,
  readGitInvariantSnapshot,
} from "../../local-service/test/fixtures/ipc-harness.ts";
import { assessImpact, siblingWorktrees } from "../src/studioImpact.ts";

test(
  "Studio compara alterações e plano por IPC real sem modificar as duas worktrees",
  { timeout: 90000 },
  async (t) => {
    const env = await fixture(t);
    const repo = await env.repository("Studio principal");
    const other = join(env.root, "Studio outra");
    await writeFile(join(repo, "api.ts"), "export const unit = 'centavos';\n");
    git(repo, "add", "api.ts");
    git(repo, "commit", "-qm", "Base");
    git(repo, "worktree", "add", "-q", "-b", "outro", other);
    const service = env.start();
    const current = await service.request("workspace.addLocal", { path: repo });
    const peer = await service.request("workspace.addLocal", { path: other });
    const identity = await service.request("project.identity", {
      projectId: current.id,
    });
    assert.equal(identity.verification, "verified");
    assert.equal(identity.worktrees.length, 2);
    const peers = siblingWorktrees(identity);
    assert.equal(peers.length, 1);
    assert.equal(peers[0]!.legacyProjectId, peer.id);
    assert.deepEqual(
      siblingWorktrees({ ...identity, requiresConfirmation: true }),
      [],
    );
    assert.deepEqual(
      siblingWorktrees({
        ...identity,
        worktrees: [{ ...peers[0]!, bindingId: "other" }],
      }),
      [],
    );
    await service.request("planner.planCreate", {
      ...identity.scope,
      requestId: "studio-compare-1",
      title: "Rever API",
      objective: "Verificar unidade da API",
      operationKind: "worktree_edit",
      backendMode: "mock_supervised",
      targetPaths: ["api.ts"],
    });
    await writeFile(join(repo, "api.ts"), "export const unit = 'reais';\n");
    await writeFile(
      join(other, "api.ts"),
      "// Simulação\nexport const unit = 'centavos';\n",
    );
    git(other, "add", "api.ts");
    await writeFile(join(other, "outra.md"), "só na outra\n");
    const before = await readGitInvariantSnapshot(repo);
    const linked = gitReadOnly(other, "rev-parse", "--absolute-git-dir");
    const linkedSnapshot = () =>
      Promise.all(
        ["HEAD", "index"].map((file) => readFile(join(linked, file))),
      );
    const beforeLinked = await linkedSnapshot();
    const left = await service.request("working.list", {
      projectId: current.id,
    });
    const right = await service.request("working.list", { projectId: peer.id });
    const plans = await service.request("planner.planList", identity.scope);
    assert.equal(plans.items.length, 1);
    const result = assessImpact(left, right, plans.items[0], "api.ts");
    assert.deepEqual(
      result.review.map((row) => [
        row.path,
        row.overlap,
        row.conflict,
        row.decision,
        row.planOverlap,
      ]),
      [["api.ts", true, false, true, true]],
    );
    assert.deepEqual(
      result.other.map((row) => row.path),
      ["outra.md"],
    );
    assert.deepEqual(await readGitInvariantSnapshot(repo), before);
    assert.deepEqual(await linkedSnapshot(), beforeLinked);
    await rename(other, other + "-movida");
    await assert.rejects(
      service.request("working.list", { projectId: peer.id }),
      /project_unavailable/,
    );
    await service.close();
  },
);

test("Studio confronta os dois nomes de uma renomeação e preserva a cobertura parcial", () => {
  function change(
    path: string,
    kind: WorkingChange["kind"],
    from: string | null = null,
  ): WorkingChange {
    return {
      path,
      from,
      status: ".M",
      kind,
      submodule: false,
      untracked: false,
    };
  }
  function list(changes: WorkingChange[], limited = false): WorkingList {
    return {
      changes,
      limited,
      head: null,
      projectId: "a",
      observedAt: new Date().toISOString(),
    };
  }
  const { review, limited } = assessImpact(
    list([
      change("new.ts", "renamed", "old.ts"),
      change("conflict.ts", "conflicted"),
    ]),
    list([change("OLD.ts", "tracked")], true),
    {
      targetPaths: [],
      proposedEdits: [{ path: "new.ts", action: "delete", content: null }],
    },
  );
  assert.equal(limited, true);
  assert.equal(review.find((row) => row.path === "new.ts")?.planOverlap, true);
  assert.equal(review.find((row) => row.path === "old.ts")?.overlap, true);
  assert.equal(
    review.find((row) => row.path === "conflict.ts")?.conflict,
    true,
  );
});
