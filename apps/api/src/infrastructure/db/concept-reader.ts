import type { Repositories } from "@aporia/db";
import type { ConceptNodes } from "../../ports/concepts.js";

/**
 * Concept keys map to learner-owned knowledge nodes (`@aporia/db` concept-mastery), so evidence carrying the node id
 * feeds graph.mastery, assessment_evidence and the outcome metrics in the same transaction as the event.
 */
export function createDbConceptNodes(repos: Repositories): ConceptNodes {
  return {
    nodeFor: (ownerId, conceptKey, label) =>
      repos.mastery.ensureConcept(ownerId, conceptKey, label),
  };
}
