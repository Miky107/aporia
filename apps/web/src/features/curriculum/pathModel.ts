import type { MapState } from "../thread/threadMap";
import type { ConceptLink, CoverageRow, CurriculumVersion } from "./api";

/**
 * How a worked idea was reached: "help" when it was practiced or explained along the way (understood with help),
 * "own" once a challenge on it was solved without help.
 */
export type Support = "help" | "own";

/** One idea of the compiled path, ready to render: its coverage state and the titles it builds on. */
export interface PathConcept {
  readonly key: string;
  readonly title: string;
  readonly summary: string;
  /** Null when the thread has not touched the idea yet. */
  readonly state: MapState | null;
  /** Null when the idea is only seen, due for review or untouched. */
  readonly support: Support | null;
  readonly requires: readonly string[];
}

interface Reached {
  readonly state: MapState;
  readonly support: Support | null;
}

/**
 * The map marker and the support of one coverage row. A challenge solved alone keeps the marker of the furthest mark
 * reached before it, and reads as solved on the person's own.
 */
export function reachedOf(row: CoverageRow): Reached {
  const own = row.current === "independent" || row.marks.independent !== undefined;
  if (row.current === "seen" || row.current === "review") {
    return { state: row.current, support: null };
  }
  const state: MapState =
    row.current === "independent"
      ? row.marks.explained === undefined
        ? "practiced"
        : "explained"
      : row.current;
  return { state, support: own ? "own" : "help" };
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
  const reached = new Map<string, Reached>(coverage.map((row) => [row.conceptKey, reachedOf(row)]));
  const result: PathConcept[] = [];
  for (const key of version.compiled.path) {
    const concept = byKey.get(key);
    if (concept !== undefined) {
      result.push({
        key,
        title: concept.title,
        summary: concept.summary,
        state: reached.get(key)?.state ?? null,
        support: reached.get(key)?.support ?? null,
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
