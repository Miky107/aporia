import type { Context } from "hono";
import type { AppConfig, Runtime } from "../config.js";
import type { AppEnv } from "./env.js";

/** What GET /health reports about the running process. It carries no learner data (contracts/openapi.yaml). */
export interface HealthInfo {
  readonly runtime: Runtime;
  readonly persistence: AppConfig["APORIA_PERSISTENCE"];
}

/** The report when no runtime was configured: hosted, in-memory, which is how the test harness runs. */
export const DEFAULT_HEALTH: HealthInfo = { runtime: "hosted", persistence: "memory" };

/** Unauthenticated liveness for the desktop shell's readiness probe. Mounted at the origin root, outside /v1. */
export function healthHandler(info: HealthInfo): (c: Context<AppEnv>) => Response {
  return (c) => c.json({ ok: true, runtime: info.runtime, persistence: info.persistence });
}
