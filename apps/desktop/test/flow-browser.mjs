import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath, URL } from "node:url";
import { build } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");
test("E12, E13, E14 • controlled browser interactions", async (t) => {
  const result = await build({
    root: fileURLToPath(new URL("../", import.meta.url)),
    build: {
      write: false,
      rollupOptions: {
        input: fileURLToPath(new URL("./flow-fixture.jsx", import.meta.url)),
        output: { inlineDynamicImports: true, format: "iife" },
      },
    },
  });
  const browser = await chromium.launch({ channel: "msedge" });
  t.after(() => browser.close());
  const p = await browser.newPage({ reducedMotion: "reduce" });
  p.on("pageerror", (e) => globalThis.console.error(e.message));
  p.setDefaultTimeout(15000);
  // crypto.randomUUID requires a trustworthy origin. Serve only the in-memory fixture.
  await p.route("**/*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<main id="test"></main>',
    }),
  );
  await p.goto("http://127.0.0.1/fixture");
  assert(await p.evaluate(() => globalThis.isSecureContext));
  await p.addScriptTag({
    content: result.output.find((f) => f.type === "chunk").code,
  });
  const buttons = (name) => p.getByRole("button", { name });
  const ignore = buttons("Ignorar");
  await ignore.first().click();
  await buttons("Reabrir resultado").click();
  assert.equal(await ignore.count(), 1);
  await buttons("Editar antes de guardar").click();
  const content = p.getByRole("textbox", { name: "Decisão", exact: true });
  await content.waitFor();
  const value = await content.inputValue();
  assert.match(
    value,
    /até termos benchmarks que justifiquem a migração para Rust$/,
  );
  assert.match(await p.getByLabel("Motivo").inputValue(), /Mock 2/);
  await content.fill(value + ".");
  await p.getByLabel("Autor", { exact: true }).fill("Local");
  const approval = p.getByRole("checkbox", { name: /Confirmo autoria/ });
  const submit = buttons("Salvar decisão");
  assert(await submit.isDisabled());
  await approval.check();
  await submit.click();
  await p.getByRole("alert").waitFor();
  assert.equal(await content.inputValue(), value + ".");
  assert.equal(await p.locator("#receipt").textContent(), "null");
  assert(await submit.isDisabled());
  await approval.check();
  await submit.click();
  await content.waitFor({ state: "hidden" });
  const saved = JSON.parse(await p.locator("#receipt").textContent());
  assert.equal(saved.content, value + ".");
  assert.equal(saved.humanConfirmed, true);
  assert.equal(saved.promoteCanonical, false);
  await buttons("Reabrir resultado").click();
  assert.equal(await ignore.count(), 0);
  const run = buttons("Executar comando aprovado nas duas alternativas");
  await p.getByText("Inconclusivo", { exact: true }).waitFor();
  await run.click();
  await p.getByText("one · passed").waitFor();
  await p.getByText("two · failed").waitFor();
  await buttons("Divergir base").click();
  await p.getByText(/Inconclusivo. Confira/).waitFor();
  assert(await run.isDisabled());
});
