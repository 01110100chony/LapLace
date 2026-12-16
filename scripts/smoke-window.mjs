// Disposable GitHub runner only. Exercise the installed Tauri/WebView2 process,
// not a Vite page or a fake native bridge. No personal catalog may be present.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { Buffer } from "node:buffer";
import { performance } from "node:perf_hooks";
import { setTimeout, clearTimeout } from "node:timers";
const { WebSocket, fetch } = globalThis;
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import process from "node:process";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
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
    const listener = createServer();
    listener.listen(0, "127.0.0.1");
    await once(listener, "listening");
    const port = listener.address().port;
    await new Promise((done) => listener.close(done));
    const start = performance.now();
    const child = spawn(join(app, "laplace.exe"), [], {
      windowsHide: false,
      env: {
        ...process.env,
        WEBVIEW2_USER_DATA_FOLDER: join(env.root, "isolated-webview"),
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1 --force-renderer-accessibility --disable-gpu`,
      },
    });
    const closed = once(child, "close");
    t.after(async () => {
      if (child.exitCode === null) child.kill();
      await closed;
    });
    async function waitFor(fn, description) {
      const until = performance.now() + 30000;
      do {
        const result = await fn();
        if (result) return result;
        assert.equal(child.exitCode, null);
        await delay(300);
      } while (performance.now() < until);
      throw new Error(description);
    }
    let lastStatus = "";
    const page = await waitFor(async () => {
      try {
        const pages = await (
          await fetch(`http://127.0.0.1:${port}/json/list`)
        ).json();
        const status = JSON.stringify(pages.map((p) => [p.type, p.url]));
        if (status !== lastStatus) t.diagnostic((lastStatus = status));
        return pages.find(
          (p) =>
            p.webSocketDebuggerUrl &&
            (p.url.includes("tauri.localhost") ||
              p.type === "webview" ||
              p.type === "page"),
        );
      } catch (error) {
        const status = error.cause?.code ?? error.message;
        if (status !== lastStatus) t.diagnostic((lastStatus = status));
        return null;
      }
    }, "WebView2 page missing").catch((error) => {
      if (error.message !== "WebView2 page missing") throw error;
      t.diagnostic(
        "WebView2 debugging endpoint unavailable. Using native UI Automation.",
      );
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-File",
          "scripts/smoke-accessibility.ps1",
          String(child.pid),
        ],
        { stdio: "inherit", timeout: 35000, windowsHide: true },
      );
      return null;
    });
    if (!page) return;
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    t.after(() => socket.close());
    await once(socket, "open");
    let seq = 0;
    function send(method, params = {}) {
      const id = ++seq;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(method)), 10000);
        const receive = (e) => {
          const packet = JSON.parse(e.data);
          if (packet.id !== id) return;
          clearTimeout(timer);
          socket.removeEventListener("message", receive);
          if (packet.error) reject(new Error(packet.error.message));
          else resolve(packet.result);
        };
        socket.addEventListener("message", receive);
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
    const evaluate = async (expression) =>
      (await send("Runtime.evaluate", { expression, returnByValue: true }))
        .result.value;
    await mkdir("window-evidence", { recursive: true });
    const screenshot = async (name) =>
      writeFile(
        `window-evidence/${name}.png`,
        Buffer.from((await send("Page.captureScreenshot")).data, "base64"),
      );
    try {
      await send("Emulation.setDeviceMetricsOverride", {
        width: 1366,
        height: 768,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await waitFor(
        () =>
          evaluate(
            'document.body.innerText.includes("Possível incompatibilidade") && document.body.innerText.includes("reais")',
          ),
        "Changed source not visible",
      );
      t.diagnostic(
        "Cold start to detected change (ms): " +
          Math.round(performance.now() - start),
      );
      await evaluate(
        'document.querySelector(".decision-sheet [role=status]").scrollIntoView({block:"center"})',
      );
      await delay(350);
      await screenshot("retomada");
      await evaluate(
        'document.querySelector(".decision-sheet .cockpit-evidence-box summary").click()',
      );
      await waitFor(
        () =>
          evaluate(
            '!!document.querySelector(".decision-sheet details.cockpit-evidence-box[open]")',
          ),
        "Comparison did not open",
      );
      await evaluate(
        'document.querySelector(".decision-sheet details.cockpit-evidence-box").scrollIntoView({block:"center"})',
      );
      await delay(300);
      await screenshot("comparacao");
      const button = await evaluate(
        `(()=>{const b=[...document.querySelectorAll('button')].find(e=>[e.title,e.getAttribute("aria-label"),e.textContent].some(s=>s?.trim()==="Studio"));if(!b)return false;b.click();return true})()`,
      );
      assert.ok(button, "Studio navigation missing");
      await waitFor(
        () =>
          evaluate(
            'document.body.innerText.includes("Impacto antes de executar")',
          ),
        "Studio did not open",
      );
      await send("Emulation.setDeviceMetricsOverride", {
        width: 911,
        height: 512,
        deviceScaleFactor: 1.5,
        mobile: false,
      });
      await delay(600);
      await screenshot("studio");
    } catch (error) {
      await screenshot("failure");
      t.diagnostic((await evaluate("document.body.innerText")).slice(0, 1800));
      throw error;
    }
  },
);
