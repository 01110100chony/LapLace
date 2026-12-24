import { t as tr } from "./locale/index.ts";
import { useEffect, useRef, useState } from "react";
import { isContextPath, type ContextBrowse } from "@laplace/contracts";
import { errorMessage, type createDesktopClient } from "./ipc";
import { VisualIcon } from "./VisualIcon";

type Props = {
  context: ReturnType<typeof createDesktopClient>["context"];
  projectId: string;
  current: string[];
  open: (path: string) => void;
  close: () => void;
};

export function QuickFile({ context, projectId, current, open, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [index, setIndex] = useState(0);
  const [listing, setListing] = useState<{
    key: string;
    data?: ContextBrowse;
    error?: string;
  }>();
  const query = value.trimStart().replaceAll("\\", "/");
  const start = query.lastIndexOf("/") + 1;
  const folder = start ? query.slice(0, start - 1) : "";
  const prefix = query.slice(start);
  const valid =
    (!folder || isContextPath(folder)) &&
    !query.startsWith("/") &&
    !query.includes("//") &&
    prefix.length <= 128;
  const view = listing?.key === query ? listing : undefined;
  useEffect(() => {
    dialog.current?.showModal();
    input.current?.focus();
  }, []);
  useEffect(() => {
    if (!valid) return;
    let active = true;
    const timer = setTimeout(() => {
      void context.browse(projectId, folder, prefix).then(
        (data) => {
          if (active) setListing({ key: query, data });
        },
        (reason: unknown) => {
          if (active) setListing({ key: query, error: errorMessage(reason) });
        },
      );
    }, 140);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, context, projectId, folder, prefix, valid]);
  const paths = new Map<string, string>();
  for (const path of current)
    if (path.toLowerCase().includes(query.toLowerCase()))
      paths.set(path, "file");
  for (const item of view?.data?.items ?? []) paths.set(item.path, item.kind);
  const options = [...paths.keys()];
  const exact = options.indexOf(query);
  if (exact > 0) options.unshift(...options.splice(exact, 1));
  const selected = options[index];
  function choose(path: string) {
    if (paths.get(path) === "folder") {
      setValue(path + "/");
      setIndex(0);
      input.current?.focus();
    } else if (isContextPath(path)) open(path);
  }
  useEffect(() => {
    dialog.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [index, selected]);
  return (
    <dialog
      ref={dialog}
      aria-label={tr("Abrir arquivo no Studio")}
      className="studio-quick"
      onCancel={close}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (selected) choose(selected);
          else if (view && valid && isContextPath(query)) choose(query);
        }}
      >
        <div>
          <VisualIcon name="search" />
          <input
            role="combobox"
            ref={input}
            value={value}
            aria-label={tr("Nome ou caminho relativo")}
            placeholder={tr("Digite um nome ou caminho, como src/app.ts")}
            aria-controls="studio-options"
            aria-expanded
            aria-activedescendant={
              selected ? "studio-option-" + index : undefined
            }
            onChange={(event) => {
              setValue(event.target.value);
              setIndex(0);
            }}
            onKeyDown={(event) => {
              if (
                (event.key === "ArrowDown" || event.key === "ArrowUp") &&
                options.length
              ) {
                event.preventDefault();
                setIndex(
                  (index +
                    (event.key === "ArrowDown" ? 1 : -1) +
                    options.length) %
                    options.length,
                );
              }
            }}
          />
          <button
            type="button"
            onClick={close}
            aria-label={tr("Fechar abertura rápida")}
          >
            <VisualIcon name="close" />
          </button>
        </div>
        <p>
          {tr(
            "Abas, alterações e itens da pasta. Use / para entrar em subpastas.",
          )}
        </p>
        <ul
          id="studio-options"
          role="listbox"
          aria-label={tr("Caminhos disponíveis")}
        >
          {options.map((path, i) => (
            <li
              key={path}
              id={"studio-option-" + i}
              role="option"
              aria-selected={i === index}
              onClick={() => choose(path)}
            >
              <VisualIcon
                name={paths.get(path) === "folder" ? "folder" : "file"}
              />
              <span>{path}</span>
              {paths.get(path) === "folder" && <VisualIcon name="chevron" />}
            </li>
          ))}
        </ul>
        <p role="status">
          {!valid
            ? tr("Informe um caminho relativo à worktree.")
            : !view
              ? tr("Consultando pasta…")
              : (view.error ??
                (view.data?.limited
                  ? tr("Lista parcial. Refine o início do nome.")
                  : selected
                    ? tr("↑ ↓ Selecionar · Enter Abrir · Esc Fechar")
                    : isContextPath(query)
                      ? tr("Enter para tentar abrir o caminho digitado.")
                      : tr("Nenhum item disponível.")))}
        </p>
      </form>
    </dialog>
  );
}
