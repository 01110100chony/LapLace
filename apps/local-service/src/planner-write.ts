import { randomUUID } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { workingMaxTextBytes } from "@laplace/contracts";
import { sha256 } from "./context.ts";
import { fileStamp } from "./context-files.ts";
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
  expectedFileStamp?: string,
  maxBytes = workingMaxTextBytes,
) {
  const target = resolveContainmentPath(root, path, conflict);
  const existing = lstatSync(target, { bigint: true, throwIfNoEntry: false });
  if (
    existing &&
    (!existing.isFile() ||
      existing.nlink !== 1n ||
      existing.size > maxBytes ||
      (expectedFileStamp !== undefined &&
        fileStamp(existing) !== expectedFileStamp))
  ) {
    throw conflict();
  }
  function readExisting() {
    if (!existing) throw conflict();
    const stamp = fileStamp(existing);
    const flags =
      constants.O_RDONLY |
      (process.platform === "win32"
        ? 0
        : constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const fd = openSync(target, flags);
    try {
      if (fileStamp(fstatSync(fd, { bigint: true })) !== stamp)
        throw conflict();
      const buffer = Buffer.alloc(Number(existing.size) + 1);
      let offset = 0;
      while (offset < buffer.length) {
        const count = readSync(
          fd,
          buffer,
          offset,
          buffer.length - offset,
          null,
        );
        if (!count) break;
        offset += count;
      }
      if (
        BigInt(offset) !== existing.size ||
        fileStamp(fstatSync(fd, { bigint: true })) !== stamp ||
        fileStamp(lstatSync(target, { bigint: true })) !== stamp
      )
        throw conflict();
      const bytes = buffer.subarray(0, offset);
      if (sha256(bytes) !== expected) throw conflict();
      return bytes;
    } finally {
      closeSync(fd);
    }
  }
  const original = existing ? readExisting() : null;
  if (!existing && expected !== null) throw conflict();
  const existingMode = existing ? Number(existing.mode) : undefined;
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
      const fd = openSync(temp, "wx", mode ?? existingMode ?? 0o600);
      staged = true;
      try {
        writeFileSync(fd, next);
      } finally {
        closeSync(fd);
      }
      resolveContainmentPath(root, path, conflict);
      if (existing) {
        readExisting();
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
  return { original, mode: existingMode };
}
