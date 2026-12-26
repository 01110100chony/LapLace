import { useEffect, useState, useRef } from "react";
import type {
  ArenaSessionRecord,
  VerifierListResult,
} from "@laplace/contracts";
import { type createDesktopClient, errorMessage } from "./ipc";
import { t as tr } from "./locale/index.ts";

export function ArenaChecks({
  session,
  client,
}: {
  session: ArenaSessionRecord;
  client: ReturnType<typeof createDesktopClient>["planner"];
}) {
  const [report, setReport] = useState<VerifierListResult>();
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const alive = useRef(false);
  const { scope, hypotheses } = session;
  useEffect(() => {
    alive.current = true;
    let current = true;
    void client.verifierList(scope).then(
      (r) => {
        if (current) setReport(r);
      },
      (e) => {
        if (current) setError(errorMessage(e));
      },
    );
    return () => {
      current = false;
      alive.current = false;
    };
  }, [client, scope]);
  const comparable =
    hypotheses.length === 2 &&
    !!session.base.head &&
    hypotheses.every(
      (h) =>
        h.state === "completed" &&
        h.executionId &&
        h.dedicatedWorktreeId &&
        h.observedBaseHead === session.base.head &&
        h.criteriaDigest === session.criteriaDigest,
    ) &&
    new Set(hypotheses.map((h) => h.dedicatedWorktreeId)).size === 2;
  const approved = report?.items.filter((v) => v.approvalStatus === "approved");
  return (
    <section className="work-stack">
      <h3>{tr("Mesmo teste nas duas worktrees")}</h3>
      <p>
        {session.objective} · HEAD <code>{session.base.head}</code>
      </p>
      {(!approved?.length || !comparable) && (
        <p>
          {tr(
            "Inconclusivo. Confira a base Git e aprove um verificador em Supervisão.",
          )}
        </p>
      )}
      {error && <strong role="alert">{error}</strong>}
      {approved?.map((v) => {
        const runs = hypotheses.map(
          (h) =>
            report?.runs
              .filter(
                (r) =>
                  r.executionId === h.executionId &&
                  !!h.executionId &&
                  r.definitionDigest === v.definitionDigest &&
                  r.definitionId === v.definitionId,
              )
              .sort((a, b) => b.ranAt.localeCompare(a.ranAt))[0],
        );
        return (
          <div key={v.definitionDigest} className="work-stack">
            <strong>{v.label}</strong>
            <code>
              {JSON.stringify(v.argv)} · {v.cwdRelative} · {v.timeoutMs} ms
            </code>
            <button
              className="button"
              type="button"
              disabled={
                running || !comparable || session.status !== "ready_for_review"
              }
              onClick={async () => {
                setRunning(true);
                setError("");
                try {
                  for (const h of hypotheses) {
                    if (!alive.current || !h.executionId) return;
                    await client.verifierRun({
                      ...scope,
                      definitionId: v.definitionId,
                      expectedDefinitionDigest: v.definitionDigest,
                      executionId: h.executionId,
                      requestId: crypto.randomUUID(),
                    });
                  }
                } catch (e) {
                  setError(errorMessage(e));
                } finally {
                  if (alive.current)
                    try {
                      setReport(await client.verifierList(scope));
                    } catch (e) {
                      setError(errorMessage(e));
                    } finally {
                      setRunning(false);
                    }
                }
              }}
            >
              {tr("Executar comando aprovado nas duas alternativas")}
            </button>
            {!comparable ||
            runs.some((r) => !r || r.state === "blocked" || r.timedOut) ? (
              <span>{tr("Inconclusivo")}</span>
            ) : null}
            {hypotheses.map((h, i) => (
              <details key={h.hypothesisId}>
                <summary>
                  {h.label} · {runs[i]?.state ?? tr("Sem teste")}
                </summary>
                <code>
                  {h.executionId} · {runs[i]?.ranAt} ·{" "}
                  {runs[i]?.definitionDigest}
                </code>
                <pre>
                  {runs[i]?.stdoutExcerpt}
                  {"\n"}
                  {runs[i]?.stderrExcerpt}
                </pre>
              </details>
            ))}
          </div>
        );
      })}
    </section>
  );
}
