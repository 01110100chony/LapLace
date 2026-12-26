import { useFlow } from "./flow";
import { activeLocale, t as tr } from "./locale/index.ts";
import { useEffect, useId, useState } from "react";
import type {
  GitPlanRecord,
  ProjectIdentityResult,
  ResumeSummary,
  WorkingChange,
  WorkingList,
} from "@laplace/contracts";
import { errorMessage, type createDesktopClient } from "./ipc";
import type { ProjectSection } from "./navigation";
import { assessImpact, sameScope, siblingWorktrees } from "./studioImpact";
import { createLatestRequest } from "./workspace";
import { WorkHeading } from "./WorkView";
import "./studio-impact.css";

type Client = ReturnType<typeof createDesktopClient>;
type Scan = {
  current: WorkingList;
  peer?: WorkingList;
  plans: GitPlanRecord[];
};

function changeText(change: WorkingChange) {
  return change.from
    ? `${change.from} → ${change.path}`
    : `${change.status} ${change.path}`;
}

function Paths({
  rows,
  openFile,
}: {
  openFile: (path: string) => void;
  rows: ReturnType<typeof assessImpact>["review"];
}) {
  return (
    <ul className="impact-paths">
      {rows.map((row) => (
        <li key={row.path}>
          <strong>
            <code>{row.path}</code>
          </strong>
          <div>
            {row.current &&
              !row.current.submodule &&
              !row.current.status.endsWith("D") && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => openFile(row.current!.path)}
                >
                  {tr("Abrir no editor")}
                </button>
              )}
            {row.conflict && <strong>{tr("Conflito no índice Git")}</strong>}
            {row.overlap && <span>{tr("Alterado nas duas worktrees")}</span>}
            {row.planned && (
              <span>
                {row.planOverlap
                  ? tr("Plano sobre alteração local")
                  : tr("Alvo do plano")}
              </span>
            )}
            {row.decision && <span>{tr("Fonte da decisão")}</span>}
          </div>
          {row.current && (
            <small>
              {tr("Atual ·") + " "}
              <code>{changeText(row.current)}</code>
            </small>
          )}
          {row.peer && (
            <small>
              {tr("Outra ·") + " "}
              <code>{changeText(row.peer)}</code>
            </small>
          )}
        </li>
      ))}
    </ul>
  );
}

function Reading({ title, data }: { title: string; data: WorkingList }) {
  return (
    <div>
      <strong>{title}</strong> ·{" "}
      <code title={data.head ?? undefined}>
        {data.head?.slice(0, 12) ?? tr("Sem HEAD")}
      </code>
      <p className="work-muted">
        {data.changes.length}{" "}
        {tr(
          data.changes.length === 1
            ? "alteração visível ·"
            : "alterações visíveis ·",
        )}{" "}
        {new Date(data.observedAt).toLocaleString(activeLocale)}
      </p>
    </div>
  );
}

