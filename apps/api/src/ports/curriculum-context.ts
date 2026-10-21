/** A concept of the compiled curriculum, by key and title. */
export interface CurriculumConceptRef {
  readonly key: string;
  readonly title: string;
}

/** Where one thread stands in its curriculum: what comes next, and what it depends on that is still unseen. */
export interface CurriculumContext {
  /** The first concept in path order with no coverage mark; null when every concept is covered. */
  readonly nextConcept: CurriculumConceptRef | null;
  /** The direct prerequisites of `nextConcept` that carry no coverage mark, in edge order. */
  readonly unseenPrerequisites: readonly CurriculumConceptRef[];
  /** The template the compiler chose for `nextConcept`; null when it chose none, or chose conflicting ones. */
  readonly suggestedTemplate: string | null;
}

/** Reads the curriculum context of one owned thread. Resolves to null when the thread has no curriculum. */
export interface CurriculumContextReader {
  read(ownerId: string, threadId: string): Promise<CurriculumContext | null>;
}
