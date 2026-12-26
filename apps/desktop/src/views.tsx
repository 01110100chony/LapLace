import { t as tr } from "./locale/index.ts";
import type {
  GitObservation,
  Health,
  Project,
  ProjectIdentityResult,
  ProjectRecord,
  ResumeSummary,
  TimelineResult,
  Task,
} from "@laplace/contracts";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { ContextView } from "./ContextView";
import { GraphTeaser } from "./graph/GraphTeaser";
import { ProjectGraphView } from "./graph/ProjectGraphView";
import { projectGraph } from "./graph/projectGraph";
import { branchLabel, ChangeSummary, ObservationTime } from "./Home";
import { IntelligenceView } from "./IntelligenceView";
import { MemoryWorkspaceView } from "./MemoryWorkspaceView";
import { PlannerSupervisionView } from "./PlannerSupervisionView";
import { ProjectTaskDigest } from "./ProjectTaskDigest";
import { ResumeCockpit } from "./ResumeCockpit";
import { TaskView, type TaskProposal } from "./TaskView";
import { SpectralField } from "./SpectralField";
import { sameScope } from "./studioImpact";
import { StudioView } from "./StudioView";
import { StudioEditor } from "./StudioEditor";
import { VisualIcon } from "./VisualIcon";
import { Flow, decisionDrafts } from "./flow";
import {
  areaFor,
  projectActions,
  projectDestinations,
  type ProjectSection,
} from "./navigation";
import { EmptyState } from "./WorkView";
import type { Theme } from "./appearance";
import { WorkingTreeView } from "./WorkingTreeView";
import type { createDesktopClient } from "./ipc";
import { createLatestRequest } from "./workspace";

export { Home } from "./Home";

export type ServiceStatus =
  | { state: "loading" }
  | { state: "ready"; health: Health }
  | { state: "error"; message: string };

export type ProjectStatus =
  | { state: "loading" }
  | { state: "ready" }
  | { state: "error"; message: string; canRelocate: boolean };

type IntelligenceTab = "arena" | "replay" | "learning" | "proactivity";

function resolveIntelligenceTab(focus?: string): IntelligenceTab | undefined {
  if (
    focus === "arena" ||
    focus === "replay" ||
    focus === "learning" ||
    focus === "proactivity"
  ) {
    return focus;
  }
  return undefined;
}

