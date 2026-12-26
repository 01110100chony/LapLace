import { MemorySuggestion } from "./MemorySuggestion";
import { t as tr } from "./locale/index.ts";
import {
  type CodexCitation,
  type CodexEvent,
  type CodexExecution,
  type CodexMode,
  type TaskSource,
} from "@laplace/contracts";
import { useEffect, useRef, useState } from "react";
import { errorMessage, type createDesktopClient } from "./ipc";
import { createLatestRequest } from "./workspace";

type Client = ReturnType<typeof createDesktopClient>["codex"];
type Message = Extract<CodexEvent, { type: "message" }>;

export const modeLabel: Record<CodexMode, string> = {
  verified_isolated: tr("Modo isolado"),
  mock_development: tr("Mock de desenvolvimento"),
  unconfined_workspace_development: tr("Codex real em Workspace Dev"),
};
export const stateLabel = {
  running: tr("Consulta em andamento"),
  completed: tr("Consulta concluída"),
  failed: tr("Falha na consulta"),
  cancelled: tr("Consulta cancelada"),
  interrupted: tr("Consulta interrompida"),
  timeout: tr("Tempo da consulta esgotado"),
};
const failures = {
  launch_failed: tr("Falha ao iniciar o processo."),
  authentication_failed: tr("A autenticação da consulta falhou."),
  provider_failed: tr("O CLI ou o provedor reportou uma falha."),
  protocol_error: tr(
    "O fluxo JSONL terminou sem indicar uma resposta completa.",
  ),
  output_limit: tr("O fluxo excedeu o limite de saída."),
  workspace_failed: tr("Falha ao preparar a área temporária."),
};

