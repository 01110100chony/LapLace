import { t as tr } from "../locale/index.ts";
import type { PreviewId } from "../navigation";

export const fixtureName = tr("Atlas · documentação técnica");
export type Scenario = "ready" | "medium" | "empty" | "error" | "unavailable";
export type PreviewState =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "empty" }
  | { kind: "error"; message: string }
  | { kind: "unavailable"; message: string };

export function readFixture(
  experience: PreviewId,
  scenario: Scenario,
): PreviewState {
  if (scenario === "ready" || (experience === "graph" && scenario === "medium"))
    return { kind: "ready" };
  if (scenario === "empty") return { kind: "empty" };
  if (scenario === "error")
    return {
      kind: "error",
      message: tr("O cenário de falha interrompeu a leitura da fixture."),
    };
  return { kind: "unavailable", message: availability[experience] };
}

const availability: Record<PreviewId, string> = {
  memory: tr("O catálogo versionado de memória está previsto na F3."),
  graph: tr("A projeção reconstruível de relações está prevista na F3."),
  compiler: tr(
    "O compilador e a autorização por destino estão previstos na F2.",
  ),
  inbox: tr("A revisão de propostas de memória está prevista na F3."),
  agents: tr("A supervisão de execuções reais depende dos marcos da F4."),
  planner: tr("A execução supervisionada de planos está prevista na F4."),
  preflight: tr("O preflight executável depende dos verificadores da F4."),
  arena: tr("A execução isolada por hipótese depende da F5."),
  replay: tr("A reconstrução histórica consultável depende da F5."),
};

export type Source = {
  id: string;
  path: string;
  tokens: number;
  kind: "Documento" | "Código" | "Decisão";
  excerpt: string;
};

export const sources: readonly Source[] = [
  {
    id: "s1",
    path: "manual/retomada.md",
    tokens: 164,
    kind: "Documento",
    excerpt: tr(
      "Conferir a origem da captura antes de revisar o roteiro. Registrar lacunas no mesmo checkout.",
    ),
  },
  {
    id: "s2",
    path: "src/relatorio.ts",
    tokens: 228,
    kind: "Código",
    excerpt: tr("export const estado = 'revisão local';"),
  },
  {
    id: "s3",
    path: "decisões/continuidade",
    tokens: 112,
    kind: "Decisão",
    excerpt: tr(
      "Preservar o trecho e o instante observado em toda revisão de continuidade.",
    ),
  },
  {
    id: "s4",
    path: "manual/checklist.md",
    tokens: 132,
    kind: "Documento",
    excerpt: tr(
      "Vínculo do checkout, escopo das fontes, cobertura da prova e autorização do destino.",
    ),
  },
];

export type MemoryRecord = {
  id: string;
  title: string;
  scope: string;
  source: string;
  revisions: readonly { version: number; observed: string; content: string }[];
};
export const memoryRecords: readonly MemoryRecord[] = [
  {
    id: "m1",
    title: tr("Prova de continuidade"),
    scope: "Canônica · fixture",
    source: "s1",
    revisions: [
      {
        version: 2,
        observed: "22 nov · 14:40",
        content: tr(
          "Conferir a origem da captura antes de revisar o roteiro. Manter juntas a data e a fonte preservada.",
        ),
      },
      {
        version: 1,
        observed: "20 nov · 09:15",
        content: tr("Conferir a origem da captura antes de revisar o roteiro."),
      },
    ],
  },
  {
    id: "m2",
    title: tr("Escopo de uma consulta"),
    scope: "Local · fixture",
    source: "s4",
    revisions: [
      {
        version: 1,
        observed: "21 nov · 11:20",
        content: tr(
          "Explicitar a seleção de fontes e a finalidade antes de revisar o manifesto.",
        ),
      },
    ],
  },
  {
    id: "m3",
    title: tr("Roteiro de inspeção Git"),
    scope: "Local · fixture",
    source: "s2",
    revisions: [
      {
        version: 1,
        observed: "19 nov · 17:03",
        content: tr(
          "Conferir a diferença entre a revisão preparada e o arquivo vivo.",
        ),
      },
    ],
  },
];

