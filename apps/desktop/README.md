# @aporia/desktop

Tauri v2 shell for Aporia. The window loads the web UI, and the API runs as a Node sidecar on loopback, with a
per-launch token. The app is local-first: PGlite data and the BYOK vault master key live in the app data directory.
Launching never asks for keychain access.

## Prerequisites

- Rust 1.90 or later (`rustc -V`), with the platform toolchain (Xcode Command Line Tools on macOS).
- Node 22.9 or later. The dev sidecar runs `node --env-file-if-exists`, which needs 22.9.
- pnpm, and `pnpm install` at the repository root. The lockfile includes the `apps/desktop` importer.

## Run in development

```bash
pnpm install
pnpm --filter @aporia/desktop dev
```

`dev` writes the sidecar wrapper (`src-tauri/binaries/aporia-node-<triple>`) and runs `tauri dev`.
`tauri dev` starts the web dev server through `beforeDevCommand` (Vite on http://localhost:5173). The shell then
starts the API from source: `node --env-file-if-exists=../../.env --import tsx src/main.ts` in `apps/api`.

Other scripts:

- `pnpm --filter @aporia/desktop check`: writes the wrapper and runs `cargo check`.
- `pnpm --filter @aporia/desktop typecheck`: typechecks `web-bridge/`.
- `pnpm --filter @aporia/desktop bundle-api`: builds the release API bundle (see below).
- `pnpm --filter @aporia/desktop build`: release build. Not yet verified end to end.

## Architecture

| File                                          | Role                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `src-tauri/src/lib.rs`                        | Builds the app: plugins (single-instance, log, shell, notification), command registration, setup, exit hook. |
| `src-tauri/src/runtime.rs`                    | Plan for one launch (ports, token, vault keys, data dir), session state, the `aporia_runtime` command.       |
| `src-tauri/src/sidecar.rs`                    | Spawns the API, waits for readiness, restarts with backoff, stops it on exit.                                |
| `src-tauri/src/health.rs`                     | Readiness probe: raw HTTP over loopback. Any status below 500 counts as up.                                  |
| `src-tauri/src/port.rs`                       | Free loopback ports and the random token (32 bytes, hex).                                                    |
| `src-tauri/src/vault.rs`                      | Vault master key in `<app data>/secrets/vault-master-key` (directory 0700, file 0600).                       |
| `src-tauri/capabilities/main-capability.json` | Webview permissions: `allow-aporia-runtime` and `notification:default`. No shell or fs.                      |
| `src-tauri/tauri.release.json`                | Release-only overlay: bundles `dist/server` and `dist/migrations` as resources.                              |
| `web-bridge/runtime.ts`                       | `getDesktopRuntime()`: `{apiBaseUrl, token}` inside the shell, `null` in a browser.                          |
| `scripts/prepare-sidecar.mjs`                 | Places the Node binary where Tauri expects the `aporia-node` sidecar.                                        |
| `scripts/bundle-api.mjs`                      | esbuild bundle of `apps/api` plus the external packages and PGlite assets.                                   |

Startup: the shell picks two free loopback ports (API, metrics) and a token, then starts the sidecar. `aporia_runtime`
waits up to 90 seconds for readiness and returns `{apiBaseUrl, token}`. The token is never placed in a URL. Each
restart reuses the same ports and token. The sidecar gets a copy of the token and the vault keys, and gets nothing else
from the parent environment except a short allowlist (`PATH`, `HOME`, temp directories, locale).

## Sidecar contract

| Variable                        | Value                         | Status in `apps/api`                                                                   |
| ------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------- |
| `APORIA_RUNTIME`                | `desktop`                     | Not read yet.                                                                          |
| `APORIA_HOST`                   | `127.0.0.1`                   | Not read yet. The API binds all interfaces.                                            |
| `APORIA_PORT`                   | free port                     | Not read yet.                                                                          |
| `PORT`                          | same as `APORIA_PORT`         | Read by the API today.                                                                 |
| `METRICS_HOST` / `METRICS_PORT` | `127.0.0.1` / free port       | Read by the API.                                                                       |
| `APORIA_LOOPBACK_TOKEN`         | per-launch token              | Not read yet. Nothing enforces it.                                                     |
| `APORIA_DATA_DIR`               | app data directory            | Not read yet.                                                                          |
| `APORIA_PERSISTENCE`            | `pglite`                      | Rejected today: the config accepts only `memory` or `db`.                              |
| `APORIA_VAULT_KEYS`             | `desktop-1:<base64 32 bytes>` | Read by the API.                                                                       |
| `NODE_ENV`                      | `development`                 | Set on purpose. `production` requires auth and SMTP secrets the desktop does not have. |

## Vault master key

The first launch generates 32 random bytes, writes them to `<app data>/secrets/vault-master-key` with an exclusive
create (directory 0700, file 0600), and passes them as `APORIA_VAULT_KEYS`. Later launches read the file back. A
malformed file fails startup and is never overwritten. Deleting the file makes stored BYOK provider keys
unrecoverable.

## API bundle and release sidecar

`bundle-api` writes this layout (the same one `tauri.release.json` maps into the app resources):

```
dist/server/api/main.mjs        bundled API (ESM, node22)
dist/server/api/node_modules/   external packages: @node-rs/argon2 (native), pdfjs-dist
dist/server/api/pglite.*        PGlite WASM and data, loaded relative to the bundle
dist/migrations/                packages/db migrations
```

The bundle sits two directories below `dist/`, because `packages/db` resolves its migrations with
`new URL("../../migrations", import.meta.url)`.

Verified: the bundle boots in memory mode, listens on the requested port, answers HTTP, and exits on SIGTERM.

Release plan (not finished):

1. Build a self-contained Node binary for each target and pass it as `APORIA_SIDECAR_NODE`. Homebrew and other
   package-manager builds link libnode dynamically and cannot be copied. `prepare-sidecar.mjs --release` refuses to
   run without it.
2. Run `pnpm --filter @aporia/desktop build`. It writes the sidecar, runs `bundle-api`, and runs
   `tauri build --config src-tauri/tauri.release.json`. The `--config` path is assumed to resolve from `apps/desktop`,
   which must be checked on the first real build.
3. Node SEA was considered and set aside for now. It needs a single CommonJS entry, and the native addon and the PGlite
   WASM files do not fit in one executable, so the bundle plus a Node binary is the first option.

## Open issues

- Signing and notarization (macOS), Authenticode (Windows): not configured.
- Updater: not added. Updater keys and the plugin are still to do. `createUpdaterArtifacts` is `false`.
- Icons under `src-tauri/icons` are placeholders (an indigo circle). Replace them before any release.
- API gaps (apps/api is outside this change): reads `PORT` instead of `APORIA_PORT`; ignores `APORIA_HOST`,
  `APORIA_RUNTIME`, `APORIA_LOOPBACK_TOKEN` and `APORIA_DATA_DIR`; rejects `APORIA_PERSISTENCE=pglite`; still requires
  `DATABASE_URL` in memory mode; logs a `DATABASE_URL` ECONNREFUSED error when the placeholder is used; has no `/health`
  route; does not exit when its stdin closes; does not enforce a loopback token; has no CORS entry for the Tauri origin.
- PGlite asset loading is not verified end to end, because the API rejects `pglite` today.
- `@napi-rs/canvas` is missing from the bundle, so PDF rendering warns. Text extraction is not checked.
- `NODE_ENV=development` is set even in release builds.
- Windows has no SIGTERM path, so shutdown is a forced kill.
- The token and vault key travel in environment variables, which same-user `ps` can read.
- If Tauri is killed with SIGKILL, the sidecar can be orphaned.
- The ports are picked once per session and reused across restarts, so another process can take them in between.
- Linux needs a Secret Service provider, and startup fails without one (there is no ephemeral fallback).
- Root `pnpm build` (turbo) now includes this package's `build`, which needs Rust and `APORIA_SIDECAR_NODE`. This is a
  CI decision for the team.
- `APORIA_PROFILE` and `APORIA_RUNTIME` are easy to confuse. The ADR calls this out.
