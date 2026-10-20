import { GUARDRAILS } from "@aporia/core/generated";
import { GuardrailsConfigSchema, createInMemoryCounters, fromPolicy, guardedRuntime, type GuardContext, type GuardrailsKit, type MetricsSink, type Mode, type RuntimeAdapter } from "@aporia/guardrails";
import {
  ZERO_USAGE,
  reduceToResult,
  type InvocationRecord,
  type ModelRuntime,
  type RunContext,
  type RuntimeEvent,
  type TaskDefinition,
} from "@aporia/model-runtime";

/** One guarded request: the exact arguments of `ModelRuntime.stream`. */
interface Req {
  readonly task: TaskDefinition<unknown, unknown>;
  readonly input: unknown;
  readonly ctx: RunContext;
}
type Ev = RuntimeEvent<unknown>;

export type GuardrailsMode = Mode;

export interface GuardedRuntimeSettings {
  readonly mode: GuardrailsMode;
  readonly sink?: MetricsSink;
}

export function createGuardrailsKit(settings: GuardedRuntimeSettings): GuardrailsKit {
  const config = GuardrailsConfigSchema.parse({ ...GUARDRAILS, defaults: { ...GUARDRAILS.defaults, mode: settings.mode } });
  return fromPolicy(config, settings.sink === undefined ? {} : { sink: settings.sink });
}

/** The blocked invocation is never billed and never reached a provider; it carries only the task identity. */
function blockedInvocation(req: Req): InvocationRecord {
  const { contract } = req.task;
  const empty = "0".repeat(64);
  return {
    invocationId: `blocked:${req.ctx.turnId}`,
    idempotencyKey: empty,
    sessionId: req.ctx.sessionId,
    turnId: req.ctx.turnId,
    taskId: contract.taskId,
    promptVersion: contract.promptVersion,
    templateHash: contract.templateHash,
    inputHash: empty,
    requestHash: empty,
    modelId: "guardrails",
    adapter: "guardrails",
    strategy: "text",
    attempts: [],
    usage: ZERO_USAGE,
    costMicroUsd: 0,
    latencyMs: 0,
    degraded: true,
    cached: false,
    trimmedBlocks: [],
    tenancyMode: req.ctx.tenancy.mode,
  };
}

function blockedEvents(req: Req): readonly Ev[] {
  const error = { kind: "invalid_output" as const, causes: [] };
  return [{ type: "done", result: { ok: false, error, invocation: blockedInvocation(req), committed: false } }];
}

/** Guard context of a learner-less call site (settings, runtime). Consents and minor status are not known here. */
export function guardContext(kit: GuardrailsKit, counters: GuardContext["counters"], local: boolean): GuardContext {
  return {
    caps: { locality: local ? "local" : "cloud", zdr: false, structuredOutput: "native", reasoning: false, streaming: true },
    learner: { minor: false, consents: new Set() },
    policy: kit.policy,
    counters,
    clock: { nowMs: () => performance.now() },
  };
}

function createAdapter(kit: GuardrailsKit, counters: GuardContext["counters"]): RuntimeAdapter<Req, Ev> {
  return {
    context: (req) => guardContext(kit, counters, req.ctx.tenancy.privacy === "local_only"),
    textOf: (ev) => (ev.type === "text" ? ev.text : undefined),
    withText: (_ev, text) => ({ type: "text", text }),
    textEvent: (text) => ({ type: "text", text }),
    isTerminal: (ev) => ev.type === "done",
    blocked: (req) => blockedEvents(req),
  };
}

/** Wraps `inner` so every streamed task passes the output stream guards; `run` stays a reduction of `stream`. */
export function withGuardrails(inner: ModelRuntime, kit: GuardrailsKit): ModelRuntime {
  const adapter = createAdapter(kit, createInMemoryCounters());
  const guarded = guardedRuntime<Req, Ev>(
    { stream: (req) => inner.stream(req.task, req.input, req.ctx) as AsyncIterable<Ev> },
    adapter,
    { stream: kit.stream },
  );
  const stream = ((task, input, ctx) => guarded.stream({ task, input, ctx } as Req, ctx.signal)) as ModelRuntime["stream"];
  return {
    stream,
    run: async (task, input, ctx) => {
      const result = await reduceToResult(stream(task, input, ctx));
      if (result === undefined) throw new Error("guarded runtime ended without a done event");
      return result;
    },
  };
}
