import { groundConcept, normalizeEdges } from "./normalize.js";
import { placeNodes, repairCycles } from "./dag.js";
import { checkRepresentations } from "./representations.js";
import { hardIssues } from "./validate.js";
import type {
  CompilePolicy,
  CompileResult,
  CurriculumConcept,
  CurriculumDraft,
  CurriculumIssue,
  OutlineSection,
  RepairNote,
} from "./types.js";

// Rank of a concept for path ordering: its earliest grounded section in outline order.
function rankOf(
  concepts: readonly CurriculumConcept[],
  outline: readonly OutlineSection[],
): Map<string, number> {
  const orderOf = new Map(outline.map((section) => [section.id, section.order]));
  return new Map(
    concepts.map((concept) => [
      concept.key,
      Math.min(...concept.sectionIds.map((id) => orderOf.get(id) ?? Number.MAX_SAFE_INTEGER)),
    ]),
  );
}

function edgeId(edge: { readonly from: string; readonly to: string }): string {
  return `${edge.from}->${edge.to}`;
}

function groundAll(
  draft: CurriculumDraft,
  outline: readonly OutlineSection[],
): {
  readonly concepts: CurriculumConcept[];
  readonly repairs: RepairNote[];
  readonly issues: CurriculumIssue[];
} {
  const sectionIds = new Set(outline.map((section) => section.id));
  const grounded = draft.concepts.map((concept) => groundConcept(concept, sectionIds));
  return {
    concepts: grounded.map((g) => g.concept),
    repairs: grounded.flatMap((g) => g.repairs),
    issues: grounded
      .filter((g) => g.concept.sectionIds.length === 0)
      .map((g) => ({ code: "ungrounded_concept" as const, subject: g.concept.key })),
  };
}

// Turns an untrusted draft into a curriculum: hard checks, grounding, edge cleanup, cycle repair, ordering, representations.
export function compileCurriculum(
  draft: CurriculumDraft,
  outline: readonly OutlineSection[],
  policy: CompilePolicy,
): CompileResult {
  const shape = hardIssues(draft, policy);
  if (shape.length > 0) return { ok: false, issues: shape };
  const grounded = groundAll(draft, outline);
  if (grounded.issues.length > 0) return { ok: false, issues: grounded.issues };
  const keys = grounded.concepts.map((concept) => concept.key).sort();
  const keySet = new Set(keys);
  const rank = rankOf(grounded.concepts, outline);
  const normalized = normalizeEdges(draft.prerequisites, keySet, policy);
  const acyclic = repairCycles(keys, normalized.edges, rank);
  const { order } = placeNodes(keys, acyclic.edges, rank);
  if (order.length !== keys.length)
    throw new Error("curriculum invariant: acyclic graph left nodes unplaced");
  const representations = checkRepresentations(draft.representations, keySet);
  const byKey = new Map(grounded.concepts.map((concept) => [concept.key, concept]));
  const repairs: RepairNote[] = [
    ...grounded.repairs,
    ...normalized.repairs,
    ...acyclic.dropped.map((edge) => ({
      code: "cycle_edge" as const,
      subject: `${edge.from}->${edge.to}`,
    })),
    ...representations.repairs,
  ];
  return {
    ok: true,
    curriculum: {
      concepts: order.map((key) => byKey.get(key) as CurriculumConcept),
      prerequisites: [...acyclic.edges].sort((a, b) => (edgeId(a) < edgeId(b) ? -1 : 1)),
      path: order,
      representations: representations.valid,
      repairs,
    },
  };
}
