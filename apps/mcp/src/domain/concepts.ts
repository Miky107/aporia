// Concepts: state by concept (seen → practiced → explained → consolidated), misconceptions, typed evidence, reviews.
import type { ConceptStatus } from "../shared/types.js";
import { allocate } from "./project.js";
import { scheduleReview } from "./review.js";
import { conceptKey } from "./slug.js";
import type { Assistance, Concept, EvidenceType, ProjectFile } from "./types.js";

export interface ConceptRef {
  readonly project: ProjectFile;
  readonly concept: Concept;
}

/** The concept whose key matches `name`, if any. */
export const findConcept = (project: ProjectFile, name: string): Concept | undefined => {
  const key = conceptKey(name);
  return project.concepts.find((c) => c.key === key || c.id === name);
};

const replaceConcept = (project: ProjectFile, concept: Concept): ProjectFile => ({
  ...project,
  concepts: project.concepts.map((c) => (c.id === concept.id ? concept : c)),
});

/** The concept named `name`, created as `seen` when it does not exist yet. */
export function ensureConcept(project: ProjectFile, name: string): ConceptRef {
  const found = findConcept(project, name);
  if (found) return { project, concept: found };
  const { project: next, id } = allocate(project, "c");
  const concept: Concept = {
    id,
    key: conceptKey(name),
    title: name.trim(),
    status: "seen",
    misconceptions: [],
    evidence: [],
    reviewStep: 0,
  };
  return { project: { ...next, concepts: [...next.concepts, concept] }, concept };
}

/** Applies `change` to the concept named `name` (creating it first) and stores the result. */
export function updateConcept(
  project: ProjectFile,
  name: string,
  change: (c: Concept) => Concept,
): ConceptRef {
  const ref = ensureConcept(project, name);
  const concept = change(ref.concept);
  return { project: replaceConcept(ref.project, concept), concept };
}

/** Sets the state of a concept; the quote is the person's sentence that shows it. */
export const withStatus =
  (status: ConceptStatus, quote?: string, figure?: number) =>
  (c: Concept): Concept => ({
    ...c,
    status,
    ...(quote === undefined ? {} : { quote }),
    ...(figure === undefined ? {} : { figure }),
  });

export interface EvidenceInput {
  readonly type: EvidenceType;
  readonly node: string;
  readonly at: string;
  readonly tension: boolean;
  readonly assistance?: Assistance | undefined;
  readonly limitations?: string | undefined;
}

/** Adds typed evidence and reschedules the review (sooner after a tension). */
export const withEvidence =
  (input: EvidenceInput) =>
  (c: Concept): Concept => {
    const independent = input.assistance === "independent";
    const plan = scheduleReview(c.reviewStep, input.at, input.tension);
    const reviewStep = independent ? plan.reviewStep : c.reviewStep;
    return {
      ...c,
      evidence: [
        ...c.evidence,
        {
          type: input.type,
          node: input.node,
          at: input.at,
          ...(input.assistance === undefined ? {} : { assistance: input.assistance }),
          ...(input.limitations === undefined ? {} : { limitations: input.limitations }),
        },
      ],
      lastEvidenceAt: input.at,
      reviewStep,
      dueAt: !independent && c.dueAt !== undefined && c.dueAt < plan.dueAt ? c.dueAt : plan.dueAt,
    };
  };

/** Opens a misconception; it counts as a tension, so the review comes sooner. */
export const withMisconception =
  (id: string, text: string, at: string, quote?: string) =>
  (c: Concept): Concept => {
    const plan = scheduleReview(c.reviewStep, at, true);
    return {
      ...c,
      misconceptions: [
        ...c.misconceptions,
        { id, text, open: true, openedAt: at, ...(quote === undefined ? {} : { quote }) },
      ],
      reviewStep: plan.reviewStep,
      dueAt: plan.dueAt,
    };
  };

/** Closes the open misconception with this id or text; unknown ones are left alone. */
export const closingMisconception =
  (match: string, at: string) =>
  (c: Concept): Concept => ({
    ...c,
    misconceptions: c.misconceptions.map((m) =>
      m.open && (m.id === match || m.text === match) ? { ...m, open: false, closedAt: at } : m,
    ),
  });

/** Allocates the id a misconception will take. */
export const misconceptionId = (project: ProjectFile): { project: ProjectFile; id: string } =>
  allocate(project, "m");
