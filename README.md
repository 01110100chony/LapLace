# LapLace

**A local-first Windows workspace for editing Git projects, resuming work with verified decisions, and supervising coding agents.**

LapLace links project decisions to captured source files. Open a decision in Studio, see how the current file compares with its evidence, and review changes across worktrees before running a plan.

[Resume, Studio, Agents and Knowledge](docs/integration/CONTINUITY.md) · [Windows validation](docs/integration/FLOW-TESTS.md)

[Português (Brasil)](README.pt-BR.md) · [Windows CI](https://github.com/01110100chony/LapLace/actions/workflows/ci.yml) · [Previous integration](https://github.com/01110100chony/LapLace/pull/5)

![LapLace Studio showing an invoice API and its decision source](docs/screenshots/studio-en.png)

## Get started

1. Download the `laplace-windows-x64-nsis` artifact from a successful Windows build for the candidate you want to try. The installer is unsigned. Use a disposable Windows profile for beta evaluation.
2. From **Workspace**, choose **Add project** and select a local Git repository. You can also clone a public GitHub repository into a new folder.
3. To change the app language, open **Settings** (or **Preferências**), choose **English** or **Português (Brasil)**, and apply. The window reloads and remembers your choice. Save editor and decision drafts before switching.
4. In **Resume**, choose **Save decision**. Enter a relative path, capture the file and check the preview before confirming. Use **Refresh Git** after an external change. Review the difference to prepare a task or revise the decision.
5. In **Studio**, press **Ctrl+P** to open a file, expand **Decision source** to read the evidence, and use **Ctrl+S** to save. Use **Git & Diff** for a captured comparison and **Impact** to review overlap with another worktree or a saved plan.

## What you can do

| Area                      | Workflow                                                                                                        |
| ------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Workspace and Resume**  | Reopen your last project, inspect its Git state, and review decisions against current source files.             |
| **Studio**                | Edit existing UTF-8 files with syntax highlighting, compare drafts, create branches, and open linked worktrees. |
| **Knowledge**             | Capture and search source excerpts, review provenance, and preview the context a recipient may receive.         |
| **Studio → Git Changes**  | Inspect worktree changes and compare captured versions from HEAD, the index, and disk.                          |
| **Agents**                | Review tasks, preflight a plan, and inspect supervised runs and their evidence.                                 |
| **Comparison and replay** | Compare proposals in Agents. Explore replay in Knowledge. Lab previews use sample data.                         |

![The Studio compares a preserved decision source with the current contents of a Git worktree](docs/screenshots/decision-source-en.png)

[Language settings](docs/screenshots/settings-en.png) · [Impact review](docs/screenshots/impact-en.png) · [Hypothesis Arena](docs/screenshots/intelligence-en.png)

The editor supports existing regular text files up to 88 KiB, subject to the workspace's path and file policy. Tabs are restored per worktree. Unsaved text lives in the window. Impact flags overlapping paths and plans. Git determines the outcome of a merge.

Project data stays in `%LOCALAPPDATA%\br.laplace.desktop` by default. Keep a consistent copy of that directory before testing upgrades. Context delivery requires a separate review and grant. Codex Workspace Dev is a development mode with unverified read confinement. Verified isolation and an authenticated query with citations remain open validation items.

<a id="desenvolvimento-no-windows-x64"></a>

## Develop on Windows x64

Use Git for Windows, PowerShell, WebView2, Node.js as pinned in [`.node-version`](.node-version), and pnpm as pinned in [`package.json`](package.json). For the default MSVC target, install Microsoft C++ Build Tools with **Desktop development with C++**. See the [Tauri prerequisites for Windows](https://v2.tauri.app/start/prerequisites/#windows).

```powershell
node --version
rustup toolchain install 1.95.0-x86_64-pc-windows-msvc --profile minimal --component rustfmt
$env:RUSTUP_TOOLCHAIN = '1.95.0-x86_64-pc-windows-msvc'
npm install --global pnpm@11.19.0
pnpm install --frozen-lockfile
pnpm dev
```

```powershell
pnpm lint
pnpm typecheck
pnpm format:check
pnpm test
pnpm build:web
```

### Build the installer

```powershell
Push-Location apps/desktop
node node_modules/@tauri-apps/cli/tauri.js build --ci --no-sign --target x86_64-pc-windows-msvc -- --locked
Pop-Location
```

The NSIS executable is under `apps/desktop/src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis`. The default install location is `%LOCALAPPDATA%\Laplace`. Git for Windows must be on `PATH` for repository operations. Once WebView2 is available, the catalog and local Git workflows work offline.

The GitHub workflow checks the installer in a disposable profile and publishes the installer and WebView2 screenshots as separate artifacts. The [Portuguese technical reference](README.pt-BR.md) covers GNU builds, installation and recovery, IPC, Codex modes, and historical validation.

## Architecture

- [`apps/desktop`](apps/desktop) contains the React interface, Tauri bridge, and Windows packaging.
- [`apps/local-service`](apps/local-service) manages the local SQLite catalog, Git, context, memory, and supervised operations.
- [`packages/contracts`](packages/contracts) owns the versioned IPC contracts.
- [`packages/agents`](packages/agents) contains the Codex and mock adapters.
- [`docs/planning`](docs/planning) tracks the architecture, milestones, and evidence.

See [Studio workflows and limits](docs/integration/STUDIO.md), [beta evidence and privacy](docs/integration/BETA.md), and the [engineering status](docs/planning/STATUS.md).

### Interface localization

Use `tr("Source copy")` for interface messages. Keep stable protocol values, render conditions, and user data independent of display labels. Add the English message to [`locale/en.ts`](apps/desktop/src/locale/en.ts). Use numbered placeholders when a message includes a dynamic value. The locale tests verify that the translation preserves those placeholders.
