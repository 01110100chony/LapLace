import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import {
  fixture,
  git,
  readGitInvariantSnapshot,
} from "./fixtures/ipc-harness.ts";

test(
  "F5-M01: um verificador independente rejeita uma das duas soluções locais que terminaram com sucesso",
  { timeout: 120_000 },
  async (t) => {
    const env = await fixture(t);
    const repo = await env.repository("arena-compute");
    await writeFile(
      join(repo, "README.md"),
      "Converter reais em centavos. Entrada com duas casas decimais.\n",
    );
    git(repo, "add", ".");
    git(repo, "commit", "--quiet", "-m", "Especificação pública");
    const original = await readGitInvariantSnapshot(repo);
    const client = env.start();
    const project = await client.request("workspace.addLocal", { path: repo });
    const { scope } = await client.request("project.identity", {
      projectId: project.id,
    });
    const created = await client.request("arena.sessionCreate", {
      ...scope,
      requestId: "arena-cents",
      title: "Converter centavos",
      objective: "Calcular centavos inteiros",
      humanConfirmed: true,
      backendMode: "local_process_job",
      criteria: {
        sharedObjective: "Conversão exata de duas casas",
        items: [
          {
            criterionId: "cents",
            label: "0,29 real equivale a 29 centavos",
            weight: 1,
          },
        ],
      },
      hypotheses: ["trunc", "round"].map((method) => ({
        hypothesisId: method,
        label: method,
        summary: "Converter com Math." + method,
        targetPaths: ["convert.cjs"],
        commandArgv: [
          process.execPath,
          "-e",
          "require('node:fs').writeFileSync('convert.cjs','module.exports = x => Math." +
            method +
            "(100*x)')",
        ],
      })),
    });
    const pair = await client.request("arena.sessionRun", {
      ...scope,
      sessionId: created.sessionId,
      humanConfirmed: true,
    });
    assert.equal(pair.status, "ready_for_review");
    assert.equal(pair.hypotheses.length, 2);
    assert.equal(new Set(pair.hypotheses.map((h) => h.dedicatedRoot)).size, 2);
    const def = await client.request("planner.verifierDefine", {
      ...scope,
      definitionId: "cent-check",
      label: "Valores inteiros esperados",
      argv: [
        process.execPath,
        "-e",
        "const convert=require('./convert.cjs');const actual=[0,0.29,12.34].map(convert);console.log(JSON.stringify(actual));require('node:assert/strict').deepEqual(actual,[0,29,1234])",
      ],
      timeoutMs: 10000,
      cwdRelative: ".",
      envWhitelist: [],
      privilegeProfile: "readonly_check",
    });
    await client.request("planner.verifierApprove", {
      ...scope,
      definitionId: def.definitionId,
      expectedDefinitionDigest: def.definitionDigest,
      reviewer: "Fixture",
      humanConfirmed: true,
    });
    for (const hypothesis of pair.hypotheses) {
      assert.equal(hypothesis.state, "completed");
      assert.equal(hypothesis.observedBaseHead, pair.base.head);
      assert.equal(hypothesis.criteriaDigest, pair.criteriaDigest);
      assert.ok(hypothesis.executionId);
      assert.equal(hypothesis.diffFiles[0]?.path, "convert.cjs");
      const run = await client.request("planner.verifierRun", {
        ...scope,
        requestId: "check-" + hypothesis.hypothesisId,
        definitionId: def.definitionId,
        expectedDefinitionDigest: def.definitionDigest,
        executionId: hypothesis.executionId,
      });
      const rounded = hypothesis.hypothesisId === "round";
      assert.equal(run.state, rounded ? "passed" : "failed");
      assert.deepEqual(JSON.parse(run.stdoutExcerpt), [
        0,
        rounded ? 29 : 28,
        1234,
      ]);
      await client.request("planner.worktreeCleanup", {
        ...scope,
        executionId: hypothesis.executionId,
        humanConfirmed: true,
      });
    }
    await client.close();
    const reopened = env.start();
    const evidence = await reopened.request("planner.verifierList", scope);
    assert.deepEqual(evidence.runs.map((r) => r.state).sort(), [
      "failed",
      "passed",
    ]);
    assert.deepEqual(
      evidence.runs.map((r) => r.executionId).sort(),
      pair.hypotheses.map((h) => h.executionId).sort(),
    );
    assert.deepEqual(await readGitInvariantSnapshot(repo), original);
    await reopened.close();
  },
);
