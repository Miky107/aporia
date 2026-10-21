// Append-only history of consent grants and revokes (ADR-025, security.consent_events).
// The current state of a purpose is its latest event; nothing is updated or deleted here.
export type ConsentEventPurpose =
  "trace_content" | "training_eval_use" | "product_email" | "voice_audio_retention";

export interface NewConsentEvent {
  readonly purpose: ConsentEventPurpose;
  readonly granted: boolean;
  readonly policyVersion: number;
}

export interface ConsentEventRecord extends NewConsentEvent {
  readonly recordedAt: Date;
}

export interface ConsentEventRepository {
  /** Appends one event and returns it as stored, with the database clock as `recordedAt`. */
  append(userId: string, event: NewConsentEvent): Promise<ConsentEventRecord>;
  /** The latest event per purpose, ordered by purpose. A purpose the user never answered has no row. */
  latestByPurpose(userId: string): Promise<ConsentEventRecord[]>;
}