export function ProjectView({
  project,
  summary,
  identity,
  resume,
  status,
  theme,
  paused,
  spectralPhase,
  refresh,
  relocate,
  confirmIdentity,
  contextClient,
  codexClient,
  compilerClient,
  taskClient,
  executionClient,
  workingClient,
  decisionClient,
  memoryClient,
  plannerClient,
  intelligenceClient,
  onResumeUpdated,
  section,
  sectionFocus,
  taskProposal,
  onTaskProposal,
  onSection,
  onOpenWorktree,
  onWorktreeCreated,
  registerWorktree,
}: {
  project: ProjectRecord;
  summary: GitObservation | undefined;
  identity: ProjectIdentityResult | null;
  resume: ResumeSummary | null;
  status: ProjectStatus;
  theme: Theme;
  paused: boolean;
  spectralPhase: RefObject<number>;
  refresh: () => void;
  relocate: () => void;
  confirmIdentity: () => Promise<Project>;
  contextClient: ReturnType<typeof createDesktopClient>["context"];
  codexClient: ReturnType<typeof createDesktopClient>["codex"];
  compilerClient: ReturnType<typeof createDesktopClient>["compiler"];
  taskClient: ReturnType<typeof createDesktopClient>["task"];
  executionClient: ReturnType<typeof createDesktopClient>["execution"];
  workingClient: ReturnType<typeof createDesktopClient>["working"];
  decisionClient: ReturnType<typeof createDesktopClient>["decisions"];
  memoryClient: ReturnType<typeof createDesktopClient>["memory"];
  plannerClient: ReturnType<typeof createDesktopClient>["planner"];
  intelligenceClient: ReturnType<typeof createDesktopClient>["intelligence"];
  onResumeUpdated: () => void;
  section: ProjectSection;
  sectionFocus?: string;
  taskProposal?: TaskProposal;
  onTaskProposal: (source: TaskProposal["source"], objective: string) => void;
  onSection: (section: ProjectSection, focus?: string) => void;
  onOpenWorktree: (id: string) => void;
  registerWorktree: () => void;
  onWorktreeCreated: (project: Project) => void;
}) {
  const [fromTask, transfer] = useState<{
    key: string;
    task: Task;
    section: ProjectSection;
    focus?: string;
  }>();
  const loading = status.state === "loading";
  const overview = section === "overview";
  const observation = resume ? resume.observation.observation : summary;
  const verifiedScope = resume?.scope ?? identity?.scope ?? null;
  const scopeKey = verifiedScope
    ? `${verifiedScope.projectId}:${verifiedScope.bindingId}:${verifiedScope.worktreeId}`
    : null;
  const [timelineState, setTimelineState] = useState<{
    scopeKey: string;
    data: TimelineResult;
  } | null>(null);
  const [timelineRequest] = useState(createLatestRequest);

  useEffect(() => () => timelineRequest.invalidate(), [timelineRequest]);

  useEffect(() => {
    if (!verifiedScope || !scopeKey) {
      timelineRequest.invalidate();
      return;
    }
    const capturedKey = scopeKey;
    const targetScope = verifiedScope;
    void timelineRequest.run(
      () =>
        memoryClient.timeline({
          ...targetScope,
          knownAt: new Date().toISOString(),
        }),
      (data) => setTimelineState({ scopeKey: capturedKey, data }),
      () => {
        // Ignore transient timeline errors on passive graph projection.
      },
    );
  }, [
    memoryClient,
    resume?.computedAt,
    scopeKey,
    section,
    timelineRequest,
    verifiedScope,
  ]);

  const activeTimeline =
    timelineState && scopeKey && timelineState.scopeKey === scopeKey
      ? timelineState.data
      : null;

  const graph = useMemo(
    () => projectGraph(project, identity, resume, activeTimeline),
    [project, identity, resume, activeTimeline],
  );
  const source = graph?.nodes.find((node) => node.kind === "source");
  const destination = projectDestinations.find((item) => item.id === section)!;

  const area = areaFor(section, sectionFocus);
  if (section === "graph" && graph && resume)
    return (
      <ProjectGraphView
        key={`${resume.scope.projectId}:${resume.scope.worktreeId}:${sectionFocus ?? "overview"}`}
        data={graph}
        resume={resume}
        client={decisionClient}
        initialNode={sectionFocus}
        navigate={onSection}
        refresh={refresh}
      />
    );

  return (
    <Flow.Provider
      value={{
        key: scopeKey ?? "",
        focus: sectionFocus,
        fromTask:
          fromTask &&
          fromTask.key === scopeKey &&
          fromTask.section === section &&
          fromTask.focus === sectionFocus
            ? fromTask.task
            : undefined,
        prepare: (task, section, focus) => {
          if (scopeKey) transfer({ key: scopeKey, task, section, focus });
          onSection(section, focus);
        },
        register: registerWorktree,
        navigate: onSection,
        task: (objective) => onTaskProposal(null, objective),
        decide: (seed) => {
          if (!scopeKey) return;
          if (!decisionDrafts.has(scopeKey))
            decisionDrafts.set(scopeKey, {
              author: resume?.memory.decision?.author,
              ...seed,
            });
          onSection("overview", "draft");
        },
      }}
    >
      {area !== "overview" && section !== "studio" && (
        <nav className="flow-tabs" aria-label={tr("Neste projeto")}>
          {projectActions
            .filter((a) => areaFor(a.id, a.focus) === area)
            .map((a) => (
              <button
                type="button"
                key={a.id + (a.focus ?? "")}
                aria-current={
                  a.id === section &&
                  (!a.focus ||
                    a.focus === sectionFocus ||
                    sectionFocus?.startsWith(a.focus + ":") ||
                    (!sectionFocus && a.focus === "arena"))
                    ? "page"
                    : undefined
                }
                onClick={() => onSection(a.id, a.focus)}
              >
                {a.label}
              </button>
            ))}
        </nav>
      )}
      <header
        className={overview ? "checkout-masthead" : "checkout-masthead subview"}
      >
        {overview && (
          <SpectralField
            theme={theme}
            paused={paused}
            phase={spectralPhase}
            scene={project.id}
          />
        )}
        <div className="checkout-masthead-body">
          <div>
            <p className="eyebrow">{!overview && project.name}</p>
            <h1>
              {overview
                ? project.name
                : (projectActions.find(
                    (a) => a.id === section && a.focus === sectionFocus,
                  )?.label ?? destination.label)}
            </h1>
            <div className="checkout-chips">
              {observation && (
                <span className="checkout-chip">
                  <VisualIcon name="git" />
                  <code>{branchLabel(observation)}</code>
                </span>
              )}
              {overview && observation && (
                <span className="checkout-observed">
                  {resume?.observation.state === "fresh"
                    ? tr("Leitura Git")
                    : tr("Git em cache")}{" "}
                  · <ObservationTime iso={observation.observedAt} />
                </span>
              )}
              <details className="checkout-path">
                <summary>
                  <VisualIcon name="folder" />
                  {" " + tr("Pasta do checkout")} <VisualIcon name="chevron" />
                </summary>
                <code>{project.root}</code>
              </details>
            </div>
          </div>
          <div className="checkout-tools">
            {section !== "studio" && status.state === "ready" && (
              <button
                type="button"
                className="button"
                onClick={() => onSection("studio")}
              >
                <VisualIcon name="code" />
                {tr("Abrir no Studio")}
              </button>
            )}
            {(overview || status.state !== "ready") && (
              <button
                type="button"
                className="button checkout-refresh"
                disabled={loading}
                onClick={refresh}
              >
                <VisualIcon name="refresh" />
                {" " + tr("Atualizar Git")}
              </button>
            )}
          </div>
        </div>
        {overview && observation && (
          <ChangeSummary changes={observation.changes} />
        )}
      </header>
      {loading && (
        <p className="work-message" role="status">
          {tr("Consultando o checkout…")}
        </p>
      )}
      {status.state === "error" && (
        <div className="error-banner">
          <strong role="alert">{status.message}</strong>
          {status.canRelocate && (
            <button type="button" className="text-button" onClick={relocate}>
              {tr("Relocalizar pasta")}
            </button>
          )}
        </div>
      )}
      {section === "graph" ? (
        !loading && (
          <EmptyState
            icon="graph"
            title={tr("Relações indisponíveis neste checkout")}
          >
            <button type="button" className="text-button" onClick={refresh}>
              {tr("Atualizar leitura do checkout")}
            </button>
          </EmptyState>
        )
      ) : section === "tasks" ? (
        <TaskView
          key={scopeKey ?? project.id}
          projectId={project.id}
          client={taskClient}
          executionClient={executionClient}
          proposal={taskProposal}
        />
      ) : section === "studio" ? (
        status.state !== "error" &&
        identity?.verification === "verified" &&
        !identity.requiresConfirmation &&
        identity.legacyProjectId === project.id &&
        identity.root === project.root ? (
          <div
            className="work-stack"
            key={JSON.stringify([identity.scope, project.root])}
          >
            <StudioEditor
              identity={identity}
              currentHead={observation?.head ?? null}
              currentBranch={observation?.branch ?? null}
              refresh={refresh}
              context={contextClient}
              working={workingClient}
              openWorktree={onOpenWorktree}
              onWorktreeCreated={onWorktreeCreated}
              showGit={() => onSection("working")}
              showContext={() => onSection("context")}
              initialPath={sectionFocus}
              resume={resume}
              decisions={decisionClient}
              showDecision={() => onSection("overview")}
              impact={(openFile) => (
                <StudioView
                  // A late summary must not discard an impact scan started after registration.
                  key={JSON.stringify([
                    observation?.head,
                    observation?.branch,
                    identity.worktrees,
                  ])}
                  identity={identity}
                  resume={resume}
                  working={workingClient}
                  planner={plannerClient}
                  navigate={onSection}
                  openFile={openFile}
                />
              )}
            />
          </div>
        ) : (
          <EmptyState
            icon="git"
            title={tr("Confirme o checkout antes de comparar")}
          >
            <button
              className="text-button"
              type="button"
              onClick={() => onSection("overview")}
            >
              {tr("Verificar identidade na Retomada")}
            </button>
          </EmptyState>
        )
      ) : section === "working" ? (
        <WorkingTreeView
          key={project.root}
          projectId={project.id}
          client={workingClient}
          cockpitObservation={observation}
          edit={(path) => onSection("studio", path)}
        />
      ) : section === "memory" ? (
        <MemoryWorkspaceView
          key={`${project.id}/${project.root}`}
          projectId={project.id}
          projectName={project.name}
          scope={verifiedScope}
          client={memoryClient}
          onOpenGraph={(nodeId) => onSection("graph", nodeId)}
        />
      ) : section === "planner" ? (
        <PlannerSupervisionView
          key={`${project.id}/${project.root}`}
          projectId={project.id}
          projectName={project.name}
          scope={verifiedScope}
          client={plannerClient}
        />
      ) : section === "intelligence" ? (
        <IntelligenceView
          key={`${project.id}/${project.root}`}
          projectId={project.id}
          projectName={project.name}
          scope={verifiedScope}
          client={intelligenceClient}
          planner={plannerClient}
          initialTab={resolveIntelligenceTab(sectionFocus)}
          onNavigateSection={onSection}
        />
      ) : section === "context" ? (
        <ContextView
          focus={sectionFocus}
          key={scopeKey ?? project.id}
          projectId={project.id}
          projectName={project.name}
          scope={verifiedScope}
          client={contextClient}
          codex={codexClient}
          compiler={compilerClient}
          onCreateTask={onTaskProposal}
          openMemory={() => onSection("memory")}
        />
      ) : (
        <div className="cockpit-layout">
          <ResumeCockpit
            key={scopeKey ?? project.id}
            project={project}
            fallbackSummary={summary}
            identity={identity}
            resume={resume}
            loading={loading}
            relocate={relocate}
            confirmIdentity={confirmIdentity}
            contextClient={contextClient}
            decisionClient={decisionClient}
            onResumeUpdated={onResumeUpdated}
            onEditSource={
              identity?.verification === "verified" &&
              !identity.requiresConfirmation &&
              resume &&
              sameScope(resume.scope, identity.scope)
                ? (path) => onSection("studio", path)
                : undefined
            }
            onViewChanges={() => onSection("working")}
            onViewGraph={
              graph?.nodes.some((node) => node.kind === "decision")
                ? () => onSection("graph", "decision")
                : undefined
            }
          />
          <aside
            className="cockpit-aside"
            aria-label={tr("Fontes, relações e tarefas")}
          >
            <section className="source-register">
              <header className="surface-heading">
                <VisualIcon name="file" />
                <h2>{tr("Fontes e evidências")}</h2>
              </header>
              {source ? (
                <button
                  type="button"
                  className="studio-project-row"
                  onClick={() => onSection("graph", "source")}
                >
                  <span className="artifact-icon" data-kind="source">
                    <VisualIcon name="file" />
                  </span>
                  <span>
                    <strong>{source.label}</strong>
                    <small>
                      {source.target
                        ? tr("Prova da decisão")
                        : tr("Lacuna na última leitura")}
                    </small>
                  </span>
                  <VisualIcon name="forward" />
                </button>
              ) : (
                <p className="work-muted">
                  {loading
                    ? tr("Lendo a revisão do checkout…")
                    : tr("Nenhuma prova vinculada à decisão vigente.")}
                </p>
              )}
              <button
                type="button"
                className="text-button"
                onClick={() => onSection("context")}
              >
                {tr("Abrir contexto e compilador") + " "}
                <VisualIcon name="forward" />
              </button>
            </section>
            <section className="source-register">
              <header className="surface-heading">
                <VisualIcon name="layers" />
                <h2>{tr("Ferramentas do projeto")}</h2>
              </header>
              <button
                type="button"
                className="studio-project-row"
                onClick={() => onSection("memory")}
              >
                <span className="artifact-icon" data-kind="decision">
                  <VisualIcon name="archive" />
                </span>
                <span>
                  <strong>{tr("Memória do projeto")}</strong>
                  <small>
                    {activeTimeline
                      ? tr(
                          "{0} afirmações · {1} conflitos",
                          activeTimeline.claims.length,
                          activeTimeline.conflicts.length,
                        )
                      : tr("Histórico da decisão")}
                  </small>
                </span>
                <VisualIcon name="forward" />
              </button>
              <button
                type="button"
                className="studio-project-row"
                onClick={() => onSection("planner")}
              >
                <span className="artifact-icon" data-kind="task">
                  <VisualIcon name="agent" />
                </span>
                <span>
                  <strong>{tr("Supervisão e Agentes")}</strong>
                  <small>
                    {tr("Pre-Flight, worktrees dedicadas e verificadores")}
                  </small>
                </span>
                <VisualIcon name="forward" />
              </button>
              <button
                type="button"
                className="studio-project-row"
                onClick={() => onSection("intelligence")}
              >
                <span className="artifact-icon" data-kind="git">
                  <VisualIcon name="split" />
                </span>
                <span>
                  <strong>{tr("Comparar propostas")}</strong>
                  <small>{tr("Arena, Replay V/K, BKM e Proatividade")}</small>
                </span>
                <VisualIcon name="forward" />
              </button>
            </section>
            {graph && (
              <GraphTeaser data={graph} onOpen={() => onSection("graph")} />
            )}
            {resume && (
              <ProjectTaskDigest
                projectId={project.id}
                client={taskClient}
                openTasks={() => onSection("tasks")}
              />
            )}
          </aside>
        </div>
      )}
    </Flow.Provider>
  );
}
