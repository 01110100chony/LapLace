import { studioMaxTextBytes } from "@laplace/contracts";
import assert from "node:assert/strict";
import {
  chmod,
  link,
  mkdir,
  readFile,
  rename,
  symlink,
  unlink,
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
  "Studio cria e cadastra uma worktree vinculada em pasta nova",
  { timeout: 120000 },
  async (t) => {
    const env = await fixture(t);
    const root = await env.repository("Origem Studio");
    await writeFile(
      join(root, "api.ts"),
      "export const unidade = 'centavos';\n",
    );
    git(root, "add", "api.ts");
    git(root, "commit", "-qm", "Base");
    git(root, "branch", "studio/nova");
    const ipc = env.start();
    const source = await ipc.request("workspace.addLocal", { path: root });
    assert.ok(source.head);
    const create = (parent: string, folder: string) =>
      ipc.request("working.createWorktree", {
        projectId: source.id,
        name: "studio/nova",
        parent,
        folder,
        expectedHead: source.head,
      });
    const occupied = join(env.root, "ocupada");
    await mkdir(occupied);
    await writeFile(join(occupied, "preservado.txt"), "já existia\n");
    await assert.rejects(
      create(env.root, "ocupada"),
      /working_worktree_exists/,
    );
    assert.equal(
      await readFile(join(occupied, "preservado.txt"), "utf8"),
      "já existia\n",
    );
    await assert.rejects(create(root, "aninhada"), /invalid_folder/);
    await writeFile(join(root, "api.ts"), "edição local da origem\n");
    const before = await readGitInvariantSnapshot(root);
    const result = await create(env.root, "studio-nova");
    assert.ok(result.project);
    assert.equal(result.project.branch, "studio/nova");
    assert.equal(result.project.head, source.head);
    assert.equal(
      await readFile(join(result.root, "api.ts"), "utf8"),
      "export const unidade = 'centavos';\n",
    );
    const identity = await ipc.request("project.identity", {
      projectId: result.project.id,
    });
    assert.equal(identity.verification, "verified");
    assert.equal(identity.requiresConfirmation, false);
    assert.ok(
      identity.worktrees.some(
        ({ legacyProjectId }) => legacyProjectId === source.id,
      ),
    );
    assert.deepEqual(await readGitInvariantSnapshot(root), before);
  },
);

test(
  "Studio só troca branch local com base vigente e checkout limpo",
  { timeout: 120000 },
  async (t) => {
    const env = await fixture(t);
    const root = await env.repository("Troca Git Studio");
    git(root, "commit", "--allow-empty", "-qm", "Base");
    const origin = git(root, "symbolic-ref", "--short", "HEAD");
    git(root, "switch", "-qc", "destino");
    const targetFile = join(root, "estado.txt");
    await writeFile(targetFile, "versão da branch destino\n");
    git(root, "add", "estado.txt");
    git(root, "commit", "-qm", "Destino");
    const destination = git(root, "rev-parse", "HEAD");
    git(root, "switch", "-q", origin);
    const ipc = env.start();
    const { id, head } = await ipc.request("workspace.addLocal", {
      path: root,
    });
    assert.ok(head);
    const switchBranch = (expectedBranch = origin) =>
      ipc.request("working.switchBranch", {
        projectId: id,
        name: "destino",
        expectedHead: head,
        expectedBranch,
      });
    const clean = await readGitInvariantSnapshot(root);
    await assert.rejects(switchBranch("outra-branch"), /working_changed/);
    const dirtyFile = join(root, "rascunho.txt");
    await writeFile(dirtyFile, "edição sem commit\n");
    const dirty = await readGitInvariantSnapshot(root);
    await assert.rejects(switchBranch(), /working_branch_dirty/);
    assert.deepEqual(await readGitInvariantSnapshot(root), dirty);
    await unlink(dirtyFile);

    git(root, "config", "filter.exemplo.process", "true");
    await assert.rejects(switchBranch(), /working_branch_unsupported/);
    git(root, "config", "--unset", "filter.exemplo.process");
    const linked = join(env.root, "Destino ocupado");
    git(root, "worktree", "add", "-q", linked, "destino");
    await assert.rejects(switchBranch(), /git_failed/);
    git(root, "worktree", "remove", linked);

    await writeFile(join(root, ".git", "info", "exclude"), "estado.txt\n");
    await writeFile(targetFile, "arquivo ignorado preservado\n");
    await assert.rejects(switchBranch(), /git_failed/);
    assert.equal(
      await readFile(targetFile, "utf8"),
      "arquivo ignorado preservado\n",
    );
    await unlink(targetFile);
    assert.deepEqual(await readGitInvariantSnapshot(root), clean);
    assert.deepEqual(await switchBranch(), {
      projectId: id,
      name: "destino",
      head: destination,
    });
    assert.equal(git(root, "symbolic-ref", "--short", "HEAD"), "destino");
    assert.equal(
      await readFile(targetFile, "utf8"),
      "versão da branch destino\n",
    );
  },
);

