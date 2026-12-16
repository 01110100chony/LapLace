import assert from "node:assert/strict";
import {
  chmod,
  link,
  readFile,
  rename,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import {
  fixture,
  git,
  readGitInvariantSnapshot,
} from "../../local-service/test/fixtures/ipc-harness.ts";

test(
  "Studio salva com revisão de disco e escopo de worktree pelo IPC real",
  { timeout: 90000 },
  async (t) => {
    const env = await fixture(t);
    const repo = await env.repository("Editor A");
    const other = join(env.root, "Editor B");
    const path = "api.txt";
    const original = "\uFEFFlinha a\r\nlinha b\r\n";
    const file = join(repo, path);
    await writeFile(file, original);
    git(repo, "add", path);
    git(repo, "commit", "-qm", "Base");
    git(repo, "worktree", "add", "-qb", "outro", other);
    let ipc = env.start();
    const a = await ipc.request("workspace.addLocal", { path: repo });
    const b = await ipc.request("workspace.addLocal", { path: other });
    const before = await readGitInvariantSnapshot(repo);
    const open = (projectId: string) =>
      ipc.request("working.openFile", { projectId, path });
    const save = (projectId: string, revision: string, text: string) =>
      ipc.request("working.saveFile", { projectId, path, revision, text });
    const first = await open(a.id);
    const second = await open(b.id);
    assert.equal((await open(a.id)).revision, first.revision);
    assert.equal(first.text, "linha a\nlinha b\n");
    assert.notEqual(first.revision, second.revision);
    await assert.rejects(
      save(b.id, first.revision, "cruzamento\n"),
      /working_changed/,
    );
    assert.equal(await readFile(join(other, path), "utf8"), original);
    assert.deepEqual(await readGitInvariantSnapshot(repo), before);

    const saved = await save(a.id, first.revision, "texto novo\n");
    assert.equal(await readFile(file, "utf8"), "\uFEFFtexto novo\r\n");
    assert.notEqual(saved.revision, first.revision);
    await assert.rejects(
      save(a.id, first.revision, "perderia edição\n"),
      /working_changed/,
    );
    await assert.rejects(
      save(a.id, saved.revision, "\n".repeat(7000)),
      /context_limit/,
    );
    assert.equal(await readFile(file, "utf8"), "\uFEFFtexto novo\r\n");
    const after = await readGitInvariantSnapshot(repo);
    assert.equal(after.headFile, before.headFile);
    assert.equal(after.indexSha256, before.indexSha256);
    assert.equal(after.refs, before.refs);
    assert.match(after.status, /M api\.txt/);

    const capture = await ipc.request("working.capture", {
      projectId: a.id,
      paths: [path],
    });
    const diff = await ipc.request("working.compare", {
      projectId: a.id,
      snapshotId: capture.snapshotId,
      path,
      layer: "unstaged",
    });
    assert.match(diff.afterText ?? "", /texto novo/);

    await ipc.close();
    ipc = env.start();
    assert.equal((await open(a.id)).revision, saved.revision);
    await writeFile(file, "externo\n");
    await assert.rejects(
      save(a.id, saved.revision, "perderia externo\n"),
      /working_changed/,
    );
    const external = await open(a.id);
    assert.equal(external.text, "externo\n");
    git(repo, "switch", "-qc", "revisao");
    await assert.rejects(
      save(a.id, external.revision, "base anterior\n"),
      /working_changed/,
    );
    assert.equal(await readFile(file, "utf8"), "externo\n");
    const readOnly = await open(a.id);

    if (process.platform === "win32") {
      await chmod(file, 0o444);
      try {
        const locked = await open(a.id);
        await assert.rejects(
          save(a.id, locked.revision, "gravação bloqueada\n"),
          /working_changed|permission_denied/,
        );
        assert.equal(await readFile(file, "utf8"), "externo\n");
      } finally {
        await chmod(file, 0o644);
      }
    }

    const outside = join(env.root, "protegido.txt");
    await rename(file, outside);
    await link(outside, file);
    await assert.rejects(open(a.id), /working_unavailable/);
    await assert.rejects(
      save(a.id, readOnly.revision, "alteração via link\n"),
      /working_changed/,
    );
    assert.equal(await readFile(outside, "utf8"), "externo\n");
    await symlink(env.root, join(repo, "atalho"), "junction");
    await assert.rejects(
      ipc.request("working.openFile", {
        projectId: a.id,
        path: "atalho/protegido.txt",
      }),
      /working_unavailable/,
    );
    await writeFile(join(repo, "mixed.txt"), "a\r\nb\n");
    const mixed = await ipc.request("working.openFile", {
      projectId: a.id,
      path: "mixed.txt",
    });
    assert.equal(mixed.editable, false);
    await rename(other, other + "-movida");
    await assert.rejects(open(b.id), /project_unavailable/);
  },
);
