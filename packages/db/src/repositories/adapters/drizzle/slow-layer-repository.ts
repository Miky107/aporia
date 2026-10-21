import { and, eq, isNull, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { slowLayers } from "../../../schema/interaction/slow_layers";
import { assertUuid } from "../../_shared/ids";
import { firstOrNull } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import { requireVisibleThread } from "../../_shared/visibility";
import type {
  NewSlowLayer,
  SlowLayer,
  SlowLayerKind,
  SlowLayerRepository,
} from "../../ports/slow-layer-repository";

type SlowLayerRow = typeof slowLayers.$inferSelect;

function toLayer(row: SlowLayerRow): SlowLayer {
  return {
    sandboxRef: row.sandboxRef,
    threadId: row.threadId,
    sessionId: row.sessionId,
    momentId: row.momentId,
    turnId: row.turnId,
    kind: row.kind as SlowLayerKind,
    code: row.code,
    concept: row.concept,
    gapReportedAt: row.gapReportedAt,
    createdAt: row.createdAt,
  };
}

// FK checks bypass RLS, so the thread visibility check runs first: a layer can only attach to a visible thread.
async function insertLayer(
  db: AporiaDriverDb,
  learnerId: string,
  layer: NewSlowLayer,
): Promise<void> {
  assertUuid(layer.threadId, "threadId");
  assertUuid(layer.sessionId, "sessionId");
  assertUuid(layer.sandboxRef, "sandboxRef");
  await withLearnerScope(db, learnerId, async (tx) => {
    await requireVisibleThread(tx, layer.threadId);
    await tx.insert(slowLayers).values({ ...layer, learnerId });
  });
}

const isUuidLike = (value: string): boolean => /^[0-9a-f-]{36}$/i.test(value);

async function readLayer(
  db: AporiaDriverDb,
  learnerId: string,
  sandboxRef: string,
): Promise<SlowLayer | null> {
  if (!isUuidLike(sandboxRef)) return null;
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(slowLayers)
      .where(and(eq(slowLayers.sandboxRef, sandboxRef), eq(slowLayers.learnerId, learnerId)))
      .limit(1);
    const row = firstOrNull(rows);
    return row === null ? null : toLayer(row);
  });
}

async function markGap(
  db: AporiaDriverDb,
  learnerId: string,
  sandboxRef: string,
): Promise<boolean> {
  if (!isUuidLike(sandboxRef)) return false;
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .update(slowLayers)
      .set({ gapReportedAt: sql`now()` })
      .where(
        and(
          eq(slowLayers.sandboxRef, sandboxRef),
          eq(slowLayers.learnerId, learnerId),
          isNull(slowLayers.gapReportedAt),
        ),
      )
      .returning({ id: slowLayers.id });
    return rows.length > 0;
  });
}

export function createDrizzleSlowLayerRepository(db: AporiaDriverDb): SlowLayerRepository {
  return {
    insert: (learnerId, layer) => insertLayer(db, learnerId, layer),
    get: (learnerId, sandboxRef) => readLayer(db, learnerId, sandboxRef),
    markGap: (learnerId, sandboxRef) => markGap(db, learnerId, sandboxRef),
  };
}
