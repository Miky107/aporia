//! Runs the API as the `aporia-node` sidecar: spawns it, waits for it to answer, restarts it with backoff,
//! and stops it when the app exits.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use tauri::async_runtime::Receiver;
use tauri::{AppHandle, Manager};
use tauri_plugin_shell::ShellExt;
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tokio::sync::watch;
use tokio::task::{JoinError, JoinHandle};
use tokio::time::{sleep, timeout};

use crate::health;
use crate::runtime::{Lifecycle, Plan, Session, Status};

/// Matches the externalBin declared in tauri.conf.json (`binaries/aporia-node`).
const SIDECAR_NAME: &str = "aporia-node";
const READY_TIMEOUT: Duration = Duration::from_secs(60);
const SHUTDOWN_GRACE: Duration = Duration::from_secs(5);
/// Bounds `stop`, which blocks the exit path: the grace period plus the forced kill.
const STOP_WAIT: Duration = Duration::from_secs(10);
const RESTART_MIN: Duration = Duration::from_secs(1);
const RESTART_MAX: Duration = Duration::from_secs(30);
/// A sidecar that stayed up this long counts as healthy, so the next crash restarts quickly.
const STABLE_UPTIME: Duration = Duration::from_secs(60);
/// The only parent environment variables the sidecar inherits. Everything else is dropped.
const INHERITED_ENV: &[&str] = &[
    "PATH", "HOME", "TMPDIR", "TMP", "TEMP", "LANG", "USER", "SYSTEMROOT",
];

/// Keeps the API running for the life of the app, and returns once it has been stopped.
pub async fn supervise(app: AppHandle, session: Arc<Session>, plan: Plan) {
    let mut backoff = RESTART_MIN;
    loop {
        let started = Instant::now();
        let reason = run_once(&app, &session, &plan).await;
        if !is_running(&session) {
            break;
        }
        if started.elapsed() >= STABLE_UPTIME {
            backoff = RESTART_MIN;
        }
        session.status.send_replace(Status::Starting);
        log::warn!("API sidecar stopped ({reason}); restarting in {}s", backoff.as_secs());
        wait_before_restart(&session, backoff).await;
        if !is_running(&session) {
            break;
        }
        backoff = (backoff * 2).min(RESTART_MAX);
    }
    session.lifecycle.send_replace(Lifecycle::Stopped);
}

/// Exit-path hook. Asks the supervisor to stop the sidecar, then waits, bounded by STOP_WAIT, for it to finish.
pub fn stop(app: &AppHandle) {
    let Some(session) = app.try_state::<Arc<Session>>() else {
        return;
    };
    if !is_running(&session) {
        return;
    }
    session.lifecycle.send_replace(Lifecycle::Stopping);
    let mut lifecycle = session.lifecycle.subscribe();
    tauri::async_runtime::block_on(async {
        let stopped = lifecycle.wait_for(|state| *state == Lifecycle::Stopped);
        let _ = timeout(STOP_WAIT, stopped).await;
    });
}

fn is_running(session: &Session) -> bool {
    *session.lifecycle.borrow() == Lifecycle::Running
}

async fn wait_before_restart(session: &Session, delay: Duration) {
    let mut lifecycle = session.lifecycle.subscribe();
    tokio::select! {
        () = sleep(delay) => {}
        () = wait_for_stop(&mut lifecycle) => {}
    }
}

async fn wait_for_stop(lifecycle: &mut watch::Receiver<Lifecycle>) {
    // An error means the sender is gone, which only happens while the app is being torn down.
    let _ = lifecycle.wait_for(|state| *state != Lifecycle::Running).await;
}

enum Ended {
    /// The process is already gone; only the log needs writing.
    Exited(String),
    /// The process is alive and has to be stopped.
    Terminate(String),
}

/// Runs one sidecar process until it exits or shutdown is requested. Returns a reason for the log.
async fn run_once(app: &AppHandle, session: &Session, plan: &Plan) -> String {
    let (mut events, child) = match spawn(app, plan) {
        Ok(spawned) => spawned,
        Err(reason) => return reason,
    };
    let mut probe = tokio::spawn(health::wait_ready(plan.port, READY_TIMEOUT));
    let mut lifecycle = session.lifecycle.subscribe();
    let ended = monitor(session, plan, &mut events, &mut probe, &mut lifecycle).await;
    probe.abort();
    match ended {
        Ended::Exited(reason) => reason,
        Ended::Terminate(reason) => shut_down(child, &mut events, reason).await,
    }
}

/// Handles sidecar output, the readiness probe and shutdown requests until the process ends.
async fn monitor(
    session: &Session,
    plan: &Plan,
    events: &mut Receiver<CommandEvent>,
    probe: &mut JoinHandle<Result<(), String>>,
    lifecycle: &mut watch::Receiver<Lifecycle>,
) -> Ended {
    let mut probe_pending = true;
    loop {
        tokio::select! {
            event = events.recv() => {
                if let Some(reason) = handle_event(event) {
                    return Ended::Exited(reason);
                }
            }
            outcome = &mut *probe, if probe_pending => {
                probe_pending = false;
                match probe_result(outcome) {
                    Ok(()) => {
                        session.status.send_replace(Status::Ready(plan.runtime_info()));
                        log::info!("API sidecar ready on 127.0.0.1:{}", plan.port);
                    }
                    Err(reason) => return Ended::Terminate(reason),
                }
            }
            () = wait_for_stop(lifecycle) => {
                return Ended::Terminate("shutdown requested".into());
            }
        }
    }
}

