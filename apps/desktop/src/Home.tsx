import { activeLocale, t as tr } from "./locale/index.ts";
import type {
  GitObservation,
  ProjectIdentityResult,
  GitSummary,
  ProjectRecord,
  ResumeSummary,
} from "@laplace/contracts";
import { useState, type RefObject } from "react";
import { formatObservation } from "./EvidenceProof";
import { projectGraph } from "./graph/projectGraph";
import { GraphTeaser } from "./graph/GraphTeaser";
import { SpectralField } from "./SpectralField";
import { VisualIcon } from "./VisualIcon";
import { EmptyState } from "./WorkView";
import type { Theme } from "./appearance";
import type { PreviewId, ProjectSection } from "./navigation";
import type { ServiceStatus } from "./views";

export function branchLabel(summary: GitSummary) {
  return summary.branch ?? tr("HEAD destacado");
}

export function ObservationTime({ iso }: { iso: string }) {
  return <time dateTime={iso}>{formatObservation(iso)}</time>;
}

export function ChangeSummary({ changes }: { changes: GitSummary["changes"] }) {
  return (
    <dl className="change-summary">
      <div>
        <dt>{tr("No índice")}</dt>
        <dd>{changes.staged}</dd>
      </div>
      <div>
        <dt>{tr("No disco")}</dt>
        <dd>{changes.unstaged}</dd>
      </div>
      <div>
        <dt>{tr("Sem rastreio")}</dt>
        <dd>{changes.untracked}</dd>
      </div>
      {changes.conflicted > 0 && (
        <div className="change-conflicts">
          <dt>{tr("Em conflito")}</dt>
          <dd>{changes.conflicted}</dd>
        </div>
      )}
    </dl>
  );
}

