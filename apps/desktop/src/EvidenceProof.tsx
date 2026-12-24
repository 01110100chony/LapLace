import { activeLocale, t as tr } from "./locale/index.ts";
import type { ResolvedEvidence } from "@laplace/contracts";
import { CopyableHash } from "./CopyableHash";
import { VisualIcon } from "./VisualIcon";

const dateTime = new Intl.DateTimeFormat(activeLocale, {
  dateStyle: "short",
  timeStyle: "short",
});
export function formatObservation(iso: string) {
  return dateTime.format(new Date(iso));
}

export const proofCoverage = {
  full: tr("Integral"),
  partial: tr("Parcial"),
  none: tr("Ausente"),
};
const gapText = {
  no_source_attached: tr("Nenhuma fonte vinculada"),
  source_unavailable: tr("Fonte indisponível"),
  source_digest_mismatch: tr("Digest divergente"),
  source_omitted: tr("Trecho omitido na captura"),
  source_cross_scope: tr("Fonte fora do vínculo atual"),
};

export function EvidenceProof({ proof }: { proof: ResolvedEvidence }) {
  const { evidence, excerpt } = proof;
  return (
    <figure className="evidence-proof" data-state={evidence.state}>
      <figcaption>
        <span className="artifact-icon" data-kind="source">
          <VisualIcon name="file" />
        </span>
        <div>
          <strong>
            {evidence.state === "verified"
              ? tr("Prova histórica preservada")
              : gapText[evidence.gap]}
          </strong>
          {evidence.ref && <code>{evidence.ref.path}</code>}
        </div>
      </figcaption>
      <dl className="evidence-facts">
        {evidence.sourceOrigin !== "none" && (
          <div>
            <dt>{tr("Origem")}</dt>
            <dd>
              {evidence.sourceOrigin === "context_search"
                ? tr("Índice C02")
                : tr("Captura C01")}
            </dd>
          </div>
        )}
        {evidence.capturedAt && (
          <div>
            <dt>{tr("Capturada em")}</dt>
            <dd>
              <time dateTime={evidence.capturedAt}>
                {formatObservation(evidence.capturedAt)}
              </time>
            </dd>
          </div>
        )}
        <div>
          <dt>{tr("Cobertura")}</dt>
          <dd>{proofCoverage[evidence.coverage]}</dd>
        </div>
        {evidence.ref && (
          <div>
            <dt>SHA-256</dt>
            <dd>
              <CopyableHash
                value={evidence.ref.sha256}
                label={tr("Copiar SHA-256")}
              />
            </dd>
          </div>
        )}
        {excerpt && (
          <div>
            <dt>{tr("Linhas")}</dt>
            <dd>
              {excerpt.firstLine}–{excerpt.lastLine}
            </dd>
          </div>
        )}
      </dl>
      {excerpt && (
        <pre tabIndex={0} className="cockpit-excerpt">
          {excerpt.text}
        </pre>
      )}
    </figure>
  );
}
