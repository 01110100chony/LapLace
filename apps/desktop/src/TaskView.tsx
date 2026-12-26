import { useFlow } from "./flow";
import { activeLocale, t as tr } from "./locale/index.ts";
import {
  isTaskObjective,
  isTaskTitle,
  taskObjectiveBytes,
  taskTitleBytes,
  type Task,
  type TaskPage,
  type TaskSource,
} from "@laplace/contracts";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { errorMessage, type createDesktopClient } from "./ipc";
import { createLatestRequest } from "./workspace";
import { TaskExecutionView } from "./TaskExecutionView";
import { EmptyState, WorkHeading } from "./WorkView";
import { VisualIcon } from "./VisualIcon";

type Client = ReturnType<typeof createDesktopClient>["task"];
export type TaskProposal = { source: TaskSource | null; objective: string };
type Editor =
  { task: Task; proposal?: never } | { task?: never; proposal?: TaskProposal };

const taskDate = new Intl.DateTimeFormat(activeLocale, {
  dateStyle: "short",
  timeStyle: "short",
});

function TaskEditor({
  projectId,
  client,
  task,
  proposal,
  saved,
  dismissed,
}: {
  projectId: string;
  client: Client;
  task: Task | undefined;
  proposal: TaskProposal | undefined;
  saved: (task: Task) => void;
  dismissed: () => void;
}) {
  const [id] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState(task?.title ?? "");
  const [objective, setObjective] = useState(
    task?.objective ?? proposal?.objective ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [field, setField] = useState<"title" | "objective">();
  const [request] = useState(createLatestRequest);
  const labelId = useId();
  const titleInput = useRef<HTMLInputElement>(null);
  const objectiveInput = useRef<HTMLTextAreaElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const source = task ? task.source : (proposal?.source ?? null);
  const heading = task ? tr("Editar tarefa") : tr("Nova tarefa");

  useEffect(() => () => request.invalidate(), [request]);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!isTaskTitle(title)) {
      setField("title");
      setProblem(
        tr("Informe um título com até {0} bytes em UTF-8.", taskTitleBytes),
      );
      titleInput.current?.focus();
      return;
    }
    const effectiveObjective = objective.trim() || title.trim();
    if (!isTaskObjective(effectiveObjective)) {
      setField("objective");
      setProblem(
        tr(
          "Informe um objetivo com até {0} bytes em UTF-8.",
          taskObjectiveBytes,
        ),
      );
      objectiveInput.current?.focus();
      return;
    }
    setField(undefined);
    setProblem("");
    setSaving(true);
    const fields = { projectId, title, objective: effectiveObjective };
    void request.run(
      () =>
        task
          ? client.update({
              ...fields,
              taskId: task.taskId,
              expectedRevision: task.revision,
            })
          : client.create({ ...fields, taskId: id, source }),
      (result) => {
        dialog.current?.close();
        saved(result);
      },
      (error) => {
        setSaving(false);
        setProblem(errorMessage(error));
      },
    );
  }

  return (
    <dialog
      className="import-dialog task-dialog"
      ref={dialog}
      aria-labelledby={`${labelId}-heading`}
      onClose={dismissed}
      onCancel={(event) => {
        if (saving) event.preventDefault();
      }}
    >
      <header className="dialog-heading">
        <h2 id={`${labelId}-heading`}>{heading}</h2>
        <button
          type="button"
          className="icon-button"
          disabled={saving}
          onClick={() => dialog.current?.close()}
          aria-label={tr("Fechar")}
        >
          <VisualIcon name="close" />
        </button>
      </header>
      <form className="task-form" onSubmit={submit}>
        <fieldset className="task-fields" disabled={saving}>
          <legend className="visually-hidden">{tr("Dados da tarefa")}</legend>
          {source && (
            <details>
              <summary>{tr("Consulta vinculada")}</summary>
              <p>
                {tr("Execução") + " "}
                <code>{source.executionId}</code>
              </p>
              <p>
                {tr("Captura") + " "}
                <code>{source.contextId}</code>
              </p>
            </details>
          )}
          <label htmlFor={`${labelId}-title`}>{tr("Título")}</label>
          <input
            id={`${labelId}-title`}
            ref={(input) => {
              titleInput.current = input;
              if (input) input.autofocus = true;
            }}
            required
            maxLength={taskTitleBytes}
            value={title}
            aria-invalid={field === "title" || undefined}
            aria-describedby={
              field === "title" ? `${labelId}-error` : undefined
            }
            onChange={(event) => {
              setTitle(event.target.value);
              if (field === "title") {
                setField(undefined);
                setProblem("");
              }
            }}
          />
          <label htmlFor={`${labelId}-objective`}>
            {tr("Objetivo (opcional)")}
          </label>
          <textarea
            id={`${labelId}-objective`}
            ref={objectiveInput}
            rows={4}
            maxLength={taskObjectiveBytes}
            value={objective}
            aria-invalid={field === "objective" || undefined}
            aria-describedby={
              field === "objective" ? `${labelId}-error` : undefined
            }
            onChange={(event) => {
              setObjective(event.target.value);
              if (field === "objective") {
                setField(undefined);
                setProblem("");
              }
            }}
          />
          <div className="dialog-actions">
            <button
              className="button"
              type="button"
              onClick={() => dialog.current?.close()}
            >
              {tr("Cancelar")}
            </button>
            <button className="button primary" type="submit">
              {saving ? tr("Salvando…") : tr("Salvar tarefa")}
            </button>
          </div>
        </fieldset>
        {problem && (
          <p id={`${labelId}-error`} role="alert" className="service-error">
            {problem}
          </p>
        )}
      </form>
    </dialog>
  );
}

