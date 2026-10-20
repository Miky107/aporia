import { PINNED_GUARDS, type GuardrailsConfig, type Mode } from "./schema.js";
import type { GuardId, GuardrailsPolicy } from "../types.js";

export const baseId = (id: GuardId): string => id.split(".")[0] ?? id;

/** Mode resolution: pinned (always enforce) > exact id > base id > defaults.mode. */
export function resolvePolicy(config: GuardrailsConfig): GuardrailsPolicy {
  const pinned = new Set<string>([...PINNED_GUARDS, ...config.pinned]);
  return {
    config,
    isPinned: (id: GuardId) => pinned.has(baseId(id)),
    modeOf(id: GuardId): Mode {
      const base = baseId(id);
      if (pinned.has(base)) return "enforce";
      return config.modes[id] ?? config.modes[base] ?? config.defaults.mode;
    },
  };
}
