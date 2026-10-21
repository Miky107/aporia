import { and, eq } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { rebuildProjection } from "../../../projections/rebuild";
import { PROJECTOR_NAME, PROJECTOR_VERSION } from "../../../projections/types";
import { projectionCursor } from "../../../schema/graph/cursor";
import { firstOrNull } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import type {
  ProjectionCursorRecord,
  ProjectionRepository,
} from "../../ports/projection-repository";

async function readCursor(
  db: AporiaDriverDb,
  learnerId: string,
): Promise<ProjectionCursorRecord | null> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(projectionCursor)
      .where(
        and(
          eq(projectionCursor.learnerId, learnerId),
          eq(projectionCursor.projector, PROJECTOR_NAME),
        ),
      )
      .limit(1);
    const row = firstOrNull(rows);
    return row === null
      ? null
      : {
          projector: row.projector,
          version: row.version,
          lastEventId: row.lastEventId,
          updatedAt: row.updatedAt,
        };
  });
}

export function createDrizzleProjectionRepository(
  db: AporiaDriverDb,
  cipher: FieldCipher,
): ProjectionRepository {
  return {
    cursor: (learnerId) => readCursor(db, learnerId),
    isStale: async (learnerId) => {
      const cursor = await readCursor(db, learnerId);
      return cursor !== null && cursor.version < PROJECTOR_VERSION;
    },
    rebuild: (learnerId) =>
      withLearnerScope(db, learnerId, (tx) => rebuildProjection(tx, cipher, learnerId)),
  };
}