export function StudioView({
  identity,
  resume,
  working,
  planner,
  navigate,
  openFile,
}: {
  openFile: (path: string) => void;
  identity: ProjectIdentityResult;
  resume: ResumeSummary | null;
  working: Client["working"];
  planner: Client["planner"];
  navigate: (section: ProjectSection) => void;
}) {
  const flow = useFlow();
  const { scope } = identity;
  const peers = siblingWorktrees(identity);
  const [peerId, setPeerId] = useState(peers[0]?.worktreeId ?? "");
  const peer = peers.find((item) => item.worktreeId === peerId);
  const [scan, setScan] = useState<Scan>();
  const [planId, setPlanId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [latest] = useState(createLatestRequest);
  const worktreeField = useId();
  const planField = useId();
  useEffect(() => () => latest.invalidate(), [latest]);

  function clearScan() {
    latest.invalidate();
    setBusy(false);
    setScan(undefined);
    setError("");
  }

  function analyze() {
    clearScan();
    setBusy(true);
    void latest.run(
      async () => {
        const [current, other, plans] = await Promise.all([
          working.list(identity.legacyProjectId),
          peer ? working.list(peer.legacyProjectId) : undefined,
          planner.planList(scope),
        ]);
        if (
          current.projectId !== identity.legacyProjectId ||
          other?.projectId !== peer?.legacyProjectId ||
          !sameScope(plans.scope, scope) ||
          plans.items.some((item) => !sameScope(item.scope, scope))
        )
          throw new Error("invalid_response");
        return { current, peer: other, plans: plans.items };
      },
      (data) => {
        setScan(data);
        setBusy(false);
      },
      (reason) => {
        setBusy(false);
        setError(errorMessage(reason));
      },
    );
  }

  const plan = scan?.plans.find((item) => item.planId === planId);
  const evidence =
    resume && sameScope(resume.scope, scope)
      ? resume.memory.decision?.evidence
      : undefined;
  const decisionPath =
    evidence?.state === "verified" && evidence.ref.projectId === scope.projectId
      ? evidence.ref.path
      : undefined;
  const impact =
    scan && assessImpact(scan.current, scan.peer, plan, decisionPath);
  return (
    <section
      className="work-stack impact-studio"
      aria-labelledby="impact-title"
    >
      <div className="panel">
        <WorkHeading
          id="impact-title"
          icon="git"
          title={tr("Impacto antes de executar")}
        />
        <p>
          {tr(
            "Compare alterações sem commit com outra worktree ou com um plano salvo em Supervisão. A leitura é local e não aplica mudanças.",
          )}
        </p>
        <form
          aria-labelledby="impact-title"
          onSubmit={(event) => {
            event.preventDefault();
            analyze();
          }}
        >
          {peers.length > 0 ? (
            <div className="work-field">
              <label htmlFor={worktreeField}>
                {tr("Comparar a pasta atual com")}
              </label>
              <select
                id={worktreeField}
                name="worktree"
                value={peerId}
                onChange={(event) => {
                  clearScan();
                  setPeerId(event.target.value);
                }}
              >
                <option value="">
                  {tr("Apenas os planos desta worktree")}
                </option>
                {peers.map((item) => (
                  <option key={item.worktreeId} value={item.worktreeId}>
                    {item.root}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="work-muted">
              {tr(
                "Escolha outra worktree do mesmo repositório ou analise só esta pasta.",
              )}
              <button
                type="button"
                className="text-button"
                onClick={flow.register}
              >
                {tr("Cadastrar worktree")}
              </button>
            </p>
          )}
          <button className="button primary" type="submit" disabled={busy}>
            {busy
              ? tr("Lendo Git…")
              : scan
                ? tr("Repetir análise")
                : tr("Analisar alterações")}
          </button>
        </form>
        {error && (
          <p role="alert" className="work-message">
            {error}
            {" " + tr("Confira as pastas e repita a análise.")}
          </p>
        )}
      </div>
      {scan && impact && (
        <div className="panel work-stack">
          <div className="impact-readings">
            <Reading title={tr("Atual")} data={scan.current} />
            {scan.peer && <Reading title={tr("Outra")} data={scan.peer} />}
          </div>
          {scan.peer &&
            (!scan.current.head ||
              !scan.peer.head ||
              scan.peer.head !== scan.current.head) && (
              <p className="work-muted">
                {tr(
                  "Base comum não comprovada. Diferenças entre commits ficam fora da análise.",
                )}
              </p>
            )}
          {scan.plans.length > 0 ? (
            <div className="work-field">
              <label htmlFor={planField}>
                {tr("Sobrepor alvos de um plano da pasta atual")}
              </label>
              <select
                name="plan"
                id={planField}
                value={plan?.planId ?? ""}
                onChange={(event) => setPlanId(event.target.value)}
              >
                <option value="">{tr("Sem plano")}</option>
                {scan.plans.map((item) => (
                  <option key={item.planId} value={item.planId}>
                    {item.title} · {item.planId.slice(0, 8)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="work-muted">
              {tr("Nenhum plano salvo nesta worktree.")}
            </p>
          )}
          {plan && (
            <p>
              {plan.base.head !== scan.current.head &&
                "HEAD diferente da base do plano. "}
              {tr("Confira o Pre-Flight em Supervisão antes de executar.")}
            </p>
          )}
          {impact.limited && (
            <strong>
              {tr("Lista parcial. O limite de caminhos foi atingido.")}
            </strong>
          )}
          <div>
            <h2 role="status">
              {impact.review.length
                ? tr("Caminhos para revisar · {0}", impact.review.length)
                : tr("Nenhum alerta nos caminhos observados")}
            </h2>
            <p className="work-message">
              {tr(
                "A coincidência de nomes sugere revisão. Não prevê o resultado do merge. Arquivos ignorados e caminhos excluídos podem faltar.",
              )}
            </p>
            {impact.review.length > 0 && (
              <Paths openFile={openFile} rows={impact.review} />
            )}
          </div>
          {impact.other.length > 0 && (
            <details>
              <summary>
                {tr("Outros caminhos ·") + " "}
                {impact.other.length}
              </summary>
              <Paths openFile={openFile} rows={impact.other} />
            </details>
          )}
        </div>
      )}
      <div className="work-actions">
        <button
          type="button"
          className="button"
          onClick={() => navigate("working")}
        >
          {tr("Inspecionar alterações Git")}
        </button>
        <button
          type="button"
          className="button"
          onClick={() => navigate("planner")}
        >
          {tr("Abrir Supervisão")}
        </button>
        {decisionPath && (
          <button
            type="button"
            className="button"
            onClick={() => navigate("overview")}
          >
            {tr("Conferir fonte da decisão")}
          </button>
        )}
      </div>
    </section>
  );
}
