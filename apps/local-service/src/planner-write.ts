import { randomUUID } from "node:crypto";
import {
  closeSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { workingMaxTextBytes } from "@laplace/contracts";
import { sha256 } from "./context.ts";
import { GitError } from "./git.ts";
import { resolveContainmentPath } from "./safe-path.ts";

function conflict(): GitError {
  return new GitError("apply_conflict_detected");
}

// The diff bounds each file to 12 KiB. Keep the last compare and replacement
// in one synchronous turn. This is OCC, not a cross-process filesystem lock.
export function replaceObservedFile(
  root: string,
  path: string,
  expected: string | null,
  next: Buffer | null,
  mode?: number,
) {
  const target = resolveContainmentPath(root, path, conflict);
  const existing = lstatSync(target, { throwIfNoEntry: false });
  if (
    existing &&
    (!existing.isFile() ||
      existing.nlink !== 1 ||
      existing.size > workingMaxTextBytes)
  ) {
    throw conflict();
  }
  const original = existing ? readFileSync(target) : null;
  if ((original ? sha256(original) : null) !== expected) throw conflict();
  if (next === null) {
    if (!existing) throw conflict();
    unlinkSync(target);
  } else {
    const directory = dirname(target);
    mkdirSync(directory, { recursive: true });
    resolveContainmentPath(root, path, conflict);
    const temp = join(directory, `.laplace-${randomUUID()}.tmp`);
    let staged = false;
    try {
      const fd = openSync(temp, "wx", mode ?? existing?.mode ?? 0o600);
      staged = true;
      try {
        writeFileSync(fd, next);
      } finally {
        closeSync(fd);
      }
      resolveContainmentPath(root, path, conflict);
      if (existing) {
        if (sha256(readFileSync(target)) !== expected) throw conflict();
        renameSync(temp, target);
        staged = false;
      } else {
        // Exclusive publication. An editor may have created the path in between.
        linkSync(temp, target);
      }
    } finally {
      if (staged) {
        try {
          unlinkSync(temp);
        } catch {
          // A staging artifact must not hide a successful publication from rollback.
        }
      }
    }
  }
  return { original, mode: existing?.mode };
}
