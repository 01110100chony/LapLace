import { t as tr } from "./locale/index.ts";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState } from "react";
import { pendingDrafts } from "./StudioEditor";

export function StudioCloseGuard() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [count, setCount] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (pendingDrafts()) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    if (!isTauri()) {
      window.addEventListener("beforeunload", warn);
      return () => window.removeEventListener("beforeunload", warn);
    }
    const unsub = getCurrentWindow().onCloseRequested((event) => {
      const pending = pendingDrafts();
      if (!pending) return;
      event.preventDefault();
      setCount(pending);
      if (!dialog.current?.open) dialog.current?.showModal();
    });
    void unsub.catch(() =>
      setError(
        tr(
          "Não foi possível ativar o aviso de rascunhos. Salve antes de fechar a janela.",
        ),
      ),
    );
    return () => {
      void unsub.then(
        (stop) => stop(),
        () => undefined,
      );
    };
  }, []);
  return (
    <>
      {error && (
        <p className="studio-guard-error" role="alert">
          {error}
        </p>
      )}
      <dialog
        ref={dialog}
        className="studio-guard"
        aria-labelledby="studio-guard-heading"
      >
        <h2 id="studio-guard-heading">{tr("Fechar o LapLace?")}</h2>
        <p>
          {count === 1
            ? tr("Um arquivo tem alterações sem salvar.")
            : count + " " + tr("arquivos têm alterações sem salvar.")}{" "}
          {tr("Os rascunhos desta janela serão perdidos.")}
        </p>
        <div className="studio-actions">
          <button
            type="button"
            className="button primary"
            onClick={() => dialog.current?.close()}
          >
            {tr("Continuar trabalhando")}
          </button>
          <button
            type="button"
            className="button"
            onClick={() =>
              void getCurrentWindow()
                .destroy()
                .catch(() => {
                  dialog.current?.close();
                  setError(tr("Não foi possível fechar a janela."));
                })
            }
          >
            {tr("Descartar e fechar")}
          </button>
        </div>
      </dialog>
    </>
  );
}
