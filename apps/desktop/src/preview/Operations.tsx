import { t as tr } from "../locale/index.ts";
import { useState } from "react";
import { memoryRecords, plannerSteps, proposals, sessions } from "./fixtures";
import { AgentObservatory, GitTopology, Instrument } from "./Instruments";
import {
  Evidence,
  PreviewLinks,
  PreviewRow,
  PreviewSection,
  type NavigatePreview,
} from "./Shared";
import { VisualIcon } from "../VisualIcon";

export function AgentCenter({ navigate }: { navigate: NavigatePreview }) {
  const [filter, setFilter] = useState("all");
  const [id, setId] = useState<string>(sessions[0].id);
  const [reviewed, setReviewed] = useState<string[]>([]);
  const visible = sessions.filter(
    (item) => filter === "all" || item.state === filter,
  );
  const active = visible.find((item) => item.id === id) ?? visible[0];
  return (
    <div className="preview-workbench">
      <PreviewSection title={tr("Sessões de exemplo")} icon="agent">
        <label className="preview-input">
          <span>{tr("Estado da sessão")}</span>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            {["all", "Em revisão", "Concluída", "Bloqueada"].map((value) => (
              <option key={value} value={value}>
                {tr(value === "all" ? "Todas" : value)}
              </option>
            ))}
          </select>
        </label>
        <ul className="preview-list">
          {visible.map((item) => (
            <li key={item.id}>
              <PreviewRow
                title={item.title}
                detail={
                  (reviewed.includes(item.id)
                    ? tr("Revisada na prévia")
                    : tr(item.state)) +
                  " · " +
                  item.capability
                }
                active={item.id === active?.id}
                onClick={() => setId(item.id)}
              />
            </li>
          ))}
        </ul>
      </PreviewSection>
      <PreviewSection title={tr("Tentativa e revisão")} icon="activity">
        {active && (
          <>
            <p className="preview-detail-title">{active.title}</p>
            <AgentObservatory session={active} />
            <p className="preview-reading">{active.result}</p>
            <Evidence id={active.source} />
            {active.state === "Em revisão" && (
              <button
                type="button"
                className="button primary"
                disabled={reviewed.includes(active.id)}
                onClick={() => setReviewed((items) => [...items, active.id])}
              >
                {tr("Marcar revisada · simulação")}
              </button>
            )}
            {reviewed.includes(active.id) && (
              <p className="preview-message" role="status">
                {tr("Revisão registrada neste cenário.")}
              </p>
            )}
            <PreviewLinks ids={["preflight", "inbox"]} navigate={navigate} />
          </>
        )}
      </PreviewSection>
    </div>
  );
}

type Review = "accepted" | "rejected";
const reviewFilters = {
  pending: tr("A revisar"),
  accepted: tr("Aceita"),
  rejected: tr("Rejeitada"),
  all: tr("Todas"),
};

