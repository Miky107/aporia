// Concepts: what happened to each one in this project (explained, predicted, self-explained, checked), misconceptions
// and typed evidence. A plain record of this project, never a level or a schedule.
import { allocate } from "./project.js";
import { conceptKey } from "./slug.js";
import type {
  Assistance,
  Concept,
  ConceptEvent,
  ConceptHappening,
  Confidence,
  EvidenceType,
  ProjectFile,
} from "./types.js";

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

/** The concept named `name`, created with nothing recorded when it does not exist yet. */
export function ensureConcept(project: ProjectFile, name: string): ConceptRef {
  const found = findConcept(project, name);
  if (found) return { project, concept: found };
  const { project: next, id } = allocate(project, "c");
  const concept: Concept = {
    id,
    key: conceptKey(name),
    title: name.trim(),
    misconceptions: [],
    evidence: [],
    events: [],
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

export interface EventInput {
  readonly event: ConceptEvent;
  readonly at: string;
  readonly node?: string | undefined;
  readonly quote?: string | undefined;
  readonly figure?: number | undefined;
  readonly confidence?: Confidence | undefined;
}

/** Appends what happened; the node is the record that shows it and the quote the person's words. */
export const withEvent =
  (input: EventInput) =>
  (c: Concept): Concept => {
    const happening: ConceptHappening = {
      event: input.event,
      at: input.at,
      ...(input.node === undefined ? {} : { node: input.node }),
      ...(input.quote === undefined ? {} : { quote: input.quote }),
      ...(input.confidence === undefined ? {} : { confidence: input.confidence }),
    };
    return {
      ...c,
      events: [...c.events, happening],
      ...(input.quote === undefined ? {} : { quote: input.quote }),
      ...(input.figure === undefined ? {} : { figure: input.figure }),
    };
  };

export interface EvidenceInput {
  readonly type: EvidenceType;
  readonly node: string;
  readonly at: string;
  readonly assistance?: Assistance | undefined;
  readonly limitations?: string | undefined;
}

/** Adds typed evidence. */
export const withEvidence =
  (input: EvidenceInput) =>
  (c: Concept): Concept => ({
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
  });

/** Opens a misconception. */
export const withMisconception =
  (id: string, text: string, at: string, quote?: string) =>
  (c: Concept): Concept => ({
    ...c,
    misconceptions: [
      ...c.misconceptions,
      { id, text, open: true, openedAt: at, ...(quote === undefined ? {} : { quote }) },
    ],
  });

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

/** What happened to a concept, each event with the record that shows it: "explained (n3), checked (n7)". */
export const happenedText = (c: Concept): string =>
  c.events.length === 0
    ? "nothing recorded yet"
    : c.events.map((e) => (e.node === undefined ? e.event : `${e.event} (${e.node})`)).join(", ");
