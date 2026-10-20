import { createMemoryResponseCache } from "../cache/memory-response-cache.js";
import { createMemoryLedger } from "../cost/ledger.js";
import { createMemoryInvocationStore } from "../record/memory-invocations.js";
import { DEFAULT_LADDER } from "../routing/ladder.js";
import { noopTracer } from "../trace/tracers.js";
import { systemClock } from "./system-clock.js";
import type { ResolvedDeps, RuntimeDeps, RuntimePolicy } from "./types.js";

export const DEFAULT_POLICY: RuntimePolicy = {
  strategyOrder: ["json-schema-strict", "forced-tool", "json-schema", "json-object", "prompted"],
  allowPrompted: false,
  repairMaxAttempts: 1,
  maxRepairIssues: 8,
  stallFailoverMs: 8000,
  retryBackoffMs: 250,
  hardStopAt: 1,
  charsPerToken: 3,
  ladder: DEFAULT_LADDER,
};

let counter = 0;
const defaultId = (): string => `inv_${Date.now().toString(36)}_${(counter++).toString(36)}`;

export function resolveDeps(deps: RuntimeDeps): ResolvedDeps {
  return {
    registry: deps.registry,
    providers: deps.providers,
    policy: { ...DEFAULT_POLICY, ...deps.policy },
    invocations: deps.invocations ?? createMemoryInvocationStore(),
    cache: deps.cache ?? createMemoryResponseCache(),
    ledger: deps.ledger ?? createMemoryLedger(),
    tracer: deps.tracer ?? noopTracer,
    clock: deps.clock ?? systemClock,
    encodeUntrusted: deps.encodeUntrusted ?? ((t) => t),
    newId: deps.newId ?? defaultId,
  };
}
