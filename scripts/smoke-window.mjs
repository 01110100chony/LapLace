// Disposable GitHub runner only. Exercise the installed Tauri/WebView2 process,
// not a Vite page or a fake native bridge. No personal catalog may be present.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { test } from "node:test";
import {
  fixture,
  git,
} from "../apps/local-service/test/fixtures/ipc-harness.ts";

test(
  "Installed window detects a changed decision and opens Studio",
  { timeout: 100000 },
  async (t) => {
    assert.equal(process.env.GITHUB_ACTIONS, "true");
    assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
    const app = process.argv[2];
    const catalog = join(process.env.LOCALAPPDATA, "br.laplace.desktop");
    assert.ok(!existsSync(join(catalog, "catalog.sqlite3")));
    const env = await fixture(t);
    const root = await env.repository("Laplace-UI");
    const file = join(root, "api.ts");
    await writeFile(file, 'export const unidade = "centavos";\n');
    git(root, "add", "api.ts");
    git(root, "commit", "-qm", "base");
    const client = env.start(catalog, undefined, {
      entry: join(app, "sidecar", "service.cjs"),
    });
    const { id } = await client.request("workspace.addLocal", { path: root });
    const { scope } = await client.request("project.identity", {
      projectId: id,
    });
    const snap = await client.request("context.capture", {
      projectId: id,
      paths: ["api.ts"],
    });
    await client.request("decision.record", {
      ...scope,
      requestId: "window-smoke-001",
      assertionId: null,
      expectedRevision: 0,
      content: "A API aceita valores em centavos.",
      author: "Smoke",
      reason: "Contrato",
      humanConfirmed: true,
      promoteCanonical: true,
      evidence: {
        contextId: snap.contextId,
        path: "api.ts",
        sha256: snap.entries[0].sha256,
        chunk: 0,
      },
    });
    await client.close();
    await writeFile(file, 'export const unidade = "reais";\n');
    // Close the desktop before fixture cleanup, including on assertion failure.
    // A WebView cache must not be created inside the test repository.
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-File",
        "scripts/smoke-accessibility.ps1",
        join(app, "laplace.exe"),
      ],
      { stdio: "inherit", windowsHide: true, timeout: 80000 },
    );
  },
);
