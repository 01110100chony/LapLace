import { t as tr } from "./locale/index.ts";
import type { IconName } from "./VisualIcon";

export const projectDestinations = [
  { id: "overview", label: tr("Retomada"), icon: "overview" },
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
