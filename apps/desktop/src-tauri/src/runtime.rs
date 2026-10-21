//! Desktop runtime state, shared by the sidecar supervisor and the `aporia_runtime` command.

use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tokio::sync::watch;
use tokio::time::timeout;

use crate::{port, vault};

/// How long `aporia_runtime` waits for the API. It covers the sidecar's own readiness timeout plus one restart.
const RUNTIME_WAIT: Duration = Duration::from_secs(90);

/// What the webview needs to reach the API. The token travels only through this command, never in a URL.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeInfo {
    pub api_base_url: String,
    pub token: String,
}

pub enum Status {
    Starting,
    Ready(RuntimeInfo),
    Failed(String),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Lifecycle {
    Running,
    Stopping,
    Stopped,
}

/// Everything the supervisor needs to start the API. It holds the token and the vault key, so it has no Debug derive.
pub struct Plan {
    pub port: u16,
    pub metrics_port: u16,
    pub token: String,
    pub vault_keys: String,
    pub data_dir: PathBuf,
}

impl Plan {
    pub fn runtime_info(&self) -> RuntimeInfo {
        RuntimeInfo {
            api_base_url: format!("http://127.0.0.1:{}", self.port),
            token: self.token.clone(),
        }
    }
}

pub struct Session {
    pub status: watch::Sender<Status>,
    pub lifecycle: watch::Sender<Lifecycle>,
}

impl Session {
    fn new(lifecycle: Lifecycle) -> Arc<Self> {
        let (status, _) = watch::channel(Status::Starting);
        let (lifecycle, _) = watch::channel(lifecycle);
        Arc::new(Self { status, lifecycle })
    }
}

/// Builds the session and, when possible, the sidecar plan. A failure is recorded as `Failed`,
/// so the webview receives the reason instead of waiting forever.
pub fn bootstrap(app: &AppHandle) -> (Arc<Session>, Option<Plan>) {
    match build_plan(app) {
        Ok(plan) => (Session::new(Lifecycle::Running), Some(plan)),
        Err(reason) => {
            log::error!("desktop runtime unavailable: {reason}");
            let session = Session::new(Lifecycle::Stopped);
            session.status.send_replace(Status::Failed(reason));
            (session, None)
        }
    }
}

fn build_plan(app: &AppHandle) -> Result<Plan, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app data directory: {e}"))?;
    std::fs::create_dir_all(&data_dir)
        .map_err(|e| format!("create {}: {e}", data_dir.display()))?;
    let (port, metrics_port) = port::free_loopback_ports()?;
    Ok(Plan {
        port,
        metrics_port,
        token: port::random_token()?,
        vault_keys: vault::desktop_vault_keys(&data_dir)?,
        data_dir,
    })
}

/// Returns the API address and token once the sidecar answers, or the reason it cannot start.
#[tauri::command]
pub async fn aporia_runtime(session: State<'_, Arc<Session>>) -> Result<RuntimeInfo, String> {
    let mut status = session.status.subscribe();
    let settled = timeout(
        RUNTIME_WAIT,
        status.wait_for(|state| !matches!(state, Status::Starting)),
    )
    .await;
    let Ok(Ok(state)) = settled else {
        return Err("the Aporia API did not become ready in time".into());
    };
    match &*state {
        Status::Ready(info) => Ok(info.clone()),
        Status::Failed(reason) => Err(reason.clone()),
        Status::Starting => Err("the Aporia API is still starting".into()),
    }
}
