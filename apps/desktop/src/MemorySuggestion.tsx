import { useState } from "react";
import { useFlow } from "./flow";
import { proposalFrom } from "./continuity";
import { t as tr } from "./locale/index.ts";

const dismissed = new Set<string>();
export function MemorySuggestion({
  text,
  origin,
  contextId,
  path,
}: {
  text: string;
  origin: string;
  contextId?: string;
  path?: string;
}) {
  const flow = useFlow();
  const key = flow.key + "|" + origin;
  const [hidden, hide] = useState(() => dismissed.has(key));
  const proposal = proposalFrom(text);
  function dismiss() {
    dismissed.add(key);
    hide(true);
  }
  const open = (content?: string) => {
    flow.decide({
      origin,
      path,
      contextId,
      content,
      reason: tr("Origem · {0}", origin),
    });
    if (content) dismiss();
  };
  return (
    <div className="work-stack">
      {proposal && !hidden && (
        <div className="flow-diff">
          <div>
            <strong>{tr("Sugestão de decisão")}</strong> · {origin}
            <p>{proposal}</p>
            <button
              type="button"
              className="button"
              onClick={() => open(proposal)}
            >
              {tr("Editar antes de guardar")}
            </button>
            <button type="button" className="text-button" onClick={dismiss}>
              {tr("Ignorar")}
            </button>
          </div>
        </div>
      )}
      <button type="button" className="button" onClick={() => open()}>
        {tr("Guardar decisão")}
      </button>
    </div>
  );
}
