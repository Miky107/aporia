/** A stored object opened for reading. `sizeBytes` is known before the first chunk is read. */
export interface BlobReadable {
  readonly sizeBytes: number;
  readonly chunks: AsyncIterable<Uint8Array>;
}

/**
 * Opaque, write-once objects (export bundles). Keys are chosen by the caller; adapters reject any key that could leave
 * their root. A failed write leaves no readable object behind.
 */
export interface BlobStore {
  put(key: string, chunks: AsyncIterable<Uint8Array>): Promise<{ readonly sizeBytes: number }>;
  open(key: string): Promise<BlobReadable | undefined>;
  delete(key: string): Promise<void>;
  /**
   * Keys that start with `prefix`, with the time each object was last written. Used by the orphan sweep. Objects whose
   * write has not completed are not listed.
   */
  list(prefix: string): AsyncIterable<{ readonly key: string; readonly modifiedAt: Date }>;
}
