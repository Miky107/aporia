import { createHash } from "node:crypto";
import type { ChallengeStore } from "../../ports/challenges.js";
import type { ConceptNodes, ConceptReader } from "../../ports/concepts.js";
import type { CurriculumStore } from "../../ports/curriculum.js";
import { createConceptLabelReader } from "../shared/concept-labels.js";
import { ownerMap, type MemoryTables } from "./tables.js";

export interface MemoryConceptReader extends ConceptReader {
  /** Links a moment to a concept label, as the coverage ledger does in the db. */
  link(ownerId: string, momentId: string, label: string): void;
}

export function createMemoryConceptReader(
  tables: MemoryTables,
  stores: { readonly curriculum: CurriculumStore; readonly challenges: ChallengeStore },
): MemoryConceptReader {
  const reader = createConceptLabelReader({
    ...stores,
    linked: (ownerId, momentId) => tables.concepts.get(ownerId)?.get(momentId) ?? null,
  });
  return {
    ...reader,
    link: (ownerId, momentId, label) => {
      ownerMap(tables.concepts, ownerId).set(momentId, label);
    },
  };
}

/** A version-5-shaped uuid of the owner and key, so the evidence payload keeps its uuid knIds. */
function stableUuid(name: string): string {
  const hex = createHash("sha1").update(name).digest("hex");
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

/** Memory has no knowledge graph: a stable uuid per owner and key stands in for the node. */
export function createMemoryConceptNodes(): ConceptNodes {
  return {
    nodeFor: (ownerId, conceptKey) =>
      Promise.resolve(stableUuid(`concept:${ownerId}:${conceptKey}`)),
  };
}
