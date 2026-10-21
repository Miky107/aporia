import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AGENT_IDS,
  type AgentAvailability,
  type AgentEvent,
  type AgentGateway,
  type AgentId,
  createAgentGateway,
  GatewayError,
} from "@aporia/agent-gateway";
import type { AgentStatus } from "@aporia/core/generated";
import {
  type ModelCatalog,
  type ModelProvider,
  systemClock,
  timeoutScaleOf,
} from "@aporia/model-runtime";
import {
  AGENT_PROVIDER_ID,
  type AgentBackend,
  type AgentBackendEvent,
  AgentBackendError,
  createAgentProvider,
} from "@aporia/model-runtime/agent";
import type { AgentDirectory } from "../application/agents.js";
import type { Clock } from "../ports/runtime.js";

/** Detection results are reused for this long; the gateway probes PATH and each CLI version. */
const DETECTION_TTL_MS = 60_000;

/**
 * Context window and output ceiling of the agent models. The gateway reports neither, so these are conservative
 * placeholders until measured. Trimming starts earlier than the real limit, which costs context, not correctness.
 */
const AGENT_CONTEXT_WINDOW = 64_000;
const AGENT_MAX_OUTPUT = 8_000;
/** Rough first-token latency of a fresh agent session (process start plus session setup). */
const AGENT_P50_FIRST_TOKEN_MS = 5_000;
/**
 * Turn and call timeouts are sized for hosted APIs (first token well under a second). An agent session starts a CLI
 * and streams through it, so a catalog that can route to agents stretches every timeout by at least this factor.
 */
const AGENT_TIMEOUT_SCALE = 10;

const isAgentId = (value: string): value is AgentId =>
  (AGENT_IDS as readonly string[]).includes(value);

function toBackendError(error: unknown): AgentBackendError {
  if (error instanceof GatewayError) return new AgentBackendError(error.code, error.message);
  return new AgentBackendError(
    "agent_error",
    error instanceof Error ? error.message : String(error),
  );
}

/** Maps one gateway event to the adapter's vocabulary. Tool, plan and permission updates count as activity. */
function toBackendEvent(event: AgentEvent): AgentBackendEvent {
  switch (event.type) {
    case "message_chunk":
      return { type: "message", text: event.text };
    case "thought_chunk":
      return { type: "activity", chars: event.text.length };
    case "done":
      return { type: "done", stopReason: event.stopReason };
    case "error":
      return { type: "error", code: event.code, message: event.message };
    default:
      return { type: "activity", chars: 0 };
  }
}

/** Gateway failures during a turn become an `error` event, so the adapter sees one vocabulary. */
async function* promptEvents(
  gateway: AgentGateway,
  sessionId: string,
  text: string,
  signal: AbortSignal,
): AsyncGenerator<AgentBackendEvent> {
  try {
    for await (const event of gateway.prompt(sessionId, text, { signal })) {
      yield toBackendEvent(event);
    }
  } catch (error) {
    const mapped = toBackendError(error);
    yield { type: "error", code: mapped.code, message: mapped.message };
  }
}

export interface GatewayBackendOptions {
  readonly gateway: AgentGateway;
  /** The folder agents run in. Its grant is the only folder an agent may read. */
  readonly workspace: () => Promise<string>;
}

/** Adapts the agent gateway to the port model-runtime owns. Session grants cover the workspace folder only. */
export function createGatewayBackend(options: GatewayBackendOptions): AgentBackend {
  const { gateway, workspace } = options;
  return {
    async startSession({ agentId }) {
      if (!isAgentId(agentId))
        throw new AgentBackendError("unknown_agent", `unknown agent ${agentId}`);
      try {
        const cwd = await workspace();
        const started = await gateway.startSession({
          agentId,
          cwd,
          grants: { readFolders: [cwd] },
        });
        return started.sessionId;
      } catch (error) {
        throw toBackendError(error);
      }
    },
    prompt: (sessionId, text, signal) => promptEvents(gateway, sessionId, text, signal),
    cancel: (sessionId) => gateway.cancel(sessionId),
    close: (sessionId) => gateway.close(sessionId),
  };
}

export interface ScratchWorkspace {
  /** The folder, created on first use. Nothing the user owns is inside it. */
  readonly path: () => Promise<string>;
  /** Removes the folder if it was ever created. */
  readonly remove: () => Promise<void>;
}

export function scratchWorkspace(): ScratchWorkspace {
  let dir: Promise<string> | undefined;
  return {
    path: () => {
      dir ??= mkdtemp(join(tmpdir(), "aporia-agent-"));
      return dir;
    },
    remove: async () => {
      if (dir !== undefined) await rm(await dir, { recursive: true, force: true });
    },
  };
}

