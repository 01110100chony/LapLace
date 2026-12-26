import { createContext, useContext } from "react";
import type { Task, ResumeDecision } from "@laplace/contracts";
import type { ProjectSection } from "./navigation";

export type Seed = {
  path?: string;
  line?: number;
  contextId?: string;
  content?: string;
  reason?: string;
  origin?: string;
};
export type DecisionDraft = Seed & {
  editing?: ResumeDecision | null;
  author?: string;
  sourceKey?: string;
  expected?: string;
};
// Window only. A draft never restores a human approval or a disclosure grant.
export const decisionDrafts = new Map<string, DecisionDraft>();
export const Flow = createContext<{
  key: string;
  fromTask?: Task;
  prepare: (task: Task, section: ProjectSection, focus?: string) => void;
  focus?: string;
  decide: (seed: Seed) => void;
  task: (objective: string) => void;
  navigate: (section: ProjectSection, focus?: string) => void;
  register: () => void;
} | null>(null);
export function useFlow() {
  const flow = useContext(Flow);
  if (!flow) throw Error("Project unavailable");
  return flow;
}
