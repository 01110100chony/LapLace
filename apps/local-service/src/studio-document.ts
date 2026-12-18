import { studioMaxTextBytes, type WorkingDocument } from "@laplace/contracts";
import { fileStamp, isText } from "./context-files.ts";
import {
  captureEnvironment,
  checkout,
  pathsFor,
  sha256,
  type ContextOptions,
  type ContextProject,
} from "./context.ts";
import { GitError } from "./git.ts";
import { replaceObservedFile } from "./planner-write.ts";

const bom = Buffer.from([0xef, 0xbb, 0xbf]);

export async function studioDocument(
  project: ContextProject,
  path: string,
  options: ContextOptions,
  edit?: { revision: string; text: string },
): Promise<WorkingDocument> {
  const { signal } = captureEnvironment(options);
  const repo = await checkout(project, signal);
  const paths = pathsFor(repo, options, studioMaxTextBytes, signal);
  async function read(file: string) {
    const location = await paths.inspect(file, "file");
    if (location.info.size > studioMaxTextBytes)
      throw new GitError("context_limit");
    const bytes = await paths.read(file, location);
    if (!isText(bytes)) throw new GitError("working_unavailable");
    const hasBom = bytes.subarray(0, bom.length).equals(bom);
    const raw = bytes.subarray(hasBom ? bom.length : 0).toString("utf8");
    const text = raw.replace(/\r\n?/g, "\n");
    const eol = raw.includes("\r\n") ? "\r\n" : "\n";
    const editable = text.replaceAll("\n", eol) === raw;
    const digest = sha256(bytes);
    const git = await repo.revision();
    await paths.assertSame(file, location);
    const revision = sha256(
      JSON.stringify([
        project.id,
        repo.identity,
        git,
        location.canonical,
        location.ancestry,
        location.info.ino.toString(),
        location.info.ctimeNs.toString(),
        location.info.mtimeNs.toString(),
        digest,
      ]),
    );
    const document = {
      projectId: project.id,
      path: location.canonical,
      revision,
      text,
      editable,
    };
    return { document, digest, location, eol, hasBom };
  }

  try {
    const current = await read(path);
    if (!edit) return current.document;
    if (
      !current.document.editable ||
      edit.revision !== current.document.revision
    )
      throw new GitError("working_changed");
    const body = Buffer.from(edit.text.replaceAll("\n", current.eol));
    const bytes = current.hasBom ? Buffer.concat([bom, body]) : body;
    if (bytes.length > studioMaxTextBytes) throw new GitError("context_limit");
    if (!isText(bytes)) throw new GitError("working_unavailable");
    if (current.digest === sha256(bytes)) return current.document;
    if (!(current.location.info.mode & 0o222n))
      throw new GitError("permission_denied");
    await paths.assertSame(path, current.location);
    signal.throwIfAborted();
    replaceObservedFile(
      repo.root,
      current.document.path,
      current.digest,
      bytes,
      undefined,
      fileStamp(current.location.info),
      studioMaxTextBytes,
    );
    const updated = await read(path);
    if (updated.digest !== sha256(bytes)) throw new GitError("working_changed");
    return updated.document;
  } catch (error) {
    if (error instanceof GitError) {
      if (error.code === "apply_conflict_detected")
        throw new GitError("working_changed");
      throw error;
    }
    if (
      ["EACCES", "EPERM", "EROFS"].includes(
        (error as NodeJS.ErrnoException).code ?? "",
      )
    )
      throw new GitError("permission_denied");
    throw new GitError(
      signal.aborted
        ? "context_timeout"
        : edit
          ? "working_changed"
          : "working_unavailable",
    );
  }
}