fn probe_result(outcome: Result<Result<(), String>, JoinError>) -> Result<(), String> {
    outcome.map_err(|e| format!("health probe task failed: {e}"))?
}

/// Logs one sidecar event. Returns a reason once the process has ended.
fn handle_event(event: Option<CommandEvent>) -> Option<String> {
    match event {
        Some(CommandEvent::Stdout(line)) => log::info!("api: {}", text(&line)),
        Some(CommandEvent::Stderr(line)) => log::warn!("api: {}", text(&line)),
        Some(CommandEvent::Error(message)) => log::error!("api: {message}"),
        Some(CommandEvent::Terminated(status)) => {
            return Some(format!("exited with code {:?}", status.code));
        }
        // CommandEvent is non_exhaustive: events added by a later plugin release are ignored, not fatal.
        Some(_) => {}
        None => return Some("event stream closed".into()),
    }
    None
}

fn text(line: &[u8]) -> String {
    String::from_utf8_lossy(line).trim_end().to_string()
}

/// Stops a live process: SIGTERM so apps/api can shut down gracefully, then a forced kill after the grace period.
async fn shut_down(child: CommandChild, events: &mut Receiver<CommandEvent>, reason: String) -> String {
    let signalled = request_termination(child.pid());
    let exited = signalled && timeout(SHUTDOWN_GRACE, wait_for_exit(events)).await.is_ok();
    if !exited {
        log::warn!("API sidecar is still running; forcing it to exit");
        let _ = tokio::task::spawn_blocking(move || child.kill()).await;
    }
    reason
}

async fn wait_for_exit(events: &mut Receiver<CommandEvent>) {
    while handle_event(events.recv().await).is_none() {}
}

/// Sends SIGTERM. Returns false when the signal could not be sent.
#[cfg(unix)]
fn request_termination(pid: u32) -> bool {
    // SAFETY: kill(2) takes a pid and a signal number and does not touch memory owned by this process.
    unsafe { libc::kill(pid as libc::pid_t, libc::SIGTERM) == 0 }
}

/// Windows has no SIGTERM for a process without a console, so the forced kill comes straight away.
#[cfg(not(unix))]
fn request_termination(_pid: u32) -> bool {
    false
}

fn spawn(app: &AppHandle, plan: &Plan) -> Result<(Receiver<CommandEvent>, CommandChild), String> {
    let (args, cwd) = launch_target(app)?;
    app.shell()
        .sidecar(SIDECAR_NAME)
        .map_err(|e| format!("sidecar {SIDECAR_NAME} is not bundled: {e}"))?
        .args(args)
        .current_dir(cwd)
        .env_clear()
        .envs(sidecar_env(plan))
        .envs(dev_origin_env(app))
        .spawn()
        .map_err(|e| format!("could not start the API sidecar: {e}"))
}

/// Node arguments and working directory. Development runs the TypeScript entry through tsx without the
/// repository `.env`: its server settings (vault key ids, database URL) belong to `pnpm dev`, not to the desktop.
/// Release runs the bundle that `bundle-api` produces.
fn launch_target(app: &AppHandle) -> Result<(Vec<String>, PathBuf), String> {
    if cfg!(debug_assertions) {
        let api_dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("api")
            .canonicalize()
            .map_err(|e| format!("apps/api not found: {e}"))?;
        let args = ["--import", "tsx", "src/main.ts"]
            .map(String::from)
            .to_vec();
        return Ok((args, api_dir));
    }
    let resources = app
        .path()
        .resource_dir()
        .map_err(|e| format!("resource directory: {e}"))?;
    let entry = resources.join("server").join("api").join("main.mjs");
    Ok((vec![entry.to_string_lossy().into_owned()], resources))
}

/// Debug builds load the webview from the dev server, whose origin the API's CORS must admit. Release passes nothing.
fn dev_origin_env(app: &AppHandle) -> Vec<(String, String)> {
    if !cfg!(debug_assertions) {
        return Vec::new();
    }
    app.config()
        .build
        .dev_url
        .as_ref()
        .map(|url| url.origin().ascii_serialization())
        .map(|origin| vec![("APORIA_DESKTOP_DEV_ORIGIN".to_string(), origin)])
        .unwrap_or_default()
}

/// The runtime contract for apps/api. `PORT` and `METRICS_*` are what apps/api reads today; the APORIA_* names
/// are the desktop contract. Both must agree until the API reads the desktop names directly.
fn sidecar_env(plan: &Plan) -> Vec<(String, String)> {
    let mut env: Vec<(String, String)> = INHERITED_ENV
        .iter()
        .filter_map(|name| std::env::var(name).ok().map(|value| ((*name).to_string(), value)))
        .collect();
    let contract = [
        ("APORIA_RUNTIME", "desktop".to_string()),
        ("APORIA_HOST", "127.0.0.1".to_string()),
        ("APORIA_PORT", plan.port.to_string()),
        ("PORT", plan.port.to_string()),
        ("METRICS_HOST", "127.0.0.1".to_string()),
        ("METRICS_PORT", plan.metrics_port.to_string()),
        ("APORIA_LOOPBACK_TOKEN", plan.token.clone()),
        ("APORIA_DATA_DIR", plan.data_dir.to_string_lossy().into_owned()),
        ("APORIA_PERSISTENCE", "pglite".to_string()),
        ("APORIA_VAULT_KEYS", plan.vault_keys.clone()),
        // NODE_ENV=production makes apps/api require auth and SMTP secrets that the desktop does not provide.
        ("NODE_ENV", "development".to_string()),
    ];
    env.extend(contract.into_iter().map(|(name, value)| (name.to_string(), value)));
    env
}