const selections = new Map<
  string,
  { id?: string; query: string; source: string }
>();
export function TaskView({
  projectId,
  client,
  executionClient,
  proposal,
}: {
  projectId: string;
  client: Client;
  executionClient: ReturnType<typeof createDesktopClient>["execution"];
  proposal: TaskProposal | undefined;
}) {
  const flow = useFlow();
  const [requests] = useState(createLatestRequest);
  const [page, setPage] = useState<TaskPage>();
  const [active, setActive] = useState<Task>();
  const [editor, setEditor] = useState<Editor | undefined>(() =>
    proposal ? { proposal } : undefined,
  );
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");
  const [feedback, setFeedback] = useState("");
  const [prior] = useState(() =>
    flow.focus || proposal ? undefined : selections.get(flow.key),
  );
  const [query, setQuery] = useState(prior?.query ?? "");
  const taskFocus = flow.focus ?? prior?.id;
  const [sourceFilter, setSourceFilter] = useState(prior?.source ?? "all");
  useEffect(() => {
    if (flow.key)
      selections.set(flow.key, {
        id: active?.taskId,
        query,
        source: sourceFilter,
      });
  }, [flow.key, active?.taskId, query, sourceFilter]);
  const newTask = useRef<HTMLButtonElement>(null);

  const load = useCallback(
    (before: string | null = null) => {
      setLoading(true);
      setProblem("");
      void requests.run(
        () => client.list(projectId, before),
        (next) => {
          setPage((old) =>
            before && old
              ? { ...next, items: [...old.items, ...next.items] }
              : next,
          );
          setActive((current) =>
            current
              ? (next.items.find((task) => task.taskId === current.taskId) ??
                current)
              : (next.items.find((t) => t.taskId === taskFocus) ??
                next.items[0]),
          );
          setLoading(false);
        },
        (error) => {
          setProblem(errorMessage(error));
          setLoading(false);
        },
      );
    },
    [client, projectId, requests, taskFocus],
  );

  useEffect(() => {
    load();
    return () => requests.invalidate();
  }, [load, requests]);

  const needle = query.trim().toLocaleLowerCase(activeLocale);
  const visible =
    page?.items.filter(
      (task) =>
        (sourceFilter === "all" ||
          (sourceFilter === "linked"
            ? task.source !== null
            : task.source === null)) &&
        (task.title + " " + task.objective)
          .toLocaleLowerCase(activeLocale)
          .includes(needle),
    ) ?? [];

  const filtering = needle !== "" || sourceFilter !== "all";
  const selected = filtering
    ? (visible.find((task) => task.taskId === active?.taskId) ?? visible[0])
    : active;

  return (
    <section className="tasks-surface" aria-labelledby="task-heading">
      <WorkHeading
        id="task-heading"
        title={tr("Fila do projeto")}
        icon="tasks"
        actions={
          <>
            <button
              ref={newTask}
              className="button primary"
              type="button"
              onClick={() => setEditor({})}
            >
              <VisualIcon name="plus" />
              {" " + tr("Nova tarefa")}
            </button>
          </>
        }
      />
      <p role="status" className="work-message">
        {feedback}
      </p>
      <div className={selected ? "work-grid task-layout" : "work-stack"}>
        <section className="panel" aria-labelledby="task-list-heading">
          <header className="work-panel-heading">
            <h3 id="task-list-heading">{tr("Tarefas do projeto")}</h3>
            <button
              className="text-button"
              type="button"
              disabled={loading}
              onClick={() => load()}
            >
              {tr("Atualizar tarefas")}
            </button>
          </header>
          {loading && (
            <p className="work-message" role="status">
              {tr("Carregando tarefas…")}
            </p>
          )}
          {problem && (
            <p className="work-message" role="alert">
              {problem}
            </p>
          )}
          {!loading && !problem && !page?.items.length && (
            <EmptyState icon="tasks" title={tr("Nenhuma tarefa neste projeto")}>
              {tr("Use Nova tarefa para registrar o próximo passo.")}
            </EmptyState>
          )}
          {!!page?.items.length && (
            <>
              <div className="task-filters">
                <label className="work-field">
                  <span>{tr("Filtrar tarefas carregadas")}</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
                <label className="work-field">
                  <span>{tr("Origem")}</span>
                  <select
                    value={sourceFilter}
                    onChange={(event) => setSourceFilter(event.target.value)}
                  >
                    <option value="all">{tr("Todas")}</option>
                    <option value="direct">{tr("Diretas")}</option>
                    <option value="linked">{tr("Consulta vinculada")}</option>
                  </select>
                </label>
              </div>
              {!visible.length && (
                <p className="work-muted" role="status">
                  {tr("Nenhuma tarefa carregada corresponde ao filtro.")}
                </p>
              )}
              <ul className="work-list">
                {visible.map((task) => (
                  <li key={task.taskId}>
                    <button
                      className="work-list-row"
                      type="button"
                      aria-current={
                        selected?.taskId === task.taskId || undefined
                      }
                      aria-controls={selected ? "task-detail" : undefined}
                      onClick={() => {
                        setFeedback("");
                        setActive(task);
                      }}
                    >
                      <span className="work-row-copy">
                        <strong>{task.title}</strong>
                        <small>
                          {task.source
                            ? tr("Consulta vinculada")
                            : tr("Tarefa direta")}{" "}
                          ·{" "}
                          <time dateTime={task.updatedAt}>
                            {taskDate.format(new Date(task.updatedAt))}
                          </time>
                        </small>
                      </span>
                      <VisualIcon name="chevron" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {page?.nextBefore && (
            <button
              className="text-button"
              type="button"
              disabled={loading}
              onClick={() => load(page.nextBefore)}
            >
              {tr("Ver tarefas anteriores")}
            </button>
          )}
        </section>
        {selected && (
          <section
            id="task-detail"
            className="panel task-detail"
            aria-labelledby="task-detail-heading"
          >
            <header className="work-panel-heading">
              <h3 id="task-detail-heading">{selected.title}</h3>
              <button
                className="button"
                type="button"
                onClick={() => setEditor({ task: selected })}
              >
                {tr("Editar tarefa")}
              </button>
            </header>
            <p className="task-objective">{selected.objective}</p>
            <div className="cockpit-actions">
              <button
                className="button"
                onClick={() => flow.prepare(selected, "planner")}
              >
                {tr("Preparar plano")}
              </button>
              <button
                className="button"
                onClick={() =>
                  flow.decide({
                    origin: selected.title,
                    contextId: selected.source?.contextId,
                    reason: tr("Tarefa {0}", selected.taskId),
                  })
                }
              >
                {tr("Guardar decisão")}
              </button>
              <button
                className="button"
                onClick={() => flow.prepare(selected, "intelligence", "arena")}
              >
                {tr("Comparar propostas")}
              </button>
              <button
                className="button"
                onClick={() => flow.prepare(selected, "context", "compiler")}
              >
                {tr("Preparar contexto para o agente")}
              </button>
            </div>
            {selected.source && (
              <details className="task-details">
                <summary>{tr("Consulta vinculada")}</summary>
                <p>
                  {tr("Execução") + " "}
                  <code>{selected.source.executionId}</code>
                </p>
                <p>
                  {tr("Captura") + " "}
                  <code>{selected.source.contextId}</code>
                </p>
              </details>
            )}
            <div className="work-divider">
              <TaskExecutionView
                key={selected.taskId}
                task={selected}
                client={executionClient}
              />
            </div>
          </section>
        )}
      </div>
      {editor && (
        <TaskEditor
          projectId={projectId}
          client={client}
          task={editor.task}
          proposal={editor.proposal}
          dismissed={() => {
            setEditor(undefined);
            if (document.activeElement === document.body)
              newTask.current?.focus();
          }}
          saved={(task) => {
            setActive(task);
            setEditor(undefined);
            setQuery("");
            setSourceFilter("all");
            setFeedback(tr("Tarefa salva no projeto."));
            load();
          }}
        />
      )}
    </section>
  );
}
