import { t as tr } from "../locale/index.ts";
import type { ReactNode } from "react";
import {
  AgentObservatory as LiveAgentObservatory,
  BudgetSpectrum as LiveBudgetSpectrum,
  Chronoscope as LiveChronoscope,
  ConflictComparison,
  DivergenceField as LiveDivergenceField,
  GitTopology as LiveGitTopology,
  Instrument,
  PreFlightAstrolabe,
  RevisionStrata as LiveRevisionStrata,
} from "../instruments/LivingInstruments";
import {
  hypotheses,
  plannerSteps,
  replayEvents,
  type MemoryRecord,
  type Source,
  type sessions,
} from "./fixtures";

export { ConflictComparison, Instrument, PreFlightAstrolabe };

export function RevisionStrata({
  record,
  selected,
  onSelect,
}: {
  record: MemoryRecord;
  selected: number;
  onSelect: (version: number) => void;
}) {
  return (
    <LiveRevisionStrata
      revisions={record.revisions.map(({ version, observed }) => ({
        key: String(version),
        indexLabel: `v${version}`,
        description: tr("Observada em {0}", observed),
      }))}
      selectedKey={String(selected)}
      onSelect={(key) => onSelect(Number(key))}
    />
  );
}

type ManifestEntry = Source & { included: boolean };

export function BudgetSpectrum({
  manifest,
  budget,
}: {
  manifest: readonly ManifestEntry[];
  budget: number;
}) {
  return (
    <LiveBudgetSpectrum
      entries={manifest.map((item) => ({
        key: item.id,
        kind: item.kind,
        tokens: item.tokens,
        included: item.included,
      }))}
      budget={budget}
    />
  );
}

export function AgentObservatory({
  session,
}: {
  session: (typeof sessions)[number];
}) {
  return (
    <LiveAgentObservatory
      attemptLabel={`Tentativa ${session.attempt}`}
      stateLabel={tr(session.state)}
      blocked={session.state === "Bloqueada"}
      events={session.events.map((event) => ({ key: event, label: event }))}
    />
  );
}

export function GitTopology({
  selected,
  binding,
  reviewed,
}: {
  selected: readonly string[];
  binding: boolean;
  reviewed: boolean;
}) {
  const shortLabels = [tr("Vínculo"), tr("Comparação"), tr("Revisão")];
  return (
    <LiveGitTopology
      steps={plannerSteps.map((step, index) => ({
        id: step.id,
        shortLabel: shortLabels[index] ?? step.name,
        name: step.name,
        selected: selected.includes(step.id),
      }))}
      binding={binding}
      reviewed={reviewed}
    />
  );
}

export function DivergenceField({
  visible,
  chosen,
}: {
  visible: readonly string[];
  chosen?: string;
}) {
  const items = hypotheses.filter(({ id }) => visible.includes(id));
  return (
    <LiveDivergenceField
      revisionLabel={replayEvents[1].revision}
      items={items.map((item) => ({
        id: item.id,
        title: item.title,
        toneIndex: hypotheses.indexOf(item),
        selected: chosen === item.id,
      }))}
    />
  );
}

export function Chronoscope({
  base,
  target,
  onTarget,
}: {
  base: string;
  target: string;
  onTarget: (id: string) => void;
}) {
  return (
    <LiveChronoscope
      baseId={base}
      targetId={target}
      events={replayEvents.map((event) => ({
        id: event.id,
        label: event.label,
        revision: event.revision,
        effectiveAt: event.effectiveAt,
        recordedAt: event.recordedAt,
        effectiveLabel: event.effective,
        recordedLabel: event.recorded,
      }))}
      onTarget={onTarget}
    />
  );
}

export type { ReactNode };