export function MemoryInbox({ navigate }: { navigate: NavigatePreview }) {
  const [filter, setFilter] = useState<string>("pending");
  const [selected, setSelected] = useState<string>(proposals[1].id);
  const [reviews, setReviews] = useState<Record<string, Review | undefined>>(
    {},
  );
  const [result, setResult] = useState("");
  const items = proposals.filter(
    (proposal) =>
      filter === "all" || (reviews[proposal.id] ?? "pending") === filter,
  );
  const active = items.find((item) => item.id === selected) ?? items[0];
  const conflictingRecord =
    active && "conflictsWith" in active
      ? memoryRecords.find(({ id }) => id === active.conflictsWith)
      : undefined;

  function review(id: string, decision: Review) {
    setReviews((current) => ({ ...current, [id]: decision }));
    setResult(
      decision === "accepted"
        ? tr("Proposta aceita nesta simulação.")
        : tr("Proposta rejeitada nesta simulação."),
    );
  }
  return (
    <div className="preview-workbench">
      <PreviewSection title={tr("Propostas de memória")}>
        <label className="preview-input">
          <span>{tr("Estado da proposta")}</span>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            {Object.entries(reviewFilters).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {items.length ? (
          <ul className="preview-list">
            {items.map((item) => (
              <li key={item.id}>
                <PreviewRow
                  title={item.title}
                  detail={
                    reviews[item.id]
                      ? reviewFilters[reviews[item.id]!]
                      : item.conflict
                        ? tr("Conflito a avaliar")
                        : reviewFilters.pending
                  }
                  active={active?.id === item.id}
                  onClick={() => setSelected(item.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="preview-muted">
            {tr("Nenhuma proposta neste estado.")}
          </p>
        )}
      </PreviewSection>
      <PreviewSection title={tr("Revisão humana")}>
        {active && (
          <>
            <p className="preview-detail-title">{active.title}</p>
            {conflictingRecord ? (
              <Instrument
                title={tr("Comparação de conflito")}
                detail={tr("Revisão humana")}
                className="conflict-instrument"
              >
                <div className="conflict-pair">
                  <div>
                    <h3>{tr("Proposta")}</h3>
                    <p>{active.text}</p>
                    <Evidence id={active.source} />
                  </div>
                  <div>
                    <h3>
                      {tr("Decisão vigente · v")}
                      {conflictingRecord.revisions[0]?.version}
                    </h3>
                    <p>{conflictingRecord.revisions[0]?.content}</p>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => navigate("memory", conflictingRecord.id)}
                    >
                      {tr("Abrir revisão") + " "}
                      <VisualIcon name="forward" />
                    </button>
                  </div>
                </div>
              </Instrument>
            ) : (
              <>
                <p className="preview-reading">{active.text}</p>
                <Evidence id={active.source} />
              </>
            )}
            <div className="work-actions">
              <button
                className="button primary"
                type="button"
                disabled={!!reviews[active.id]}
                onClick={() => review(active.id, "accepted")}
              >
                {tr("Aceitar · simulação")}
              </button>
              <button
                className="button"
                type="button"
                disabled={!!reviews[active.id]}
                onClick={() => review(active.id, "rejected")}
              >
                {tr("Rejeitar · simulação")}
              </button>
            </div>
          </>
        )}
        <p className="preview-message" role="status">
          {result}
        </p>
        <PreviewLinks ids={["memory", "replay"]} navigate={navigate} />
      </PreviewSection>
    </div>
  );
}

export function GitPlanner({ navigate }: { navigate: NavigatePreview }) {
  const [steps, setSteps] = useState<string[]>(["p1", "p2"]);
  const [binding, setBinding] = useState(true);
  const [review, setReview] = useState(false);
  const chosen = plannerSteps.filter((item) => steps.includes(item.id));
  return (
    <div className="preview-workbench">
      <PreviewSection title={tr("Etapas propostas")}>
        <p className="preview-muted">
          <VisualIcon name="git" /> <code>fixture/retomada</code>
        </p>
        <fieldset className="preview-checks">
          <legend>{tr("Incluir no plano")}</legend>
          {plannerSteps.map((item) => (
            <label key={item.id}>
              <input
                type="checkbox"
                checked={steps.includes(item.id)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSteps((values) =>
                    checked
                      ? [...values, item.id]
                      : values.filter((id) => id !== item.id),
                  );
                  setReview(false);
                }}
              />
              <span>
                <strong>{item.name}</strong>
                <small>{item.condition}</small>
              </span>
            </label>
          ))}
        </fieldset>
      </PreviewSection>
      <PreviewSection title={tr("Precondições e revisão")}>
        <GitTopology selected={steps} binding={binding} reviewed={review} />
        <label className="preview-control">
          <input
            type="checkbox"
            checked={binding}
            onChange={(event) => {
              setBinding(event.target.checked);
              setReview(false);
            }}
          />{" "}
          {tr("Vínculo confirmado na fixture")}
        </label>
        {!binding && (
          <p className="preview-warning" role="status">
            {tr("Plano bloqueado pela precondição de vínculo.")}
          </p>
        )}
        <p className="preview-muted">
          {chosen.length}
          {" " + tr("etapas selecionadas")}
        </p>
        <button
          className="button primary"
          type="button"
          disabled={!binding || !chosen.length}
          onClick={() => setReview(true)}
        >
          {tr("Revisar plano demonstrativo")}
        </button>
        {review && (
          <ol className="preview-events" aria-label={tr("Etapas revisadas")}>
            {chosen.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>
                <small>{item.risk}</small>
              </li>
            ))}
          </ol>
        )}
        <PreviewLinks ids={["preflight", "arena"]} navigate={navigate} />
      </PreviewSection>
    </div>
  );
}

export function PreFlight({ navigate }: { navigate: NavigatePreview }) {
  const [checkout, setCheckout] = useState<"confirmed" | "changed">(
    "confirmed",
  );
  const [destination, setDestination] = useState<"local" | "external">("local");
  const conditions = [
    {
      label: "Checkout",
      value:
        checkout === "confirmed"
          ? tr("Base da fixture confirmada")
          : tr("Base mudou desde a seleção"),
      ok: checkout === "confirmed",
    },
    {
      label: tr("Fontes"),
      value: tr("Roteiro e decisão do acervo Atlas"),
      ok: true,
    },
    { label: tr("Operação"), value: tr("Leitura de evidências"), ok: true },
    {
      label: tr("Destino"),
      value:
        destination === "local"
          ? tr("Somente local")
          : tr("Externo sem autorização"),
      ok: destination === "local",
    },
  ];
  const blocked = conditions.filter((condition) => !condition.ok);
  return (
    <div className="preview-workbench">
      <PreviewSection title={tr("Escopo do cenário")}>
        <label className="preview-input">
          <span>{tr("Estado do checkout")}</span>
          <select
            value={checkout}
            onChange={(event) =>
              setCheckout(
                event.target.value === "changed" ? "changed" : "confirmed",
              )
            }
          >
            <option value="confirmed">{tr("Base confirmada")}</option>
            <option value="changed">{tr("Base alterada")}</option>
          </select>
        </label>
        <label className="preview-input">
          <span>{tr("Destino")}</span>
          <select
            value={destination}
            onChange={(event) =>
              setDestination(
                event.target.value === "external" ? "external" : "local",
              )
            }
          >
            <option value="local">Local</option>
            <option value="external">{tr("Externo sem autorização")}</option>
          </select>
        </label>
        <Evidence id="s4" />
      </PreviewSection>
      <PreviewSection title={tr("Precondições avaliadas")}>
        <Instrument
          title={tr("Astrolábio de prontidão")}
          className="preflight-instrument"
        >
          <svg viewBox="0 0 176 176" aria-hidden="true">
            <circle className="lv-orbit" cx="88" cy="88" r="78" />
            <circle className="lv-orbit" cx="88" cy="88" r="51" />
            <circle className="lv-hub" cx="88" cy="88" r="30" />
            <text className="lv-lambda" x="88" y="98">
              λ
            </text>
            {conditions.map((condition, index) => (
              <path
                key={condition.label}
                className={condition.ok ? "lv-source" : "lv-warn"}
                d="M96 16A72 72 0 0 1 160 80"
                strokeWidth="6"
                strokeLinecap="round"
                transform={"rotate(" + index * 90 + " 88 88)"}
              />
            ))}
          </svg>
          <dl>
            {conditions.map(({ label, value, ok }) => (
              <div key={label} data-blocked={!ok}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </Instrument>
        <p
          role="status"
          className={blocked.length ? "preview-warning" : "preview-message"}
        >
          {blocked.length
            ? tr("Revisão bloqueada por") +
              " " +
              blocked.map(({ label }) => label.toLowerCase()).join(" e ") +
              "."
            : tr("Cenário pronto para revisão humana.")}
        </p>
        <PreviewLinks ids={["compiler", "planner"]} navigate={navigate} />
      </PreviewSection>
    </div>
  );
}
