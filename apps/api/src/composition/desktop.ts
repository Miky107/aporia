import type { AppDeps } from "../app.js";
import type { AppConfig } from "../config.js";
import { desktopGuards } from "../http/desktop/loopback.js";

/**
 * The app settings that follow the runtime profile (ADR-046). Hosted only reports its profile on /health. Desktop also
 * turns on the loopback guards, so it refuses to start without the per-launch token.
 */
export function runtimeAppDeps(
  config: Pick<
    AppConfig,
    "runtime" | "APORIA_PERSISTENCE" | "APORIA_LOOPBACK_TOKEN" | "APORIA_DESKTOP_DEV_ORIGIN"
  >,
): Pick<AppDeps, "health" | "desktop"> {
  const health = { runtime: config.runtime, persistence: config.APORIA_PERSISTENCE };
  if (config.runtime !== "desktop") return { health };
  if (config.APORIA_LOOPBACK_TOKEN === undefined) {
    throw new Error("APORIA_LOOPBACK_TOKEN is required when APORIA_RUNTIME=desktop");
  }
  const devOrigins =
    config.APORIA_DESKTOP_DEV_ORIGIN === undefined ? [] : [config.APORIA_DESKTOP_DEV_ORIGIN];
  return { health, desktop: desktopGuards(config.APORIA_LOOPBACK_TOKEN, devOrigins) };
}