function toStatus(item: AgentAvailability): AgentStatus {
  return {
    id: item.agentId,
    name: item.label,
    available: item.available,
    ...(item.transport === undefined ? {} : { transport: item.transport }),
    ...(item.version === undefined ? {} : { version: item.version }),
    ...(item.installHint === undefined ? {} : { installHint: item.installHint }),
  };
}

/** Detection with a short cache. A failed probe is not cached, so the next call tries again. */
export function createAgentDirectory(
  gateway: AgentGateway,
  now: () => number = Date.now,
): AgentDirectory {
  let cached: { readonly at: number; readonly items: Promise<readonly AgentStatus[]> } | undefined;
  return {
    list() {
      if (cached === undefined || now() - cached.at >= DETECTION_TTL_MS) {
        const items = gateway.detect().then((found) => found.map(toStatus));
        cached = { at: now(), items };
        items.catch(() => {
          cached = undefined;
        });
      }
      return cached.items;
    },
  };
}

function agentModel(agentId: AgentId): ModelCatalog["models"][number] {
  return {
    id: `agent-${agentId}`,
    provider: AGENT_PROVIDER_ID,
    providerModelId: agentId,
    capabilities: ["text_reasoning", "structured_output"],
    costTier: "intermediate",
    contextWindow: AGENT_CONTEXT_WINDOW,
    privacy: "cloud",
    features: {
      structuredOutput: { jsonSchema: "none", jsonObject: true },
      tools: { calling: false, forcedChoice: false },
      reasoning: { mode: "none", controllable: false, format: "channel" },
      promptCache: { kind: "none", maxMarkers: 0, minPrefixTokens: 0 },
      streaming: { usageInStream: false },
      maxOutputTokens: AGENT_MAX_OUTPUT,
      p50FirstTokenMs: AGENT_P50_FIRST_TOKEN_MS,
      reasoningAllowance: 0,
    },
    // Plan-backed: the user's agent plan or CLI pays for inference, so no per-token price applies. The catalog
    // check exempts agent providers from the price requirement (registry/catalog-validation.ts); ADR-046 gives the rationale.
    pricing: {
      currency: "USD",
      inputPerMTok: null,
      outputPerMTok: null,
      cacheReadPerMTok: null,
      cacheWritePerMTok: null,
    },
  };
}

/** Adds the agent provider and one model per supported agent. Every tier list gets them after the hosted candidates. */
export function withAgentModels(catalog: ModelCatalog): ModelCatalog {
  const ids = AGENT_IDS.map((agentId) => `agent-${agentId}`);
  const tiers = Object.fromEntries(
    Object.entries(catalog.tiers).map(([tier, lists]) => [
      tier,
      Object.fromEntries(
        Object.entries(lists ?? {}).map(([key, list]) => [key, [...list, ...ids]]),
      ),
    ]),
  );
  return {
    ...catalog,
    timeoutScale: Math.max(timeoutScaleOf(catalog), AGENT_TIMEOUT_SCALE),
    providers: { ...catalog.providers, [AGENT_PROVIDER_ID]: { adapter: "agent" } },
    models: [...catalog.models, ...AGENT_IDS.map(agentModel)],
    tiers,
  };
}

export interface AgentComposition {
  readonly providers: ReadonlyMap<string, ModelProvider>;
  readonly directory: AgentDirectory;
  /** Closes live agent sessions and, when this composition created the gateway, shuts it down. */
  readonly dispose: () => Promise<void>;
}

export interface AgentCompositionOptions {
  readonly clock: Clock;
  /** Replaces the gateway (tests). Absent: the real gateway, which this composition owns and shuts down. */
  readonly gateway?: AgentGateway | undefined;
}

/** Wires the agent provider and the detection directory onto one gateway. Nothing is spawned until a turn runs. */
export function composeAgents(options: AgentCompositionOptions): AgentComposition {
  const { clock } = options;
  const gateway = options.gateway ?? createAgentGateway();
  const owned = options.gateway === undefined;
  const scratch = scratchWorkspace();
  const provider = createAgentProvider({
    backend: createGatewayBackend({ gateway, workspace: scratch.path }),
    clock: {
      now: () => clock.now().getTime(),
      sleep: (ms, signal) => systemClock.sleep(ms, signal),
    },
  });
  return {
    providers: new Map<string, ModelProvider>([[AGENT_PROVIDER_ID, provider]]),
    directory: createAgentDirectory(gateway, () => clock.now().getTime()),
    dispose: async () => {
      provider.dispose();
      if (owned) await gateway.shutdown();
      await scratch.remove();
    },
  };
}
