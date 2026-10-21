import type { ConceptReader } from "../../ports/concepts.js";
import { ownerMap, type MemoryTables } from "./tables.js";

export interface MemoryConceptReader extends ConceptReader {
  /** Links a moment to a concept label, as the coverage ledger does in the db. */
  link(ownerId: string, momentId: string, label: string): void;
}

export function createMemoryConceptReader(tables: MemoryTables): MemoryConceptReader {
  return {
    conceptForMoment: (ownerId, momentId) =>
      Promise.resolve(tables.concepts.get(ownerId)?.get(momentId) ?? null),
    link: (ownerId, momentId, label) => {
      ownerMap(tables.concepts, ownerId).set(momentId, label);
    },
  };
}
