import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { workingMaxTextBytes } from "@laplace/contracts";
import { captureWorktreeDiff } from "../src/planner-git.ts";
import { fixture, git } from "./fixtures/ipc-harness.ts";

test("F4-M03: um arquivo fora da cobertura nunca vira remoção ou criação fictícia", async (t) => {
  const env = await fixture(t);
  const repo = realpathSync.native(await env.repository("coverage"));
  git(repo, "config", "core.autocrlf", "false");
  const big = "x".repeat(workingMaxTextBytes + 1);
  const path = join(repo, "base.txt");
  await writeFile(path, "antes\n");
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", "Antes");
  const capture = () =>
    captureWorktreeDiff({
      dedicatedRoot: repo,
      baseHead: git(repo, "rev-parse", "HEAD"),
      planId: "plan",
      executionId: "exec",
    });
  await writeFile(path, big);
  await assert.rejects(capture(), /planner_invalid_input/);
  await unlink(path);
  assert.equal((await capture()).files[0]?.action, "deleted");
  await writeFile(path, big);
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", "Acima do limite");
  await writeFile(path, "depois\n");
  await assert.rejects(capture(), /planner_invalid_input/);
});
