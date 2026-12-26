# Resuming a project

[Português e evidências](FLOW.md)

The sidebar has four project destinations. The workspace, project switcher, preferences and the preview lab remain global. Ctrl+K searches operational actions and labeled previews. Studio still supports Ctrl+P, Ctrl+F, Ctrl+G and Ctrl+S.

- **Resume** shows a timestamped Git read. The old line comes from the evidence linked to the current decision. The new line comes from disk. This is a comparison against a capture. There is no inferred session boundary. Review a changed line to prepare a correction task, revise the rule, defer, or record a local disagreement. The last option creates a local revision, not an automatic semantic classification.
- **Studio** keeps files, Git changes, branches and impact analysis together. Select text to ask about the file, draft a task or save a decision. The editor buffer, the Git index and the file on disk can differ. Capture reads the saved file. Check the displayed lines before approval. In Impact, register a sibling worktree if none is available. Matching paths alone cannot establish a merge conflict.
- **Agents** includes the task queue, Codex queries, context preparation, supervised plans and proposal comparison. A task is a draft until saved. Saving never runs it. Inspect the plan and grant separately. In Arena, approve a verifier in Supervision first. Use the same approved definition on both dedicated worktrees and check each result. An absent result leaves the comparison inconclusive. No automatic merge is performed.
- **Knowledge** includes memory maintenance, historical sources, search, KGraph and replay. Capture and attach a file within the decision form or start from an existing capture. Human approval and making a decision official are separate choices. Neither grants access to an agent.

## Safety and compatibility

Decision drafts live only in the window and are scoped to project, binding and worktree. Save before changing language or closing. An unexpected crash can lose unsaved work. Reopening a draft requires checking the approval boxes again. A local suggestion is editable and can be dismissed. A suggestion alone cannot write a decision.

The optional disk digest in a decision request allows the service to recheck the current file before recording. A later external write can still happen. Refresh Git to compare again. Historical references remain immutable. The local detail response includes the reason already stored for each revision. No schema migration or new permissions are required. A rollback should keep the app and sidecar from the same build together. Back up a closed test catalog before any compatibility trial.

The release build keeps development runners disabled. The strict provider stays blocked without verified isolation. An offline preview is local. A grant addresses one destination and one manifest. Changing the destination requires a fresh preview and a separate authorization.

For a disposable local GNU QA build, run `node scripts/flow-window.mjs picker` for registration and relocation, `node scripts/flow-window.mjs impact` for branch switching and the second worktree, and `node scripts/flow-window.mjs keys` for keyboard navigation. The `task` and `after` scenarios use independent repositories and test both outcomes of the decision review. The installed Windows job runs those two paths and a separate UI Automation check.

See [the validation report](FLOW-TESTS.md) for the exact tested paths, unsupported cases, reproduction steps and limitations.
