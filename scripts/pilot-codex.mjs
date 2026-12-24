import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import console from "node:console";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import process from "node:process";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  fixture,
  git,
} from "../apps/local-service/test/fixtures/ipc-harness.ts";
import { codexEnvironment, detectCodex } from "../packages/agents/src/codex.ts";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const desktop = join(root, "apps", "desktop");
const output = join(desktop, "src-tauri", "generated");
const target = process.env.TAURI_ENV_TARGET_TRIPLE ?? "x86_64-pc-windows-gnu";
const live = process.argv[2] === "--live-chatgpt";
const gateway = join(output, "mcp-gateway.cjs");

async function workspaceEntry(temp) {
  let probe = await detectCodex(temp, { workspace: true });
  for (let i = 0; i < 2 && probe.availability.state === "probe_failed"; i++) {
    console.log("Retrying failed CLI detection before any query");
    probe = await detectCodex(temp, { workspace: true });
  }
  const { availability, installation } = probe;
  assert.equal(availability.state, "confinement_unverified");
  const status = spawnSync(
    installation.executable,
    [
      "-c",
      'model_provider="openai"',
      "-c",
      'cli_auth_credentials_store="auto"',
      "login",
      "status",
    ],
    {
      cwd: temp,
      env: codexEnvironment(),
      encoding: "utf8",
      timeout: 10000,
      windowsHide: true,
    },
  );
  assert.ok(
    status.status === 0 &&
      /logged in using ChatGPT/i.test(status.stdout + status.stderr),
    "This pilot only supports an existing ChatGPT session.",
  );
  const helper = join(output, "laplace-codex-job-" + target + ".exe");
  const { build } = createRequire(join(desktop, "package.json"))("esbuild");
  const entry = join(temp, "service.cjs");
  await build({
    entryPoints: [join(root, "apps", "local-service", "src", "main.ts")],
    outfile: entry,
    bundle: true,
    platform: "node",
    target: "node24",
    format: "cjs",
    define: { __LAPLACE_DEVELOPMENT__: "true" },
  });
  await build({
    entryPoints: [join(root, "apps", "local-service", "src", "mcp-stdio.ts")],
    outfile: join(temp, "mcp-gateway.cjs"),
    bundle: true,
    platform: "node",
    target: "node24",
    format: "cjs",
  });
  const host = join(temp, "host.cjs");
  await writeFile(
    host,
    'process.argv.push("--codex-workspace", ' +
      JSON.stringify(helper) +
      ');require("./service.cjs");',
  );
  return host;
}

async function gatewayProbe(t, env, access, expected, revoke) {
  const child = spawn(
    process.execPath,
    [
      gateway,
      env.dataDir,
      "--grant",
      access.grantId,
      "--session",
      access.sessionId,
      "--project",
      access.projectId,
      "--binding",
      access.bindingId,
      "--worktree",
      access.worktreeId,
      "--destination",
      access.destinationId,
      "--manifest",
      access.manifestDigest,
      "--policy",
      access.policyVersion,
    ],
    { windowsHide: true, stdio: ["pipe", "pipe", "inherit"] },
  );
  const closed = once(child, "close");
  const stop = () => {
    if (child.exitCode === null) child.kill();
  };
  t.signal.addEventListener("abort", stop, { once: true });
  const lines = createInterface({ input: child.stdout })[
    Symbol.asyncIterator
  ]();
  let id = 0;
  async function rpc(method, params) {
    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) + "\n",
    );
    const response = JSON.parse((await lines.next()).value);
    assert.equal(response.id, id);
    return response;
  }
  try {
    assert.ok(
      (await rpc("initialize", { protocolVersion: "2024-11-05" })).result
        .capabilities.tools,
    );
    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) +
        "\n",
    );
    assert.equal((await rpc("tools/list")).result.tools.length, 3);
    const read = () =>
      rpc("tools/call", {
        name: "laplace_context_read",
        arguments: { opaqueRef: expected.opaqueRef },
      });
    const item = JSON.parse((await read()).result.content[0].text);
    assert.deepEqual(item, expected);
    await revoke();
    assert.equal((await read()).error.message, "grant_revoked");
    child.stdin.end();
    assert.deepEqual(await closed, [0, null]);
  } finally {
    stop();
    await closed;
    t.signal.removeEventListener("abort", stop);
  }
}

