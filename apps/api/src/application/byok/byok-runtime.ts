import {
  reduceToResult,
  type ModelRuntime,
  type RunContext,
  type RuntimeEvent,
  type TaskDefinition,
  type TaskResult,
} from "@aporia/model-runtime";
import { redactKeys } from "./redact.js";

/** Statuses a failed call can put on a connection; both wait on the learner (a new key, more credit). */
export type FlaggedStatus = "auth_error" | "quota";

/** A learner's own runtime: their catalog, their keys, nothing of the operator's. */
export interface UserRuntime {
  readonly runtime: ModelRuntime;
  /** Catalog model id → stored provider id, to attribute a failed attempt to its connection. */
  readonly providerOf: ReadonlyMap<string, string>;
  readonly keys: readonly string[];
}

export interface ByokRouting {
  /** The learner's runtime, or undefined when they have no text connection (their tasks run on Cloud). */
  resolve(ownerId: string): Promise<UserRuntime | undefined>;
  flag(ownerId: string, provider: string, status: FlaggedStatus): Promise<void>;
  /** policies.yaml `byok.cloudFallback`: whether a failed BYOK task may be retried on the operator's keys. */
  readonly cloudFallback: boolean;
  /** The person the current async flow runs for. */
  owner(): string | undefined;
}

const FLAGGED: Readonly<Partial<Record<string, FlaggedStatus>>> = {
  auth: "auth_error",
  quota: "quota",
};
/** Failures a Cloud retry cannot help with: the turn was stopped or its time is up. */
const FINAL: ReadonlySet<string> = new Set(["aborted", "deadline"]);

/** Recorded and cache-only runs replay what the operator's catalog produced; local-only privacy never leaves the host. */
const routable = (ctx: RunContext): boolean =>
  ctx.aiMode === "live" && ctx.tenancy.privacy !== "local_only";

const asByok = (ctx: RunContext): RunContext => ({
  ...ctx,
  tenancy: { ...ctx.tenancy, mode: "byok" },
});

function scrubbed<O>(result: TaskResult<O>, keys: readonly string[]): TaskResult<O> {
  if (result.ok) return result;
  const causes = result.error.causes.map((cause) => ({
    ...cause,
    message: redactKeys(cause.message, keys),
  }));
  return { ...result, error: { ...result.error, causes } };
}

function flagsOf(
  result: TaskResult<unknown>,
  user: UserRuntime,
): ReadonlyMap<string, FlaggedStatus> {
  const flags = new Map<string, FlaggedStatus>();
  for (const attempt of result.invocation.attempts) {
    const status = FLAGGED[attempt.outcome];
    const provider = user.providerOf.get(attempt.modelId);
    if (status !== undefined && provider !== undefined) flags.set(provider, status);
  }
  return flags;
}

async function flagFailures(
  routing: ByokRouting,
  owner: string,
  user: UserRuntime,
  result: TaskResult<unknown>,
): Promise<void> {
  const flags = [...flagsOf(result, user)];
  await Promise.allSettled(
    flags.map(([provider, status]) => routing.flag(owner, provider, status)),
  );
}

function retriesOnCloud(
  routing: ByokRouting,
  result: TaskResult<unknown>,
  ctx: RunContext,
): boolean {
  if (!routing.cloudFallback || result.ok || result.committed) return false;
  return !FINAL.has(result.error.kind) && !ctx.signal.aborted;
}

async function userRuntimeFor(
  routing: ByokRouting,
  ctx: RunContext,
): Promise<[string, UserRuntime] | undefined> {
  const owner = routing.owner();
  if (owner === undefined || !routable(ctx)) return undefined;
  const user = await routing.resolve(owner);
  return user === undefined ? undefined : [owner, user];
}

async function* streamRouted<I, O>(
  routing: ByokRouting,
  inner: ModelRuntime,
  call: { readonly task: TaskDefinition<I, O>; readonly input: I; readonly ctx: RunContext },
): AsyncGenerator<RuntimeEvent<O>> {
  const { task, input, ctx } = call;
  const resolved = await userRuntimeFor(routing, ctx);
  if (resolved === undefined) {
    yield* inner.stream(task, input, ctx);
    return;
  }
  const [owner, user] = resolved;
  let done: TaskResult<O> | undefined;
  for await (const event of user.runtime.stream(task, input, asByok(ctx))) {
    if (event.type === "done") done = event.result;
    else yield event;
  }
  if (done === undefined)
    throw new Error("model-runtime invariant violated: stream ended without done");
  await flagFailures(routing, owner, user, done);
  if (retriesOnCloud(routing, done, ctx)) yield* inner.stream(task, input, ctx);
  else yield { type: "done", result: scrubbed(done, user.keys) };
}

/**
 * Routes each task of a learner with a text connection through their own runtime (tenancy `byok`), per call and from
 * the async owner scope; nothing global changes. A learner without one runs on `inner` (Cloud). A failed BYOK task is
 * retried on Cloud only when policies.yaml allows it, never silently; by default it fails like any task (ADR-028 §4)
 * and the tutor answers with its deterministic fallback turn. Auth and quota failures mark the connection so later
 * tasks skip it and the settings page shows why.
 */
export function withByok(inner: ModelRuntime, routing: ByokRouting): ModelRuntime {
  const stream: ModelRuntime["stream"] = (task, input, ctx) =>
    streamRouted(routing, inner, { task, input, ctx });
  return {
    stream,
    run: async (task, input, ctx) => {
      const result = await reduceToResult(stream(task, input, ctx));
      if (!result) throw new Error("model-runtime invariant violated: stream ended without done");
      return result;
    },
  };
}
