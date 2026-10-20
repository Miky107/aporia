// Test/support helpers shared by unit tests and by composition roots that want in-memory defaults.
import { parseGuardrailsConfig, type GuardrailsConfigInput } from "./config/schema.js";
import { resolvePolicy } from "./config/policy.js";
import type { Counters, GuardCapabilities, GuardContext } from "./types.js";

export function createInMemoryCounters(): Counters {
  const map = new Map<string, number>();
  return {
    peek: (key) => map.get(key) ?? 0,
    add(key, delta) {
      const next = (map.get(key) ?? 0) + delta;
      map.set(key, next);
      return next;
    },
  };
}

export const LOCAL_CAPS: GuardCapabilities = { locality: "local", zdr: false, structuredOutput: "native", reasoning: false, streaming: true };

export function makeContext(overrides: Partial<GuardContext> = {}, config: GuardrailsConfigInput = {}): GuardContext {
  return {
    caps: LOCAL_CAPS,
    learner: { minor: false, consents: new Set() },
    policy: resolvePolicy(parseGuardrailsConfig(config)),
    counters: createInMemoryCounters(),
    clock: { nowMs: () => performance.now() },
    ...overrides,
  };
}