test(
  live
    ? "Two live ChatGPT queries via Workspace Dev"
    : "Bundled MCP gateway and ContextPackage",
  { timeout: live ? 330000 : 120000 },
  async (t) => {
    const env = await fixture(t);
    const entry = live
      ? await workspaceEntry(env.root)
      : join(output, "service.cjs");
    const repo = await env.repository("Synthetic");
    const answer = randomBytes(12).toString("hex");
    const excluded = randomBytes(16).toString("hex");
    const path = "receipt.ts";
    const source = "export const receiptCode = '" + answer + "';\n";
    await writeFile(join(repo, path), source);
    git(repo, "add", path);
    git(repo, "commit", "-qm", "Synthetic receipt");
    const client = env.start(env.dataDir, undefined, { entry });
    const project = await client.request("workspace.addLocal", { path: repo });
    const { scope } = await client.request("project.identity", {
      projectId: project.id,
    });
    const snapshot = await client.request("context.capture", {
      projectId: project.id,
      paths: [path],
    });
    const included = snapshot.entries.find((item) => item.path === path);
    assert.equal(included.outcome, "included");
    const destinationId = live ? "codex_cli_workspace" : "codex_mock";
    const { publicManifest } = await client.request("compiler.compile", {
      ...scope,
      objective:
        "What is the exact value of receiptCode? Read the full authorized source. Return only the value and its bracketed opaque reference. Do not guess.",
      destinationId,
      budgetBytes: 4096,
      contextId: snapshot.contextId,
      selection: [{ path, sha256: included.sha256, chunk: null }],
      extraCandidates: [
        {
          candidateId: "private",
          kind: "context_source",
          tier: "project_preference",
          mandatory: false,
          visibility: "db_only",
          version: "1",
          title: "Private",
          text: excluded,
        },
      ],
    });
    assert.equal(publicManifest.status, "ready");
    assert.equal(publicManifest.items.length, 1);
    assert.ok(!JSON.stringify(publicManifest).includes(excluded));
    assert.ok(!JSON.stringify(publicManifest).includes(answer));
    const { manifestDigest, policyVersion } = publicManifest;
    const access = {
      ...scope,
      sessionId: "pilot-synthetic",
      manifestDigest,
      policyVersion,
      destinationId,
    };
    const { grantId } = await client.request("compiler.grantIssue", {
      ...access,
      allowedOperations: [
        "summary",
        "search",
        "read",
        "package",
        ...(live ? ["query"] : []),
      ],
      humanConfirmed: true,
      ...(live ? { unconfinedConfirmed: true } : {}),
    });
    const params = { ...access, grantId };
    const { contextPackage } = await client.request("compiler.packageExport", {
      ...params,
      includeHandoff: false,
    });
    assert.ok(!JSON.stringify(contextPackage).includes(excluded));
    assert.equal(contextPackage.items.length, 1);
    const item = contextPackage.items[0];
    assert.equal(item.text, source);
    const revoke = () =>
      client.request("compiler.grantRevoke", {
        ...scope,
        grantId,
        reason: "Pilot finished",
      });
    if (live) {
      const results = [];
      for (const channel of ["context_package", "mcp_stdio"]) {
        const query = () =>
          client.request("compiler.queryRun", {
            ...params,
            channel,
            mode: "unconfined_workspace_development",
            unconfinedConfirmed: true,
          });
        // codex_unavailable is a pre-launch denial. Never repeat an executed query.
        let audit;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            audit = await query();
            break;
          } catch (error) {
            if (attempt === 2 || error.message !== "codex_unavailable")
              throw error;
            console.log("Retrying pre-launch denial: codex_unavailable");
          }
        }
        const read = audit.observedReads.some(
          (log) =>
            log.tool === "laplace_context_read" &&
            log.outcome === "allowed" &&
            log.opaqueRef === item.opaqueRef,
        );
        const cited = audit.citations.declared.some(
          (citation) =>
            citation.opaqueRef === item.opaqueRef &&
            citation.verified &&
            citation.contentDigest === item.contentDigest,
        );
        const answered = audit.responseText?.includes(answer) === true;
        console.log(
          JSON.stringify({
            channel,
            state: audit.state,
            error: audit.failureCode,
            adherence: audit.mcpAdherence,
            read,
            cited,
            answered,
            bytes: audit.delivered.bytes,
            durationMs: audit.durationMs,
            usage: audit.usage,
          }),
        );
        results.push(
          audit.state === "completed" &&
            cited &&
            answered &&
            audit.citations.unknown.length === 0 &&
            audit.delivered.bytes === item.bytes &&
            (channel === "mcp_stdio" ? read : audit.observedReads.length === 0),
        );
      }
      await revoke();
      assert.deepEqual(results, [true, true]);
    } else {
      await gatewayProbe(t, env, params, item, revoke);
    }
    await assert.rejects(
      client.request("compiler.packageExport", {
        ...params,
        includeHandoff: false,
      }),
      { message: "grant_revoked" },
    );
    await client.close();
  },
);
