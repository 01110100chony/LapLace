import { useEffect, useId, useRef, useState } from "react";
import {
  isContextPath,
  workingMaxTextBytes,
  type ContextBrowse,
  type Project,
  type ProjectIdentityResult,
  type WorkingDocument,
} from "@laplace/contracts";
import { readPreference, savePreference } from "./appearance";
import { errorMessage, type createDesktopClient } from "./ipc";
import { siblingWorktrees } from "./studioImpact";
import { TextComparison } from "./TextComparison";
import { VisualIcon } from "./VisualIcon";
import "./studio-editor.css";

type Client = ReturnType<typeof createDesktopClient>;
type TabState = { paths: string[]; active: string };
type Draft = { document: WorkingDocument; text: string };
const drafts = new Map<string, Draft>();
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

function name(path: string) {
  return path.slice(path.lastIndexOf("/") + 1);
}

function DocumentEditor({
  projectId,
  path,
  draftKey,
  working,
  close,
  locked,
}: {
  projectId: string;
  path: string;
  draftKey: string;
  working: Client["working"];
  close: () => void;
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
  const editor = useId();
  const dirty = draft !== undefined && draft.text !== draft.document.text;
  const tooLarge =
    draft !== undefined &&
    new TextEncoder().encode(draft.text).length > workingMaxTextBytes;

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
        drafts.delete(draftKey);
        setDraft({ document, text: document.text });
        setDiscard(false);
        setLoading(false);
      },
      (reason: unknown) => {
        if (!current) return;
        setError(errorMessage(reason));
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
      }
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
        <label htmlFor={editor} title={path}>
          {path}
        </label>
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
          Salvar
        </button>
        <button
          className="button"
          type="button"
          disabled={loading || saving}
          onClick={() => (dirty ? setDiscard(true) : reload())}
        >
          Reler do disco
        </button>
        <button
          className="button"
          type="button"
          disabled={dirty || saving}
          onClick={close}
        >
          Fechar arquivo
        </button>
      </div>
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
      <textarea
        id={editor}
        value={draft?.text ?? ""}
        disabled={!draft}
        readOnly={!draft?.document.editable || loading || saving || locked}
        spellCheck={false}
        wrap="off"
        onChange={(event) => {
          if (!draft) return;
          const next = { document: draft.document, text: event.target.value };
          if (next.text === next.document.text) drafts.delete(draftKey);
          else drafts.set(draftKey, next);
          setSaved(false);
          setDraft(next);
        }}
        onKeyDown={(event) => {
          if (
            event.ctrlKey &&
            !event.altKey &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing &&
            event.key.toLowerCase() === "s"
          ) {
            event.preventDefault();
            if (!event.repeat) void save();
          }
        }}
      />
      <p className="studio-editor-state" role="status">
        {saving
          ? "Salvando…"
          : loading
            ? "Lendo arquivo…"
            : tooLarge
              ? "O rascunho excede 12 KiB."
              : dirty
                ? "Rascunho nesta janela · salve antes de fechar"
                : saved
                  ? "Salvo na worktree"
                  : draft?.document.editable === false
                    ? "Somente leitura · finais de linha mistos ou não suportados"
                    : draft
                      ? "UTF-8 · Ctrl+S para salvar"
                      : ""}
      </p>
      {dirty && !tooLarge && (
        <details className="studio-draft-diff">
          <summary>Comparar rascunho com a versão aberta</summary>
          <TextComparison before={draft.document.text} after={draft.text} />
        </details>
      )}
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
}) {
  const { legacyProjectId, scope, root } = identity;
  const key = `laplace.studio.tabs.${scope.projectId}.${scope.bindingId}.${scope.worktreeId}`;
  const [tabs, setTabs] = useState(() => restoreTabs(key));
  const [explorer, setExplorer] = useState(true);
  const [width, setWidth] = useState(240);
  const [query, setQuery] = useState({ folder: "", prefix: "", attempt: 0 });
  const [filter, setFilter] = useState("");
  const [listing, setListing] = useState<{
    query: typeof query;
    data?: ContextBrowse;
    error?: string;
  }>();
  const controls = useId();
  const view = listing?.query === query ? listing : undefined;
  const [tabError, setTabError] = useState("");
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

  function updateTabs(next: TabState) {
    setTabError("");
    setTabs(next);
    savePreference(key, JSON.stringify(next));
  }

  function open(path: string) {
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
        <label htmlFor={controls + "-worktree"}>
          <VisualIcon name="git" /> Worktree
        </label>
        <select
          id={controls + "-worktree"}
          value={legacyProjectId}
          onChange={(event) => openWorktree(event.target.value)}
        >
          <option value={legacyProjectId}>{root}</option>
          {siblingWorktrees(identity).map((peer) => (
            <option key={peer.worktreeId} value={peer.legacyProjectId}>
              {peer.root}
            </option>
          ))}
        </select>
        <button className="button" type="button" onClick={showGit}>
          Git e diff
        </button>
        <button className="button" type="button" onClick={showContext}>
          Contexto Codex
        </button>
        <button
          className="button"
          type="button"
          aria-expanded={explorer}
          aria-controls={controls + "-files"}
          onClick={() => setExplorer(!explorer)}
        >
          Arquivos
        </button>
      </header>
      <details className="studio-branch">
        <summary>Branches e worktrees</summary>
        {currentHead ? (
          <form
            className="studio-editor-bar"
            onSubmit={(event) => {
              event.preventDefault();
              void applyBranchAction();
            }}
          >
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
            <label htmlFor={controls + "-branch"}>Nome da branch</label>
            <input
              id={controls + "-branch"}
              value={newBranch}
              maxLength={128}
              required
              readOnly={branchBusy}
              onChange={(event) => setNewBranch(event.target.value)}
            />
            <code title={currentHead}>HEAD {currentHead.slice(0, 12)}</code>
            {branchAction === "worktree" && (
              <>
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
              </>
            )}
            <button
              type="submit"
              className="button"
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
                    ? "Criar ref local"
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
      </details>
      <div className="studio-editor-body">
        <div className="studio-buffer">
          {tabs.paths.length > 0 && (
            <nav className="studio-editor-tabs" aria-label="Arquivos abertos">
              {tabs.paths.map((path) => (
                <button
                  type="button"
                  key={path}
                  title={path}
                  aria-label={path}
                  aria-current={path === tabs.active ? "true" : undefined}
                  onClick={() => open(path)}
                >
                  {name(path)}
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
              locked={branchBusy && branchAction === "switch"}
              draftKey={key + ":" + tabs.active}
              working={working}
              close={() => {
                const paths = tabs.paths.filter((path) => path !== tabs.active);
                updateTabs({ paths, active: paths.at(-1) ?? "" });
              }}
            />
          ) : (
            <p className="studio-editor-empty">
              Abra um arquivo no explorador.
            </p>
          )}
        </div>
        <aside
          hidden={!explorer}
          id={controls + "-files"}
          className="studio-files"
          aria-label="Explorador de arquivos"
          style={{ width }}
        >
          <form
            className="studio-files-search"
            onSubmit={(event) => {
              event.preventDefault();
              browse(query.folder, filter.trim());
            }}
          >
            <label htmlFor={controls + "-filter"}>
              Filtrar por início do nome
            </label>
            <div>
              <input
                id={controls + "-filter"}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                maxLength={128}
              />
              <button type="submit" className="button">
                Buscar
              </button>
            </div>
          </form>
          <div className="studio-editor-bar">
            <button
              className="button"
              type="button"
              disabled={!query.folder}
              onClick={() =>
                browse(query.folder.split("/").slice(0, -1).join("/"))
              }
            >
              Subir
            </button>
            <code>{query.folder || "."}</code>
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
                        onClick={() =>
                          kind === "folder" ? browse(path) : open(path)
                        }
                      >
                        <VisualIcon
                          name={kind === "folder" ? "folder" : "file"}
                        />{" "}
                        {name(path)}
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
          <label className="studio-files-size">
            Largura
            <input
              type="range"
              min="180"
              max="360"
              step="10"
              value={width}
              onChange={(event) => setWidth(Number(event.target.value))}
            />
          </label>
        </aside>
      </div>
    </section>
  );
}
