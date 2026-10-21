/** Reads the concept a moment is linked to in the coverage ledger, and the real label of a concept key. */
export interface ConceptReader {
  /** Label of the linked concept, or null when the moment has no link. */
  conceptForMoment(ownerId: string, momentId: string): Promise<string | null>;
  /**
   * Label of a concept key in the thread: the curriculum title, or the label a stored challenge track carries. Null
   * when nothing names the key; a caller never falls back to a figure title.
   */
  labelFor(ownerId: string, threadId: string, conceptKey: string): Promise<string | null>;
}

/** The knowledge node a learner's concept maps to, so evidence on it feeds mastery and the outcome metrics. */
export interface ConceptNodes {
  /** Id of the node for this key, created on first use; the same key always gives the same id. */
  nodeFor(ownerId: string, conceptKey: string, label: string): Promise<string>;
}
