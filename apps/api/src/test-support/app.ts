import type { AgentGateway } from "@aporia/agent-gateway";
import type { DbDriver } from "@aporia/db";
import type { ModelProvider, ModelRuntime } from "@aporia/model-runtime";
import type { Hono } from "hono";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import { composeRoot, type Root, type RootOverrides } from "../composition/index.js";
import { loadConfig, type EnvSource } from "../config.js";
import type { AppEnv } from "../http/env.js";
import {
  createRecordingEmailSender,
  type RecordingEmailSender,
} from "../infrastructure/email/recording-sender.js";
import type { HostResolver } from "../infrastructure/net/host-resolver.js";
import type { Logger } from "../ports/observability.js";
import type { Metrics } from "../ports/metrics.js";
import type { Persistence } from "../ports/persistence.js";
import type { SpeechPort } from "../ports/speech.js";
import { BYOK_TEST_PROVIDERS } from "./byok-providers.js";
import { registerHarness } from "./tokens.js";
import { createScriptedRuntime } from "./scripted-runtime.js";

export interface TestAppOptions {
  readonly env?: EnvSource;
  readonly runtime?: ModelRuntime;
  readonly resolveHost?: HostResolver;
  readonly metrics?: Metrics;
  readonly speech?: SpeechPort | undefined;
  readonly logger?: Logger | undefined;
  /** Replaces the network for the Google and GitHub clients, for example with the fake identity provider. */
  readonly oauthFetch?: typeof fetch | undefined;
  /** Shares a store with the test, for example to seed moments the scripted runtime cannot produce. */
  readonly persistence?: Persistence | undefined;
  /** An already opened driver, for example PGlite from openDatabase. Stores are built over it, as in production. */
  readonly database?: DbDriver | undefined;
  /** Providers behind learner (BYOK) connections. Defaults to ones that answer "ok" without the network. */
  readonly providers?: ReadonlyMap<string, ModelProvider> | undefined;
  /** The gateway behind the desktop coding agents. Only read on the desktop runtime. */
  readonly agentGateway?: AgentGateway | undefined;
}

export interface TestApp {
  readonly app: Hono<AppEnv>;
  readonly root: Root;
  /** Every verification, reset and OAuth-related message the app sends in this test. */
  readonly email: RecordingEmailSender;
}

// NODE_ENV=test keeps the __Host- secure cookie policy; development would pick the loopback one (http/cookies.ts).
const BASE_ENV: EnvSource = {
  NODE_ENV: "test",
  APORIA_PERSISTENCE: "memory",
  APORIA_PROFILE: "default",
  APORIA_STREAM_HEARTBEAT_MS: "100",
};

/** The default APORIA_WEB_ORIGIN. Unsafe requests that carry no bearer token must name it to pass the CSRF guard. */
export const TEST_WEB_ORIGIN = "http://localhost:5173";

/** The options the test names, passed on as root overrides. Unnamed ones are left out so the root keeps its defaults. */
function namedOverrides(options: TestAppOptions): Partial<RootOverrides> {
  return {
    ...(options.resolveHost === undefined ? {} : { resolveHost: options.resolveHost }),
    ...(options.metrics === undefined ? {} : { metrics: options.metrics }),
    ...(options.speech === undefined ? {} : { speech: options.speech }),
    ...(options.oauthFetch === undefined ? {} : { oauthFetch: options.oauthFetch }),
    ...(options.persistence === undefined ? {} : { persistence: options.persistence }),
    ...(options.database === undefined ? {} : { database: options.database }),
    ...(options.agentGateway === undefined ? {} : { agentGateway: options.agentGateway }),
  };
}

/** The real composition root on memory persistence and a scripted runtime: the same graph production builds. */
export function createTestApp(options: TestAppOptions = {}): TestApp {
  const env = { ...BASE_ENV, ...options.env };
  const email = createRecordingEmailSender();
  const root = composeRoot(loadConfig(env), env, {
    logger: options.logger ?? silentLogger,
    runtime: options.runtime ?? createScriptedRuntime().runtime,
    providers: options.providers ?? BYOK_TEST_PROVIDERS,
    email,
    ...namedOverrides(options),
  });
  registerHarness(root.app, { auth: root.auth, email });
  return { app: root.app, root, email };
}