export const sessions = [
  {
    id: "a17",
    title: tr("Revisar o roteiro"),
    capability: tr("Leitura de evidências"),
    state: "Em revisão",
    attempt: 2,
    result: tr(
      "Identificou uma lacuna entre a decisão e a revisão documentada.",
    ),
    source: "s1",
    events: [
      tr("Seleção recebeu 2 fontes preservadas"),
      tr("Tentativa produziu uma nota de revisão"),
      tr("Aguardando decisão humana"),
    ],
  },
  {
    id: "a19",
    title: tr("Preparar nota de continuidade"),
    capability: tr("Proposta local"),
    state: "Concluída",
    attempt: 1,
    result: tr(
      "Registrou uma sugestão de checklist com proveniência de fixture.",
    ),
    source: "s4",
    events: [
      tr("Manifesto conferido"),
      tr("Nota disponibilizada para inspeção"),
    ],
  },
  {
    id: "a22",
    title: tr("Revisar envio de contexto"),
    capability: tr("Conexão com provedor"),
    state: "Bloqueada",
    attempt: 1,
    result: tr("O cenário não inclui autorização para um destino."),
    source: "s3",
    events: [
      tr("Checagem do destino simulada"),
      tr("Tentativa bloqueada antes de enviar"),
    ],
  },
] as const;

export const proposals = [
  {
    id: "i1",
    title: tr("Manter data junto da evidência"),
    source: "s1",
    conflict: "",
    text: tr(
      "Registrar o instante da captura junto da prova para distinguir a leitura histórica da observação atual.",
    ),
  },
  {
    id: "i2",
    title: tr("Priorizar sempre o arquivo vivo"),
    source: "s2",
    conflict: tr("Conflita com a decisão vigente sobre fontes preservadas."),
    conflictsWith: "m1",
    text: tr("Preferir a leitura da árvore atual para revisar cada nota."),
  },
  {
    id: "i3",
    title: tr("Exibir cobertura no manifesto"),
    source: "s4",
    conflict: "",
    text: tr(
      "Mostrar quando uma fonte foi incluída inteira ou apenas por trecho.",
    ),
  },
] as const;

export const plannerSteps = [
  {
    id: "p1",
    name: tr("Conferir vínculo do checkout"),
    condition: tr("Worktree de fixture corresponde ao alvo"),
    risk: tr("Baixo"),
  },
  {
    id: "p2",
    name: "Comparar estado e captura",
    condition: tr("Captura histórica disponível para leitura"),
    risk: tr("Baixo"),
  },
  {
    id: "p3",
    name: tr("Preparar revisão das alterações"),
    condition: tr("Roteiro e fonte preservada selecionados"),
    risk: tr("Revisão necessária"),
  },
] as const;

export const hypotheses = [
  {
    id: "h1",
    title: tr("Manter revisão no roteiro"),
    goal: tr("Limitar a mudança à documentação existente."),
    outcome: tr("Valida a prova com menor alteração didática."),
    cost: "1 arquivo proposto",
    caveat: tr("O checklist continua no mesmo documento."),
  },
  {
    id: "h2",
    title: tr("Extrair checklist"),
    goal: tr("Tornar a revisão reutilizável pelo restante do manual."),
    outcome: tr("Separa as precondições do percurso narrativo."),
    cost: "2 arquivos propostos",
    caveat: tr("Exige revisar vínculos entre documentos."),
  },
  {
    id: "h3",
    title: tr("Começar pela comparação Git"),
    goal: tr("Confirmar o impacto antes de propor uma estrutura."),
    outcome: tr("Reduz a incerteza sobre o arquivo em disco."),
    cost: tr("Sem alteração proposta"),
    caveat: tr("Adia a revisão editorial para outra rodada."),
  },
] as const;

export const replayEvents = [
  {
    id: "r1",
    label: tr("Captura inicial"),
    effective: "19 nov · 10:10",
    recorded: "19 nov · 10:14",
    effectiveAt: "2026-11-19T10:10:00-03:00",
    recordedAt: "2026-11-19T10:14:00-03:00",
    revision: "0f71bd0",
    content:
      tr("Política de continuidade Conferir o roteiro antes de editar.") + "\n",
  },
  {
    id: "r2",
    label: tr("Prova vinculada"),
    effective: "20 nov · 09:30",
    recorded: "20 nov · 09:42",
    effectiveAt: "2026-11-20T09:30:00-03:00",
    recordedAt: "2026-11-20T09:42:00-03:00",
    revision: "bf194dd",
    content:
      tr(
        "Política de continuidade Conferir o roteiro antes de editar. Preservar a fonte usada na decisão.",
      ) + "\n",
  },
  {
    id: "r3",
    label: tr("Decisão revisada"),
    effective: "22 nov · 13:11",
    recorded: "22 nov · 14:40",
    effectiveAt: "2026-11-22T13:11:00-03:00",
    recordedAt: "2026-11-22T14:40:00-03:00",
    revision: "dc62a51",
    content:
      tr(
        "Política de continuidade Conferir o roteiro e a origem da captura antes de editar. Preservar a fonte e o instante usados na decisão.",
      ) + "\n",
  },
] as const;

export function findSource(id: string) {
  return sources.find((source) => source.id === id);
}
