import type { ConsentChange, ConsentEvent, ConsentPolicy } from "../../ports/consent.js";
import type { Clock } from "../../ports/runtime.js";

/** Process-local consent history (`APORIA_PERSISTENCE=memory`). Same rules as the db adapter: append-only, latest per purpose. */
export function createMemoryConsentPolicy(clock: Clock): ConsentPolicy {
  const history = new Map<string, ConsentEvent[]>();
  return {
    latest: (userId) => Promise.resolve(latestPerPurpose(history.get(userId) ?? [])),
    record: (userId, change: ConsentChange) => {
      const event: ConsentEvent = {
        purpose: change.purpose,
        granted: change.granted,
        policyVersion: change.policyVersion,
        recordedAt: clock.now(),
      };
      history.set(userId, [...(history.get(userId) ?? []), event]);
      return Promise.resolve(event);
    },
  };
}

function latestPerPurpose(events: readonly ConsentEvent[]): ConsentEvent[] {
  const latest = new Map<string, ConsentEvent>();
  for (const event of events) latest.set(event.purpose, event);
  return [...latest.values()].sort((a, b) => a.purpose.localeCompare(b.purpose));
}
