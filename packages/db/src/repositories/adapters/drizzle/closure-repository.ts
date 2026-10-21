import { and, asc, desc, eq } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { curriculumVersions } from "../../../schema/knowledge/curriculum_versions";
import { prereqClosure } from "../../../schema/knowledge/prereq_closure";
import { LIMITS } from "../../_shared/validation";
import type { ClosureEntry, ClosureRepository } from "../../ports/closure-repository";

const cap = (limit: number | undefined): number =>
  Math.min(LIMITS.listPage, Math.max(1, Math.trunc(limit ?? LIMITS.listPage)));

export function createDrizzleClosureRepository(db: AporiaDriverDb): ClosureRepository {
  return {
    currentVersion: async () => {
      const rows = await db
        .select({ version: curriculumVersions.version })
        .from(curriculumVersions)
        .orderBy(desc(curriculumVersions.version))
        .limit(1);
      return rows[0]?.version ?? null;
    },

    ancestors: async (knId, limit): Promise<ClosureEntry[]> => {
      const rows = await db
        .select({ knId: prereqClosure.ancestor, depth: prereqClosure.depth })
        .from(prereqClosure)
        .where(eq(prereqClosure.descendant, knId))
        .orderBy(asc(prereqClosure.depth))
        .limit(cap(limit));
      return rows;
    },

    descendants: async (knId, limit): Promise<ClosureEntry[]> => {
      const rows = await db
        .select({ knId: prereqClosure.descendant, depth: prereqClosure.depth })
        .from(prereqClosure)
        .where(and(eq(prereqClosure.ancestor, knId)))
        .orderBy(asc(prereqClosure.depth))
        .limit(cap(limit));
      return rows;
    },
  };
}
