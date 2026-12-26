// Browser-only fixture. All clients in this file are in-memory doubles.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { MemorySuggestion } from "../src/MemorySuggestion";
import { DecisionForm } from "../src/DecisionForm";
import { Flow } from "../src/flow";
import { ArenaChecks } from "../src/ArenaChecks";
const text =
  "Vamos manter o motor em Python até termos benchmarks que justifiquem a migração para Rust";
const context = {
  browse: async () => ({ items: [] }),
  list: async () => ({ items: [] }),
};
const session = {
  base: { head: "same" },
  scope: {},
  status: "ready_for_review",
  criteriaDigest: "criteria",
  hypotheses: ["one", "two"].map((id) => ({
    label: id,
    hypothesisId: id,
    executionId: id,
    dedicatedWorktreeId: id,
    state: "completed",
    observedBaseHead: "same",
    criteriaDigest: "criteria",
  })),
};
const verifier = {
  definitionDigest: "v1",
  definitionId: "test",
  approvalStatus: "approved",
  argv: ["node", "verify.mjs"],
};
const runs = [];
const client = {
  verifierList: async () => ({ items: [verifier], runs: [...runs] }),
  verifierRun: async (req) => {
    if (
      req.expectedDefinitionDigest !== verifier.definitionDigest ||
      req.definitionId !== verifier.definitionId
    )
      throw Error("wrong verifier");
    runs.push({
      ...verifier,
      executionId: req.executionId,
      state: req.executionId === "one" ? "passed" : "failed",
      ranAt: new Date().toISOString(),
    });
  },
};
function Fixture() {
  const [draft, setDraft] = useState();
  const [saved, save] = useState(null);
  const [round, remount] = useState(0);
  const [attempt, increment] = useState(0);
  const [invalid, changeBase] = useState(false);
  const flow = { key: "synthetic", decide: setDraft };
  return (
    <Flow.Provider value={flow}>
      <button onClick={() => remount(round + 1)}>Reabrir resultado</button>
      <MemorySuggestion origin="Mock 1" key={"a" + round} text={text} />
      <MemorySuggestion origin="Mock 2" key={"b" + round} text={text} />
      {draft && (
        <DecisionForm
          initial={draft}
          context={context}
          projectId="synthetic"
          scope={{}}
          decisions={{
            record: async (value) => {
              increment((n) => n + 1);
              if (!attempt) throw Error("synthetic service interruption");
              save(value);
            },
          }}
          close={() => setDraft(undefined)}
        />
      )}
      <output id="receipt">{JSON.stringify(saved)}</output>
      <button onClick={() => changeBase(true)}>Divergir base</button>
      <ArenaChecks
        session={
          invalid ? { ...session, base: { head: "different" } } : session
        }
        client={client}
      />
    </Flow.Provider>
  );
}
createRoot(globalThis.document.getElementById("test")).render(<Fixture />);
