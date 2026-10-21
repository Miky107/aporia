import type { ConsentState } from "@aporia/core/generated";

/** The four ADR-025 purposes, as the consent contract names them. */
export type ConsentPurpose = ConsentState["purpose"];

/** The policy version this build asks learners to accept. A grant records the version it was given under. */
export const CURRENT_CONSENT_POLICY_VERSION = 1;

/**
 * The lowest policy version whose grant still authorises each purpose. Raising an entry re-asks the learner:
 * older grants stay in the history but stop counting.
 */
export const REQUIRED_POLICY_VERSION: Readonly<Record<ConsentPurpose, number>> = {
  trace_content: CURRENT_CONSENT_POLICY_VERSION,
  training_eval_use: CURRENT_CONSENT_POLICY_VERSION,
  product_email: CURRENT_CONSENT_POLICY_VERSION,
  voice_audio_retention: CURRENT_CONSENT_POLICY_VERSION,
};

/** One row of the append-only consent history. */
export interface ConsentEvent {
  readonly purpose: ConsentPurpose;
  readonly granted: boolean;
  readonly policyVersion: number;
  readonly recordedAt: Date;
}

export interface ConsentChange {
  readonly purpose: ConsentPurpose;
  readonly granted: boolean;
  readonly policyVersion: number;
}

export interface ConsentPolicy {
  /** The latest event per purpose. A purpose the learner never answered has no entry, which means not granted. */
  latest(userId: string): Promise<readonly ConsentEvent[]>;
  /** Appends the change and returns it as stored. Nothing is updated or deleted. */
  record(userId: string, change: ConsentChange): Promise<ConsentEvent>;
}

/** Whether the latest answer grants the purpose under the version that is required now. Fails closed. */
export function isGranted(events: readonly ConsentEvent[], purpose: ConsentPurpose): boolean {
  const latest = events.find((event) => event.purpose === purpose);
  return (
    latest !== undefined &&
    latest.granted &&
    latest.policyVersion >= REQUIRED_POLICY_VERSION[purpose]
  );
}