export function Home({
  projects,
  summaries,
  recent,
  recentResume,
  recentIdentity,
  service,
  theme,
  paused,
  spectralPhase,
  add,
  clone,
  open,
  retryService,
  openLab,
}: {
  projects: ProjectRecord[];
  summaries: Readonly<Record<string, GitObservation | undefined>>;
  recent: ProjectRecord | undefined;
  recentResume: ResumeSummary | null;
  recentIdentity: ProjectIdentityResult | null;
  service: ServiceStatus;
  theme: Theme;
  paused: boolean;
  spectralPhase: RefObject<number>;
  add: () => void;
  clone: () => void;
  open: (project: ProjectRecord, next?: ProjectSection) => void;
  retryService: () => void;
  openLab: (id?: PreviewId) => void;
}) {
  const ready = service.state === "ready";
  const matchingResume =
    recentResume?.root === recent?.root ? recentResume : null;
  const last = recent
    ? (matchingResume?.observation.observation ?? summaries[recent.id])
    : undefined;
  const [filter, setFilter] = useState("");
  const query = filter.trim().toLocaleLowerCase(activeLocale);
  const visible = projects.filter((project) =>
    [project.name, project.root, summaries[project.id]?.branch].some((value) =>
      value?.toLocaleLowerCase(activeLocale).includes(query),
    ),
  );
  const graph = recent && projectGraph(recent, recentIdentity, matchingResume);
  const decision = matchingResume?.memory.decision;
  const readings = projects
    .flatMap((project) => {
      const reading = summaries[project.id];
      return reading ? [{ project, reading }] : [];
    })
    .sort((left, right) =>
      right.reading.observedAt.localeCompare(left.reading.observedAt),
    );

  return (
    <div className="workspace-studio">
      <header className="studio-masthead">
        <SpectralField
          theme={theme}
          paused={paused}
          phase={spectralPhase}
          scene="workspace"
        />
        <div className="studio-title">
          <span className="studio-landmark" aria-hidden="true">
            <VisualIcon name="workspace" />
          </span>
          <h1>{tr("Área de trabalho")}</h1>
          <p className="studio-intro">
            {tr(
              "Retome o projeto com as decisões, o código e as mudanças do Git no mesmo lugar.",
            )}
          </p>
          <div className="studio-actions">
            <button
              type="button"
              className="button"
              disabled={!ready}
              onClick={add}
            >
              <VisualIcon name="plus" />
              {" " + tr("Adicionar projeto")}
            </button>
            <button
              type="button"
              className="button"
              disabled={!ready}
              onClick={clone}
            >
              <VisualIcon name="download" />
              {" " + tr("Clonar do GitHub")}
            </button>
          </div>
        </div>
      </header>
      {service.state === "error" && (
        <div className="studio-connection" role="status">
          <VisualIcon name="activity" />
          <span>{service.message}</span>
          <button className="text-button" type="button" onClick={retryService}>
            {tr("Reconectar")}
          </button>
        </div>
      )}
      <div className="studio-layout">
        <div className="studio-ledger">
          <section
            className="resume-ticket"
            aria-labelledby="workspace-resume-title"
          >
            <header className="surface-heading">
              <VisualIcon name="overview" />
              <h2 id="workspace-resume-title">
                {tr("Continue de onde parou")}
              </h2>
            </header>
            {recent ? (
              <>
                <div className="ticket-project">
                  <span className="artifact-icon" data-kind="project">
                    <VisualIcon name="folder" />
                  </span>
                  <div>
                    <h3>{recent.name}</h3>
                    <code title={recent.root}>{recent.root}</code>
                  </div>
                </div>
                {last ? (
                  <>
                    <div className="checkout-chips">
                      <span className="checkout-chip">
                        <VisualIcon name="git" />{" "}
                        <code>{branchLabel(last)}</code>
                      </span>
                      <span className="checkout-observed">
                        {matchingResume?.observation.state === "cached"
                          ? tr("Git em cache")
                          : tr("Leitura Git")}{" "}
                        · <ObservationTime iso={last.observedAt} />
                      </span>
                    </div>
                    <ChangeSummary changes={last.changes} />
                  </>
                ) : (
                  <p className="work-muted">
                    {tr("Sem leitura Git para este checkout.")}
                  </p>
                )}
                {decision && (
                  <div className="ticket-decision">
                    <VisualIcon name="decision" />
                    <div>
                      <strong>{tr("Decisão vigente")}</strong>
                      <p>{decision.content}</p>
                    </div>
                  </div>
                )}
                <div className="studio-actions ticket-actions">
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => open(recent)}
                  >
                    {tr("Retomar projeto") + " "}
                    <VisualIcon name="forward" />
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => open(recent, "studio")}
                  >
                    <VisualIcon name="code" />
                    {" " + tr("Abrir no Studio")}
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => open(recent, "context")}
                  >
                    <VisualIcon name="file" />
                    {" " + tr("Fontes")}
                  </button>
                </div>
              </>
            ) : (
              <div className="ticket-empty">
                <span className="artifact-icon" data-kind="project">
                  <VisualIcon name="folder" />
                </span>
                <div>
                  <h3>
                    {ready
                      ? tr("Nenhum checkout aberto")
                      : service.state === "loading"
                        ? tr("Carregando catálogo…")
                        : tr("Catálogo indisponível")}
                  </h3>
                  {ready && projects.length > 0 && (
                    <p className="work-muted">
                      {tr("Escolha um projeto no catálogo.")}
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>
          <section className="studio-register" aria-labelledby="local-projects">
            <header className="surface-heading">
              <VisualIcon name="folder" />
              <h2 id="local-projects">{tr("Projetos locais")}</h2>
              <span className="badge">{projects.length}</span>
            </header>
            {projects.length > 0 && (
              <label className="catalog-search">
                <VisualIcon name="search" />
                <input
                  type="search"
                  aria-label={tr("Filtrar projetos, branches e pastas")}
                  placeholder={tr("Buscar projeto, branch ou pasta…")}
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
              </label>
            )}
            {projects.length > 0 && !visible.length ? (
              <p role="status" className="work-muted">
                {tr("Nenhum projeto encontrado.")}{" "}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setFilter("")}
                >
                  {tr("Limpar busca")}
                </button>
              </p>
            ) : projects.length ? (
              <ul>
                {visible.map((project) => {
                  const observation = summaries[project.id];
                  return (
                    <li className="catalog-entry" key={project.id}>
                      <button
                        className="studio-project-row"
                        type="button"
                        onClick={() => open(project)}
                        title={project.root}
                      >
                        <span className="artifact-icon" data-kind="project">
                          <VisualIcon name="folder" />
                        </span>
                        <span>
                          <strong>{project.name}</strong>
                          <code>
                            {observation
                              ? branchLabel(observation)
                              : project.root}
                          </code>
                        </span>
                        <small>
                          {observation ? (
                            <ObservationTime iso={observation.observedAt} />
                          ) : (
                            tr("Sem leitura nesta sessão")
                          )}
                        </small>
                        <VisualIcon name="forward" />
                      </button>
                      <button
                        className="catalog-studio"
                        type="button"
                        aria-label={
                          "Abrir " + project.name + " " + tr("no Studio")
                        }
                        title={tr("Abrir no Studio")}
                        onClick={() => open(project, "studio")}
                      >
                        <VisualIcon name="code" /> <span>Studio</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                icon="folder"
                title={
                  ready ? tr("Nenhum projeto cadastrado") : tr("Catálogo local")
                }
              >
                {ready
                  ? tr("Adicione um checkout ou clone um repositório.")
                  : service.state === "loading"
                    ? tr("Aguardando o serviço local.")
                    : tr(
                        "O catálogo estará disponível quando o serviço conectar.",
                      )}
              </EmptyState>
            )}
          </section>
        </div>
        <aside className="studio-aside" aria-label={tr("Atividade e relações")}>
          <section
            className="studio-timeline"
            aria-labelledby="workspace-timeline"
          >
            <header className="surface-heading">
              <VisualIcon name="activity" />
              <h2 id="workspace-timeline">{tr("Leituras recentes")}</h2>
            </header>
            {readings.length > 0 ? (
              <ol>
                {readings.slice(0, 5).map(({ project, reading }) => (
                  <li key={project.id}>
                    <button
                      className="studio-event"
                      type="button"
                      onClick={() => open(project)}
                    >
                      <span className="artifact-icon" data-kind="git">
                        <VisualIcon name="git" />
                      </span>
                      <span>
                        <strong>{project.name}</strong>
                        <code>{branchLabel(reading)}</code>
                        <ObservationTime iso={reading.observedAt} />
                      </span>
                      <VisualIcon name="chevron" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="work-muted">
                {tr("Nenhuma leitura Git registrada nesta sessão.")}
              </p>
            )}
          </section>
          {recent && graph ? (
            <GraphTeaser data={graph} onOpen={() => open(recent, "graph")} />
          ) : (
            <GraphTeaser onOpen={() => openLab("graph")} preview />
          )}
        </aside>
      </div>
    </div>
  );
}
