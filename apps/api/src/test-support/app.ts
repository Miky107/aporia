import type { ModelRuntime } from "@aporia/model-runtime";
import type { Hono } from "hono";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import { composeRoot, type Root } from "../composition/index.js";
import { loadConfig, type EnvSource } from "../config.js";
import type { AppEnv } from "../http/env.js";
import type { HostResolver } from "../infrastructure/net/host-resolver.js";
import { createScriptedRuntime } from "./scripted-runtime.js";

export interface TestAppOptions {
  readonly env?: EnvSource;
  readonly runtime?: ModelRuntime;
  readonly resolveHost?: HostResolver;
}

export interface TestApp {
  readonly app: Hono<AppEnv>;
  readonly root: Root;
}

const BASE_ENV: EnvSource = { APORIA_PERSISTENCE: "memory", APORIA_PROFILE: "default", APORIA_STREAM_HEARTBEAT_MS: "100" };

/** The real composition root on memory persistence and a scripted runtime: the same graph production builds. */
export function createTestApp(options: TestAppOptions = {}): TestApp {
  const env = { ...BASE_ENV, ...options.env };
  const root = composeRoot(loadConfig(env), env, {
    logger: silentLogger,
    runtime: options.runtime ?? createScriptedRuntime().runtime,
    ...(options.resolveHost === undefined ? {} : { resolveHost: options.resolveHost }),
  });
  return { app: root.app, root };
}
