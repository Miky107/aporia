import type { CompiledCurriculum } from "@aporia/graph";
import type { CurriculumConceptRef, CurriculumContext } from "../../ports/curriculum-context.js";

/** The parts of a compiled curriculum this reduction reads; repairs are not needed here. */
export type CurriculumOrder = Pick<
  CompiledCurriculum,
  "concepts" | "prerequisites" | "path" | "representations"
>;

/**
 * The learner's place in a compiled curriculum. `covered` holds the concept keys that carry at least one coverage mark.
 * nextConcept is the first key in path order that is not covered; its unseen prerequisites are its direct prerequisites
 * that are not covered either. Null when there is no curriculum. Pure: the same inputs always give the same context.
 */
export function curriculumContext(
  curriculum: CurriculumOrder | null,
  covered: ReadonlySet<string>,
): CurriculumContext | null {
  if (curriculum === null) return null;
  const titles = new Map(
    curriculum.concepts.map((concept) => [concept.key, concept.title] as const),
  );
  const ref = (key: string): CurriculumConceptRef => ({ key, title: titles.get(key) ?? key });
  const nextKey = curriculum.path.find((key) => !covered.has(key));
  if (nextKey === undefined)
    return { nextConcept: null, unseenPrerequisites: [], suggestedTemplate: null };
  const prerequisites = [
    ...new Set(
      curriculum.prerequisites.filter((edge) => edge.from === nextKey).map((edge) => edge.to),
    ),
  ];
  return {
    nextConcept: ref(nextKey),
    unseenPrerequisites: prerequisites.filter((key) => !covered.has(key)).map(ref),
    suggestedTemplate: templateFor(curriculum, nextKey),
  };
}

/** The compiler validated each template against the catalog, so a single distinct id is safe to suggest. */
function templateFor(curriculum: CurriculumOrder, conceptKey: string): string | null {
  const ids = [
    ...new Set(
      curriculum.representations
        .filter((choice) => choice.conceptKey === conceptKey)
        .map((choice) => choice.templateId),
    ),
  ];
  return ids.length === 1 ? (ids[0] ?? null) : null;
}
