//! Aporia desktop shell (ADR-046): a Tauri v2 window over the web UI, with the API running as a loopback sidecar.

mod health;
mod port;
mod runtime;
mod sidecar;
mod vault;

use std::sync::Arc;

use tauri::{Manager, RunEvent};
use tauri_plugin_log::{Target, TargetKind};

pub fn run() {
    let app = tauri::Builder::default()
        // Must be registered first. A second launch hands its arguments to this instance and exits.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(
            tauri_plugin_log::Builder::new()
                .targets([
                    Target::new(TargetKind::Stdout),
                    Target::new(TargetKind::LogDir {
                        file_name: Some("aporia-desktop".into()),
                    }),
                ])
                .build(),
        )
        // The shell plugin spawns the sidecar from Rust. The webview gets no shell permission.
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![runtime::aporia_runtime])
        .setup(|app| {
            let handle = app.handle().clone();
            let (session, launch) = runtime::bootstrap(&handle);
            app.manage(Arc::clone(&session));
            if let Some(launch) = launch {
                tauri::async_runtime::spawn(sidecar::supervise(handle, session, launch));
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build the Aporia desktop shell");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            sidecar::stop(app_handle);
        }
    });
}
