import { CurriculumVersionSchema } from "@aporia/core/generated";
import type { CoverageReader, CurriculumStore } from "../../ports/curriculum.js";
import type { CurriculumContext, CurriculumContextReader } from "../../ports/curriculum-context.js";
import { curriculumContext } from "./context.js";

export interface CurriculumContextReaderDeps {
  readonly store: CurriculumStore;
  readonly coverage: CoverageReader;
}

/**
 * Reads the latest curriculum of an owned thread and its coverage marks, then applies the pure reduction.
 * It depends only on the store and coverage ports, so memory and db modes answer the same way for the same data.
 * A thread without a curriculum resolves to null and skips the coverage read.
 */
export function createCurriculumContextReader(
  deps: CurriculumContextReaderDeps,
): CurriculumContextReader {
  return {
    read: async (ownerId, threadId): Promise<CurriculumContext | null> => {
      const stored = await deps.store.latest(ownerId, threadId);
      const compiled =
        stored === null ? null : CurriculumVersionSchema.shape.compiled.parse(stored.compiled);
      const summaries =
        compiled === null ? [] : await deps.coverage.listForThread(ownerId, threadId);
      return curriculumContext(compiled, new Set(summaries.map((summary) => summary.conceptKey)));
    },
  };
}
