import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { join } from "node:path";
import { test } from "node:test";
import {
  fixture,
  isolatedGitEnv,
  readGitInvariantSnapshot,
  gitReadOnly,
} from "../apps/local-service/test/fixtures/ipc-harness.ts";

test("Retomada offline de cópias públicas A → B → A", async (t) => {
  const env = await fixture(t);
  const projects = [];
  let client = env.start();
  for (const name of ["LapLace", "Quant_AI_Itau_Challenge"]) {
    const root = join(env.root, name);
    execFileSync(
      "git",
      [
        "-c",
        "credential.helper=",
        "-c",
        "core.hooksPath=NUL",
        "clone",
        "--quiet",
        "--depth=1",
        "--no-tags",
        "https://github.com/01110100chony/" + name + ".git",
        root,
      ],
      { env: isolatedGitEnv(), windowsHide: true, timeout: 120000 },
    );
    const before = await readGitInvariantSnapshot(root);
    const { id } = await client.request("workspace.addLocal", { path: root });
    const { scope } = await client.request("project.identity", {
      projectId: id,
    });
    const { contextId, entries } = await client.request("context.capture", {
      projectId: id,
      paths: ["README.md"],
    });
    assert.equal(entries[0].outcome, "included");
    await client.request("context.index", {
      projectId: id,
      contextId,
      force: false,
    });
    const note =
      "Conferir o README de " + name + " antes de preparar a próxima mudança.";
    await client.request("decision.record", {
      ...scope,
      requestId: "pilot-" + name.replaceAll("_", "-"),
      assertionId: null,
      expectedRevision: 0,
      content: note,
      author: "Piloto",
      reason: "Controle sintético de projeto",
      humanConfirmed: true,
      promoteCanonical: false,
      evidence: {
        contextId,
        path: "README.md",
        sha256: entries[0].sha256,
        chunk: 0,
      },
    });
    projects.push({ id, scope, root, before, name, contextId, note });
  }
  await client.close();
  const cold = performance.now();
  client = env.start();
  await client.request("workspace.list", {});
  t.diagnostic("catalogColdMs=" + Math.round(performance.now() - cold));
  for (const p of [...projects, projects[0]]) {
    const baseline = performance.now();
    const head = gitReadOnly(p.root, "rev-parse", "HEAD");
    gitReadOnly(p.root, "status", "--porcelain");
    const baselineMs = Math.round(performance.now() - baseline);
    const start = performance.now();
    await client.request("project.select", { projectId: p.id });
    const resume = await client.request("project.resume", p.scope);
    assert.equal(resume.observation.observation.head, head);
    assert.equal(resume.memory.decision.content, p.note);
    const ref = resume.memory.decision.evidence.ref;
    const result = await client.request("decision.comparePresent", {
      ...p.scope,
      contextId: ref.contextId,
      path: ref.path,
      sha256: ref.sha256,
      chunk: ref.chunk,
    });
    assert.equal(result.comparison, "matches");
    const resumeMs = Math.round(performance.now() - start);
    const search = performance.now();
    const word = result.historical.excerpt.text.match(/[a-zA-Z]{4,}/)?.[0];
    assert.ok(word);
    const found = await client.request("context.search", {
      projectId: p.id,
      scope: "latest",
      contextId: null,
      query: word,
      offset: 0,
    });
    assert.equal(found.items[0].contextId, p.contextId);
    const searchMs = Math.round(performance.now() - search);
    assert.deepEqual(await readGitInvariantSnapshot(p.root), p.before);
    t.diagnostic(
      JSON.stringify({ name: p.name, head, baselineMs, resumeMs, searchMs }),
    );
  }
  await client.close();
});
