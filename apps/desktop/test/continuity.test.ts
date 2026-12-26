import assert from "node:assert/strict";
import { test } from "node:test";
import { proposalFrom, nextStep } from "../src/continuity.ts";
import {
  projectDestinations,
  areaFor,
  projectActions,
} from "../src/navigation.ts";
import type { ResumeSummary } from "@laplace/contracts";
import { translate } from "../src/locale/index.ts";

test("E13 • local proposal retains the condition and rejects speculation", () => {
  const phrase =
    "Vamos manter o motor em Python até termos benchmarks que justifiquem a migração para Rust";
  assert.equal(proposalFrom(phrase), phrase);
  assert.equal(proposalFrom(phrase + "?"), undefined);
  assert.equal(proposalFrom("Hipótese: " + phrase), undefined);
  assert.equal(proposalFrom("Maybe we could use Rust."), undefined);
});
test("E03 • a blocking condition precedes review, source, interruption and continuity", () => {
  const sample = (state: string, blockedByConflict = false) =>
    ({
      nextAction: { blockedByConflict },
      activity: { lastExecution: { state, reviewChoice: null } },
    }) as ResumeSummary;
  assert.equal(nextStep(sample("completed", true), true), "blocked");
  assert.equal(nextStep(sample("completed"), true), "review");
  assert.equal(nextStep(sample("failed"), true), "source");
  assert.equal(nextStep(sample("cancelled"), false), "interrupted");
  assert.equal(nextStep(sample("timeout"), false), "interrupted");
  assert.equal(nextStep(sample("running"), false), "continue");
});
test("E15 • every former operational section remains addressable", () => {
  assert.equal(new Set(projectDestinations.map((d) => areaFor(d.id))).size, 4);
  for (const d of projectDestinations)
    assert(projectActions.some((a) => a.id === d.id));
  assert.equal(areaFor("intelligence", "replay"), "memory");
  assert.equal(areaFor("context", "compiler"), "tasks");
  for (const alias of [
    "capturar contexto",
    "supervisão",
    "kgraph",
    "comparar propostas",
    "alterações git",
  ])
    assert(
      projectActions.some((a) =>
        (a.label + " " + a.aliases).toLowerCase().includes(alias),
      ),
    );
  assert.equal(translate("en", "Guardar decisão"), "Save decision");
});
