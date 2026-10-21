import type {
  ModelEntry,
  ModelProvider,
  ModelRequest,
  ProviderEvent,
  RuntimeError,
} from "@aporia/model-runtime";
import type { CredentialStatus, StoredCredential } from "../../ports/credential-vault.js";
import type { TierSource } from "./tier-options.js";
import { buildUserCatalog, routesOf, type UserCatalog } from "./user-catalog.js";

export type TestStatus = Exclude<CredentialStatus, "untested">;

export interface ConnectionTestResult {
  readonly status: TestStatus;
  /** Provider model id the verdict is about: the first one that failed, or the last one probed. */
  readonly model: string;
}

/** Builds the model-runtime providers of a learner catalog (the aisdk adapters in production, scripted ones in tests). */
export type ProvidersFor = (catalog: UserCatalog) => ReadonlyMap<string, ModelProvider>;

export interface ConnectionProber {
  /** Undefined when the connection has no text model to probe (a speech provider, or no model for any tier). */
  probe(credential: StoredCredential): Promise<ConnectionTestResult | undefined>;
}

export interface ConnectionProberDeps {
  readonly source: TierSource;
  readonly providersFor: ProvidersFor;
  readonly timeoutMs?: number;
}

const PROBE_TIMEOUT_MS = 15_000;
const PROBE_MAX_OUTPUT_TOKENS = 32;
/** Lowercase needles of "this model does not exist" across providers that answer 400 instead of 404. */
const MODEL_MISSING = [
  "model not found",
  "does not exist",
  "not a valid model",
  "unknown model",
  "no such model",
  "is not found",
  "model_not_found",
];
const NETWORK_KINDS: ReadonlySet<string> = new Set(["network", "timeout", "stall"]);

function probeRequest(model: ModelEntry): ModelRequest {
  return {
    model: { modelId: model.id, providerModelId: model.providerModelId },
    system: [{ text: "Reply with the single word: ok", cache: false }],
    messages: [{ role: "user", text: "ping" }],
    output: { kind: "text" },
    maxOutputTokens: PROBE_MAX_OUTPUT_TOKENS,
    reasoning: "default",
  };
}

const modelMissing = (message: string): boolean => {
  const lower = message.toLowerCase();
  return MODEL_MISSING.some((needle) => lower.includes(needle));
};

export function statusOfError(error: RuntimeError, timedOut: boolean): TestStatus {
  if (error.kind === "auth") return "auth_error";
  if (error.kind === "quota") return "quota";
  if (error.status === 404 || modelMissing(error.message)) return "model_not_found";
  if (NETWORK_KINDS.has(error.kind) || (error.kind === "aborted" && timedOut)) return "network";
  return "error";
}

/** Any output, or a finish the provider chose, proves the key and the model; the first one decides. */
export function statusOfEvent(event: ProviderEvent, timedOut: boolean): TestStatus | undefined {
  switch (event.type) {
    case "text-delta":
    case "json-delta":
    case "reasoning-delta":
      return "ok";
    case "finish":
      if (event.reason !== "aborted") return "ok";
      return timedOut ? "network" : "error";
    case "error":
      return statusOfError(event.error, timedOut);
    default:
      return undefined;
  }
}

async function probeModel(
  provider: ModelProvider,
  model: ModelEntry,
  timeoutMs: number,
): Promise<TestStatus> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const stop = new AbortController();
  try {
    for await (const event of provider.stream(
      probeRequest(model),
      AbortSignal.any([timeout, stop.signal]),
    )) {
      const status = statusOfEvent(event, timeout.aborted);
      if (status !== undefined) return status;
    }
    return timeout.aborted ? "network" : "error";
  } catch {
    return timeout.aborted ? "network" : "error";
  } finally {
    stop.abort();
  }
}

/** The connection's distinct effective models, at most one per tier, cheapest tier first. */
function modelsToProbe(catalog: UserCatalog): readonly ModelEntry[] {
  const ids = new Set(
    Object.values(catalog.catalog.tiers).flatMap((lists) => lists?.["cloud"] ?? []),
  );
  return catalog.catalog.models.filter((model) => ids.has(model.id));
}

/**
 * A minimal real call per distinct tier model (one short completion each) through the same adapters tasks use. Stops at
 * the first failure so a bad key costs one request. The key is never logged; errors become statuses only.
 */
export function createConnectionProber(deps: ConnectionProberDeps): ConnectionProber {
  const timeoutMs = deps.timeoutMs ?? PROBE_TIMEOUT_MS;
  return {
    probe: async (credential) => {
      const routes = routesOf(deps.source, [{ ...credential, status: "untested" }]);
      const catalog = buildUserCatalog(deps.source, routes);
      const route = routes[0];
      const provider =
        route === undefined ? undefined : deps.providersFor(catalog).get(route.provider.id);
      const models = modelsToProbe(catalog);
      if (provider === undefined || models.length === 0) return undefined;
      let result: ConnectionTestResult | undefined;
      for (const model of models) {
        result = {
          status: await probeModel(provider, model, timeoutMs),
          model: model.providerModelId,
        };
        if (result.status !== "ok") return result;
      }
      return result;
    },
  };
}
