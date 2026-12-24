import { activeLocale, t as tr } from "./locale/index.ts";
import {
  isIdentityScope,
  isIpcError,
  isResponse,
  contextSearchPageSize,
  type AuditedQueryRunInput,
  type AuditReviewInput,
  type ClaimCorrectInput,
  type ClaimRecordInput,
  type CodexExecution,
  type CodexPrepare,
  type CodexPreview,
  type CompilerCompileInput,
  type ContextSearchInput,
  type ContextSourceRef,
  type DecisionEvidenceInput,
  type DecisionPurgeInput,
  type DecisionRecordInput,
  type ErrorCode,
  type ExportExceptionGrantInput,
  type ExportExecuteInput,
  type ExportPreviewInput,
  type GcRunInput,
  type GrantIssueInput,
  type GrantRevokeInput,
  type HandoffImportInput,
  type IdentityScope,
  type InboxReviewInput,
  type InboxSubmitInput,
  type McpCallInput,
  type Operation,
  type OverlayCaptureInput,
  type OverlayReconstructInput,
  type OverlayRefInput,
  type PackageExportInput,
  type PinCreateInput,
  type PinReleaseInput,
  type PinVerifyInput,
  type PurgeStartInput,
  type RelationRecordInput,
  type ReviewInput,
  type Results,
  type TaskDraft,
  type TaskEdit,
  type TaskRunRef,
  type TaskScope,
  type TaskStart,
  type TimelineInput,
  type WorkingLayer,
  type WorkingRef,
  type PlannerExploreInput,
  type PlanCreateInput,
  type PlanPreflightInput,
  type OperationGrantIssueInput,
  type OperationGrantRevokeInput,
  type SupervisedExecutionStartInput,
  type SupervisedExecutionCancelInput,
  type WorktreeCleanupInput,
  type ExecutionReviewInput,
  type ApplyLocalInput,
  type VerifierDefineInput,
  type VerifierApproveInput,
  type VerifierRunInput,
  type ArenaSessionCreateInput,
  type ArenaSessionRunInput,
  type ArenaSessionGetInput,
  type ArenaSessionReviewInput,
  type ReplayQueryInput,
  type ReplayDiffInput,
  type ReplayDeliveryInspectInput,
  type BkmHypothesisUpsertInput,
  type BkmHypothesisTransitionInput,
  type AdaptiveEvaluateInput,
  type AdaptiveStrategyActivateInput,
  type ProactivitySuggestionRespondInput,
  type ProactiveScheduleUpsertInput,
  type ProactiveScheduleControlInput,
} from "@laplace/contracts";

type DesktopCommand =
  | "service_health"
  | "workspace_list"
  | "workspace_add_local"
  | "clone_start"
  | "clone_status"
  | "clone_cancel"
  | "project_select"
  | "project_inspect"
  | "project_relocate"
  | "context_browse"
  | "context_capture"
  | "context_list"
  | "context_get"
  | "context_validate"
  | "context_index_status"
  | "context_index"
  | "context_search"
  | "context_source_preview"
  | "codex_request"
  | "task_request"
  | "working_request"
  | "studio_create_worktree"
  | "resume_request"
  | "compiler_request"
  | "memory_request"
  | "planner_request"
  | "intelligence_request";
type PickerOperation =
  | "working.createWorktree"
  | "workspace.addLocal"
  | "project.relocate"
  | "clone.start";
type DesktopOperation = Exclude<Operation, "codex.approval" | "clone.prepare">;
type InvokeArgs = Record<string, unknown>;
type Invoke = (command: DesktopCommand, args: InvokeArgs) => Promise<unknown>;