function ResponseMessage({
  text,
  citations,
  open,
}: Message & {
  open: (id: string) => Promise<CodexCitation>;
}) {
  const [request] = useState(createLatestRequest);
  const [preview, setPreview] = useState<CodexCitation>();
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => () => request.invalidate(), [request]);

  function read(sourceId: string, button: HTMLButtonElement) {
    trigger.current = button;
    setPreview(undefined);
    setProblem("");
    setLoading(true);
    void request.run(
      () => open(sourceId),
      (citation) => {
        setPreview(citation);
        setLoading(false);
      },
      (error) => {
        setProblem(errorMessage(error));
        setLoading(false);
      },
    );
  }

  return (
    <div>
      <pre className="codex-message">{text}</pre>
      {citations && (
        <>
          {citations.sources.length > 0 && (
            <ul className="context-list" aria-label={tr("Fontes citadas")}>
              {citations.sources.map(({ id, path, verified }) => (
                <li key={id}>
                  {verified ? (
                    <button
                      type="button"
                      className="button codex-history-item"
                      onClick={(event) => read(id, event.currentTarget)}
                    >
                      {tr("Abrir fonte verificada · [")}
                      {id}] · <code>{path}</code>
                    </button>
                  ) : (
                    <p>
                      {tr("Fonte indisponível na captura ·") + " "}
                      <code>{path}</code>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {citations.hasUnknown && (
            <p className="context-muted">
              {tr("A resposta cita uma fonte ausente da seleção autorizada.")}
            </p>
          )}
          {!citations.sources.length && !citations.hasUnknown && (
            <p className="context-muted">{tr("Resposta sem citações.")}</p>
          )}
        </>
      )}
      {loading && (
        <p className="context-muted">{tr("Abrindo fonte preservada…")}</p>
      )}
      {problem && (
        <p role="alert" className="service-error">
          {problem}
        </p>
      )}
      {preview && (
        <div className="context-result">
          <p role="status">
            <code>{preview.source.path}</code> ·{" "}
            {preview.source.range
              ? `Linhas ${preview.source.range.firstLine}–${preview.source.range.lastLine}${preview.source.range.splitLine ? " " + tr("· linha parcial") : ""}`
              : tr("Arquivo inteiro")}
          </p>
          <pre className="codex-message">{preview.text}</pre>
          <p className="context-muted">
            SHA-256 <code>{preview.source.sentSha256}</code>
          </p>
          <button
            type="button"
            className="button"
            onClick={() => {
              setPreview(undefined);
              trigger.current?.focus();
            }}
          >
            {tr("Fechar fonte")}
          </button>
        </div>
      )}
    </div>
  );
}

export function CodexResponse({
  client,
  execution,
  events,
  question,
  fromHistory,
  saved,
  trackingInterrupted,
  onCreateTask,
}: {
  client: Client;
  execution: CodexExecution;
  events: CodexEvent[];
  question: string;
  fromHistory: boolean;
  saved: boolean | undefined;
  trackingInterrupted: boolean;
  onCreateTask: (source: TaskSource, question: string) => void;
}) {
  const { mode } = execution;
  const simulated = mode === "mock_development";
  const terminal = events.find((item) => item.type === "terminal");
  const session = events.find((item) => item.type === "session");
  const notices = events.filter((item) => item.type === "notice").length;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (fromHistory) heading.current?.focus();
  }, [fromHistory]);
  return (
    <section className="context-result" aria-labelledby="codex-response">
      <h4 id="codex-response" ref={heading} tabIndex={-1}>
        {simulated ? tr("Resposta simulada") : tr("Resposta do Codex")}
      </h4>
      <p className="codex-history-item">
        <strong>{question}</strong>
      </p>
      <p className="context-muted">
        {modeLabel[mode]}
        {mode === "unconfined_workspace_development" &&
          tr(" · Isolamento de leitura não verificado")}
      </p>
      <p role="status">
        {terminal
          ? stateLabel[terminal.state]
          : trackingInterrupted
            ? tr("Acompanhamento da consulta interrompido")
            : fromHistory
              ? tr("Abrindo consulta salva…")
              : events.some((event) => event.type === "progress")
                ? tr("Processando a pergunta…")
                : tr("Consulta autorizada. Iniciando…")}
      </p>
      {terminal?.failure && (
        <p className="service-error">{failures[terminal.failure]}</p>
      )}
      {saved === false && (
        <p role="alert" className="service-error">
          {tr("A consulta não pôde ser salva no histórico.")}
        </p>
      )}
      {events
        .filter((item) => item.type === "message")
        .map((item) => (
          <ResponseMessage
            key={item.seq}
            {...item}
            open={(id) => client.citation(execution, id)}
          />
        ))}
      {saved && terminal?.state === "completed" && (
        <div className="context-toolbar">
          <MemorySuggestion
            key={execution.executionId}
            text={events
              .filter((e) => e.type === "message")
              .map((e) => e.text)
              .join("\n")}
            origin={modeLabel[mode] + " · " + execution.executionId}
            contextId={execution.contextId}
            path={
              events
                .filter((e) => e.type === "message")
                .flatMap((e) => e.citations?.sources ?? [])
                .find((s) => s.verified)?.path
            }
          />
          <button
            className="button"
            type="button"
            onClick={() =>
              onCreateTask(
                {
                  contextId: execution.contextId,
                  executionId: execution.executionId,
                },
                question,
              )
            }
          >
            {tr("Criar tarefa desta consulta")}
          </button>
        </div>
      )}
      <details>
        <summary>{tr("Dados da execução")}</summary>
        {session && (
          <p>
            {simulated ? tr("Sessão simulada") : tr("Sessão do provedor")}{" "}
            <code>{session.sessionId}</code>
          </p>
        )}
        {notices > 0 && (
          <p>
            {tr("Eventos ignorados pelo adaptador:") + " "}
            {notices}
          </p>
        )}
        {events
          .filter((item) => item.type === "usage")
          .map(({ seq, input, cachedInput, output }) => (
            <p key={seq}>
              {input}
              {" " + tr("tokens de entrada ·") + " "}
              {cachedInput}
              {" " + tr("em cache ·") + " "}
              {output}
              {" " + tr("de saída")}
            </p>
          ))}
      </details>
    </section>
  );
}
