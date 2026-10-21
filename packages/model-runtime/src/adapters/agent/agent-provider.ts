import { type RuntimeError, runtimeError } from "../../domain/errors.js";
import type { ProviderEvent } from "../../domain/events.js";
import type { ModelRequest } from "../../domain/request.js";
import type { Clock } from "../../ports/clock.js";
import type { ModelProvider } from "../../ports/model-provider.js";
import { type AgentBackend, AgentBackendError } from "./backend.js";
import { deltaOf, partsOf } from "./delta.js";
import { restoreNotice } from "./digest.js";
import { type FinishReason, agentRuntimeError, finishReasonOf } from "./error-map.js";
import { extractJsonReply } from "./extract.js";
import { type LiveSession, SessionPool, keyOf } from "./session-pool.js";

export const AGENT_PROVIDER_ID = "agent";
const AGENT_ADAPTER_VERSION = "1";

export interface AgentProviderOptions {
  readonly backend: AgentBackend;
  readonly clock: Clock;
  /** Idle sessions are closed after this long. Default 10 minutes. */
  readonly idleTtlMs?: number;
  /** Most live sessions across threads. Default 8. */
  readonly maxLive?: number;
  /** Turns per session before rotation. Default 40. */
  readonly maxTurns?: number;
}

export interface AgentProvider extends ModelProvider {
  /** Closes every live agent session (process shutdown). */
  readonly dispose: () => void;
}

const DEFAULTS = { idleTtlMs: 10 * 60_000, maxLive: 8, maxTurns: 40 } as const;

/** Rough estimate: agents report no usage through the gateway, and agent models carry no per-token price. */
const estimateTokens = (chars: number): number => Math.ceil(chars / 4);

const toRuntimeError = (e: unknown): RuntimeError =>
  e instanceof AgentBackendError
    ? agentRuntimeError(e.code, e.message)
    : runtimeError("server", e instanceof Error ? e.message : String(e));

interface Turn {
  readonly backend: AgentBackend;
  readonly pool: SessionPool;
  readonly key: string;
  readonly agentId: string;
  readonly threadId: string;
  /** No scope was given, so nothing is reused after the turn. */
  readonly ephemeral: boolean;
}

interface Opened {
  readonly session: LiveSession;
  /** The session is new and earlier replies exist, so the digest must be sent with this turn. */
  readonly restored: boolean;
}

type TurnEnd =
  | { readonly kind: "done"; readonly reason: FinishReason; readonly reply: string }
  | { readonly kind: "failed"; readonly error: RuntimeError };

/** Reuses the live session for the thread, or starts one (restoring the digest after a restart). */
async function acquireSession(turn: Turn): Promise<Opened> {
  const existing = turn.pool.take(turn.key);
  if (existing) return { session: existing, restored: false };
  const restored = turn.pool.digest(turn.key).length > 0;
  const sessionId = await turn.backend.startSession({
    agentId: turn.agentId,
    threadId: turn.threadId,
  });
  return { session: turn.pool.put(turn.key, sessionId), restored };
}

interface PromptCall {
  readonly sessionId: string;
  readonly text: string;
  readonly signal: AbortSignal;
}

/** Pulls one turn. Text goes out as it arrives; JSON is buffered so that only the final extracted reply is emitted. */
async function* pullTurn(
  backend: AgentBackend,
  call: PromptCall,
  buffered: boolean,
): AsyncGenerator<ProviderEvent, TurnEnd> {
  let reply = "";
  for await (const event of backend.prompt(call.sessionId, call.text, call.signal)) {
    if (event.type === "activity") {
      yield { type: "reasoning-delta", chars: event.chars };
    } else if (event.type === "message") {
      reply += event.text;
      if (!buffered) yield { type: "text-delta", text: event.text };
    } else if (event.type === "error") {
      return { kind: "failed", error: agentRuntimeError(event.code, event.message) };
    } else {
      return { kind: "done", reason: finishReasonOf(event.stopReason), reply };
    }
  }
  if (call.signal.aborted) return { kind: "done", reason: "aborted", reply };
  return { kind: "failed", error: runtimeError("network", "agent turn ended without a result") };
}

