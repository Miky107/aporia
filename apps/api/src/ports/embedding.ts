/**
 * Text embeddings for hybrid search. Vectors are plaintext only inside the process: the application seals them per
 * learner before storage (ADR-042, ADR-025 §4).
 */
export interface EmbeddingModel {
  /** Stable identifier stored next to each sealed vector, so a model change can be detected. */
  readonly model: string;
  readonly dimensions: number;
  /** Returns one vector per input, in order. Each vector has exactly `dimensions` entries. */
  embed(inputs: readonly string[], signal?: AbortSignal): Promise<readonly Float32Array[]>;
}

/** Raised when the embedding backend is unreachable or returns an invalid response. Retryable by the ingest job. */
export class EmbeddingUnavailable extends Error {
  readonly retryable = true;

  constructor(message: string) {
    super(message);
    this.name = "EmbeddingUnavailable";
  }
}
