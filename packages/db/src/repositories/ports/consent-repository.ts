import type { Consent, ConsentKind } from "./contract-types";

export interface NewConsent {
  readonly kind: ConsentKind;
  readonly scope: Record<string, unknown> | null;
}

export interface ConsentRepository {
  grant(learnerId: string, input: NewConsent): Promise<Consent>;
  // Sets revoked_at; rows are never deleted. Fails if the consent is missing or already revoked.
  revoke(learnerId: string, consentId: string): Promise<Consent>;
  listActive(learnerId: string): Promise<Consent[]>;
}