test(
  "Studio cria somente a ref aprovada e recusa base obsoleta ou nome existente",
  { timeout: 90000 },
  async (t) => {
    const env = await fixture(t);
    const root = await env.repository("Branch Studio");
    git(root, "commit", "--allow-empty", "-qm", "Base");
    const ipc = env.start();
    const { id, head } = await ipc.request("workspace.addLocal", {
      path: root,
    });
    assert.ok(head);
    await writeFile(join(root, "rascunho.txt"), "Mudança local\n");
    const before = await readGitInvariantSnapshot(root);
    const create = (name: string, expectedHead: string) =>
      ipc.request("working.createBranch", {
        projectId: id,
        name,
        expectedHead,
      });
    assert.deepEqual(await create("studio/revisao", head), {
      projectId: id,
      name: "studio/revisao",
      head,
    });
    assert.equal(git(root, "rev-parse", "refs/heads/studio/revisao"), head);
    const after = await readGitInvariantSnapshot(root);
    assert.deepEqual({ ...after, refs: before.refs }, before);
    await assert.rejects(create("studio/revisao", head), /git_failed/);
    await assert.rejects(
      create("studio/obsoleta", "1".repeat(40)),
      /working_changed/,
    );
    await assert.rejects(create("-f", head), /invalid_request/);
    assert.deepEqual(await readGitInvariantSnapshot(root), after);
  },
);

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
      save(a.id, saved.revision, "\n".repeat(studioMaxTextBytes / 2)),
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

test(
  "Studio preserva a margem do IPC e recusa arquivos grandes sem truncar",
  { timeout: 90000 },
  async (t) => {
    const env = await fixture(t);
    const root = await env.repository("Limites Studio");
    const path = "editor.ts";
    const file = join(root, path);
    const original = '"'.repeat(studioMaxTextBytes);
    await writeFile(file, original);
    git(root, "add", path);
    git(root, "commit", "-qm", "Base");
    const ipc = env.start();
    const { id: projectId } = await ipc.request("workspace.addLocal", {
      path: root,
    });
    const before = await readGitInvariantSnapshot(root);
    const open = () => ipc.request("working.openFile", { projectId, path });
    const initial = await open();
    assert.equal(initial.text, original);
    const text = "\\".repeat(studioMaxTextBytes);
    const saved = await ipc.request("working.saveFile", {
      projectId,
      path,
      revision: initial.revision,
      text,
    });
    assert.equal(saved.text, text);
    assert.equal((await open()).text, text);
    assert.equal(await readFile(file, "utf8"), text);
    const after = await readGitInvariantSnapshot(root);
    assert.deepEqual(after.refs, before.refs);
    assert.equal(after.headFile, before.headFile);
    await writeFile(file, text + "x");
    await assert.rejects(open(), /context_limit/);
    assert.equal(await readFile(file, "utf8"), text + "x");
  },
);
