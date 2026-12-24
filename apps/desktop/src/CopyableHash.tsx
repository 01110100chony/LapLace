import { t as tr } from "./locale/index.ts";
import { useEffect, useState } from "react";
import { VisualIcon } from "./VisualIcon";

export function CopyableHash({
  value,
  length = 12,
  label = tr("Copiar hash"),
}: {
  value: string;
  length?: number;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; ignore silently.
    }
  }

  return (
    <span className="copyable-hash">
      <code title={value}>
        {value.length > length ? `${value.slice(0, length)}…` : value}
      </code>
      <button
        type="button"
        className="text-button copyable-hash-button"
        aria-label={`${label}: ${value}`}
        title={copied ? tr("Copiado") : value}
        onClick={() => void copy()}
      >
        <VisualIcon name={copied ? "check" : "file"} />
        <span>{copied ? tr("Copiado") : tr("Copiar")}</span>
      </button>
    </span>
  );
}