/**
 * Sends the parts the session has not read, then emits the reply. The session is kept only after a completed turn;
 * every other exit (error, abort, abandonment by the consumer) closes it, so the next turn starts clean.
 */
async function* promptOnSession(
  turn: Turn,
  opened: Opened,
  req: ModelRequest,
  signal: AbortSignal,
): AsyncGenerator<ProviderEvent, void> {
  const delta = deltaOf(partsOf(req), opened.session.delivered);
  const text = opened.restored
    ? `${restoreNotice(turn.pool.digest(turn.key))}\n\n${delta.text}`
    : delta.text;
  const buffered = req.output.kind === "json";
  const sessionId = opened.session.sessionId;
  let keep = false;
  try {
    const end = yield* pullTurn(turn.backend, { sessionId, text, signal }, buffered);
    if (end.kind === "failed") {
      yield { type: "error", error: end.error };
      return;
    }
    if (end.reason === "aborted") {
      yield { type: "finish", reason: "aborted" };
      return;
    }
    const reply = buffered ? extractJsonReply(end.reply) : end.reply;
    if (buffered && end.reason !== "refusal") yield { type: "text-delta", text: reply };
    if (!turn.ephemeral) {
      turn.pool.complete(turn.key, delta.keys, reply);
      keep = true;
    }
    yield {
      type: "usage",
      usage: {
        input: { noCache: estimateTokens(text.length), cacheRead: 0, cacheWrite: 0 },
        output: { visible: estimateTokens(reply.length), reasoning: 0 },
      },
    };
    yield { type: "finish", reason: end.reason };
  } finally {
    if (!keep) {
      if (signal.aborted) void turn.backend.cancel(sessionId).catch(() => undefined);
      turn.pool.invalidate(turn.key);
    }
  }
}

async function* runTurn(
  turn: Turn,
  req: ModelRequest,
  signal: AbortSignal,
): AsyncGenerator<ProviderEvent, void> {
  let opened: Opened;
  try {
    opened = await acquireSession(turn);
  } catch (e) {
    yield { type: "error", error: toRuntimeError(e) };
    return;
  }
  yield* promptOnSession(turn, opened, req, signal);
}

/**
 * Model provider backed by a locally installed coding agent. Each (thread, agent) pair keeps one live session; the
 * request sends only the parts that session has not read yet. Structured output is validated by the runtime, not here.
 */
export function createAgentProvider(options: AgentProviderOptions): AgentProvider {
  const { backend, clock } = options;
  const pool = new SessionPool({
    clock,
    idleTtlMs: options.idleTtlMs ?? DEFAULTS.idleTtlMs,
    maxLive: options.maxLive ?? DEFAULTS.maxLive,
    maxTurns: options.maxTurns ?? DEFAULTS.maxTurns,
    onEvict: (session) => void backend.close(session.sessionId).catch(() => undefined),
  });
  let ephemeralCount = 0;
  return {
    id: AGENT_PROVIDER_ID,
    adapter: { kind: "agent", version: AGENT_ADAPTER_VERSION },
    dispose: () => {
      pool.dispose();
    },
    async *stream(req, signal, scope) {
      yield { type: "start" };
      const threadId = scope?.sessionId ?? `ephemeral-${String(++ephemeralCount)}`;
      const agentId = req.model.providerModelId;
      const turn: Turn = {
        backend,
        pool,
        key: keyOf(threadId, agentId),
        agentId,
        threadId,
        ephemeral: scope === undefined,
      };
      const release = await pool.acquire(turn.key);
      try {
        yield* runTurn(turn, req, signal);
      } finally {
        release();
      }
    },
  };
}
