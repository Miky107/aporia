export interface SealedField {
  readonly keyVersion: number;
  readonly ciphertext: string;
}

// Field-level encryption port (R-10 R1). Real adapters wrap a KMS; keys are per learner so that
// destroying a learner's key (shred) makes every sealed field of that learner unrecoverable, which is how
// append-only tables (events, moments) honour erasure.
export interface FieldCipher {
  // True when sealing is the identity function, letting callers skip serialisation work.
  readonly passthrough: boolean;
  encrypt(learnerId: string, plaintext: string): Promise<SealedField>;
  decrypt(learnerId: string, field: SealedField): Promise<string>;
  shred(learnerId: string): Promise<void>;
}
