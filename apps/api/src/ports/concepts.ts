/** Reads the concept a moment is linked to in the coverage ledger. */
export interface ConceptReader {
  /** Label of the linked concept, or null when the moment has no link. */
  conceptForMoment(ownerId: string, momentId: string): Promise<string | null>;
}
