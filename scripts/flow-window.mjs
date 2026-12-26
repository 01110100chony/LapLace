import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { Buffer } from "node:buffer";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
test("WebView2 • decision review", { timeout: 300000 }, async (t) => {
  const { fixture, git } =
    await import("../apps/local-service/test/fixtures/ipc-harness.ts");
  const env = await fixture(t);
  const installed =
    process.env.GITHUB_ACTIONS === "true" &&
    process.env.RUNNER_ENVIRONMENT === "github-hosted" &&
    process.env.FLOW_APP;
  const id = installed
    ? "br.laplace.desktop"
    : process.env.FLOW_ID || "br.laplace.flowqa1225";
  if (!installed) assert.match(id, /^br\.laplace\.flowqa\d+$/);
  const dir = path.resolve(
    process.env.FLOW_APP ||
      "apps/desktop/src-tauri/target/x86_64-pc-windows-gnu/release",
  );
  const exe = path.join(dir, "laplace.exe");
  assert(
    fs.readFileSync(exe).includes(Buffer.from(id)),
    "Build with QA identifier first",
  );
  const catalog = path.join(process.env.LOCALAPPDATA, id);
  assert(!fs.existsSync(catalog), "Use a fresh QA identifier");
  const out =
    (installed ? "window-evidence/" : ".validation/flow/") +
    (process.argv[2] || "before");
  fs.mkdirSync(out, { recursive: true });
  const repo = await env.repository("Invoice-API");
  const peer = await env.repository(
    "Billing-with-a-long-project-name-for-navigation",
  );
  fs.writeFileSync(path.join(peer, "api.ts"), "// other checkout\n");
  git(peer, "add", ".");
  git(peer, "commit", "-qm", "peer");
  const file = path.join(repo, "api.ts"),
    initial = 'export const amountUnit = "cents";\n',
    changed = initial.replace("cents", "dollars");
  fs.writeFileSync(file, initial);
  for (let i = 0; i < 36; i++)
    fs.writeFileSync(path.join(repo, "sample-" + i + ".ts"), "// local\n");
  git(repo, "add", ".");
  git(repo, "commit", "-qm", "initial");
  // Give the browser its own non-default user-data folder on every platform.
  // Keep it stable across launches of a single scenario to test preferences.
  const browserProfile = path.join(catalog, "qa-browser");
  fs.mkdirSync(catalog);
  fs.writeFileSync(path.join(catalog, ".synthetic"), "test", { flag: "wx" });
  let proc, b, p, cdp;
  async function launch() {
    // Let WebView2 bind an available loopback port. A fixed/random port can
    // collide with a reservation on Windows Server. Match only this QA profile.
    const portFile = path.join(
      browserProfile,
      "EBWebView",
      "DevToolsActivePort",
    );
    function readEndpoint() {
      try {
        return fs.readFileSync(portFile, "utf8");
      } catch (error) {
        // WebView2 holds an exclusive handle while writing the new endpoint.
        if (["ENOENT", "EBUSY", "EACCES", "EPERM"].includes(error.code))
          return "";
        throw error;
      }
    }
    const oldPort = readEndpoint();
    proc = spawn(exe, [], {
      windowsHide: !installed,
      stdio: "inherit",
      env: {
        ...process.env,
        WEBVIEW2_USER_DATA_FOLDER: browserProfile,
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
          "--disable-gpu --force-renderer-accessibility --remote-debugging-port=0",
      },
    });
    let endpoint;
    for (let n = 0; n < 300; n++) {
      if (proc.exitCode !== null) throw Error("App exited " + proc.exitCode);
      const current = readEndpoint();
      if (current && current !== oldPort) {
        const [port, route] = current.trim().split(/\r?\n/);
        if (
          /^\d+$/.test(port) &&
          /^\/devtools\/browser\/[a-f0-9-]+$/i.test(route)
        ) {
          endpoint = "ws://127.0.0.1:" + port + route;
          break;
        }
      }
      await delay(150);
    }
    if (!endpoint && installed) {
      // Only report flag presence, never browser arguments or WebSocket URLs.
      const probe = spawn(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "$items = Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Where-Object { $_.ParentProcessId -eq " +
            proc.pid +
            " }; foreach ($item in $items) { Write-Output ('WebView2 browser: debug flag ' + $item.CommandLine.Contains('--remote-debugging-port=') + ', test folder ' + $item.CommandLine.Contains('qa-browser')) }",
        ],
        { windowsHide: true, stdio: "inherit" },
      );
      await once(probe, "exit");
    }
    assert(
      endpoint,
      "WebView2 did not publish a debugging endpoint. Profile created: " +
        fs.existsSync(path.dirname(portFile)),
    );
    b = await chromium.connectOverCDP(endpoint, { timeout: 15000 });
    const ctx = b.contexts()[0];
    p = ctx.pages()[0] || (await ctx.waitForEvent("page", { timeout: 10000 }));
    await p.waitForURL(/tauri.localhost/, { timeout: 10000 });
    p.setDefaultTimeout(30000);
    cdp = await p.context().newCDPSession(p);
    p.on("pageerror", (error) => globalThis.console.error(error.message));
    await size(1366, 768);
  }
  async function size(width, height, deviceScaleFactor = 1) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor,
      mobile: false,
    });
  }
  async function stop() {
    if (b?.isConnected()) await b.close().catch(() => {});
    if (proc && proc.exitCode === null && proc.signalCode === null) {
      const ended = once(proc, "exit");
      proc.kill();
      await ended;
    }
    proc = undefined;
    b = undefined;
    p = undefined;
  }
  const button = (name) =>
    p.getByRole("button", { name, exact: typeof name === "string" }).first();
  const click = (name) => button(name).click();
  const shot = async (name) => {
    await p.evaluate(() => globalThis.document.fonts.ready);
    await p.screenshot({ path: out + "/" + name + ".png" });
  };
  const service = () =>
    env.start(catalog, undefined, {
      entry: path.join(dir, "sidecar", "service.cjs"),
    });
  try {
    await launch();
    await button(/Adicionar projeto|Abrir pasta|Adicionar pasta/).waitFor();
    await p.getByText("Conectado", { exact: true }).first().waitFor();
    await p
      .getByText(/Carregando catálogo/)
      .first()
      .waitFor({ state: "hidden" });
    await shot("empty");
    if (process.argv[2] === "picker") {
      await checkNativePicker();
      return;
    }
    await stop();
    const s = service();
    await assert.rejects(s.request("workspace.addLocal", { path: env.root }));
    if (process.argv[2]) await s.request("workspace.addLocal", { path: peer });
    const { id: projectId } = await s.request("workspace.addLocal", {
      path: repo,
    });
    const { scope } = await s.request("project.identity", { projectId });
    await s.close();
    await launch();
    await button("Atualizar Git")
      .or(button(/Invoice-API/))
      .first()
      .waitFor();
    if (!(await button("Atualizar Git").count())) await click(/Invoice-API/);
    await button("Atualizar Git").waitFor();
    await button(/Registrar decisão|Guardar decisão/).waitFor();
    await shot("first");
    if (process.argv[2] === "impact") {
      await impact();
      return;
    }
    if (process.argv[2] === "keys") {
      await keyboard();
      return;
    }
    if (process.argv[2]?.startsWith("task")) {
      await click("Studio");
      await click(/Abrir arquivo api.ts/);
      const source = p.getByRole("textbox", { name: /Editor de api/ });
      await source.click();
      await source.press("Control+a");
      await click("Guardar decisão");
      assert.equal(
        await p.getByLabel("Caminho relativo no disco").inputValue(),
        "api.ts",
      );
    } else {
      await click(/Registrar decisão|Guardar decisão/);
    }
    const content = p.getByRole("textbox", { name: "Decisão", exact: true }),
      reason = p.getByLabel("Motivo", { exact: true });
    const rule = "A API envia valores em centavos";
    await content.fill(rule);
    await reason.fill("Contrato de faturamento");
    await shot("draft");
    if (process.argv[2]) {
      await click("Fechar janela");
      await button("Descartar e fechar").waitFor();
      await shot("close-warning");
      await click("Continuar trabalhando");
      assert.equal(await reason.inputValue(), "Contrato de faturamento");
      assert.equal(
        await p.getByRole("button", { name: "Salvar decisão" }).isDisabled(),
        true,
      );
    }
    if (!process.argv[2]) {
      await click("Contexto");
      await click("Retomada");
      assert.equal(await reason.count(), 0);
      globalThis.console.log("Draft lost after navigation");
      await stop();
      const seed = service();
      const snap = await seed.request("context.capture", {
        projectId,
        paths: ["api.ts"],
      });
      await seed.request("decision.record", {
        ...scope,
        requestId: "flow-first-0001",
        assertionId: null,
        expectedRevision: 0,
        content: rule,
        reason: "Contrato de faturamento",
        author: "Local",
        humanConfirmed: true,
        promoteCanonical: true,
        evidence: {
          contextId: snap.contextId,
          path: "api.ts",
          sha256: snap.entries[0].sha256,
          chunk: 0,
        },
      });
      await seed.close();
      fs.writeFileSync(file, changed);
      await launch();
      await button("Corrigir decisão").waitFor();
      await shot("resume");
      await button("Corrigir decisão").scrollIntoViewIfNeeded();
      await shot("review");
      await click("Studio");
      await click(/api.ts/);
      await click(/Fonte da decisão/);
      await p
        .getByText(/Disco diferente/)
        .first()
        .waitFor();
      await shot("studio");
    } else {
      const task = process.argv[2].startsWith("task");
      const author = p.getByLabel("Autor", { exact: true });
      const attach = async () => {
        await p.getByLabel("Caminho relativo no disco").fill("api.ts");
        await click("Capturar e anexar");
        await p.locator(".flow-draft pre").waitFor();
      };
      const approve = async () => {
        await p.getByRole("checkbox", { name: /Confirmo autoria/ }).check();
        await p.getByRole("checkbox", { name: /Definir como/ }).check();
        await click("Salvar decisão");
      };
      await click("Studio");
      if (!task) await click(/Abrir arquivo api.ts/);
      await p.getByRole("textbox", { name: /Editor de api/ }).waitFor();
      await click("Retomar");
      assert.equal(await content.inputValue(), rule);
      assert.equal(await reason.inputValue(), "Contrato de faturamento");
      await click(/Billing-with-a-long/);
      await button("Guardar decisão").waitFor();
      assert.equal(await reason.count(), 0);
      await click(/Invoice-API/);
      await reason.waitFor();
      assert.equal(await reason.inputValue(), "Contrato de faturamento");
      await author.fill("Local");
      await attach();
      assert.match(await p.locator(".flow-draft pre").innerText(), /cents/);
      await approve();
      await p
        .getByText("Fonte idêntica à captura", { exact: true })
        .first()
        .waitFor();
      fs.writeFileSync(file, changed);
      await click("Atualizar Git");
      await button("Revisar mudança").waitFor();
      await shot("resume");
      assert(
        await p
          .locator(".shell-nav-scroll")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "Project name overflow",
      );
      for (const [w, h, scale] of [
        [440, 480, 1],
        [1920, 1080, 1],
        [1093, 614, 1.25],
        [1366, 768, 1],
      ]) {
        await size(w, h, scale);
        await p.waitForFunction((width) => globalThis.innerWidth === width, w);
        await shot("resume-" + w);
        assert(
          await p.evaluate(
            () =>
              globalThis.document.documentElement.scrollWidth <=
              globalThis.innerWidth + 1,
          ),
          "overflow " + w,
        );
      }
      await click("Ver arquivo");
      const editor = p.getByRole("textbox", { name: /Editor de api/ });
      await editor.click();
      await editor.press("Control+a");
      await button("Guardar decisão").waitFor();
      await click(/Fonte da decisão/);
      await p
        .getByText(/Disco diferente/)
        .first()
        .waitFor();
      await shot("studio");
      await click("Revisar decisão");
      await click("Revisar mudança");
      await shot("review");
      await click("Decidir depois");
      await click("Revisar mudança");
      if (task) {
        await click("Manter regra e preparar tarefa");
        await p.getByLabel("Título", { exact: true }).fill("Conferir centavos");
        const objective = await p
          .getByLabel("Objetivo (opcional)")
          .inputValue();
        for (const token of ["api.ts", "cents", "dollars", "#1"])
          assert(objective.includes(token));
        await click("Salvar tarefa");
        await p.getByText("Tarefa salva no projeto.").waitFor();
        await shot("task");
        await click("Preparar plano");
        await p.waitForFunction(() =>
          Array.from(globalThis.document.querySelectorAll("input")).some(
            (el) => el.value === "Conferir centavos",
          ),
        );
        await shot("plan");
        await click("Agentes");
        await p
          .getByText("Conferir centavos", { exact: true })
          .first()
          .waitFor();
        await p
          .locator("#task-detail")
          .getByRole("button", { name: "Preparar contexto para o agente" })
          .click();
        assert.match(
          await p.locator("#f2-objective").inputValue(),
          /Conferir centavos/,
        );
        await click("Compilar prévia local");
        await p
          .getByText(/Manifesto SHA-256/)
          .first()
          .waitFor();
        const compilerBox = await p
          .locator("section[aria-labelledby=f2-compiler-heading]")
          .boundingBox();
        assert(
          compilerBox && compilerBox.width > 400,
          "Agent workspace should use the main area",
        );
        await p
          .getByText(/Manifesto SHA-256/)
          .first()
          .scrollIntoViewIfNeeded();
        await shot("preview");
        await p.locator("#f2-destination").selectOption("codex_mock");
        assert.equal(await button("Emitir SessionGrant").count(), 0);
        await click("Compilar prévia local");
        await p
          .getByText("Suspenso por conflito material", { exact: true })
          .first()
          .waitFor();
        assert.equal(await button("Emitir SessionGrant").count(), 0);
        await shot("blocked");
        await click("Retomar");
        fs.writeFileSync(path.join(repo, "sample-1.ts"), "// staged\n");
        git(repo, "add", "sample-1.ts");
        fs.writeFileSync(path.join(repo, "new.ts"), "// untracked\n");
        await click("Atualizar Git");
        await p.waitForFunction(
          () =>
            Array.from(
              globalThis.document.querySelectorAll(".change-summary dd"),
            )
              .map((el) => el.textContent)
              .join(",") === "1,1,1",
        );
        await button("Revisar mudança").waitFor();
        await shot("git");
        assert.equal(
          git(repo, "diff", "--cached", "--name-only"),
          "sample-1.ts",
        );
        await stop();
        const verify = service();
        const list = await verify.request("task.list", {
          projectId,
          before: null,
        });
        assert.equal(list.items.length, 1);
        assert.equal(list.items[0].objective, objective);
        const attempt = await verify.request("execution.latest", {
          projectId,
          taskId: list.items[0].taskId,
        });
        assert.equal(attempt.latest, null);
        assert.equal(fs.readFileSync(file, "utf8"), changed);
        await verify.close();
        // The release cannot start the dev runner. Seed one explicitly labelled Mock attempt.
        const worker = env.start(catalog, "completed");
        const taskId = list.items[0].taskId;
        const { executionId } = await worker.request("task.start", {
          projectId,
          taskId,
          expectedRevision: list.items[0].revision,
          requestId: "flow-mock-review",
        });
        for (let i = 0; i < 80; i++) {
          const { latest } = await worker.request("execution.latest", {
            projectId,
            taskId,
          });
          if (latest?.finishedAt) {
            assert.equal(latest.state, "completed");
            break;
          }
          await delay(100);
        }
        const ref = { projectId, taskId, executionId };
        const result = await worker.request("execution.result", ref);
        assert.equal(result.result?.mode, "mock_development");
        await worker.close();
        await launch();
        await button("Abrir tarefa").waitFor();
        await shot("pending");
        await click("Abrir tarefa");
        await click(/resultado.txt/);
        await p
          .getByText(/Execução simulada concluída/)
          .first()
          .waitFor();
        await button("Recusar diff").scrollIntoViewIfNeeded();
        await shot("result");
        await click("Recusar diff");
        await p.getByText("Diff recusado", { exact: true }).first().waitFor();
        await click("Retomar");
        await click("Revisar mudança");
        assert.equal(await button("Abrir tarefa").count(), 0);
        await click("Registrar conflito local");
        const conflict = p.getByRole("textbox", {
          name: "Decisão",
          exact: true,
        });
        await conflict.waitFor();
        const conflictText = await conflict.inputValue();
        assert(conflictText.startsWith("Conflito confirmado"));
        await p.getByRole("checkbox", { name: /Confirmo autoria/ }).check();
        await click("Salvar decisão");
        await conflict.waitFor({ state: "detached" });
        await p.getByText(conflictText, { exact: true }).first().waitFor();
        await shot("conflict");
        await stop();
        const reviewed = service();
        assert.equal(
          (await reviewed.request("result.reviewStatus", ref)).latest?.choice,
          "rejected",
        );
        assert.equal(fs.readFileSync(file, "utf8"), changed);
        assert.equal(
          (await reviewed.request("decision.list", scope)).active?.content,
          conflictText,
        );
        await reviewed.close();
      } else {
        await click("Revisar decisão e capturar arquivo");
        await content.fill("A API envia valores em dólares");
        await reason.fill("Contrato v2");
        await p
          .locator(".flow-draft pre")
          .filter({ hasText: /dollars/ })
          .waitFor();
        fs.writeFileSync(file, initial);
        await approve();
        await p
          .getByRole("alert")
          .filter({ hasText: /texto foi mantido/ })
          .waitFor();
        await shot("stale");
        assert.equal(await reason.inputValue(), "Contrato v2");
        fs.writeFileSync(file, changed);
        await click("Capturar e anexar");
        await approve();
        await p
          .getByText("Fonte idêntica à captura", { exact: true })
          .first()
          .waitFor();
        await stop();
        await launch();
        await p
          .getByText("A API envia valores em dólares", { exact: true })
          .first()
          .waitFor();
        await p
          .getByText("Fonte idêntica à captura", { exact: true })
          .first()
          .waitFor();
        assert.equal(await button("Revisar mudança").count(), 0);
        assert.equal(await p.getByText(/\[object Object\]/).count(), 0);
        await click(/Histórico .*2 revisões/);
        await p
          .getByText(rule, { exact: true })
          .first()
          .scrollIntoViewIfNeeded();
        await p
          .getByText(/Contrato de faturamento/)
          .first()
          .waitFor();
        await shot("history");
        await click("Localizar decisão no KGraph");
        await p
          .getByText(/KGraph/i)
          .first()
          .waitFor();
        await p
          .getByText("A API envia valores em dólares", { exact: false })
          .first()
          .waitFor();
        await shot("graph");
        await click("Agentes");
        await click("Preparar contexto para o agente");
        await p.locator("#f2-destination").selectOption("codex_mock");
        await click("Compilar prévia local");
        await p.getByRole("checkbox", { name: /Confirmo emissão/ }).check();
        await click("Emitir SessionGrant");
        await click("Revogar grant");
        await button("Revogar grant").waitFor({ state: "hidden" });
        await shot("revoked");

        await p.keyboard.press("Control+k");
        const palette = p.locator("dialog[open] input").first();
        await palette.fill("capturar contexto");
        await palette.press("Enter");
        await button("Capturar contexto").waitFor();
        await click(/^Laboratório/);
        await click("Preferências");
        await p
          .getByRole("combobox", { name: "Idioma do aplicativo" })
          .selectOption("en");
        await click("Aplicar idioma");
        await p.getByText("Resume", { exact: true }).first().waitFor();
        await p
          .getByText("Source identical to snapshot", { exact: true })
          .first()
          .waitFor();
        await shot("en");
        await stop();
        const verify = service();
        const { active } = await verify.request("decision.list", scope);
        const detail = await verify.request("decision.get", {
          ...scope,
          assertionId: active.assertionId,
        });
        assert.equal(detail.revisions.length, 2);
        assert.notEqual(
          detail.revisions[0].evidence.ref.sha256,
          detail.revisions[1].evidence.ref.sha256,
        );
        assert.equal(detail.revisions[0].reason, "Contrato de faturamento");
        await verify.close();
        await launch();
        await p.getByText("Resume", { exact: true }).first().waitFor();
        await p.keyboard.press("Control+k");
        const search = p.locator("dialog[open] input").first();
        await search.fill("Studio");
        await search.press("Escape");
        await click("Studio");
        const code = p.getByRole("textbox", { name: /api.ts/ });
        await code.waitFor();
        await code.press("Control+End");
        await code.pressSequentially("// draft");
        await click("Compare");
        assert.equal(fs.readFileSync(file, "utf8"), changed);
        await shot("draft-diff");
        await click("Edit");
        await code.press("Control+s");
        await p
          .getByText(/Saved in|Saved to/)
          .first()
          .waitFor();
        assert.match(fs.readFileSync(file, "utf8"), /draft/);
        await shot("save");
        await click("Resume");
        await p.locator("details.decision-maintenance summary").click();
        await click("Permanently delete decision");
        await p.getByRole("checkbox", { name: /I confirm deletion/ }).check();
        await click("Confirm deletion");
        const receipt = p.getByText("Decision deleted", { exact: true });
        await receipt.waitFor();
        await p.locator(".decision-maintenance").waitFor({ state: "detached" });
        await receipt.scrollIntoViewIfNeeded();
        await shot("deleted");
        await click("Knowledge");
        await click("KGraph");
        await p.getByText("Invoice-API", { exact: true }).first().waitFor();
        await p
          .getByRole("button", { name: /Hierarchical|Orbital/ })
          .first()
          .waitFor();
        assert.equal(await p.getByText(/A API envia valores em/).count(), 0);
        await shot("purged-graph");
        await stop();
        const purged = service();
        assert.equal(
          (await purged.request("decision.list", scope)).active,
          null,
        );
        await assert.rejects(
          purged.request("decision.get", {
            ...scope,
            assertionId: active.assertionId,
          }),
          { message: "decision_unavailable" },
        );
        const {
          contextId,
          path: sourcePath,
          sha256,
          chunk,
        } = detail.revisions[0].evidence.ref;
        await purged.request("project.select", { projectId });
        await purged.request("context.index", {
          projectId,
          contextId,
          force: true,
        });
        const preserved = await purged.request("context.sourcePreview", {
          projectId,
          contextId,
          path: sourcePath,
          sha256,
          chunk,
        });
        assert.equal(preserved.text, initial);
        await purged.close();
      }
    }
  } catch (err) {
    if (p && !p.isClosed()) {
      globalThis.console.log(
        (await p.locator("body").innerText({ timeout: 2500 })).slice(0, 1650),
      );
      await shot("failure");
    }
    throw err;
  } finally {
    await stop();
    await archiveProfile();
  }
  async function impact() {
    assert(!installed, "Impact requires the local GNU QA build");
    await click("Studio");
    await click(/Branches e worktrees/);
    const operation = p.getByLabel("Operação", { exact: true });
    const name = p.getByLabel("Nome da branch", { exact: true });
    await name.fill("qa-impact");
    await click("Criar branch");
    await p.getByText(/Branch qa-impact criada/).waitFor();
    await operation.selectOption("switch");
    await name.fill("qa-impact");
    await click("Confirmar troca");
    await button(/Branches e worktrees .*qa-impact/).waitFor();
    assert.equal(git(repo, "branch", "--show-current").trim(), "qa-impact");
    await shot("switched");
    const other = path.join(env.root, "peer-impact");
    git(repo, "worktree", "add", "-b", "qa-peer", other, "HEAD");
    fs.writeFileSync(path.join(other, "api.ts"), "// peer\n");
    fs.writeFileSync(file, changed);
    const before = [
      git(repo, "status", "--porcelain"),
      git(repo, "rev-parse", "HEAD"),
      git(repo, "ls-files", "--stage"),
    ];
    await click("Impacto");
    await click("Analisar alterações");
    await button("Repetir análise").waitFor();
    await shot("single");
    await click("Cadastrar worktree");
    await selectFolder(other);
    const compare = p.getByLabel("Comparar a pasta atual com");
    await compare.waitFor();
    await compare.selectOption({ index: 1 });
    await click(/Analisar alterações|Repetir análise/);
    const overlap = p.getByText("Alterado nas duas worktrees").first();
    await overlap.waitFor();
    await overlap.scrollIntoViewIfNeeded();
    await shot("overlap");
    assert.deepEqual(
      [
        git(repo, "status", "--porcelain"),
        git(repo, "rev-parse", "HEAD"),
        git(repo, "ls-files", "--stage"),
      ],
      before,
    );
    assert.equal(fs.readFileSync(file, "utf8"), changed);
    assert.equal(
      fs.readFileSync(path.join(other, "api.ts"), "utf8"),
      "// peer\n",
    );
    await p.getByLabel("Worktree ativa").selectOption({ index: 1 });
    await button(/Branches e worktrees .*qa-peer/).waitFor();
    await click(/Abrir arquivo api.ts/);
    await p.getByText("// peer", { exact: true }).first().waitFor();
    await shot("opened");
  }
  async function keyboard() {
    await p.emulateMedia({ reducedMotion: "reduce" });
    const press = (key) => p.keyboard.press(key);
    async function tab(locator) {
      await locator.waitFor();
      for (let i = 0; i < 80; i++) {
        if (
          await locator.evaluate(
            (el) => globalThis.document.activeElement === el,
          )
        )
          return;
        await press("Tab");
      }
      throw Error("Unreachable via keyboard: " + locator);
    }
    async function palette(label) {
      await press("Control+k");
      await p.locator("dialog[open] input").first().waitFor();
      await p.keyboard.insertText(label);
      await press("Enter");
      await p.locator("dialog[open]").waitFor({ state: "hidden" });
    }
    await tab(button("Guardar decisão"));
    await press("Control+k");
    await p.locator("dialog[open] input").waitFor();
    await press("Escape");
    await p.locator("dialog[open]").waitFor({ state: "hidden" });
    assert(
      await button("Guardar decisão").evaluate(
        (el) => el === globalThis.document.activeElement,
      ),
    );
    await shot("focus");
    await tab(button(/^Laboratório/));
    await press("Enter");
    await p
      .getByRole("heading", { name: "Laboratório", exact: true })
      .waitFor();
    await shot("lab");
    await tab(button("Preferências"));
    await press("Enter");
    const language = p.getByRole("combobox", { name: "Idioma do aplicativo" });
    await tab(language);
    await press("End");
    await tab(button("Aplicar idioma"));
    await press("Enter");
    await button("Resume").waitFor();
    await shot("english");
    await palette("Open Invoice-API in Studio");
    await button(/Branches and worktrees/).waitFor();
    await button(/Open file api.ts/).waitFor();
    assert.match(
      await p
        .getByLabel("Active Worktree")
        .locator("option:checked")
        .innerText(),
      /Invoice-API/,
    );
    await shot("studio-en");
    await palette("Settings");
    const english = p.getByRole("combobox", { name: "App language" });
    await tab(english);
    await press("Home");
    await tab(button("Apply language"));
    await press("Enter");
    await button("Retomar").waitFor();
    await button(/Abrir arquivo api.ts/).waitFor();
    await palette("Retomada");
    await button("Atualizar Git").waitFor();
    await button("Guardar decisão").waitFor();
    await shot("returned");
    for (const label of [
      "Alterações Git",
      "Tarefas",
      "Consultar com Codex",
      "Preparar contexto para o agente",
      "Supervisão",
      "Comparar propostas",
      "Aprendizado",
      "Alertas",
      "Memória do projeto",
      "capturar contexto",
      "KGraph",
      "Replay temporal",
    ]) {
      await palette(label);
      if (label === "KGraph") {
        await p
          .locator("main")
          .getByText(/KGraph/i)
          .first()
          .waitFor();
        continue;
      }
      const name = label === "capturar contexto" ? "Contexto" : label;
      await p
        .locator('nav.flow-tabs button[aria-current="page"]')
        .filter({ hasText: name })
        .waitFor();
      await p.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
      assert.equal(
        await p
          .locator("main")
          .getByText(/\[object Object\]/)
          .count(),
        0,
      );
    }
    await palette("Retomada");
    await button("Guardar decisão").waitFor();
  }
  async function selectFolder(target) {
    assert(!installed, "Picker requires GNU QA");
    const picker = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-File",
        "scripts/flow-picker.ps1",
        "-AppId",
        String(proc.pid),
        "-Target",
        target,
      ],
      { windowsHide: true, stdio: "inherit" },
    );
    const exited = once(picker, "exit");
    await click("Selecionar pasta");
    assert.equal((await exited)[0], 0);
  }
  async function checkNativePicker() {
    assert(!installed, "Picker requires the local GNU QA build");
    await click("Adicionar projeto");
    const invalid = path.join(env.root, "not-git");
    fs.mkdirSync(invalid);
    await selectFolder(invalid);
    await p
      .getByText(/não pertence a um repositório Git/)
      .first()
      .waitFor();
    await shot("invalid");
    await selectFolder(repo);
    await button("Guardar decisão").waitFor();
    await shot("registered");
    await stop();
    const client = service();
    const catalogBefore = await client.request("workspace.list");
    const projectId = catalogBefore.selectedProjectId;
    assert(projectId);
    const before = (await client.request("project.identity", { projectId }))
      .scope;
    await client.close();
    const moved = path.join(env.root, "Invoice-Moved");
    fs.renameSync(repo, moved);
    await launch();
    await click("Relocalizar pasta");
    await selectFolder(moved);
    await p
      .locator("dialog.import-dialog[open]")
      .waitFor({ state: "detached" });
    await p.getByText("Vínculo verificado", { exact: true }).first().waitFor();
    await button("Guardar decisão").waitFor();
    await shot("relocated");
    await stop();
    await launch();
    await p.getByText("Vínculo verificado", { exact: true }).first().waitFor();
    await button("Guardar decisão").waitFor();
    await click("Studio");
    await click(/Abrir arquivo api.ts/);
    const editor = p.getByRole("textbox", { name: /Editor de api/ });
    await editor.waitFor();
    await shot("studio");
    await stop();
    const verify = service();
    const list = await verify.request("workspace.list");
    assert.equal(list.selectedProjectId, projectId);
    assert.equal(list.projects.length, 1);
    assert.equal(
      fs.realpathSync.native(list.projects[0].root),
      fs.realpathSync.native(moved),
    );
    const after = (await verify.request("project.identity", { projectId }))
      .scope;
    assert.deepEqual(after, before);
    await verify.close();
  }
  async function archiveProfile() {
    if (fs.existsSync(path.join(catalog, ".synthetic"))) {
      // WebView2 can hold the cache open briefly after the window closes.
      for (let i = 0; ; i++) {
        try {
          fs.renameSync(
            catalog,
            catalog + "-flow-" + process.pid + "-" + Date.now(),
          );
          break;
        } catch (error) {
          if (i >= 50 || !["EPERM", "EBUSY", "EACCES"].includes(error.code))
            throw error;
          await delay(200);
        }
      }
    }
  }
});
