import { t as tr } from "./locale/index.ts";
import type { ReactNode } from "react";
import type { PlannerBackendMode } from "@laplace/contracts";
import { VisualIcon, type IconName } from "./VisualIcon";

export const executionLabels: Record<PlannerBackendMode, string> = {
  mock_supervised: tr("Simulação local (Mock)"),
  local_process_job: tr("Processo local"),
  codex_cli_workspace: "Codex · Workspace Dev",
  codex_cli_isolated: tr("Codex isolado"),
};

export function WorkbenchNav<T extends string>({
  label,
  items,
  current,
  select,
  refresh,
  busy,
}: {
  label: string;
  items: readonly (readonly [T, string, IconName])[];
  current: T;
  select: (id: T) => void;
  refresh: () => void;
  busy: boolean;
}) {
  return (
    <div className="bench-toolbar">
      <nav aria-label={label}>
        {items.map(([id, title, icon]) => (
          <button
            key={id}
            type="button"
            aria-current={id === current ? "page" : undefined}
            onClick={() => select(id)}
          >
            <VisualIcon name={icon} />
            {title}
          </button>
        ))}
      </nav>
      <button
        type="button"
        className="button bench-refresh"
        onClick={refresh}
        disabled={busy}
      >
        <VisualIcon name="refresh" />
        {tr("Atualizar")}
      </button>
    </div>
  );
}

export function BenchHeading({
  icon,
  title,
  detail,
  children,
}: {
  icon: IconName;
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <header className="bench-heading">
      <span className="bench-symbol">
        <VisualIcon name={icon} />
      </span>
      <div>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
      {children}
    </header>
  );
}

export function ComparisonSide({
  side,
  title,
  children,
}: {
  side: "A" | "B";
  title: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="bench-side" data-side={side}>
      <legend>
        <span aria-hidden="true">{side}</span>
        {title}
        <svg
          viewBox="0 0 148 42"
          aria-hidden="true"
          className="side-trace"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path opacity=".32" d="M0 30H148M58 12H148" strokeDasharray="3 4" />
          <path d="M0 30H36C58 30 54 12 76 12H148" />
          <circle cx="30" cy="30" r="3" fill="currentColor" />
          <circle cx="84" cy="12" r="3.5" fill="var(--sheet)" />
          <circle cx="119" cy="12" r="3" fill="currentColor" />
        </svg>
      </legend>
      <div className="side-fields">{children}</div>
    </fieldset>
  );
}
