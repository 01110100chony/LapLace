import { t as tr } from "../locale/index.ts";
import type { ReactNode } from "react";

export function Instrument({
  title,
  detail,
  children,
  className,
}: {
  title: string;
  detail?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure className={["lab-instrument", className].filter(Boolean).join(" ")}>
      <figcaption>
        <strong>{title}</strong>
        {detail && <span>{detail}</span>}
      </figcaption>
      {children}
    </figure>
  );
}

export type RevisionStrataItem = {
  key: string;
  indexLabel: string;
  description: ReactNode;
};

export function RevisionStrata({
  title = tr("Estratigrafia de revisões"),
  detail,
  revisions,
  selectedKey,
  onSelect,
}: {
  title?: string;
  detail?: ReactNode;
  revisions: readonly RevisionStrataItem[];
  selectedKey: string;
  onSelect: (key: string) => void;
}) {
  return (
    <Instrument title={title} detail={detail}>
      <ol className="revision-strata" aria-label={tr("Revisões do registro")}>
        {revisions.map(({ key, indexLabel, description }) => (
          <li key={key}>
            <button
              type="button"
              aria-pressed={key === selectedKey}
              onClick={() => onSelect(key)}
            >
              <span className="strata-index">{indexLabel}</span>
              <span>{description}</span>
              <span className="strata-line" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
    </Instrument>
  );
}

export type BudgetSpectrumEntry = {
  key: string;
  kind: string;
  tokens: number;
  included: boolean;
};

export function BudgetSpectrum({
  title = tr("Espectro de orçamento"),
  entries,
  budget,
  usedTokens,
  requestedTokens,
  omittedCount,
}: {
  title?: string;
  entries: readonly BudgetSpectrumEntry[];
  budget: number;
  usedTokens?: number;
  requestedTokens?: number;
  omittedCount?: number;
}) {
  const included = entries.filter((item) => item.included);
  const omitted = entries.filter((item) => !item.included);
  const used =
    usedTokens ?? included.reduce((total, item) => total + item.tokens, 0);
  const requested =
    requestedTokens ?? entries.reduce((total, item) => total + item.tokens, 0);
  const effectiveOmitted = omittedCount ?? omitted.length;
  const safeBudget = Math.max(1, budget);
  const scale = Math.max(safeBudget, requested, used, 1);
  const width = (tokens: number) =>
    ((Math.max(0, tokens) / scale) * 100).toString() + "%";

  return (
    <Instrument
      title={title}
      detail={
        <>
          {used}
          {" " + tr("de") + " "}
          {budget}
          {" " + tr("tokens estimados")}
        </>
      }
    >
      <div className="budget-spectrum" aria-hidden="true">
        <div className="spectrum-track">
          {included.map((item) => (
            <span
              key={item.key}
              data-source={item.kind}
              style={{ width: width(item.tokens) }}
            />
          ))}
          <span
            className="spectrum-unused"
            style={{ width: width(Math.max(0, safeBudget - used)) }}
          />
          {effectiveOmitted > 0 && (
            <span
              className="spectrum-overflow"
              style={{ width: width(Math.max(0, scale - safeBudget)) }}
            />
          )}
        </div>
        <div className="spectrum-limit" style={{ left: width(safeBudget) }} />
      </div>
      <p className="instrument-note">
        {requested}
        {" " + tr("solicitados ·") + " "}
        {effectiveOmitted}{" "}
        {effectiveOmitted === 1 ? tr("fonte omitida") : tr("fontes omitidas")}
      </p>
    </Instrument>
  );
}

export function ConflictComparison({
  title = tr("Comparação de conflito"),
  detail = tr("Revisão humana"),
  leftTitle,
  leftBody,
  leftFooter,
  rightTitle,
  rightBody,
  rightFooter,
}: {
  title?: string;
  detail?: ReactNode;
  leftTitle: ReactNode;
  leftBody: ReactNode;
  leftFooter?: ReactNode;
  rightTitle: ReactNode;
  rightBody: ReactNode;
  rightFooter?: ReactNode;
}) {
  return (
    <Instrument title={title} detail={detail} className="conflict-instrument">
      <div className="conflict-pair">
        <div>
          <h3>{leftTitle}</h3>
          <p>{leftBody}</p>
          {leftFooter}
        </div>
        <div>
          <h3>{rightTitle}</h3>
          <p>{rightBody}</p>
          {rightFooter}
        </div>
      </div>
    </Instrument>
  );
}

export function AgentObservatory({
  title = tr("Observatório de execução"),
  attemptLabel,
  stateLabel,
  blocked = false,
  events,
}: {
  title?: string;
  attemptLabel: ReactNode;
  stateLabel: string;
  blocked?: boolean;
  events: readonly { key: string; label: ReactNode }[];
}) {
  return (
    <Instrument
      title={title}
      detail={
        <>
          {attemptLabel} · {stateLabel}
        </>
      }
      className="agent-observatory"
    >
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="lv-orbit" cx="60" cy="60" r="50" />
        <circle
          className={blocked ? "lv-warn" : "lv-source"}
          cx="60"
          cy="60"
          r="37"
          strokeDasharray={blocked ? "5 4" : "1 4"}
        />
        <circle className="lv-hub" cx="60" cy="60" r="22" />
        <text className="lv-lambda" x="60" y="68">
          λ
        </text>
      </svg>
      <ol aria-label={tr("Eventos da tentativa")}>
        {events.map((event) => (
          <li key={event.key}>{event.label}</li>
        ))}
      </ol>
    </Instrument>
  );
}

export type TopologyStepItem = {
  id: string;
  shortLabel: string;
  name: string;
  selected: boolean;
};

export function GitTopology({
  title = tr("Topologia do plano"),
  detail,
  baseLabel = tr("Checkout original"),
  branchLabel = tr("Worktree proposta"),
  steps,
  binding,
  reviewed,
}: {
  title?: string;
  detail?: string;
  baseLabel?: string;
  branchLabel?: string;
  steps: readonly TopologyStepItem[];
  binding: boolean;
  reviewed: boolean;
}) {
  const stepPositions = steps.length
    ? steps.map((step, index) => ({
        ...step,
        x:
          steps.length === 1
            ? 360
            : 225 + (index / Math.max(1, steps.length - 1)) * 270,
      }))
    : [];
  const selectedNames = steps
    .filter((step) => step.selected)
    .map((step) => step.name);

  return (
    <Instrument
      title={title}
      detail={
        detail ??
        (reviewed
          ? tr("Revisado")
          : binding
            ? tr("Vínculo confirmado")
            : tr("Vínculo pendente"))
      }
    >
      <svg
        className="instrument-svg topology-svg"
        viewBox="0 0 680 130"
        role="img"
        aria-label={
          tr("{0} e {1}. Etapas selecionadas:", baseLabel, branchLabel) +
          " " +
          (selectedNames.join(", ") || "nenhuma")
        }
      >
        <path className="lv-grid" d="M42 92H635" strokeWidth="2" />
        <path
          className={binding ? "lv-accent" : "lv-warn"}
          d="M75 92C137 92 136 45 198 45H634"
          strokeWidth="2"
          strokeDasharray={binding ? undefined : "5 4"}
        />
        <circle className="lv-dot-source" cx="75" cy="92" r="7" />
        <text className="instrument-axis" x="42" y="116">
          {baseLabel}
        </text>
        <text className="instrument-axis" x="198" y="26">
          {branchLabel}
        </text>
        {stepPositions.map((step) => (
          <g key={step.id}>
            <circle
              className={step.selected ? "lv-dot-accent" : "lv-panel"}
              cx={step.x}
              cy="45"
              r="9"
            />
            <text
              className="instrument-axis"
              x={step.x}
              y="70"
              textAnchor="middle"
            >
              {step.shortLabel}
            </text>
          </g>
        ))}
        <circle
          className={reviewed ? "lv-dot-green" : "lv-hub"}
          cx="635"
          cy="45"
          r="12"
        />
      </svg>
    </Instrument>
  );
}

export type PreFlightCondition = {
  label: string;
  value: ReactNode;
  ok: boolean;
};

export function PreFlightAstrolabe({
  title = tr("Astrolábio de prontidão"),
  detail,
  conditions,
}: {
  title?: string;
  detail?: ReactNode;
  conditions: readonly PreFlightCondition[];
}) {
  const stepAngle = conditions.length > 0 ? 360 / conditions.length : 90;
  return (
    <Instrument title={title} detail={detail} className="preflight-instrument">
      <svg viewBox="0 0 176 176" aria-hidden="true">
        <circle className="lv-orbit" cx="88" cy="88" r="78" />
        <circle className="lv-orbit" cx="88" cy="88" r="51" />
        <circle className="lv-hub" cx="88" cy="88" r="30" />
        <text className="lv-lambda" x="88" y="98">
          λ
        </text>
        {conditions.map((condition, index) => (
          <path
            key={condition.label}
            className={condition.ok ? "lv-source" : "lv-warn"}
            d="M96 16A72 72 0 0 1 160 80"
            strokeWidth="6"
            strokeLinecap="round"
            transform={`rotate(${index * stepAngle} 88 88)`}
          />
        ))}
      </svg>
      <dl>
        {conditions.map(({ label, value, ok }) => (
          <div key={label} data-blocked={!ok}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Instrument>
  );
}

export type DivergenceItem = {
  id: string;
  title: string;
  toneIndex?: number;
  selected?: boolean;
};

export function DivergenceField({
  title = tr("Bifurcação de hipóteses"),
  revisionLabel,
  items,
}: {
  title?: string;
  revisionLabel: ReactNode;
  items: readonly DivergenceItem[];
}) {
  const tones = ["lv-accent", "lv-source", "lv-task"] as const;
  return (
    <Instrument
      title={title}
      detail={
        <>
          {tr("Base Git") + " "}
          <code>{revisionLabel}</code>
        </>
      }
    >
      <svg
        className="instrument-svg"
        viewBox="0 0 700 154"
        role="img"
        aria-label={
          tr("Trajetórias da mesma base:") +
          " " +
          items.map(({ title: itemTitle }) => itemTitle).join(", ")
        }
      >
        <ellipse className="lv-orbit" cx="70" cy="77" rx="43" ry="34" />
        <circle className="lv-hub" cx="70" cy="77" r="21" />
        <text className="lv-lambda" x="70" y="85">
          λ
        </text>
        {items.map((item, index) => {
          const y = 77 + (index - (items.length - 1) / 2) * 42;
          const tone = tones[(item.toneIndex ?? index) % tones.length];
          return (
            <g key={item.id} className={tone}>
              <path
                d={`M90 77 C175 77 180 ${y} 286 ${y} H335`}
                strokeWidth={item.selected ? 4 : 2}
              />
              <circle
                cx="335"
                cy={y}
                r={item.selected ? 7 : 4}
                fill="var(--instrument-tone)"
              />
              <text className="instrument-axis" x="355" y={y + 4}>
                {item.title}
                {item.selected ? " · selecionada" : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </Instrument>
  );
}

export type ChronoscopeEvent = {
  id: string;
  label: string;
  revision: string;
  effectiveAt: string;
  recordedAt: string;
  effectiveLabel: string;
  recordedLabel: string;
};

export function Chronoscope({
  title = tr("Cronoscópio bitemporal"),
  events,
  baseId,
  targetId,
  onTarget,
}: {
  title?: string;
  events: readonly ChronoscopeEvent[];
  baseId: string;
  targetId: string;
  onTarget: (id: string) => void;
}) {
  if (events.length === 0) {
    return (
      <Instrument title={title}>
        <p className="instrument-note">
          {tr("Nenhum marco bitemporal disponível.")}
        </p>
      </Instrument>
    );
  }
  const instants = events
    .flatMap(({ effectiveAt, recordedAt }) => [
      Date.parse(effectiveAt),
      Date.parse(recordedAt),
    ])
    .filter((value) => Number.isFinite(value));
  const start = instants.length > 0 ? Math.min(...instants) : 0;
  const end = instants.length > 0 ? Math.max(...instants) : 1;
  const span = Math.max(1, end - start);
  const xFor = (instant: string, fallbackIndex: number) => {
    const parsed = Date.parse(instant);
    if (!Number.isFinite(parsed) || end === start) {
      return events.length === 1
        ? 382
        : 150 + (fallbackIndex / Math.max(1, events.length - 1)) * 465;
    }
    return 150 + ((parsed - start) / span) * 465;
  };
  const firstIndex = Math.max(
    0,
    events.findIndex(({ id }) => id === baseId),
  );
  const lastIndex = Math.max(
    0,
    events.findIndex(({ id }) => id === targetId),
  );
  const first = events[firstIndex]!;
  const last = events[lastIndex]!;
  const xBase = xFor(first.effectiveAt, firstIndex);
  const xTarget = xFor(last.effectiveAt, lastIndex);
  const middle = (xBase + xTarget) / 2;

  return (
    <Instrument
      title={title}
      detail={
        <>
          <code>{first.revision}</code> → <code>{last.revision}</code>
        </>
      }
    >
      <svg className="instrument-svg" viewBox="0 0 680 132" aria-hidden="true">
        <text className="instrument-axis" x="18" y="58">
          {tr("Vigência (V)")}
        </text>
        <text className="instrument-axis" x="18" y="104">
          {tr("Registro (K)")}
        </text>
        <path className="lv-accent" d="M130 54H640" opacity=".66" />
        <path className="lv-source" d="M130 100H640" opacity=".66" />
        {first.id !== last.id && (
          <path
            className="lv-accent"
            strokeWidth="2"
            strokeDasharray="4 4"
            d={`M${xBase} 54 Q${middle} -6 ${xTarget} 54`}
          />
        )}
        {events.map((event, index) => {
          const vx = xFor(event.effectiveAt, index);
          const kx = xFor(event.recordedAt, index);
          return (
            <g
              key={event.id}
              opacity={event.id === targetId || event.id === baseId ? 1 : 0.56}
            >
              <line
                className="lv-grid"
                x1={vx}
                y1="54"
                x2={kx}
                y2="100"
                strokeWidth="2"
              />
              <circle
                className="lv-dot-accent"
                cx={vx}
                cy="54"
                r={event.id === targetId ? 7 : 4}
              />
              <circle className="lv-dot-source" cx={kx} cy="100" r="5" />
              <text
                className="instrument-axis"
                x={kx}
                y="121"
                textAnchor="middle"
              >
                {event.revision}
              </text>
            </g>
          );
        })}
      </svg>
      <div
        className="chrono-events"
        role="group"
        aria-label={tr("Momento a inspecionar")}
      >
        {events.map((event) => (
          <button
            type="button"
            key={event.id}
            aria-pressed={event.id === targetId}
            onClick={() => onTarget(event.id)}
          >
            <strong>{event.label}</strong>
            <small>V {event.effectiveLabel}</small>
            <small>K {event.recordedLabel}</small>
          </button>
        ))}
      </div>
    </Instrument>
  );
}
