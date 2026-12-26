import { t as tr } from "./locale/index.ts";
import type { IconName } from "./VisualIcon";

export const projectDestinations = [
  { id: "overview", label: tr("Retomar"), icon: "overview" },
  { id: "studio", label: "Studio", icon: "code" },
  { id: "context", label: tr("Contexto"), icon: "layers" },
  { id: "memory", label: tr("Memória"), icon: "archive" },
  { id: "graph", label: "KGraph", icon: "graph" },
  { id: "tasks", label: tr("Tarefas"), icon: "tasks" },
  { id: "planner", label: tr("Supervisão"), icon: "agent" },
  { id: "intelligence", label: tr("Inteligência"), icon: "spark" },
  { id: "working", label: tr("Alterações Git"), icon: "git" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];

export type ProjectSection = (typeof projectDestinations)[number]["id"];

export const projectAreas = [
  { id: "overview", label: tr("Retomar"), icon: "overview" },
  { id: "studio", label: "Studio", icon: "code" },
  { id: "tasks", label: tr("Agentes"), icon: "agent" },
  { id: "memory", label: tr("Conhecimento"), icon: "book" },
] as const;
export function areaFor(id: ProjectSection, focus?: string) {
  switch (id) {
    case "overview":
      return "overview";
    case "working":
    case "studio":
      return "studio";
    case "graph":
    case "memory":
      return "memory";
    case "context":
      return focus === "compiler" || focus?.startsWith("ask")
        ? "tasks"
        : "memory";
    case "intelligence":
      return focus === "replay" ? "memory" : "tasks";
    default:
      return "tasks";
  }
}
export type ProjectAction = {
  id: ProjectSection;
  label: string;
  focus?: string;
  aliases?: string;
};
export const projectActions: ProjectAction[] = [
  { id: "overview", label: tr("Retomar"), aliases: "Retomada resume" },
  { id: "studio", label: "Studio" },
  { id: "working", label: tr("Alterações Git") },
  { id: "tasks", label: tr("Tarefas"), aliases: "Agentes agents" },
  { id: "context", focus: "ask", label: tr("Consultar com Codex") },
  {
    id: "context",
    focus: "compiler",
    label: tr("Preparar contexto para o agente"),
    aliases: "MCP handoff compilador",
  },
  { id: "planner", label: tr("Supervisão") },
  {
    id: "intelligence",
    focus: "arena",
    label: tr("Comparar propostas"),
    aliases: "Inteligência Arena intelligence",
  },
  { id: "intelligence", focus: "learning", label: tr("Aprendizado") },
  { id: "intelligence", focus: "proactivity", label: tr("Alertas") },
  {
    id: "memory",
    label: tr("Memória do projeto"),
    aliases: "Conhecimento memory",
  },
  {
    id: "context",
    label: tr("Contexto"),
    aliases: "capturar contexto capture context",
  },
  { id: "graph", label: "KGraph" },
  { id: "intelligence", focus: "replay", label: tr("Replay temporal") },
];
export const previewDestinations = [
  {
    id: "memory",
    label: tr("Memória"),
    icon: "archive",
    group: tr("Conhecimento"),
    milestone: "F3",
  },
  {
    id: "graph",
    label: "KGraph",
    icon: "graph",
    group: tr("Conhecimento"),
    milestone: "F3",
  },
  {
    id: "compiler",
    label: tr("Compilador de contexto"),
    icon: "layers",
    group: tr("Conhecimento"),
    milestone: "F2",
  },
  {
    id: "inbox",
    label: tr("Caixa de memória"),
    icon: "inbox",
    group: tr("Conhecimento"),
    milestone: "F3",
  },
  {
    id: "agents",
    label: tr("Central de agentes"),
    icon: "agent",
    group: tr("Supervisão"),
    milestone: "F4",
  },
  {
    id: "planner",
    label: tr("Planejador Git"),
    icon: "git",
    group: tr("Supervisão"),
    milestone: "F4",
  },
  {
    id: "preflight",
    label: "Pre-Flight",
    icon: "check",
    group: tr("Supervisão"),
    milestone: "F4",
  },
  {
    id: "arena",
    label: tr("Arena de hipóteses"),
    icon: "split",
    group: tr("Experimentos"),
    milestone: "F5",
  },
  {
    id: "replay",
    label: tr("Replay temporal"),
    icon: "clock",
    group: tr("Experimentos"),
    milestone: "F5",
  },
] as const satisfies readonly {
  id: string;
  label: string;
  icon: IconName;
  group: string;
  milestone: string;
}[];

export type PreviewId = (typeof previewDestinations)[number]["id"];
export type Route =
  | { kind: "workspace" }
  | { kind: "project" }
  | { kind: "settings" }
  | { kind: "lab"; preview?: PreviewId; focus?: string };
