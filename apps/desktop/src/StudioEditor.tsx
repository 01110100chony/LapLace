import {
  lazy,
  Suspense,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  isContextPath,
  studioMaxTextBytes,
  type ContextBrowse,
  type Project,
  type ProjectIdentityResult,
  type WorkingDocument,
  type WorkingList,
  type ResumeSummary,
} from "@laplace/contracts";
import { readPreference, savePreference } from "./appearance";
import { DesktopError, errorMessage, type createDesktopClient } from "./ipc";
import { sameScope, siblingWorktrees } from "./studioImpact";
import { TextComparison } from "./TextComparison";
import { VisualIcon } from "./VisualIcon";
import "./studio-editor.css";

import type { EditorSession } from "./CodeEditor";
import { StudioSource } from "./StudioSource";
import { QuickFile } from "./QuickFile";
const CodeEditor = lazy(() => import("./CodeEditor"));
type Client = ReturnType<typeof createDesktopClient>;
type TabState = { paths: string[]; active: string };
type Draft = { document: WorkingDocument; text: string };
const drafts = new Map<string, Draft>();
export function pendingDrafts() {
  return drafts.size;
}
const tabLimit = 8;

function restoreTabs(key: string): TabState {
  try {
    const value: unknown = JSON.parse(readPreference(key) ?? "null");
    if (
      value &&
      typeof value === "object" &&
      "paths" in value &&
      Array.isArray(value.paths) &&
      "active" in value &&
      typeof value.active === "string"
    ) {
      const paths = [...new Set(value.paths.filter(isContextPath))].slice(
        0,
        tabLimit,
      );
      return {
        paths,
        active: paths.includes(value.active) ? value.active : (paths[0] ?? ""),
      };
    }
  } catch {
    // An invalid preference should open an empty editor.
  }
  return { paths: [], active: "" };
}

function fileIcon(path: string) {
  return /\.(tsx?|jsx?|py|rs|html|css|json)$/i.test(path)
    ? "code"
    : path.endsWith(".md")
      ? "book"
      : "file";
}
function name(path: string) {
  return path.slice(path.lastIndexOf("/") + 1);
}

