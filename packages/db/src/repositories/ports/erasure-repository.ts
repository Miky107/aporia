export interface ErasureReport {
  // Rows removed per derived table.
  readonly deleted: Readonly<Record<string, number>>;
  // Events and moments are append-only: their sealed payloads become unreadable once the key is shredded.
  readonly shredded: true;
}

export interface ErasureRepository {
  // Deletes every derived row of the learner (graph, mastery, frontier, cursor, pins, evidence, AI invocations,
  // embeddings) and crypto-shreds the learner's key. Without a real cipher the append-only event payloads and
  // moment specs remain readable; a privileged purge job is required for that case (documented in README).
  eraseLearner(learnerId: string): Promise<ErasureReport>;
}