const commands: Record<DesktopOperation, DesktopCommand> = {
  health: "service_health",
  "workspace.list": "workspace_list",
  "workspace.addLocal": "workspace_add_local",
  "clone.start": "clone_start",
  "clone.status": "clone_status",
  "clone.cancel": "clone_cancel",
  "project.select": "project_select",
  "project.inspect": "project_inspect",
  "project.relocate": "project_relocate",
  "project.identity": "resume_request",
  "project.resume": "resume_request",
  "decision.evidenceResolve": "resume_request",
  "decision.comparePresent": "resume_request",
  "decision.record": "resume_request",
  "decision.list": "resume_request",
  "decision.get": "resume_request",
  "decision.purge": "resume_request",
  "compiler.compile": "compiler_request",
  "compiler.grantIssue": "compiler_request",
  "compiler.grantList": "compiler_request",
  "compiler.grantRevoke": "compiler_request",
  "compiler.packageExport": "compiler_request",
  "compiler.handoffImport": "compiler_request",
  "compiler.mcpCall": "compiler_request",
  "compiler.queryRun": "compiler_request",
  "compiler.auditList": "compiler_request",
  "compiler.auditReview": "compiler_request",
  "memory.claimRecord": "memory_request",
  "memory.claimCorrect": "memory_request",
  "memory.relationRecord": "memory_request",
  "memory.timeline": "memory_request",
  "memory.pinCreate": "memory_request",
  "memory.pinList": "memory_request",
  "memory.pinVerify": "memory_request",
  "memory.pinRelease": "memory_request",
  "memory.gcRun": "memory_request",
  "memory.purgeStart": "memory_request",
  "memory.purgeResume": "memory_request",
  "memory.purgeStatus": "memory_request",
  "memory.inboxSubmit": "memory_request",
  "memory.inboxList": "memory_request",
  "memory.inboxReview": "memory_request",
  "memory.exportPreview": "memory_request",
  "memory.exportExceptionGrant": "memory_request",
  "memory.exportExecute": "memory_request",
  "memory.overlayCapture": "memory_request",
  "memory.overlayList": "memory_request",
  "memory.overlayVerify": "memory_request",
  "memory.overlayReconstruct": "memory_request",
  "planner.explore": "planner_request",
  "planner.planCreate": "planner_request",
  "planner.planList": "planner_request",
  "planner.planPreflight": "planner_request",
  "planner.grantIssue": "planner_request",
  "planner.grantList": "planner_request",
  "planner.grantRevoke": "planner_request",
  "planner.boundaryStatus": "planner_request",
  "planner.executionStart": "planner_request",
  "planner.executionList": "planner_request",
  "planner.executionEvents": "planner_request",
  "planner.executionCancel": "planner_request",
  "planner.worktreeCleanup": "planner_request",
  "planner.diffGet": "planner_request",
  "planner.diffReview": "planner_request",
  "planner.applyLocal": "planner_request",
  "planner.verifierDefine": "planner_request",
  "planner.verifierList": "planner_request",
  "planner.verifierApprove": "planner_request",
  "planner.verifierRun": "planner_request",
  "arena.sessionCreate": "intelligence_request",
  "arena.sessionRun": "intelligence_request",
  "arena.sessionList": "intelligence_request",
  "arena.sessionGet": "intelligence_request",
  "arena.sessionReview": "intelligence_request",
  "replay.query": "intelligence_request",
  "replay.diff": "intelligence_request",
  "replay.deliveryInspect": "intelligence_request",
  "learning.hypothesisUpsert": "intelligence_request",
  "learning.hypothesisList": "intelligence_request",
  "learning.hypothesisTransition": "intelligence_request",
  "learning.evaluateAdaptive": "intelligence_request",
  "learning.strategyActivate": "intelligence_request",
  "learning.strategyStatus": "intelligence_request",
  "proactivity.evaluate": "intelligence_request",
  "proactivity.suggestionList": "intelligence_request",
  "proactivity.suggestionRespond": "intelligence_request",
  "proactivity.scheduleUpsert": "intelligence_request",
  "proactivity.scheduleList": "intelligence_request",
  "proactivity.scheduleControl": "intelligence_request",
  "context.browse": "context_browse",
  "context.capture": "context_capture",
  "context.list": "context_list",
  "context.get": "context_get",
  "context.validate": "context_validate",
  "context.indexStatus": "context_index_status",
  "context.index": "context_index",
  "context.search": "context_search",
  "context.sourcePreview": "context_source_preview",
  "codex.status": "codex_request",
  "codex.prepare": "codex_request",
  "codex.start": "codex_request",
  "codex.events": "codex_request",
  "codex.cancel": "codex_request",
  "codex.history": "codex_request",
  "codex.citation": "codex_request",
  "task.list": "task_request",
  "task.create": "task_request",
  "task.update": "task_request",
  "task.start": "task_request",
  "execution.latest": "task_request",
  "execution.events": "task_request",
  "execution.cancel": "task_request",
  "execution.result": "task_request",
  "execution.change": "task_request",
  "result.reviewStatus": "task_request",
  "result.review": "task_request",
  "working.list": "working_request",
  "working.latest": "working_request",
  "working.capture": "working_request",
  "working.compare": "working_request",
  "working.openFile": "working_request",
  "working.saveFile": "working_request",
  "working.createBranch": "working_request",
  "working.switchBranch": "working_request",
  "working.createWorktree": "studio_create_worktree",
};

export class DesktopError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode) {
    super(code);
    this.code = code;
  }
}