function DocumentEditor({
  projectId,
  path,
  draftKey,
  working,
  close,
  sourceInfo,
  sessions,
  locked,
  onUpdate,
}: {
  projectId: string;
  path: string;
  draftKey: string;
  working: Client["working"];
  close: () => void;
  sessions: Map<string, EditorSession>;
  sourceInfo: ReactNode;
  onUpdate: (saved: boolean) => void;
  locked: boolean;
}) {
  const [draft, setDraft] = useState<Draft | undefined>(() =>
    drafts.get(draftKey),
  );
  const [loading, setLoading] = useState(!draft);
  const [saving, setSaving] = useState(false);
  const [readCount, setReadCount] = useState(0);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [discard, setDiscard] = useState(false);
  const alive = useRef(false);
  const [compare, setCompare] = useState(false);
  const [version, setVersion] = useState(0);
  const dirty = draft !== undefined && draft.text !== draft.document.text;
  const latestUpdate = useRef(onUpdate);
  useEffect(() => {
    latestUpdate.current = onUpdate;
  }, [onUpdate]);
  const tooLarge =
    draft !== undefined &&
    new TextEncoder().encode(draft.text).length > studioMaxTextBytes;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (drafts.has(draftKey) && readCount === 0) return;
    let current = true;
    void working.openFile(projectId, path).then(
      (document) => {
        if (!current) return;
        if (drafts.delete(draftKey)) latestUpdate.current(false);
        setDraft({ document, text: document.text });
        setVersion(readCount);
        setDiscard(false);
        setCompare(false);
        setLoading(false);
      },
      (reason: unknown) => {
        if (!current) return;
        setError(
          reason instanceof DesktopError && reason.code === "context_limit"
            ? `O Studio abre arquivos de texto de até ${studioMaxTextBytes / 1024} KiB.`
            : errorMessage(reason),
        );
        setLoading(false);
      },
    );
    return () => {
      current = false;
    };
  }, [draftKey, path, projectId, readCount, working]);

  async function save() {
    if (
      !draft?.document.editable ||
      !dirty ||
      loading ||
      saving ||
      tooLarge ||
      locked
    )
      return;
    setSaving(true);
    setError("");
    setDiscard(false);
    try {
      const document = await working.saveFile(
        projectId,
        path,
        draft.document.revision,
        draft.text,
      );
      // A remounted editor may already hold a newer draft for this same tab.
      if (drafts.get(draftKey) === draft) drafts.delete(draftKey);
      if (alive.current) {
        setDraft({ document, text: document.text });
        setSaved(true);
        setCompare(false);
      }
      onUpdate(true);
    } catch (reason) {
      if (alive.current)
        setError(
          `${errorMessage(reason)} Confira o disco ou copie o rascunho antes de recarregar.`,
        );
    } finally {
      if (alive.current) setSaving(false);
    }
  }

  function reload() {
    setError("");
    setSaved(false);
    setLoading(true);
    setReadCount((count) => count + 1);
  }

  return (
    <div className="studio-document">
      <div className="studio-editor-bar">
        <span className="studio-filename" title={path}>
          <VisualIcon name="file" />
          {path}
        </span>
        {dirty && !tooLarge && (
          <button
            className="button"
            type="button"
            aria-pressed={compare}
            onClick={() => setCompare(!compare)}
          >
            <VisualIcon name="compare" />
            {compare ? "Editar" : "Comparar"}
          </button>
        )}
        <button
          className="button primary"
          type="button"
          disabled={
            !dirty ||
            !draft.document.editable ||
            loading ||
            saving ||
            tooLarge ||
            locked
          }
          onClick={() => void save()}
          aria-keyshortcuts="Control+S"
        >
          <VisualIcon name="save" /> Salvar
        </button>
        <button
          className="button"
          type="button"
          disabled={loading || saving}
          onClick={() => (dirty ? setDiscard(true) : reload())}
        >
          <VisualIcon name="refresh" /> Reler
        </button>
        <button
          className="button"
          type="button"
          aria-label="Fechar arquivo"
          title={
            dirty
              ? "Salve ou descarte o rascunho antes de fechar"
              : "Fechar arquivo"
          }
          disabled={dirty || saving}
          onClick={close}
        >
          <VisualIcon name="close" />
        </button>
      </div>
      {sourceInfo}
      {discard && (
        <div
          className="studio-editor-bar"
          role="group"
          aria-label="Descartar rascunho"
        >
          <span>Substituir o rascunho pela versão em disco?</span>
          <button
            className="button"
            type="button"
            disabled={loading}
            onClick={reload}
          >
            Descartar e reler
          </button>
          <button
            className="button"
            type="button"
            onClick={() => setDiscard(false)}
          >
            Manter rascunho
          </button>
        </div>
      )}
      {error && (
        <p className="work-message" role="alert">
          {error}
        </p>
      )}
      {draft && (
        <div
          className="studio-edit-area"
          hidden={compare && dirty && !tooLarge}
        >
          <Suspense fallback={<p className="work-message">Abrindo editor…</p>}>
            <CodeEditor
              key={version}
              path={path}
              revision={draft.document.revision}
              sessions={sessions}
              text={draft.text}
              readOnly={!draft.document.editable || loading || saving || locked}
              onSave={() => void save()}
              onChange={(text) => {
                const next = { document: draft.document, text };
                const changed = text !== draft.document.text;
                if (!changed) drafts.delete(draftKey);
                else drafts.set(draftKey, next);
                if (dirty !== changed) onUpdate(false);
                setSaved(false);
                setDraft(next);
              }}
            />
          </Suspense>
        </div>
      )}
      {dirty && compare && !tooLarge && (
        <div className="studio-draft-diff">
          <TextComparison before={draft.document.text} after={draft.text} />
        </div>
      )}
      <p className="studio-editor-state" role="status">
        {saving
          ? "Salvando…"
          : loading
            ? "Lendo arquivo…"
            : tooLarge
              ? `O rascunho excede ${studioMaxTextBytes / 1024} KiB.`
              : dirty
                ? "Rascunho nesta janela · salve antes de fechar"
                : saved
                  ? "Salvo na worktree"
                  : draft?.document.editable === false
                    ? "Somente leitura · finais de linha mistos ou não suportados"
                    : draft
                      ? "Ctrl+S para salvar"
                      : ""}
      </p>
    </div>
  );
}

