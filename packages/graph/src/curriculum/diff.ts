import type { CompiledCurriculum } from "./types.js";

// Structural diff between two versions (ADR-036 curriculum versions are immutable and diffable).
export interface CurriculumDiff {
  readonly addedConcepts: readonly string[];
  readonly removedConcepts: readonly string[];
  readonly addedPrerequisites: readonly string[];
  readonly removedPrerequisites: readonly string[];
  readonly pathChanged: boolean;
}

function minus(a: readonly string[], b: ReadonlySet<string>): string[] {
  return a.filter((item) => !b.has(item));
}

export function diffCurricula(
  previous: CompiledCurriculum,
  next: CompiledCurriculum,
): CurriculumDiff {
  const prevConcepts = previous.concepts.map((concept) => concept.key);
  const nextConcepts = next.concepts.map((concept) => concept.key);
  const prevEdges = previous.prerequisites.map((edge) => `${edge.from}->${edge.to}`);
  const nextEdges = next.prerequisites.map((edge) => `${edge.from}->${edge.to}`);
  return {
    addedConcepts: minus(nextConcepts, new Set(prevConcepts)),
    removedConcepts: minus(prevConcepts, new Set(nextConcepts)),
    addedPrerequisites: minus(nextEdges, new Set(prevEdges)),
    removedPrerequisites: minus(prevEdges, new Set(nextEdges)),
    pathChanged: previous.path.join("|") !== next.path.join("|"),
  };
}
