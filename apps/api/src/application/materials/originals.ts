/**
 * Original files are encrypted at rest (ADR-042, ADR-025 section 4). The blob holds the sealed stream; the row keeps the
 * plaintext size and sha256, so the learner-facing numbers do not change. The associated data binds each object to its
 * owner and material, so a blob copied under another key does not open.
 */
export interface OriginalCipher {
  /** Length of the sealed stream for a plaintext of `plaintextBytes` bytes. Used to bound reads before opening. */
  sealedLength(plaintextBytes: number): number;
  /** Seals a plaintext stream as it is consumed. Output is produced frame by frame, never a whole-file buffer. */
  seal(aad: Uint8Array, plaintext: AsyncIterable<Uint8Array>): AsyncIterable<Uint8Array>;
  /** Opens a sealed stream. Any truncation, reordering, key or AAD change throws `OriginalUnreadable` mid-stream. */
  open(aad: Uint8Array, sealed: AsyncIterable<Uint8Array>): AsyncIterable<Uint8Array>;
}

/** The sealed original cannot be authenticated under this key, is truncated, or names a key the keyring lacks. */
export class OriginalUnreadable extends Error {
  constructor() {
    super("original file cannot be opened");
    this.name = "OriginalUnreadable";
  }
}

/** Associated data of one material's original: the owner and the material id. */
export function originalAad(ownerId: string, materialId: string): Uint8Array {
  return new TextEncoder().encode(`materials-original:${ownerId}:${materialId}`);
}
