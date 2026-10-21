import type { ConsentList, ConsentState } from "@aporia/core/generated";
import { invalid } from "../../domain/errors.js";
import {
  CURRENT_CONSENT_POLICY_VERSION,
  type ConsentChange,
  type ConsentEvent,
  type ConsentPolicy,
} from "../../ports/consent.js";

export interface ConsentService {
  /** The current state of every purpose the learner has answered, with the policy version a grant must name now. */
  list(userId: string): Promise<ConsentList>;
  /** Records one grant or revoke and returns the state it produced. A policy version this build does not know is refused. */
  set(userId: string, change: ConsentChange): Promise<ConsentState>;
}

export function createConsentService(policy: ConsentPolicy): ConsentService {
  return {
    list: async (userId) => ({
      items: (await policy.latest(userId)).map(toState),
      policyVersion: CURRENT_CONSENT_POLICY_VERSION,
    }),
    set: async (userId, change) => {
      if (change.policyVersion > CURRENT_CONSENT_POLICY_VERSION) {
        throw invalid(`policy version ${String(change.policyVersion)} is not known to this server`);
      }
      return toState(await policy.record(userId, change));
    },
  };
}

function toState(event: ConsentEvent): ConsentState {
  return {
    purpose: event.purpose,
    granted: event.granted,
    policyVersion: event.policyVersion,
    recordedAt: event.recordedAt.toISOString(),
  };
}