export function createDesktopClient(invoke: Invoke, deadlineMs = 20_000) {
  async function request<K extends PickerOperation>(
    operation: K,
    args?: InvokeArgs,
  ): Promise<Results[K] | null>;
  async function request<K extends Exclude<DesktopOperation, PickerOperation>>(
    operation: K,
    args?: InvokeArgs,
  ): Promise<Results[K]>;
  async function request<K extends DesktopOperation>(
    operation: K,
    args: InvokeArgs = {},
  ): Promise<Results[K] | null> {
    const id = crypto.randomUUID();
    const picker =
      operation === "workspace.addLocal" ||
      operation === "project.relocate" ||
      operation === "clone.start" ||
      operation === "working.createWorktree";
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const command = commands[operation];
      const localizedDialog =
        activeLocale === "en" &&
        (picker ||
          command === "codex_request" ||
          command === "memory_request" ||
          command === "planner_request")
          ? { locale: "en" }
          : {};
      const call = invoke(
        command,
        command === "codex_request" ||
          command === "task_request" ||
          command === "working_request" ||
          command === "resume_request" ||
          command === "compiler_request" ||
          command === "memory_request" ||
          command === "planner_request" ||
          command === "intelligence_request"
          ? { id, request: { operation, ...args }, ...localizedDialog }
          : { ...args, id, ...localizedDialog },
      );
      // The native picker may stay open as long as the user needs.
      const response =
        picker ||
        operation === "codex.start" ||
        operation === "compiler.queryRun" ||
        operation === "planner.verifierRun" ||
        operation === "arena.sessionRun"
          ? await call
          : await Promise.race([
              call,
              new Promise<never>((_, reject) => {
                timer = setTimeout(
                  () => reject(new DesktopError("ipc_timeout")),
                  deadlineMs,
                );
              }),
            ]);
      if (response === null && picker) return null;
      if (!isResponse(response, id, operation))
        throw new DesktopError("invalid_response");
      if (!response.ok) throw new DesktopError(response.error.code);
      if (operation === "project.identity") {
        const identity = response.data as Results["project.identity"];
        if (identity.legacyProjectId !== args.projectId)
          throw new DesktopError("invalid_response");
      } else if (
        typeof response.data === "object" &&
        response.data !== null &&
        "scope" in response.data &&
        isIdentityScope(response.data.scope)
      ) {
        if (
          (args.projectId !== undefined &&
            response.data.scope.projectId !== args.projectId) ||
          (args.bindingId !== undefined &&
            response.data.scope.bindingId !== args.bindingId) ||
          (args.worktreeId !== undefined &&
            response.data.scope.worktreeId !== args.worktreeId)
        )
          throw new DesktopError("invalid_response");
      } else if (
        args.projectId !== undefined &&
        ("projectId" in response.data
          ? response.data.projectId
          : "id" in response.data
            ? response.data.id
            : undefined) !== args.projectId
      ) {
        throw new DesktopError("invalid_response");
      }
      if (typeof args.contextId === "string") {
        if (operation === "decision.evidenceResolve") {
          const ev = (response.data as Results["decision.evidenceResolve"])
            .evidence;
          if (ev.ref !== null && ev.ref.contextId !== args.contextId)
            throw new DesktopError("invalid_response");
        } else if (operation === "decision.comparePresent") {
          const ev = (response.data as Results["decision.comparePresent"])
            .historical.evidence;
          if (ev.ref !== null && ev.ref.contextId !== args.contextId)
            throw new DesktopError("invalid_response");
        } else if (
          operation === "compiler.compile" ||
          operation.startsWith("memory.") ||
          operation.startsWith("planner.") ||
          operation.startsWith("arena.") ||
          operation.startsWith("replay.") ||
          operation.startsWith("learning.") ||
          operation.startsWith("proactivity.")
        ) {
          // Scope validation above already verifies IdentityScope on F2/F3 responses.
        } else if (
          !("contextId" in response.data) ||
          response.data.contextId !== args.contextId
        ) {
          throw new DesktopError("invalid_response");
        }
      }
      if (
        typeof args.cloneId === "string" &&
        (!("cloneId" in response.data) ||
          response.data.cloneId !== args.cloneId)
      )
        throw new DesktopError("invalid_response");
      return response.data;
    } catch (error) {
      if (error instanceof DesktopError) throw error;
      throw new DesktopError(
        isIpcError(error) ? error.code : "service_unavailable",
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    health: () => request("health"),
    list: () => request("workspace.list"),
    addLocal: () => request("workspace.addLocal"),
    clone: {
      start: (url: string) => request("clone.start", { url }),
      status: (cloneId: string) => request("clone.status", { cloneId }),
      cancel: (cloneId: string) => request("clone.cancel", { cloneId }),
    },
    select: (projectId: string) => request("project.select", { projectId }),
    inspect: (projectId: string) => request("project.inspect", { projectId }),
    relocate: (projectId: string) => request("project.relocate", { projectId }),
    identity: (projectId: string, path?: string) =>
      request(
        "project.identity",
        path === undefined ? { projectId } : { projectId, path },
      ),
    async resume(scope: IdentityScope, correlationId?: string) {
      const payload =
        correlationId === undefined ? scope : { ...scope, correlationId };
      const summary = await request("project.resume", payload);
      if (
        correlationId !== undefined &&
        summary.correlationId !== correlationId
      )
        throw new DesktopError("invalid_response");
      return summary;
    },
    decisions: {
      async evidenceResolve(
        scope: IdentityScope,
        ref: Exclude<DecisionEvidenceInput, null>,
      ) {
        const result = await request("decision.evidenceResolve", {
          ...scope,
          ...ref,
        });
        if (
          result.evidence.ref !== null &&
          (result.evidence.ref.path !== ref.path ||
            result.evidence.ref.sha256 !== ref.sha256 ||
            result.evidence.ref.chunk !== ref.chunk)
        )
          throw new DesktopError("invalid_response");
        return result;
      },
      async comparePresent(
        scope: IdentityScope,
        ref: Exclude<DecisionEvidenceInput, null>,
      ) {
        const result = await request("decision.comparePresent", {
          ...scope,
          ...ref,
        });
        if (result.present.path !== ref.path)
          throw new DesktopError("invalid_response");
        return result;
      },
      async record(input: DecisionRecordInput) {
        const saved = await request("decision.record", input);
        if (
          (input.assertionId !== null &&
            saved.assertionId !== input.assertionId) ||
          saved.revision !== input.expectedRevision + 1 ||
          saved.author !== input.author
        )
          throw new DesktopError("invalid_response");
        return saved;
      },
      list: (scope: IdentityScope) => request("decision.list", scope),
      async get(scope: IdentityScope, assertionId: string) {
        const result = await request("decision.get", { ...scope, assertionId });
        if (result.assertionId !== assertionId)
          throw new DesktopError("invalid_response");
        return result;
      },
      async purge(input: DecisionPurgeInput) {
        const receipt = await request("decision.purge", input);
        if (receipt.assertionId !== input.assertionId)
          throw new DesktopError("invalid_response");
        return receipt;
      },
    },
    compiler: {
      compile: (input: CompilerCompileInput) =>
        request("compiler.compile", input),
      grantIssue: (input: GrantIssueInput) =>
        request("compiler.grantIssue", input),
      grantList: (scope: IdentityScope, manifestDigest?: string) =>
        request(
          "compiler.grantList",
          manifestDigest === undefined ? scope : { ...scope, manifestDigest },
        ),
      grantRevoke: (input: GrantRevokeInput) =>
        request("compiler.grantRevoke", input),
      packageExport: (input: PackageExportInput) =>
        request("compiler.packageExport", input),
      handoffImport: (input: HandoffImportInput) =>
        request("compiler.handoffImport", input),
      mcpCall: (input: McpCallInput) => request("compiler.mcpCall", input),
      queryRun: (input: AuditedQueryRunInput) =>
        request("compiler.queryRun", input),
      auditList: (scope: IdentityScope, manifestDigest?: string) =>
        request(
          "compiler.auditList",
          manifestDigest === undefined ? scope : { ...scope, manifestDigest },
        ),
      auditReview: (input: AuditReviewInput) =>
        request("compiler.auditReview", input),
    },
    memory: {
      claimRecord: (input: ClaimRecordInput) =>
        request("memory.claimRecord", input),
      claimCorrect: (input: ClaimCorrectInput) =>
        request("memory.claimCorrect", input),
      relationRecord: (input: RelationRecordInput) =>
        request("memory.relationRecord", input),
      timeline: (input: TimelineInput) => request("memory.timeline", input),
      pinCreate: (input: PinCreateInput) => request("memory.pinCreate", input),
      pinList: (scope: IdentityScope) => request("memory.pinList", scope),
      pinVerify: (input: PinVerifyInput) => request("memory.pinVerify", input),
      pinRelease: (input: PinReleaseInput) =>
        request("memory.pinRelease", input),
      gcRun: (input: GcRunInput) => request("memory.gcRun", input),
      purgeStart: (input: PurgeStartInput) =>
        request("memory.purgeStart", input),
      purgeResume: (scope: IdentityScope, purgeId: string) =>
        request("memory.purgeResume", { ...scope, purgeId }),
      purgeStatus: (scope: IdentityScope, purgeId: string) =>
        request("memory.purgeStatus", { ...scope, purgeId }),
      inboxSubmit: (input: InboxSubmitInput) =>
        request("memory.inboxSubmit", input),
      inboxList: (scope: IdentityScope) => request("memory.inboxList", scope),
      inboxReview: (input: InboxReviewInput) =>
        request("memory.inboxReview", input),
      exportPreview: (input: ExportPreviewInput) =>
        request("memory.exportPreview", input),
      exportExceptionGrant: (input: ExportExceptionGrantInput) =>
        request("memory.exportExceptionGrant", input),
      exportExecute: (input: ExportExecuteInput) =>
        request("memory.exportExecute", input),
      overlayCapture: (input: OverlayCaptureInput) =>
        request("memory.overlayCapture", input),
      overlayList: (scope: IdentityScope) =>
        request("memory.overlayList", scope),
      overlayVerify: (input: OverlayRefInput) =>
        request("memory.overlayVerify", input),
      overlayReconstruct: (input: OverlayReconstructInput) =>
        request("memory.overlayReconstruct", input),
    },
    working: {
      createWorktree: (
        projectId: string,
        name: string,
        folder: string,
        expectedHead: string,
      ) =>
        request("working.createWorktree", {
          projectId,
          name,
          folder,
          expectedHead,
        }),
      async switchBranch(
        projectId: string,
        name: string,
        expectedHead: string,
        expectedBranch: string | null,
      ) {
        const result = await request("working.switchBranch", {
          projectId,
          name,
          expectedHead,
          expectedBranch,
        });
        if (result.projectId !== projectId || result.name !== name)
          throw new DesktopError("invalid_response");
        return result;
      },
      async createBranch(
        projectId: string,
        name: string,
        expectedHead: string,
      ) {
        const result = await request("working.createBranch", {
          projectId,
          name,
          expectedHead,
        });
        if (
          result.projectId !== projectId ||
          result.name !== name ||
          result.head !== expectedHead
        )
          throw new DesktopError("invalid_response");
        return result;
      },
      async openFile(projectId: string, path: string) {
        const document = await request("working.openFile", { projectId, path });
        if (document.projectId !== projectId || document.path !== path)
          throw new DesktopError("invalid_response");
        return document;
      },
      async saveFile(
        projectId: string,
        path: string,
        revision: string,
        text: string,
      ) {
        const document = await request("working.saveFile", {
          projectId,
          path,
          revision,
          text,
        });
        if (
          document.projectId !== projectId ||
          document.path !== path ||
          document.text !== text
        )
          throw new DesktopError("invalid_response");
        return document;
      },
      list: (projectId: string) => request("working.list", { projectId }),
      latest: (projectId: string) => request("working.latest", { projectId }),
      async capture(projectId: string, paths: string[]) {
        const snapshot = await request("working.capture", { projectId, paths });
        if (
          snapshot.files.length !== paths.length ||
          !snapshot.files.every(({ path }) => paths.includes(path))
        )
          throw new DesktopError("invalid_response");
        return snapshot;
      },
      async compare(
        { projectId, snapshotId }: WorkingRef,
        path: string,
        layer: WorkingLayer,
      ) {
        const result = await request("working.compare", {
          projectId,
          snapshotId,
          path,
          layer,
        });
        if (
          result.snapshotId !== snapshotId ||
          result.path !== path ||
          result.layer !== layer
        )
          throw new DesktopError("invalid_response");
        return result;
      },
    },
    task: {
      list: (projectId: string, before: string | null = null) =>
        request("task.list", { projectId, before }),
      async create(draft: TaskDraft) {
        const task = await request("task.create", draft);
        if (
          task.taskId !== draft.taskId ||
          task.source?.contextId !== draft.source?.contextId ||
          task.source?.executionId !== draft.source?.executionId
        )
          throw new DesktopError("invalid_response");
        return task;
      },
      async update(edit: TaskEdit) {
        const task = await request("task.update", edit);
        if (
          task.taskId !== edit.taskId ||
          task.revision !== edit.expectedRevision + 1 ||
          task.title !== edit.title.trim() ||
          task.objective !== edit.objective.trim()
        )
          throw new DesktopError("invalid_response");
        return task;
      },
    },
    execution: {
      async latest({ projectId, taskId }: TaskScope) {
        const status = await request("execution.latest", { projectId, taskId });
        if (status.taskId !== taskId)
          throw new DesktopError("invalid_response");
        return status;
      },
      async start(input: TaskStart) {
        const run = await request("task.start", input);
        if (
          run.taskId !== input.taskId ||
          run.requestId !== input.requestId ||
          run.taskRevision !== input.expectedRevision
        )
          throw new DesktopError("invalid_response");
        return run;
      },
      async events(
        { projectId, taskId, executionId }: TaskRunRef,
        afterSeq: number,
      ) {
        const page = await request("execution.events", {
          projectId,
          taskId,
          executionId,
          afterSeq,
        });
        if (
          page.taskId !== taskId ||
          page.executionId !== executionId ||
          page.nextSeq !== afterSeq + page.events.length
        )
          throw new DesktopError("invalid_response");
        return page;
      },
      async cancel({ projectId, taskId, executionId }: TaskRunRef) {
        const run = await request("execution.cancel", {
          projectId,
          taskId,
          executionId,
        });
        if (run.taskId !== taskId || run.executionId !== executionId)
          throw new DesktopError("invalid_response");
        return run;
      },
      async result({ projectId, taskId, executionId }: TaskRunRef) {
        const result = await request("execution.result", {
          projectId,
          taskId,
          executionId,
        });
        if (result.taskId !== taskId || result.executionId !== executionId)
          throw new DesktopError("invalid_response");
        return result;
      },
      async change(
        { projectId, taskId, executionId }: TaskRunRef,
        path: string,
      ) {
        const preview = await request("execution.change", {
          projectId,
          taskId,
          executionId,
          path,
        });
        if (
          preview.taskId !== taskId ||
          preview.executionId !== executionId ||
          preview.change.path !== path
        )
          throw new DesktopError("invalid_response");
        return preview;
      },
      async reviewStatus({ projectId, taskId, executionId }: TaskRunRef) {
        const status = await request("result.reviewStatus", {
          projectId,
          taskId,
          executionId,
        });
        if (status.taskId !== taskId || status.executionId !== executionId)
          throw new DesktopError("invalid_response");
        return status;
      },
      async review(input: ReviewInput) {
        const saved = await request("result.review", input);
        if (
          saved.taskId !== input.taskId ||
          saved.executionId !== input.executionId ||
          saved.choice !== input.choice ||
          saved.revision !== input.expectedRevision + 1 ||
          saved.evidence.resultDigest !== input.expectedBase
        )
          throw new DesktopError("invalid_response");
        return saved;
      },
    },
    codex: {
      status: (projectId: string) => request("codex.status", { projectId }),
      async prepare(input: CodexPrepare) {
        const preview = await request("codex.prepare", input);
        if (
          preview.snapshotDigest !== input.snapshotDigest ||
          preview.question !== input.question ||
          preview.sources.length !== input.selection.length ||
          !input.selection.every((item) =>
            preview.sources.some(
              (source) =>
                source.path === item.path &&
                source.sha256 === item.sha256 &&
                source.chunk === item.chunk,
            ),
          )
        )
          throw new DesktopError("invalid_response");
        return preview;
      },
      async start({
        projectId,
        contextId,
        grantId,
        manifestDigest,
        mode,
      }: CodexPreview) {
        const execution = await request("codex.start", {
          projectId,
          contextId,
          grantId,
          manifestDigest,
        });
        if (
          execution.manifestDigest !== manifestDigest ||
          execution.mode !== mode
        )
          throw new DesktopError("invalid_response");
        return execution;
      },
      async events(
        {
          projectId,
          contextId,
          executionId,
          manifestDigest,
          mode,
        }: CodexExecution,
        afterSeq: number,
      ) {
        const page = await request("codex.events", {
          projectId,
          contextId,
          executionId,
          afterSeq,
        });
        if (
          page.executionId !== executionId ||
          page.manifestDigest !== manifestDigest ||
          page.mode !== mode ||
          page.nextSeq !== afterSeq + page.events.length ||
          (page.more && !page.events.length)
        )
          throw new DesktopError("invalid_response");
        return page;
      },
      cancel: ({ projectId, contextId, executionId }: CodexExecution) =>
        request("codex.cancel", { projectId, contextId, executionId }),
      history: (projectId: string, contextId: string, before: string | null) =>
        request("codex.history", { projectId, contextId, before }),
      async citation(
        {
          projectId,
          contextId,
          executionId,
          manifestDigest,
          mode,
        }: CodexExecution,
        sourceId: string,
      ) {
        const citation = await request("codex.citation", {
          projectId,
          contextId,
          executionId,
          sourceId,
        });
        if (
          citation.executionId !== executionId ||
          citation.manifestDigest !== manifestDigest ||
          citation.mode !== mode ||
          citation.source.id !== sourceId
        )
          throw new DesktopError("invalid_response");
        return citation;
      },
    },
    context: {
      browse: (projectId: string, folder: string, prefix: string) =>
        request("context.browse", { projectId, folder, prefix }),
      capture: (projectId: string, paths: string[]) =>
        request("context.capture", { projectId, paths }),
      list: (projectId: string, before: string | null = null) =>
        request("context.list", { projectId, before }),
      get: (projectId: string, contextId: string) =>
        request("context.get", { projectId, contextId }),
      validate: (projectId: string, contextId: string) =>
        request("context.validate", { projectId, contextId }),
      indexStatus: (projectId: string, contextId: string | null) =>
        request("context.indexStatus", { projectId, contextId }),
      index: (projectId: string, contextId: string, force: boolean) =>
        request("context.index", { projectId, contextId, force }),
      async search(projectId: string, input: ContextSearchInput) {
        const result = await request("context.search", { projectId, ...input });
        if (
          result.scope !== input.scope ||
          (result.nextOffset !== null &&
            result.nextOffset !== input.offset + contextSearchPageSize)
        )
          throw new DesktopError("invalid_response");
        return result;
      },
      async preview(
        projectId: string,
        { contextId, path, sha256, chunk }: ContextSourceRef,
      ) {
        const result = await request("context.sourcePreview", {
          projectId,
          contextId,
          path,
          sha256,
          chunk,
        });
        if (
          result.path !== path ||
          result.sha256 !== sha256 ||
          result.chunk !== chunk
        )
          throw new DesktopError("invalid_response");
        return result;
      },
    },
    planner: {
      explore: (input: PlannerExploreInput) =>
        request("planner.explore", input),
      planCreate: (input: PlanCreateInput) =>
        request("planner.planCreate", input),
      planList: (scope: IdentityScope) => request("planner.planList", scope),
      planPreflight: (input: PlanPreflightInput) =>
        request("planner.planPreflight", input),
      grantIssue: (input: OperationGrantIssueInput) =>
        request("planner.grantIssue", input),
      grantList: (scope: IdentityScope, planId?: string) =>
        request(
          "planner.grantList",
          planId === undefined ? scope : { ...scope, planId },
        ),
      grantRevoke: (input: OperationGrantRevokeInput) =>
        request("planner.grantRevoke", input),
      boundaryStatus: (scope: IdentityScope) =>
        request("planner.boundaryStatus", scope),
      executionStart: (input: SupervisedExecutionStartInput) =>
        request("planner.executionStart", input),
      executionList: (scope: IdentityScope, planId?: string) =>
        request(
          "planner.executionList",
          planId === undefined ? scope : { ...scope, planId },
        ),
      executionEvents: (
        scope: IdentityScope,
        executionId: string,
        afterSeq: number,
      ) =>
        request("planner.executionEvents", { ...scope, executionId, afterSeq }),
      executionCancel: (input: SupervisedExecutionCancelInput) =>
        request("planner.executionCancel", input),
      worktreeCleanup: (input: WorktreeCleanupInput) =>
        request("planner.worktreeCleanup", input),
      diffGet: (scope: IdentityScope, executionId: string) =>
        request("planner.diffGet", { ...scope, executionId }),
      diffReview: (input: ExecutionReviewInput) =>
        request("planner.diffReview", input),
      applyLocal: (input: ApplyLocalInput) =>
        request("planner.applyLocal", input),
      verifierDefine: (input: VerifierDefineInput) =>
        request("planner.verifierDefine", input),
      verifierList: (scope: IdentityScope) =>
        request("planner.verifierList", scope),
      verifierApprove: (input: VerifierApproveInput) =>
        request("planner.verifierApprove", input),
      verifierRun: (input: VerifierRunInput) =>
        request("planner.verifierRun", input),
    },
    intelligence: {
      arena: {
        sessionCreate: (input: ArenaSessionCreateInput) =>
          request("arena.sessionCreate", input),
        sessionRun: (input: ArenaSessionRunInput) =>
          request("arena.sessionRun", input),
        sessionList: (scope: IdentityScope) =>
          request("arena.sessionList", scope),
        sessionGet: (input: ArenaSessionGetInput) =>
          request("arena.sessionGet", input),
        sessionReview: (input: ArenaSessionReviewInput) =>
          request("arena.sessionReview", input),
      },
      replay: {
        query: (input: ReplayQueryInput) => request("replay.query", input),
        diff: (input: ReplayDiffInput) => request("replay.diff", input),
        deliveryInspect: (input: ReplayDeliveryInspectInput) =>
          request("replay.deliveryInspect", input),
      },
      learning: {
        hypothesisUpsert: (input: BkmHypothesisUpsertInput) =>
          request("learning.hypothesisUpsert", input),
        hypothesisList: (scope: IdentityScope) =>
          request("learning.hypothesisList", scope),
        hypothesisTransition: (input: BkmHypothesisTransitionInput) =>
          request("learning.hypothesisTransition", input),
        evaluateAdaptive: (input: AdaptiveEvaluateInput) =>
          request("learning.evaluateAdaptive", input),
        strategyActivate: (input: AdaptiveStrategyActivateInput) =>
          request("learning.strategyActivate", input),
        strategyStatus: (scope: IdentityScope) =>
          request("learning.strategyStatus", scope),
      },
      proactivity: {
        evaluate: (scope: IdentityScope) =>
          request("proactivity.evaluate", scope),
        suggestionList: (scope: IdentityScope) =>
          request("proactivity.suggestionList", scope),
        suggestionRespond: (input: ProactivitySuggestionRespondInput) =>
          request("proactivity.suggestionRespond", input),
        scheduleUpsert: (input: ProactiveScheduleUpsertInput) =>
          request("proactivity.scheduleUpsert", input),
        scheduleList: (scope: IdentityScope) =>
          request("proactivity.scheduleList", scope),
        scheduleControl: (input: ProactiveScheduleControlInput) =>
          request("proactivity.scheduleControl", input),
      },
    },
  };
}

const messages: Record<ErrorCode, string> = {
  clone_unavailable: tr(
    "O clone está indisponível. Tente iniciar uma nova operação.",
  ),
  clone_busy: tr("Aguarde ou cancele o clone em andamento."),
  clone_failed: tr(
    "O Git não conseguiu clonar. Confira o endereço, a conexão e o acesso ao repositório.",
  ),
  clone_timeout: tr("O clone excedeu o tempo limite."),
  clone_destination_exists: tr(
    "Já existe uma pasta ou arquivo nesse destino. Escolha outra pasta-pai.",
  ),
  clone_destination_changed: tr(
    "A pasta de destino mudou durante a operação. Selecione o destino novamente.",
  ),
  clone_registration_failed: tr(
    "O clone foi baixado. Adicione a pasta ao catálogo pelo fluxo de projeto local.",
  ),
  clone_cleanup_pending: tr("A limpeza da pasta temporária ficou pendente."),
  invalid_request: tr("A solicitação é inválida. Tente novamente."),
  invalid_folder: tr(
    "A pasta não existe ou está inacessível. Escolha outra pasta.",
  ),
  not_repository: tr("A pasta escolhida não pertence a um repositório Git."),
  git_missing: tr(
    "Git não foi encontrado. Instale o Git, adicione-o ao PATH e reabra o Laplace.",
  ),
  permission_denied: tr(
    "O Git não tem acesso a esta pasta. Verifique suas permissões e propriedade.",
  ),
  git_failed: tr(
    "Não foi possível ler o estado do Git. Confira o repositório e tente novamente.",
  ),
  git_timeout: tr(
    "O Git demorou para responder. Tente novamente em alguns instantes.",
  ),
  project_unavailable: tr(
    "A pasta Git cadastrada está indisponível. Relocalize a pasta ou restabeleça o acesso e clique em Atualizar.",
  ),
  project_identity_mismatch: tr(
    "Esta pasta pertence a outro checkout Git. Selecione a pasta original do projeto.",
  ),
  project_identity_unknown: tr(
    "A identidade do checkout ainda não pôde ser confirmada. Restabeleça o acesso à pasta cadastrada e clique em Atualizar.",
  ),
  project_already_registered: tr(
    "Esse checkout já está cadastrado. Abra o projeto correspondente na barra lateral para consultar ou relocalizar sua pasta.",
  ),
  project_identity_ambiguous: tr(
    "A identidade do repositório apresentou múltiplos vínculos candidatos. Confirme explicitamente antes de retomar.",
  ),
  catalog_unavailable: tr(
    "O catálogo local está indisponível. Verifique o acesso aos dados do aplicativo e tente novamente.",
  ),
  dialog_failed: tr(
    "Não foi possível abrir o seletor de pastas. Tente novamente.",
  ),
  service_unavailable: tr(
    "O serviço local está indisponível. Tente reconectar.",
  ),
  ipc_timeout: tr("O serviço local demorou para responder. Tente novamente."),
  invalid_response: tr(
    "O serviço local retornou uma resposta inválida. Tente novamente.",
  ),
  desktop_required: tr(
    "Abra o aplicativo desktop para conectar ao serviço local.",
  ),
  context_not_found: tr("A captura não foi encontrada neste projeto."),
  context_path_unavailable: tr(
    "A pasta está indisponível ou excluída da captura.",
  ),
  context_timeout: tr(
    "O tempo de leitura do contexto esgotou. Tente novamente.",
  ),
  context_limit: tr("Os metadados excederam o limite do serviço local."),
  context_not_eligible: tr(
    "Esta captura não tem fontes preservadas que possam ser indexadas.",
  ),
  context_not_indexed: tr(
    "Esta captura ainda não tem índice. Indexe-a para pesquisar.",
  ),
  context_index_failed: tr(
    "Falha ao gravar o índice da captura. Tente indexar novamente.",
  ),
  context_search_query: tr(
    "Informe entre 1 e 12 termos de busca com letras ou números.",
  ),
  codex_selection_invalid: tr(
    "A seleção, o projeto ou a fonte mudou. Confira a comparação, refaça a captura se necessário e aprove uma nova prévia.",
  ),
  codex_authorization_required: tr(
    "Autorize o envio a partir de uma prévia válida.",
  ),
  codex_unavailable: tr(
    "A consulta está indisponível. Verifique a instalação, a autenticação e o confinamento.",
  ),
  codex_busy: tr("Aguarde ou cancele a consulta em andamento."),
  codex_execution_unavailable: tr(
    "A execução não está disponível no serviço atual. Prepare uma nova tentativa.",
  ),
  task_unavailable: tr("A tarefa não está disponível neste projeto."),
  task_conflict: tr(
    "A tarefa mudou ou já foi criada. Atualize a lista e reabra a tarefa.",
  ),
  task_busy: tr("Há uma tarefa em andamento no Laplace."),
  task_runner_unavailable: tr(
    "A execução de tarefas está indisponível neste modo.",
  ),
  task_execution_unavailable: tr(
    "A tentativa não está disponível para esta tarefa.",
  ),
  task_result_unavailable: tr(
    "O diff não está disponível ou não passou na verificação de integridade.",
  ),
  working_changed: tr(
    "O estado Git mudou durante a captura. Atualize a lista e refaça a seleção.",
  ),
  working_branch_dirty: tr(
    "Salve uma revisão no Git ou limpe as alterações antes de trocar de branch.",
  ),
  working_branch_unsupported: tr(
    "A troca exige revisão de filtros, configurações incluídas, submódulos ou operações Git em andamento.",
  ),
  working_worktree_exists: tr(
    "Já existe uma pasta ou arquivo com esse nome no destino escolhido.",
  ),
  working_unavailable: tr(
    "A captura Git está indisponível ou não passou na verificação de integridade.",
  ),
  working_conflict: tr(
    "O caminho está em conflito. Consulte os estágios do índice na captura.",
  ),
  result_review_conflict: tr(
    "A revisão ou a evidência mudou. Atualize a revisão antes de registrar outra decisão.",
  ),
  decision_unavailable: tr(
    "A decisão solicitada não está disponível neste escopo.",
  ),
  decision_conflict: tr(
    "A decisão mudou desde a última leitura. Atualize o painel antes de salvar outra revisão.",
  ),
  decision_authorization_required: tr(
    "A gravação ou alteração de decisão exige confirmação humana explícita.",
  ),
  decision_purge_pending: tr(
    "A exclusão da decisão ficou pendente e precisa ser concluída antes de reabrir o conteúdo.",
  ),
  resume_stale: tr(
    "A leitura da retomada ficou obsoleta após a troca de projeto.",
  ),
  compiler_invalid_input: tr(
    "A compilação ou concessão F2 contém entrada inválida ou orçamento insuficiente para itens obrigatórios.",
  ),
  destination_unknown: tr(
    "Destino desconhecido; nenhuma concessão ou entrega de contexto pode ser autorizada.",
  ),
  destination_denied: tr(
    "Este destino não está autorizado ou exige confinamento estrito ainda bloqueado.",
  ),
  grant_invalid: tr(
    "O SessionGrant informado não corresponde ao escopo, sessão, manifesto ou operação.",
  ),
  grant_revoked: tr(
    "O SessionGrant foi revogado e não autoriza mais nenhuma leitura.",
  ),
  grant_expired: tr(
    "O SessionGrant expirou; emita uma nova concessão explícita.",
  ),
  handoff_invalid: tr(
    "O ContextPackage ou handoff falhou na validação de integridade ou escopo.",
  ),
  audit_unavailable: tr(
    "O registro de auditoria solicitado não está disponível neste escopo.",
  ),
  memory_invalid_input: tr(
    "Os parâmetros da operação de memória F3 são inválidos ou exigem confirmação humana explícita.",
  ),
  memory_not_found: tr(
    "O registro de memória, pin, proposta ou overlay solicitado não foi encontrado neste escopo.",
  ),
  memory_conflict: tr(
    "Conflito bitemporal ou transição de estado inválida na caixa de memória.",
  ),
  pin_quota_exceeded: tr(
    "A cota máxima do armazenamento CAS foi excedida; nenhum manifesto parcial foi publicado.",
  ),
  pin_protected: tr(
    "Este pin protege a última prova ativa vinculada e não pode ser liberado nem coletado.",
  ),
  purge_in_progress: tr(
    "Existe um expurgo em etapas pendente que precisa ser retomado.",
  ),
  export_denied: tr(
    "Exportação bloqueada pela política de restrição mais forte (item db_only, destino não autorizado ou segredo detectado).",
  ),
  export_exception_invalid: tr(
    "A exceção de exportação é inexistente ou não corresponde ao digest e destino exatos do lote.",
  ),
  overlay_race_detected: tr(
    "O worktree ou índice Git mudou durante a captura do Dirty Overlay (aborto OCC).",
  ),
  overlay_blob_missing: tr(
    "Um blob obrigatório do CAS para reconstruir o Dirty Overlay está ausente ou corrompido.",
  ),
  overlay_unsafe_target: tr(
    "O destino de reconstrução exige confirmação explícita e deve ficar fora de projetos e do catálogo.",
  ),
  planner_invalid_input: tr(
    "Os parâmetros de planejamento ou verificação F4 são inválidos.",
  ),
  planner_not_found: tr(
    "O plano, execução, diff ou verificador solicitado não foi encontrado neste escopo.",
  ),
  planner_drift_detected: tr(
    "A base Git ou o digest mudou desde o plano; refaça o Pre-Flight antes de executar.",
  ),
  planner_worktree_unavailable: tr(
    "A worktree dedicada não está disponível ou a execução ainda está ativa.",
  ),
  operation_grant_invalid: tr(
    "A concessão de operação é inválida, foi revogada ou não cobre este efeito.",
  ),
  operation_grant_expired: tr(
    "A concessão de operação expirou; emita uma nova concessão com confirmação humana.",
  ),
  execution_backend_blocked: tr(
    "Este backend ou perfil de privilégio está bloqueado pela política de isolamento LPAC.",
  ),
  execution_interrupted: tr(
    "A execução supervisionada foi interrompida e não será reexecutada automaticamente.",
  ),
  apply_not_approved: tr(
    "A aplicação local exige revisão aprovada, concessão apply_local e confirmação humana explícita.",
  ),
  apply_conflict_detected: tr(
    "Conflito ou falha parcial detectada na aplicação local (OCC); alterações do usuário foram preservadas.",
  ),
  verifier_approval_invalid: tr(
    "A aprovação do verificador é inexistente ou foi revogada automaticamente pela alteração do comando.",
  ),
  context_source_unavailable: tr(
    "A fonte preservada está indisponível ou não passou na verificação de integridade.",
  ),
  intelligence_invalid_input: tr(
    "Dados inválidos ou confirmação humana obrigatória ausente na operação F5.",
  ),
  intelligence_not_found: tr(
    "O registro solicitado da F5 (sessão, hipótese, avaliação ou agenda) não foi encontrado neste escopo.",
  ),
  arena_base_divergence: tr(
    "A base Git divergiu entre as worktrees da Arena; o ensaio comparativo foi invalidado.",
  ),
  arena_review_incomplete: tr(
    "A revisão pareada exige avaliar e pontuar explicitamente todas as hipóteses da Arena.",
  ),
  arena_session_invalidated: tr(
    "Esta sessão da Arena foi invalidada por divergência de base ou critérios e não pode ser concluída.",
  ),
  replay_invalid_range: tr(
    "Informe timestamps ISO válidos para validAt e knownAt ao consultar o Replay explicável.",
  ),
  learning_hypothesis_conflict: tr(
    "A transição solicitada para a hipótese simbólica conflita com o estado atual ou com o grupo concorrente.",
  ),
  adaptive_gate_rejected: tr(
    "A estratégia adaptativa não atingiu o corte held-out sem vazamentos/regressões e o baseline FTS5 foi mantido.",
  ),
  proactivity_opt_in_required: tr(
    "A ação proativa exige opt-in ativo, janela UTC permitida e modo app fechado desativado (disabled_deferred).",
  ),
  proactivity_schedule_conflict: tr(
    "Conflito de agenda ou execução duplicada na mesma janela proativa.",
  ),
};

export function errorMessage(error: unknown): string {
  return messages[
    error instanceof DesktopError ? error.code : "service_unavailable"
  ];
}
