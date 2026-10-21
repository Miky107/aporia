import type { ConceptReader } from "../../ports/concepts.js";

/**
 * Moments are not linked to concepts in the db yet. The coverage ledger keys marks by concept only, and no producer
 * writes concept keys onto moment events, so there is nothing to read per moment. Until the curriculum links moments,
 * every review item keeps its fallback label. Replace this adapter when that link is stored.
 */
export function createUnlinkedConceptReader(): ConceptReader {
  return { conceptForMoment: () => Promise.resolve(null) };
}
