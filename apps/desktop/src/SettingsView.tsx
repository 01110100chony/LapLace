import { useState } from "react";
import {
  activeLocale,
  isLocale,
  localePreferenceKey,
  t as tr,
} from "./locale/index.ts";
import type { ProjectRecord } from "@laplace/contracts";
import { themes, type Theme } from "./appearance";
import type { ProjectSection } from "./navigation";
import type { ServiceStatus } from "./views";
import { VisualIcon } from "./VisualIcon";
import { pendingDrafts } from "./StudioEditor";

export function SettingsView({
  theme,
  paused,
  service,
  changeTheme,
  togglePause,
  openAgents,
  activeProject,
  onOpenOperational,
}: {
  theme: Theme;
  paused: boolean;
  service: ServiceStatus;
  changeTheme: (theme: Theme) => void;
  togglePause: () => void;
  openAgents: () => void;
  activeProject?: ProjectRecord;
  onOpenOperational?: (section: ProjectSection) => void;
}) {
  const [locale, setLocale] = useState(activeLocale);
  const [localeError, setLocaleError] = useState("");

  function applyLocale() {
    if (pendingDrafts()) {
      setLocaleError(
        tr("Salve ou descarte os rascunhos antes de mudar o idioma."),
      );
      return;
    }
    try {
      localStorage.setItem(localePreferenceKey, locale);
    } catch {
      setLocaleError(tr("Não foi possível salvar a preferência de idioma."));
      return;
    }
    window.location.reload();
  }

  return (
    <div className="preferences">
      <header className="surface-intro">
        <h1>{tr("Preferências")}</h1>
      </header>
      <section className="settings-row" aria-labelledby="locale-heading">
        <div>
          <h2 id="locale-heading">{tr("Idioma")}</h2>
          <p id="locale-help">
            {tr("Aplicar reabre a janela no idioma selecionado.")}
          </p>
          {localeError && <p role="alert">{localeError}</p>}
        </div>
        <form
          className="work-actions"
          onSubmit={(event) => {
            event.preventDefault();
            applyLocale();
          }}
        >
          <label htmlFor="display-language">{tr("Idioma do aplicativo")}</label>
          <select
            id="display-language"
            className="button"
            aria-describedby="locale-help"
            value={locale}
            onChange={(event) => {
              if (isLocale(event.target.value)) setLocale(event.target.value);
              setLocaleError("");
            }}
          >
            <option value="pt-BR" lang="pt-BR">
              Português (Brasil)
            </option>
            <option value="en" lang="en">
              English
            </option>
          </select>
          <button
            type="submit"
            className="button primary"
            disabled={locale === activeLocale}
          >
            {tr("Aplicar idioma")}
          </button>
        </form>
      </section>
      <section className="settings-row" aria-labelledby="appearance-heading">
        <div>
          <h2 id="appearance-heading">{tr("Aparência")}</h2>
          <p>{tr("Aplicada a toda a bancada.")}</p>
        </div>
        <div className="theme-options" role="group" aria-label={tr("Tema")}>
          {themes.map((item) => (
            <button
              type="button"
              className="theme-option"
              key={item}
              aria-pressed={theme === item}
              onClick={() => changeTheme(item)}
            >
              <span data-swatch={item} aria-hidden="true" />
              {item}
            </button>
          ))}
        </div>
      </section>
      <section className="settings-row" aria-labelledby="motion-heading">
        <div>
          <h2 id="motion-heading">{tr("Campo espectral")}</h2>
          <p>
            {tr("A preferência de movimento reduzido do Windows é respeitada.")}
          </p>
        </div>
        <button
          className="button"
          type="button"
          aria-pressed={paused}
          onClick={togglePause}
        >
          <VisualIcon name={paused ? "play" : "pause"} />
          {" " + tr("Pausar campo espectral")}
        </button>
      </section>
      <section className="settings-row" aria-labelledby="provider-heading">
        <div>
          <h2 id="provider-heading">{tr("Agentes")}</h2>
          <p>
            {tr(
              "A disponibilidade real do Codex é verificada na consulta e na supervisão de cada projeto.",
            )}
          </p>
        </div>
        <div className="work-actions">
          {activeProject && onOpenOperational && (
            <button
              type="button"
              className="button primary"
              onClick={() => onOpenOperational("planner")}
            >
              {tr("Abrir supervisão em") + " "}
              {activeProject.name} <VisualIcon name="forward" />
            </button>
          )}
          <button type="button" className="button" onClick={openAgents}>
            {tr("Central de agentes · prévia") + " "}
            <VisualIcon name="forward" />
          </button>
        </div>
      </section>
      <section className="settings-row" aria-labelledby="privacy-heading">
        <div>
          <h2 id="privacy-heading">{tr("Dados e privacidade")}</h2>
          <p>
            {tr(
              "O catálogo e as capturas ficam no serviço local. Uma consulta usa a seleção e a autorização do fluxo correspondente.",
            )}
          </p>
        </div>
        <div role="status" className="local-status">
          <VisualIcon name="workspace" />
          {service.state === "ready" ? (
            <span>
              {tr("Serviço conectado · versão") + " "}
              <code>{service.health.version}</code>
            </span>
          ) : service.state === "loading" ? (
            <span>{tr("Verificando serviço…")}</span>
          ) : (
            <span>{tr("Serviço indisponível")}</span>
          )}
        </div>
      </section>
    </div>
  );
}
