import { t as tr } from "../locale/index.ts";
import { useId, type ReactNode } from "react";
import { previewDestinations, type PreviewId } from "../navigation";
import { VisualIcon, type IconName } from "../VisualIcon";
import { WorkHeading } from "../WorkView";
import { findSource } from "./fixtures";

export type NavigatePreview = (id: PreviewId, focus?: string) => void;

export function PreviewLinks({
  ids,
  navigate,
}: {
  ids: readonly PreviewId[];
  navigate: NavigatePreview;
}) {
  return (
    <div
      className="preview-related"
      aria-label={tr("Experiências relacionadas")}
    >
      {ids.map((id) => {
        const entry = previewDestinations.find((item) => item.id === id)!;
        return (
          <button
            type="button"
            className="text-button"
            key={id}
            onClick={() => navigate(id)}
          >
            {entry.label} <VisualIcon name="forward" />
          </button>
        );
      })}
    </div>
  );
}

export function PreviewSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: IconName;
  children: ReactNode;
}) {
  const heading = useId();
  return (
    <section className="preview-section" aria-labelledby={heading}>
      {icon ? (
        <WorkHeading id={heading} title={title} icon={icon} />
      ) : (
        <h2 id={heading}>{title}</h2>
      )}
      {children}
    </section>
  );
}

export function PreviewRow({
  title,
  detail,
  active,
  onClick,
}: {
  title: string;
  detail: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="preview-row"
      aria-current={active ? "true" : undefined}
      onClick={onClick}
    >
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <VisualIcon name="chevron" />
    </button>
  );
}

export function Evidence({ id }: { id: string }) {
  const source = findSource(id);
  if (!source) return null;
  return (
    <figure className="preview-evidence">
      <figcaption>
        <VisualIcon name="file" /> <code>{source.path}</code>{" "}
        <span>
          {tr(source.kind)} · {tr("dados de exemplo")}
        </span>
      </figcaption>
      <blockquote>{source.excerpt}</blockquote>
    </figure>
  );
}
