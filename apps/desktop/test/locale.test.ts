import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveLocale, translate } from "../src/locale/index.ts";
import { english } from "../src/locale/en.ts";

test("The language preference accepts English and Brazilian Portuguese", () => {
  assert.equal(resolveLocale("en"), "en");
  assert.equal(resolveLocale("pt-BR"), "pt-BR");
  assert.equal(resolveLocale("en-GB"), "pt-BR");
  assert.equal(resolveLocale(null), "pt-BR");
});

test("Localization preserves interpolated user text and falls back to the source", () => {
  assert.equal(
    translate("en", "Abrir {0} no Studio", "Meu Projeto"),
    "Open Meu Projeto in Studio",
  );
  assert.equal(
    translate("pt-BR", "Abrir {0} no Studio", "Meu Projeto"),
    "Abrir Meu Projeto no Studio",
  );
  assert.equal(translate("en", "Mensagem nova"), "Mensagem nova");
  assert.equal(translate("en", "toString"), "toString");
});

test("English messages preserve every interpolation placeholder", () => {
  const tokens = (text: string) => (text.match(/\{\d+\}/g) ?? []).sort();
  for (const [source, message] of Object.entries(english)) {
    assert.ok(message.trim(), source);
    assert.deepEqual(tokens(message), tokens(source), source);
  }
});
