fn main() {
    // Declaring the app's commands makes each one a permission (`allow-aporia-runtime`) that capabilities must grant
    // explicitly. Without a manifest, every window could call every command.
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&["aporia_runtime"]),
        ),
    )
    .expect("failed to run tauri-build");
}
