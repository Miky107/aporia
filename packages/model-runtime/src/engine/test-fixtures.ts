import { z } from "zod";
import type { ContextBlock, RunContext } from "../domain/context.js";
import type { PromptContract } from "../domain/contract.js";
import type { RuntimeEvent } from "../domain/events.js";
import type { TaskResult } from "../domain/result.js";
import { createMemoryResponseCache } from "../cache/memory-response-cache.js";
import { createMemoryLedger, type MemoryLedger } from "../cost/ledger.js";
import { createMemoryInvocationStore, type MemoryInvocationStore } from "../record/memory-invocations.js";
import { hashOf } from "../registry/hash.js";
import { ModelCatalogSchema, type ModelCatalog, type ModelEntry } from "../registry/catalog-schema.js";
import { createModelRegistry, type ModelRegistry } from "../registry/models.js";
import { makeCatalog, makeContract, makeCtx, makeEntry } from "../registry/test-fixtures.js";
import type { TaskDefinition } from "../registry/tasks.js";
import { createMemoryTracer, type MemoryTracer } from "../trace/tracers.js";
import { createScriptedProvider, createVirtualClock, drive, type ScriptedOptions, type ScriptedProvider, type VirtualClock } from "../testing/index.js";
import { createModelRuntime, type ModelRuntime } from "./runtime.js";
import type { RuntimeDeps, RuntimePolicy } from "./types.js";

export const PROVIDER_IDS = ["pa", "pb", "pc", "pd"] as const;
export type ProviderKey = (typeof PROVIDER_IDS)[number];
type Script = ScriptedOptions["script"];

/** Ladder under test: advanced [A1(pa), A2(pb)], intermediate [I1(pc)], economy [E1(pd)]. */
export function buildCatalog(over: Partial<ModelEntry> = {}, timeoutScale?: number): ModelCatalog {
  const m = (id: string, provider: string, tier: ModelEntry["costTier"]): ModelEntry => makeEntry(id, { provider, costTier: tier, ...over });
  const lists = (ids: string[]): Record<string, string[]> => ({ cloud: ids, dev: ids });
  const catalog = makeCatalog(
    [m("A1", "pa", "advanced"), m("A2", "pb", "advanced"), m("I1", "pc", "intermediate"), m("E1", "pd", "economy")],
    { advanced: lists(["A1", "A2"]), intermediate: lists(["I1"]), economy: lists(["E1"]) },
  );
  return ModelCatalogSchema.parse({
    ...catalog,
    ...(timeoutScale === undefined ? {} : { timeoutScale }),
    providers: Object.fromEntries(PROVIDER_IDS.map((p) => [p, { adapter: "scripted" }])),
  });
}

export function buildRegistry(over: Partial<ModelEntry> = {}, timeoutScale?: number): ModelRegistry {
  const made = createModelRegistry(buildCatalog(over, timeoutScale));
  if (!made.ok) throw new Error(made.error.join("; "));
  return made.value;
}

export const contractOf = (over: Partial<PromptContract> = {}): PromptContract =>
  makeContract({ timeoutMs: 60_000, sections: { system: "sys {{ctx}}", user: "{{q}}" }, ...over });

const varsOf = (i: { q: string }, c: { blocks: readonly ContextBlock[] }): Record<string, string | { untrusted: string }> => ({
  q: { untrusted: i.q },
  ctx: c.blocks.map((b) => b.text).join("|"),
});

const INPUT = z.object({ q: z.string() });
export type TaskInput = z.infer<typeof INPUT>;

export function textTask(over: Partial<PromptContract> = {}): TaskDefinition<TaskInput, string> {
  return { contract: contractOf(over), input: INPUT, output: { kind: "text" }, vars: varsOf };
}

export const DocSchema = z.object({ title: z.string(), items: z.array(z.string()) });
export type Doc = z.infer<typeof DocSchema>;

const DOC_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "items"],
  properties: { title: { type: "string" }, items: { type: "array", items: { type: "string" } } },
} as const;

