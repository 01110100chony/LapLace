import { activeLocale, t as tr } from "./locale/index.ts";
import { useEffect, useState } from "react";
import type {
  EvidencePresentComparison,
  IdentityScope,
  ResumeDecision,
} from "@laplace/contracts";
import { errorMessage, type createDesktopClient } from "./ipc";
import { VisualIcon } from "./VisualIcon";
import { TextComparison } from "./TextComparison";
import { sameScope } from "./studioImpact";

export function StudioSource({
  scope,
  decision,
  decisions,
  review,
}: {
  scope: IdentityScope;
  decision: ResumeDecision;
  decisions: ReturnType<typeof createDesktopClient>["decisions"];
  review: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [comparison, setComparison] = useState<EvidencePresentComparison>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const ref = decision.evidence.ref;
  useEffect(() => {
    if (!ref) return;
    let active = true;
    const { contextId, path, sha256, chunk } = ref;
    void decisions
      .comparePresent(scope, { contextId, path, sha256, chunk })
      .then(
        (result) => {
          if (!active) return;
          const evidence = result.historical.evidence.ref;
          if (
            !sameScope(result.scope, scope) ||
            (evidence &&
              (evidence.sha256 !== sha256 ||
                evidence.chunk !== chunk ||
                evidence.projectId !== scope.projectId ||
                evidence.path !== path ||
                evidence.contextId !== contextId))
          ) {
            setError(tr("A comparação não corresponde à captura selecionada."));
            return;
          }
          setComparison(result);
        },
        (reason: unknown) => {
          if (active) setError(errorMessage(reason));
        },
      );
    return () => {
      active = false;
    };
  }, [expanded, ref, decisions, scope, attempt]);
  function refresh() {
    setComparison(undefined);
    setError("");
    setAttempt((value) => value + 1);
  }
  return (
    <div className="studio-source">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => {
          refresh();
          setExpanded(!expanded);
        }}
      >
        <VisualIcon name="decision" />
        <strong>
          {comparison?.comparison === "differs"
            ? tr("Fonte da decisão") + " · " + tr("Fonte alterada")
            : tr("Fonte da decisão")}
        </strong>
        <span>{decision.content}</span>
        <VisualIcon name="chevron" />
      </button>
      {expanded && (
        <div className="studio-source-info">
          <p>{decision.content}</p>
          <div className="studio-editor-bar">
            <strong>
              {error ||
                (comparison?.comparison === "matches"
                  ? tr("Disco igual à captura")
                  : comparison?.comparison === "differs"
                    ? tr("Disco diferente da captura")
                    : comparison
                      ? tr("Comparação indisponível")
                      : tr("Comparando captura e disco…"))}
            </strong>
            {comparison && (
              <span>
                {new Date(comparison.present.checkedAt).toLocaleString(
                  activeLocale,
                )}{" "}
                {tr("· sem o rascunho")}
              </span>
            )}
            <button type="button" className="button" onClick={refresh}>
              <VisualIcon name="refresh" />
              {tr("Conferir de novo")}
            </button>
            <button type="button" className="button" onClick={review}>
              {tr("Revisar decisão") + " "}
              <VisualIcon name="forward" />
            </button>
          </div>
          {comparison?.comparison === "differs" &&
            comparison.present.text !== null &&
            comparison.historical.excerpt && (
              <>
                <p>
                  {tr("Trecho capturado a partir da linha")}{" "}
                  {comparison.historical.excerpt.firstLine}
                  {" " + tr("e trecho em disco")}
                </p>
                <TextComparison
                  before={comparison.historical.excerpt.text}
                  after={comparison.present.text}
                />
              </>
            )}
        </div>
      )}
    </div>
  );
}
