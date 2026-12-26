import { useLayoutEffect, useEffect, useState, useRef } from "react";
import type {
  ContextSnapshot,
  DecisionEvidenceInput,
  IdentityScope,
  ResolvedEvidence,
} from "@laplace/contracts";
import { t as tr, activeLocale } from "./locale/index.ts";
import { type createDesktopClient, DesktopError, errorMessage } from "./ipc";
import { type DecisionDraft, decisionDrafts, useFlow } from "./flow";
type Client = ReturnType<typeof createDesktopClient>;
type Source = NonNullable<DecisionEvidenceInput>;
function source(snap: ContextSnapshot, path: string, chunk = 0): Source {
  const entry = snap.entries.find((e) => e.path === path);
  if (entry?.outcome !== "included" || snap.status === "invalidated")
    throw Error("missing");
  return { contextId: snap.contextId, path, chunk, sha256: entry.sha256 };
}
const keyOf = (e: Source) => [e.contextId, e.path, e.sha256, e.chunk].join(":");
export function DecisionForm({
  initial,
  context,
  decisions,
  scope,
  projectId,
  close,
}: {
  initial: DecisionDraft;
  context: Client["context"];
  decisions: Client["decisions"];
  scope: IdentityScope;
  projectId: string;
  close: (saved: boolean) => void;
}) {
  const flow = useFlow();
  const [draft, setDraft] = useState(initial);
  const [confirmed, confirm] = useState(false),
    [official, promote] = useState(false);
  const [options, setOptions] = useState<{ ref: Source; label: string }[]>([]);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  const [preview, setPreview] = useState<{
    key: string;
    value: ResolvedEvidence;
  }>();
  const [files, setFiles] = useState<string[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const alive = useRef(false);
  const {
    editing,
    sourceKey,
    expected,
    path = "",
    author = "",
    reason = "",
    content = "",
  } = draft;
  const picked = options.find((o) => keyOf(o.ref) === sourceKey)?.ref;
  const excerpt =
    preview && preview.key === sourceKey ? preview.value.excerpt : null;
  const update = (patch: Partial<DecisionDraft>) => {
    confirm(false);
    setDraft((old) => ({ ...old, ...patch }));
  };
  useLayoutEffect(() => {
    decisionDrafts.set(flow.key, draft);
  }, [flow.key, draft]);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    let current = true;
    void context.browse(projectId, "", "").then(
      (data) => {
        if (current)
          setFiles(
            data.items.filter((i) => i.kind === "file").map((i) => i.path),
          );
      },
      () => {},
    );
    void (async () => {
      const history = await context.list(projectId, null);
      const ids = new Set(
        history.items.slice(0, 8).map((item) => item.contextId),
      );
      const selected = initial.sourceKey?.split(":")[0] || initial.contextId;
      if (selected) ids.add(selected);
      const snaps = await Promise.all(
        [...ids].map((id) => context.get(projectId, id)),
      );
      if (!current) return;
      const items = snaps.flatMap((s) =>
        s.entries.flatMap((e) => {
          if (e.outcome !== "included" || s.status === "invalidated") return [];
          const chunk = initial.sourceKey?.startsWith(
            s.contextId + ":" + e.path + ":",
          )
            ? Number(initial.sourceKey.split(":").at(-1))
            : 0;
          return [
            {
              ref: source(s, e.path, chunk),
              label:
                e.path +
                " · " +
                new Date(s.completedAt).toLocaleString(activeLocale) +
                " · " +
                e.sha256.slice(0, 10),
            },
          ];
        }),
      );
      setOptions(items);
      const hit = items.find(
        (o) =>
          o.ref.path === initial.path && o.ref.contextId === initial.contextId,
      );
      if (hit && initial.sourceKey === undefined)
        update({ sourceKey: keyOf(hit.ref) });
    })()
      .catch((err) => {
        if (current) setError(errorMessage(err));
      })
      .finally(() => {
        if (current) {
          setBusy(false);
          form.current?.querySelector("textarea")?.focus();
          form.current?.scrollIntoView({ block: "start" });
        }
      });
    return () => {
      current = false;
    };
  }, [projectId, context, initial]);
  useEffect(() => {
    if (!picked) return;
    let current = true;
    void decisions.evidenceResolve(scope, picked).then(
      (value) => {
        if (current) setPreview({ key: keyOf(picked), value });
      },
      (err) => {
        if (current) setError(errorMessage(err));
      },
    );
    return () => {
      current = false;
    };
  }, [scope, picked, decisions]);
  async function capture() {
    setBusy(true);
    setError("");
    promote(false);
    update({ sourceKey: "", expected: undefined });
    try {
      const snap = await context.capture(projectId, [path]);
      let ref = source(snap, path);
      if (draft.line && draft.path === initial.path) {
        for (let n = 0; ; n++) {
          if (n >= 128 || !alive.current) throw Error("line");
          ref = source(snap, path, n);
          const { excerpt } = await decisions.evidenceResolve(scope, ref);
          if (!excerpt || excerpt.firstLine > draft.line)
            throw Error("missing");
          if (excerpt.lastLine >= draft.line) break;
        }
      }
      if (!alive.current) return;
      setOptions((old) => [
        {
          ref,
          label:
            path +
            " · " +
            new Date(snap.completedAt).toLocaleString(activeLocale) +
            " · " +
            ref.sha256.slice(0, 10),
        },
        ...old.filter((o) => keyOf(o.ref) !== keyOf(ref)),
      ]);
      update({ sourceKey: keyOf(ref), expected: ref.sha256 });
    } catch {
      setError(
        tr(
          "Não foi possível anexar o trecho. Confira o arquivo salvo. O texto continua no rascunho.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !confirmed || (sourceKey && (!picked || !excerpt))) return;
    if (!content.trim() || !author.trim() || !reason.trim()) {
      setError(tr("Preencha decisão, autor e motivo sem texto em branco."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await decisions.record({
        ...scope,
        requestId: crypto.randomUUID(),
        assertionId: editing?.assertionId ?? null,
        expectedRevision: editing?.revision ?? 0,
        content: content.trim(),
        author: author.trim(),
        reason: reason.trim(),
        humanConfirmed: confirmed,
        promoteCanonical: official,
        evidence: picked ?? null,
        ...(expected && picked ? { expectedPresentSha256: expected } : {}),
      });
      if (decisionDrafts.get(flow.key) === draft)
        decisionDrafts.delete(flow.key);
      if (alive.current) close(true);
    } catch (err) {
      confirm(false);
      promote(false);
      setError(
        expected &&
          err instanceof DesktopError &&
          err.code === "decision_conflict"
          ? tr(
              "Confira se a fonte mudou. Atualize o Git e capture de novo. O texto foi mantido.",
            )
          : errorMessage(err),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form ref={form} className="cockpit-form flow-draft" onSubmit={save}>
      <fieldset disabled={busy}>
        <h2>
          {editing
            ? tr("Registrar revisão #{0}", editing.revision + 1)
            : tr("Guardar decisão")}
        </h2>
        {draft.origin && <p>{draft.origin}</p>}
        {draft.line && (
          <small>{tr("Use o arquivo salvo para criar a captura.")}</small>
        )}
        <label className="cockpit-field">
          {tr("Decisão")}
          <textarea
            rows={2}
            value={content}
            onChange={(e) => update({ content: e.target.value })}
            required
          />
        </label>
        <label className="cockpit-field">
          {tr("Motivo")}
          <input
            value={reason}
            onChange={(e) => update({ reason: e.target.value })}
            required
          />
        </label>
        <label className="cockpit-field">
          {tr("Autor")}
          <input
            value={author}
            onChange={(e) => update({ author: e.target.value })}
            required
          />
        </label>
        <div className="disk-picker">
          <label className="cockpit-field">
            {tr("Caminho relativo no disco")}
            <input
              list="decision-files"
              value={path}
              placeholder="src/api.ts"
              onChange={(e) => update({ path: e.target.value })}
            />
          </label>
          <datalist id="decision-files">
            {files.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          <button
            className="button"
            type="button"
            disabled={!path.trim()}
            onClick={capture}
          >
            {tr("Capturar e anexar")}
          </button>
        </div>
        <small>
          {tr(
            "A captura lê o arquivo salvo inteiro. Confira o trecho antes de aprovar. Rascunhos e índice Git ficam de fora.",
          )}
        </small>
        <label className="cockpit-field">
          {tr("Versão do arquivo usada como referência")}
          <select
            value={sourceKey ?? ""}
            onChange={(e) => {
              promote(false);
              update({
                sourceKey: e.target.value,
                expected: editing
                  ? options.find((o) => keyOf(o.ref) === e.target.value)?.ref
                      .sha256
                  : undefined,
              });
            }}
          >
            <option value="">{tr("Sem fonte (provisória)")}</option>
            {sourceKey && !picked && (
              <option value={sourceKey}>{tr("Fonte indisponível")}</option>
            )}
            {options.map((o) => (
              <option key={keyOf(o.ref)} value={keyOf(o.ref)}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {excerpt && (
          <div>
            <strong>
              {expected
                ? tr("Disco · conferir ao salvar")
                : tr("Captura histórica")}{" "}
              · L{excerpt.firstLine}–{excerpt.lastLine}
            </strong>
            <pre>{excerpt.text}</pre>
          </div>
        )}
        {sourceKey && !excerpt && (
          <p role="status">
            {picked && preview?.key !== sourceKey
              ? tr("Conferindo fonte…")
              : tr("Fonte indisponível")}
          </p>
        )}
        {!sourceKey && (
          <small>
            {tr("Este registro é provisório até você anexar uma fonte.")}
          </small>
        )}
        <label className="cockpit-check">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />
          {tr("Confirmo autoria e aprovação humana desta revisão")}
        </label>
        <label className="cockpit-check">
          <input
            type="checkbox"
            disabled={!excerpt}
            checked={official}
            onChange={(e) => promote(e.target.checked)}
          />
          {tr("Definir como decisão oficial do projeto (requer fonte)")}
        </label>
        {error && <strong role="alert">{error}</strong>}
        <div className="cockpit-actions">
          <button
            type="submit"
            className="button primary"
            disabled={!confirmed || (!!sourceKey && !excerpt)}
          >
            {tr("Salvar decisão")}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              decisionDrafts.delete(flow.key);
              close(false);
            }}
          >
            {tr("Descartar rascunho")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