export function StudioEditor({
  identity,
  currentHead,
  currentBranch,
  refresh,
  context,
  working,
  openWorktree,
  onWorktreeCreated,
  showGit,
  showContext,
  initialPath,
  resume,
  impact,
  decisions,
  showDecision,
}: {
  identity: ProjectIdentityResult;
  currentHead: string | null;
  currentBranch: string | null;
  refresh: () => void;
  context: Client["context"];
  working: Client["working"];
  openWorktree: (id: string) => void;
  onWorktreeCreated: (project: Project) => void;
  showGit: () => void;
  showContext: () => void;
  decisions: Client["decisions"];
  showDecision: () => void;
  initialPath?: string;
  resume: ResumeSummary | null;
  impact: (open: (path: string) => void) => ReactNode;
}) {
  const { legacyProjectId, scope, root } = identity;
  const key = `laplace.studio.tabs.${scope.projectId}.${scope.bindingId}.${scope.worktreeId}`;
  const [tabs, setTabs] = useState(() => {
    const tabs = restoreTabs(key);
    if (!isContextPath(initialPath)) return tabs;
    if (!tabs.paths.includes(initialPath)) {
      if (tabs.paths.length >= tabLimit) return tabs;
      tabs.paths.push(initialPath);
    }
    return { ...tabs, active: initialPath };
  });
  useEffect(() => {
    savePreference(key, JSON.stringify(tabs));
  }, [key, tabs]);
  const [sessions] = useState(() => new Map<string, EditorSession>());
  useEffect(() => {
    for (const path of sessions.keys())
      if (!tabs.paths.includes(path)) sessions.delete(path);
  }, [sessions, tabs]);
  const [mode, setMode] = useState<"edit" | "impact">("edit");
  const [quick, setQuick] = useState(false);
  const [changesOnly, setChangesOnly] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const [, setDirtyVersion] = useState(0);
  const [update, setUpdate] = useState(0);
  const [git, setGit] = useState<{ data?: WorkingList; error?: string }>();
  const decision =
    resume && sameScope(resume.scope, scope) ? resume.memory.decision : null;
  const evidence = decision?.evidence;
  const source =
    evidence?.state === "verified" && evidence.ref.projectId === scope.projectId
      ? evidence.ref.path
      : undefined;
  const changed = git?.data?.changes ?? [];
  const statuses = new Map(changed.map(({ path, status }) => [path, status]));
  const available = changed.filter(
    (c) => !c.submodule && !c.status.endsWith("D"),
  );
  useEffect(() => {
    let active = true;
    void working.list(legacyProjectId).then(
      (data) => {
        if (active)
          setGit(
            data.projectId === legacyProjectId
              ? { data }
              : { error: "Checkout divergente." },
          );
      },
      (reason: unknown) => {
        if (active) setGit({ error: errorMessage(reason) });
      },
    );
    return () => {
      active = false;
    };
  }, [working, legacyProjectId, update]);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "p" &&
        !event.isComposing
      ) {
        event.preventDefault();
        if (!document.querySelector("dialog[open]")) setQuick(true);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  function refreshFiles() {
    setUpdate((n) => n + 1);
    setGit(undefined);
    browse(query.folder, query.prefix);
  }
  const [explorer, setExplorer] = useState(
    () => !tabs.active || !matchMedia("(max-width: 960px)").matches,
  );
  const [width, setWidth] = useState(242);
  const [query, setQuery] = useState({ folder: "", prefix: "", attempt: 0 });
  const [filter, setFilter] = useState("");
  const [listing, setListing] = useState<{
    query: typeof query;
    data?: ContextBrowse;
    error?: string;
  }>();
  const controls = useId();
  const view = listing?.query === query ? listing : undefined;
  const [tabError, setTabError] = useState(
    isContextPath(initialPath) && tabs.active !== initialPath
      ? "Feche uma aba para abrir " + initialPath
      : "",
  );
  const [newBranch, setNewBranch] = useState("");
  const [branchAction, setBranchAction] = useState<
    "create" | "switch" | "worktree"
  >("create");
  const [newFolder, setNewFolder] = useState("");
  const [branchBusy, setBranchBusy] = useState(false);
  const [branchFeedback, setBranchFeedback] = useState<{
    message: string;
    error: boolean;
  }>();
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!explorer) return;
    let current = true;
    void context.browse(legacyProjectId, query.folder, query.prefix).then(
      (data) => {
        if (current) setListing({ query, data });
      },
      (reason: unknown) => {
        if (current) setListing({ query, error: errorMessage(reason) });
      },
    );
    return () => {
      current = false;
    };
  }, [context, explorer, legacyProjectId, query]);

  const tabBar = useRef<HTMLElement>(null);
  useEffect(() => {
    tabBar.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tabs.active, mode]);
  function updateTabs(next: TabState) {
    setTabError("");
    setTabs(next);
  }

  function open(path: string) {
    if (matchMedia("(max-width: 960px)").matches) setExplorer(false);
    setMode("edit");
    setQuick(false);
    if (tabs.paths.includes(path)) updateTabs({ ...tabs, active: path });
    else if (tabs.paths.length < tabLimit)
      updateTabs({ paths: [...tabs.paths, path], active: path });
    else setTabError("Feche um arquivo para abrir outra aba.");
  }

  function browse(folder: string, prefix = "") {
    setFilter(prefix);
    setQuery(({ attempt }) => ({ folder, prefix, attempt: attempt + 1 }));
  }

  async function applyBranchAction() {
    if (!currentHead || branchBusy || !newBranch.trim()) return;
    if (
      branchAction === "switch" &&
      [...drafts.keys()].some((id) => id.startsWith(key + ":"))
    ) {
      setBranchFeedback({
        message:
          "Salve ou descarte os rascunhos desta worktree antes de trocar de branch.",
        error: true,
      });
      return;
    }
    setBranchBusy(true);
    setBranchFeedback(undefined);
    try {
      if (branchAction === "worktree") {
        const result = await working.createWorktree(
          legacyProjectId,
          newBranch.trim(),
          newFolder.trim(),
          currentHead,
        );
        if (!result || !mounted.current) return;
        if (result.project) onWorktreeCreated(result.project);
        else
          setBranchFeedback({
            message: `Worktree criada em ${result.root}. Adicione essa pasta pelo Workspace para abri-la.`,
            error: true,
          });
        return;
      }
      const branch =
        branchAction === "create"
          ? await working.createBranch(
              legacyProjectId,
              newBranch.trim(),
              currentHead,
            )
          : await working.switchBranch(
              legacyProjectId,
              newBranch.trim(),
              currentHead,
              currentBranch,
            );
      if (!mounted.current) return;
      setNewBranch("");
      if (branchAction === "switch") refresh();
      else
        setBranchFeedback({
          message: `Branch ${branch.name} criada em ${branch.head.slice(0, 12)}.`,
          error: false,
        });
    } catch (reason) {
      setBranchFeedback({ message: errorMessage(reason), error: true });
    } finally {
      setBranchBusy(false);
    }
  }

  return (
    <section className="studio-editor" aria-label="Bancada do Studio">
      <header className="studio-editor-bar studio-editor-header">
        <button
          className="button"
          type="button"
          aria-label="Explorador de arquivos"
          title="Alternar explorador"
          aria-expanded={explorer}
          aria-controls={controls + "-files"}
          onClick={() => {
            setExplorer(!explorer);
            setMode("edit");
          }}
        >
          <VisualIcon name={explorer ? "panelCollapse" : "panel"} />
        </button>
        <h1>Studio</h1>
        <button
          type="button"
          className="button branch-toggle"
          aria-expanded={branchOpen}
          aria-label={
            "Branches e worktrees · " + (currentBranch ?? "HEAD destacado")
          }
          title="Branches e worktrees"
          onClick={() => setBranchOpen(!branchOpen)}
        >
          <VisualIcon name="git" />
          <span>
            {currentBranch ?? currentHead?.slice(0, 8) ?? "Sem branch"}
          </span>
          <VisualIcon name="chevron" />
        </button>
        <select
          className="studio-worktree"
          aria-label="Worktree ativa"
          title={root}
          value={legacyProjectId}
          onChange={(e) => openWorktree(e.target.value)}
        >
          <option value={legacyProjectId}>{root.split(/[\\/]/).pop()}</option>
          {siblingWorktrees(identity).map((peer) => (
            <option key={peer.worktreeId} value={peer.legacyProjectId}>
              {peer.root}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="button quick-open"
          aria-keyshortcuts="Control+P"
          onClick={() => setQuick(true)}
        >
          <VisualIcon name="search" /> Abrir <kbd>Ctrl P</kbd>
        </button>
        <nav className="studio-switch" aria-label="Vistas do Studio">
          <button
            type="button"
            aria-current={mode === "edit" ? "page" : undefined}
            onClick={() => setMode("edit")}
          >
            <VisualIcon name="code" /> Editor
          </button>
          <button
            type="button"
            aria-current={mode === "impact" ? "page" : undefined}
            onClick={() => setMode("impact")}
          >
            <VisualIcon name="activity" /> Impacto
          </button>
        </nav>
        <button className="button" type="button" onClick={showGit}>
          <VisualIcon name="compare" /> Git e diff
        </button>
        <button className="button" type="button" onClick={showContext}>
          <VisualIcon name="agent" /> Contexto Codex
        </button>
      </header>
      {quick && (
        <QuickFile
          context={context}
          projectId={legacyProjectId}
          current={[
            ...tabs.paths,
            ...(source ? [source] : []),
            ...available.map((item) => item.path),
          ]}
          open={open}
          close={() => setQuick(false)}
        />
      )}
      {branchOpen && (
        <div className="studio-branch">
          <div className="studio-editor-bar">
            <strong>Branches e worktrees</strong>
            <code title={root}>{root}</code>
            <code>{currentHead?.slice(0, 12)}</code>
          </div>
          {currentHead ? (
            <form
              className="studio-editor-bar branch-tools"
              onSubmit={(event) => {
                event.preventDefault();
                void applyBranchAction();
              }}
            >
              <div>
                <label htmlFor={controls + "-branch-action"}>Operação</label>
                <select
                  id={controls + "-branch-action"}
                  value={branchAction}
                  disabled={branchBusy}
                  onChange={(event) => {
                    setBranchFeedback(undefined);
                    const action = event.target.value;
                    if (
                      action === "switch" ||
                      action === "worktree" ||
                      action === "create"
                    )
                      setBranchAction(action);
                  }}
                >
                  <option value="create">Criar branch no HEAD</option>
                  <option value="switch">Trocar para branch existente</option>
                  <option value="worktree">
                    Criar worktree de uma branch existente
                  </option>
                </select>
              </div>
              <div>
                <label htmlFor={controls + "-branch"}>Nome da branch</label>
                <input
                  id={controls + "-branch"}
                  value={newBranch}
                  maxLength={128}
                  required
                  readOnly={branchBusy}
                  onChange={(event) => setNewBranch(event.target.value)}
                />
              </div>

              {branchAction === "worktree" && (
                <div>
                  <label htmlFor={controls + "-new-folder"}>
                    Nome da nova pasta
                  </label>
                  <input
                    id={controls + "-new-folder"}
                    value={newFolder}
                    maxLength={64}
                    required
                    readOnly={branchBusy}
                    onChange={(event) => setNewFolder(event.target.value)}
                  />
                </div>
              )}
              <button
                type="submit"
                className="button primary"
                disabled={
                  branchBusy ||
                  !newBranch.trim() ||
                  (branchAction === "worktree" && !newFolder.trim())
                }
              >
                {branchBusy
                  ? "Aguardando operação…"
                  : branchAction === "worktree"
                    ? "Escolher pasta-pai…"
                    : branchAction === "create"
                      ? "Criar branch"
                      : "Confirmar troca"}
              </button>
            </form>
          ) : (
            <p className="work-message">
              Abra uma worktree com um commit no HEAD.
            </p>
          )}
          {branchFeedback && (
            <p
              className="work-message"
              role={branchFeedback.error ? "alert" : "status"}
            >
              {branchFeedback.message}
            </p>
          )}
        </div>
      )}
      {mode === "impact" && (
        <div className="studio-analysis">{impact(open)}</div>
      )}
      <div className="studio-editor-body" hidden={mode !== "edit"}>
        <aside
          hidden={!explorer}
          id={controls + "-files"}
          className="studio-files"
          aria-label="Explorador de arquivos"
          style={{ width }}
        >
          <div className="studio-switch">
            <button
              type="button"
              aria-pressed={!changesOnly}
              onClick={() => setChangesOnly(false)}
            >
              Arquivos
            </button>
            <button
              type="button"
              aria-pressed={changesOnly}
              onClick={() => setChangesOnly(true)}
            >
              Alterações{" "}
              {git?.data && (
                <small>
                  {changed.length}
                  {git.data.limited ? "+" : ""}
                </small>
              )}
            </button>
            <button
              type="button"
              aria-label="Atualizar arquivos e Git"
              title="Atualizar arquivos e Git"
              onClick={refreshFiles}
            >
              <VisualIcon name="refresh" />
            </button>
          </div>
          {changesOnly ? (
            <>
              {!git ? (
                <p>Lendo Git…</p>
              ) : git.error ? (
                <p role="alert">{git.error}</p>
              ) : changed.length === 0 ? (
                <p>Nenhuma alteração visível.</p>
              ) : (
                <ul className="studio-file-list">
                  {changed.map((item) => (
                    <li key={item.path}>
                      <button
                        type="button"
                        title={item.path}
                        onClick={() =>
                          available.includes(item) ? open(item.path) : showGit()
                        }
                      >
                        <code>{item.status}</code>
                        <span>{item.path}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {git?.data?.limited && <p>Lista parcial de alterações.</p>}
              <button className="button" type="button" onClick={showGit}>
                <VisualIcon name="compare" /> Revisar no Git
              </button>
            </>
          ) : (
            <>
              <form
                className="studio-files-search"
                onSubmit={(e) => {
                  e.preventDefault();
                  browse(query.folder, filter.trim());
                }}
              >
                <input
                  type="search"
                  placeholder="Início do nome…"
                  aria-label="Filtrar por início do nome"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    if (!e.target.value) browse(query.folder);
                  }}
                  maxLength={128}
                />
                <button type="submit" aria-label="Filtrar arquivos">
                  <VisualIcon name="filter" />
                </button>
              </form>
              <div className="studio-editor-bar studio-directory">
                <button
                  type="button"
                  disabled={!query.folder}
                  aria-label="Subir uma pasta"
                  title="Subir uma pasta"
                  onClick={() =>
                    browse(query.folder.split("/").slice(0, -1).join("/"))
                  }
                >
                  <VisualIcon name="back" />
                </button>
                <button
                  type="button"
                  title="Voltar à raiz"
                  onClick={() => browse("")}
                >
                  <VisualIcon name="folder" />
                  {query.folder || "Raiz"}
                </button>
              </div>
              {!view ? (
                <p className="work-muted">Lendo pasta…</p>
              ) : view.error ? (
                <div>
                  <p role="alert">{view.error}</p>
                  <button
                    type="button"
                    className="button"
                    onClick={() => browse(query.folder, query.prefix)}
                  >
                    Repetir leitura
                  </button>
                </div>
              ) : (
                view.data && (
                  <>
                    <ul className="studio-file-list">
                      {view.data.items.map(({ path, kind }) => (
                        <li key={path}>
                          <button
                            type="button"
                            title={path}
                            aria-label={
                              (kind === "folder"
                                ? "Abrir pasta "
                                : "Abrir arquivo ") + path
                            }
                            aria-current={
                              path === tabs.active ? "true" : undefined
                            }
                            data-kind={kind}
                            onClick={() =>
                              kind === "folder" ? browse(path) : open(path)
                            }
                          >
                            <VisualIcon
                              name={
                                kind === "folder" ? "folder" : fileIcon(path)
                              }
                            />{" "}
                            <span>{name(path)}</span>
                            {statuses.has(path) && (
                              <i title="Índice e disco">{statuses.get(path)}</i>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {view.data.items.length === 0 && (
                      <p className="work-muted">Nenhum item disponível.</p>
                    )}
                    {view.data.limited && (
                      <p className="work-muted">Lista parcial. Use o filtro.</p>
                    )}
                  </>
                )
              )}
            </>
          )}
          <label className="studio-files-size">
            <VisualIcon name="split" />
            <input
              type="range"
              aria-label="Largura do explorador"
              min="180"
              max="360"
              step="10"
              value={width}
              onChange={(event) => setWidth(Number(event.target.value))}
            />
          </label>
        </aside>
        <div className="studio-buffer">
          {tabs.paths.length > 0 && (
            <nav
              ref={tabBar}
              className="studio-editor-tabs"
              aria-label="Arquivos abertos"
            >
              {tabs.paths.map((path) => (
                <button
                  type="button"
                  key={path}
                  title={path}
                  aria-label={
                    path + (drafts.has(key + ":" + path) ? ", modificado" : "")
                  }
                  aria-current={path === tabs.active ? "true" : undefined}
                  onClick={() => open(path)}
                >
                  <VisualIcon name={fileIcon(path)} />
                  {name(path)}
                  {drafts.has(key + ":" + path) && <i aria-hidden="true" />}
                </button>
              ))}
            </nav>
          )}
          {tabError && (
            <p className="work-message" role="alert">
              {tabError}
            </p>
          )}
          {tabs.active ? (
            <DocumentEditor
              key={tabs.active}
              projectId={legacyProjectId}
              path={tabs.active}
              sessions={sessions}
              sourceInfo={
                source === tabs.active &&
                decision && (
                  <StudioSource
                    key={decision.revisionId + ":" + update}
                    scope={scope}
                    decision={decision}
                    decisions={decisions}
                    review={showDecision}
                  />
                )
              }
              locked={branchBusy && branchAction === "switch"}
              draftKey={key + ":" + tabs.active}
              working={working}
              onUpdate={(saved) => {
                if (!mounted.current) return;
                setDirtyVersion((n) => n + 1);
                if (saved) refreshFiles();
              }}
              close={() => {
                const paths = tabs.paths.filter((path) => path !== tabs.active);
                updateTabs({ paths, active: paths.at(-1) ?? "" });
              }}
            />
          ) : (
            <div className="studio-editor-empty">
              <div className="studio-welcome">
                <span className="studio-emblem">
                  <VisualIcon name="code" />
                </span>
                <h2>Por onde continuar?</h2>
                <p>
                  Abra um arquivo desta worktree ou revise o impacto antes de
                  editar.
                </p>
                <div className="studio-editor-bar">
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => setQuick(true)}
                  >
                    <VisualIcon name="search" /> Abrir arquivo <kbd>Ctrl P</kbd>
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() => setBranchOpen(true)}
                  >
                    <VisualIcon name="git" /> Branches e worktrees
                  </button>
                </div>
                {decision && (
                  <div className="studio-decision">
                    <h3>
                      <VisualIcon name="decision" /> Decisão do projeto
                    </h3>
                    <p>{decision.content}</p>
                    {source && (
                      <button type="button" onClick={() => open(source)}>
                        <VisualIcon name="file" /> Abrir {source}{" "}
                        <VisualIcon name="forward" />
                      </button>
                    )}
                  </div>
                )}
                <div className="studio-picks">
                  <h3>
                    <VisualIcon name="activity" /> Alterações locais
                  </h3>
                  {!git ? (
                    <p>Consultando Git…</p>
                  ) : git.error ? (
                    <p role="alert">{git.error}</p>
                  ) : changed.length === 0 ? (
                    <p>Nenhuma alteração visível nesta worktree.</p>
                  ) : (
                    changed.slice(0, 5).map((item) => (
                      <button
                        type="button"
                        key={item.path}
                        onClick={() =>
                          available.includes(item) ? open(item.path) : showGit()
                        }
                      >
                        <VisualIcon name={fileIcon(item.path)} />
                        <span>{item.path}</span>
                        <code>{item.status}</code>
                        <VisualIcon name="chevron" />
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
