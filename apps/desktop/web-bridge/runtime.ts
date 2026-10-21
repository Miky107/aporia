/**
 * Desktop runtime handshake for the web app. Inside the Tauri shell the Rust side starts the local API on 127.0.0.1
 * and hands the webview its base URL plus a per-launch bearer token through the `aporia_runtime` command.
 *
 * The token travels only in that command result. Keep it in memory: never put it in a URL, a cookie or storage.
 */

export interface DesktopRuntime {
  /** Base URL of the loopback API, for example http://127.0.0.1:53124 (no trailing slash). */
  readonly apiBaseUrl: string;
  /** Random 256-bit bearer token for this launch. */
  readonly token: string;
}

/** Must match the command listed in `app_manifest` in src-tauri/build.rs. */
export const DESKTOP_RUNTIME_COMMAND = "aporia_runtime";

/** True when the Tauri IPC bridge is injected into this page. */
export function isTauriShell(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * Resolves the desktop runtime, or null outside the Tauri shell (browser and hosted deployments). Rejects when the
 * shell is present but the API could not start, so the caller can show the reason.
 */
export async function getDesktopRuntime(): Promise<DesktopRuntime | null> {
  if (!isTauriShell()) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<DesktopRuntime>(DESKTOP_RUNTIME_COMMAND);
}
