import type {
  GitPlanRecord,
  IdentityScope,
  ProjectIdentityResult,
  WorkingChange,
  WorkingList,
} from "@laplace/contracts";

export function sameScope(a: IdentityScope, b: IdentityScope) {
  return (
    a.projectId === b.projectId &&
    a.bindingId === b.bindingId &&
    a.worktreeId === b.worktreeId
  );
}

export function siblingWorktrees(identity: ProjectIdentityResult) {
  const { scope, worktrees } = identity;
  if (identity.requiresConfirmation || identity.verification !== "verified")
    return [];
  return worktrees.filter(
    (w) =>
      w.verification === "verified" &&
      w.projectId === scope.projectId &&
      w.bindingId === scope.bindingId &&
      w.worktreeId !== scope.worktreeId &&
      w.legacyProjectId !== identity.legacyProjectId &&
      w.root !== identity.root,
  );
}

type PathImpact = {
  path: string;
  current?: WorkingChange;
  peer?: WorkingChange;
  planned: boolean;
  decision: boolean;
};

// Windows comparison is intentionally conservative. Preserve spellings for review.
function key(path: string) {
  return path.toLowerCase();
}

export function assessImpact(
  current: WorkingList,
  peer?: WorkingList,
  plan?: Pick<GitPlanRecord, "targetPaths" | "proposedEdits">,
  decisionSource?: string,
) {
  const paths = new Map<string, PathImpact>();
  function entry(path: string) {
    const id = key(path);
    let row = paths.get(id);
    if (!row) {
      row = {
        path,
        planned: false,
        decision: !!decisionSource && key(decisionSource) === id,
      };
      paths.set(id, row);
    }
    return row;
  }
  function add(list: WorkingList, side: "current" | "peer") {
    for (const change of list.changes) {
      entry(change.path)[side] = change;
      if (change.from) entry(change.from)[side] = change;
    }
  }
  add(current, "current");
  if (peer) add(peer, "peer");
  for (const path of plan?.targetPaths ?? []) entry(path).planned = true;
  for (const edit of plan?.proposedEdits ?? []) entry(edit.path).planned = true;

  const rows = Array.from(paths.values(), (row) => ({
    ...row,
    conflict:
      row.current?.kind === "conflicted" || row.peer?.kind === "conflicted",
    overlap: !!row.current && !!row.peer,
    planOverlap: row.planned && !!(row.current || row.peer),
  }));
  const review = rows.filter(
    (r) => r.conflict || r.overlap || r.planOverlap || r.decision,
  );
  const other = rows.filter(
    (r) => !r.conflict && !r.overlap && !r.planOverlap && !r.decision,
  );
  return { review, other, limited: current.limited || !!peer?.limited };
}
