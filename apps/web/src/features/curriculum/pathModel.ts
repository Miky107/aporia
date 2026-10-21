import type { MapState } from "../thread/threadMap";
import type { ConceptLink, CoverageRow, CurriculumVersion } from "./api";

/** One idea of the compiled path, ready to render: its coverage state and the titles it builds on. */
export interface PathConcept {
  readonly key: string;
  readonly title: string;
  readonly summary: string;
  /** Null when the thread has not touched the idea yet. */
  readonly state: MapState | null;
  readonly requires: readonly string[];
}

type CompiledConcept = CurriculumVersion["compiled"]["concepts"][number];

/** Concepts in path order. Keys the path names but the concept list lacks are skipped rather than invented. */
export function pathConcepts(
  version: CurriculumVersion,
  coverage: readonly CoverageRow[],
): PathConcept[] {
  const byKey = new Map<string, CompiledConcept>(
    version.compiled.concepts.map((concept) => [concept.key, concept]),
  );
  const states = new Map<string, MapState>(coverage.map((row) => [row.conceptKey, row.current]));
  const result: PathConcept[] = [];
  for (const key of version.compiled.path) {
    const concept = byKey.get(key);
    if (concept !== undefined) {
      result.push({
        key,
        title: concept.title,
        summary: concept.summary,
        state: states.get(key) ?? null,
        requires: requiredTitles(version, key, byKey),
      });
    }
  }
  return result;
}

/** `from` requires `to`: the titles of every `to` whose edge starts at this key. */
function requiredTitles(
  version: CurriculumVersion,
  key: string,
  byKey: ReadonlyMap<string, CompiledConcept>,
): string[] {
  return version.compiled.prerequisites
    .filter((edge) => edge.from === key)
    .map((edge) => byKey.get(edge.to)?.title)
    .filter((title): title is string => title !== undefined);
}

/**
 * The two titles of a link: the ones the server sent, or else the path concept each node id names. Null when either
 * end stays unnamed.
 */
export function linkTitles(
  link: Pick<ConceptLink, "nodeAId" | "nodeBId" | "fromTitle" | "toTitle">,
  concepts: readonly Pick<PathConcept, "key" | "title">[],
): readonly [string, string] | null {
  const titles = new Map(concepts.map((concept) => [concept.key, concept.title]));
  const a = link.fromTitle ?? titles.get(link.nodeAId);
  const b = link.toTitle ?? titles.get(link.nodeBId);
  return a === undefined || b === undefined ? null : [a, b];
}
