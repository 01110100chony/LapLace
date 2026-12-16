import {
  closeSync,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import type { CompiledContextPreview, IdentityScope } from "@laplace/contracts";
import { projectBitemporalState } from "@laplace/core";
import type { openCatalog } from "./catalog.ts";
import { defaultContextLimits } from "./context-files.ts";
import { sha256 } from "./context.ts";
import { resolveContainmentPath } from "./safe-path.ts";
import { GitError } from "./git.ts";

type Store = ReturnType<typeof openCatalog>;
function invalid(): never {
  throw new GitError("codex_selection_invalid");
}

// Do not return live bytes to the compiler or agent. A simultaneous replacement,
// link or partial read is a reason to refuse delivery, never a new source.
function boundedRead(path: string, limit: number) {
  const before = lstatSync(path, { bigint: true });
  if (!before.isFile() || before.size > limit || before.nlink !== 1n) invalid();
  const fd = openSync(path, "r");
  try {
    const file = fstatSync(fd, { bigint: true });
    if (
      file.ino !== before.ino ||
      file.dev !== before.dev ||
      file.size !== before.size
    )
      invalid();
    const buffer = Buffer.alloc(Number(file.size) + 1);
    const length = readSync(fd, buffer);
    const after = lstatSync(path, { bigint: true });
    if (
      length !== Number(file.size) ||
      after.ino !== file.ino ||
      after.dev !== file.dev ||
      after.ctimeNs !== file.ctimeNs ||
      after.size !== file.size
    )
      invalid();
    return buffer.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}
function directoryId(path: string) {
  const info = statSync(path, { bigint: true });
  if (!info.isDirectory() || !info.ino) invalid();
  return `${info.dev}:${info.ino}`;
}
function checkIdentity(root: string, expected: string | null | undefined) {
  const dot = join(root, ".git");
  const info = lstatSync(dot);
  let gitDir = dot;
  if (!info.isDirectory()) {
    const match = /^gitdir: ([^\r\n]+)\r?\n?$/.exec(
      boundedRead(dot, 4096).toString("utf8"),
    );
    if (!match) invalid();
    gitDir = resolve(root, match[1]!);
  }
  if (!expected || `${directoryId(root)}/${directoryId(gitDir)}` !== expected)
    invalid();
}

export function sourceSeal(
  store: Store,
  scope: IdentityScope,
  preview: CompiledContextPreview,
  at: string,
): string | null {
  try {
    const tree = store.identity.resolveScope(scope);
    if (tree.verification !== "verified") return null;
    const project = store.lookup(tree.legacyProjectId);
    checkIdentity(tree.root, project.identity);
    const seen = new Map<string, string>();
    function verify(ref: { path: string; sha256: string }) {
      if (!seen.has(ref.path)) {
        const path = resolveContainmentPath(tree.root, ref.path, invalid);
        const bytes = boundedRead(path, defaultContextLimits.fileBytes);
        if (resolveContainmentPath(tree.root, ref.path, invalid) !== path)
          invalid();
        seen.set(ref.path, sha256(bytes));
      }
      if (seen.get(ref.path) !== ref.sha256) invalid();
    }
    const decisions = store.decisions.list(scope).items;
    for (const decision of decisions) {
      if (decision.visibility !== "canonical_verified") continue;
      if (decision.evidence.state !== "verified" || !decision.evidence.ref)
        invalid();
      verify(decision.evidence.ref);
    }
    for (const { anchor } of preview.publicManifest.items) {
      if (anchor.kind !== "context_excerpt") continue;
      const snapshot = store.context.get(
        tree.legacyProjectId,
        anchor.contextId,
      );
      if (snapshot.status === "invalidated") invalid();
      const bytes = store.context.readSource(
        tree.legacyProjectId,
        anchor.contextId,
        anchor.path,
        anchor.sha256,
        snapshot.digest,
      );
      if (sha256(bytes) !== anchor.sha256) invalid();
      verify(anchor);
    }
    const { revisions } = store.f3.listAllScopeClaimsAndRevisions(scope);
    const projection = projectBitemporalState(revisions, {
      knownAt: at,
      validAt: at,
    });
    checkIdentity(tree.root, project.identity);
    return sha256(
      JSON.stringify([
        preview.manifestDigest,
        store.list().selectedProjectId,
        decisions
          .map((d) => [d.revisionId, d.visibility, d.evidence.state])
          .sort(),
        projection.visible.map((r) => r.revisionId).sort(),
        projection.conflicts.map((c) => c.revisionIds).sort(),
      ]),
    );
  } catch {
    return null;
  }
}

export function requireFresh(
  store: Store,
  scope: IdentityScope,
  preview: CompiledContextPreview & { sourceSeal?: string },
  at: string,
) {
  if (
    !preview.sourceSeal ||
    preview.sourceSeal !== sourceSeal(store, scope, preview, at)
  )
    invalid();
}
