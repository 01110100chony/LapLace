fn main() {
    let commands = tauri_build::AppManifest::new().commands(&[
        "service_health",
        "workspace_list",
        "workspace_add_local",
        "clone_start",
        "clone_status",
        "clone_cancel",
        "project_select",
        "project_inspect",
        "project_relocate",
        "context_browse",
        "context_capture",
        "context_list",
        "context_get",
        "context_validate",
        "context_index_status",
        "context_index",
        "context_search",
        "context_source_preview",
        "codex_request",
        "task_request",
        "working_request",
        "studio_create_worktree",
        "resume_request",
        "compiler_request",
        "memory_request",
        "planner_request",
        "intelligence_request",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands))
        .expect("falha ao configurar o host Tauri");
}