export function docTask(over: Partial<PromptContract> = {}, streamSchemas?: Record<string, z.ZodType>): TaskDefinition<TaskInput, Doc> {
  return {
    contract: contractOf(over),
    input: INPUT,
    output: {
      kind: "object",
      schema: DocSchema,
      jsonSchema: DOC_JSON_SCHEMA,
      streamPaths: ["/title", "/items/*"],
      ...(streamSchemas ? { streamSchemas } : {}),
    },
    vars: varsOf,
  };
}

export const block = (id: string, priority: number, chars: number): ContextBlock => ({
  id,
  text: `${id}:${"x".repeat(Math.max(0, chars - id.length - 1))}`,
  priority,
  chars,
  hash: hashOf(id),
  eventIds: [],
  nodeIds: [],
});

export const ctxOf = (over: Partial<RunContext> = {}): RunContext => ({ ...makeCtx("cloud", "cloud"), ...over });

export interface HarnessOptions {
  readonly scripts?: Partial<Record<ProviderKey, Script>>;
  readonly policy?: Partial<RuntimePolicy>;
  readonly entry?: Partial<ModelEntry>;
  /** The catalog's latency scale (the profile's `latency.timeoutScale`); unset = the default. */
  readonly timeoutScale?: number;
  readonly deps?: Partial<RuntimeDeps>;
  /** Providers left unwired in the runtime (the scripted instance still exists for assertions). */
  readonly unwired?: readonly ProviderKey[];
}

export interface Harness {
  readonly clock: VirtualClock;
  readonly runtime: ModelRuntime;
  readonly ledger: MemoryLedger;
  readonly tracer: MemoryTracer;
  readonly invocations: MemoryInvocationStore;
  readonly providers: Readonly<Record<ProviderKey, ScriptedProvider>>;
  run<O>(task: TaskDefinition<TaskInput, O>, ctx?: RunContext, input?: TaskInput): Promise<TaskResult<O>>;
  events<O>(task: TaskDefinition<TaskInput, O>, ctx?: RunContext, input?: TaskInput): Promise<readonly RuntimeEvent<O>[]>;
}

/** Wires a virtual clock, scripted providers (pa..pd), in-memory stores and a memory tracer around the runtime. */
export function createHarness(o: HarnessOptions = {}): Harness {
  const clock = createVirtualClock();
  const mk = (id: ProviderKey): ScriptedProvider => createScriptedProvider({ id, clock, script: o.scripts?.[id] ?? [] });
  const providers = { pa: mk("pa"), pb: mk("pb"), pc: mk("pc"), pd: mk("pd") };
  const ledger = createMemoryLedger();
  const tracer = createMemoryTracer();
  const invocations = createMemoryInvocationStore();
  let n = 0;
  const runtime = createModelRuntime({
    registry: buildRegistry(o.entry, o.timeoutScale),
    providers: new Map(PROVIDER_IDS.filter((id) => !o.unwired?.includes(id)).map((id) => [id, providers[id]])),
    policy: { stallFailoverMs: 1000, retryBackoffMs: 250, ...o.policy },
    invocations,
    cache: createMemoryResponseCache(),
    ledger,
    tracer,
    clock,
    newId: () => `inv_${String(n++)}`,
    ...o.deps,
  });
  const input = { q: "hello" };
  return {
    clock,
    runtime,
    ledger,
    tracer,
    invocations,
    providers,
    run: (task, ctx = ctxOf(), i = input) => drive(clock, runtime.run(task, i, ctx)),
    events: (task, ctx = ctxOf(), i = input) => drive(clock, collect(runtime.stream(task, i, ctx))),
  };
}

export async function collect<T>(iterable: AsyncIterable<T>): Promise<readonly T[]> {
  const out: T[] = [];
  for await (const x of iterable) out.push(x);
  return out;
}

/** Engine invariant: exactly one `done`, and it is the last event. Returns the final result. */
export function expectSingleFinalDone<O>(events: readonly RuntimeEvent<O>[]): TaskResult<O> {
  const dones = events.filter((e) => e.type === "done");
  if (dones.length !== 1) throw new Error(`expected exactly one done, got ${String(dones.length)}`);
  const last = events[events.length - 1];
  if (last?.type !== "done") throw new Error("done is not the last event");
  return last.result;
}

export const typesOf = <O>(events: readonly RuntimeEvent<O>[]): readonly string[] => events.map((e) => e.type);
