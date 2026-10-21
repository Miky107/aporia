import { and, asc, eq, gt, isNotNull } from "drizzle-orm";
import { type FieldCipher } from "../crypto/field-cipher";
import { open } from "../crypto/envelope";
import type { AporiaTx } from "../repositories/_shared/scope";
import { learnerEdges } from "../schema/graph/edges";
import { learnerConceptLinks } from "../schema/graph/concept-links";
import { projectionCursor } from "../schema/graph/cursor";
import { graphFrontier } from "../schema/graph/frontier";
import { graphMastery } from "../schema/graph/mastery";
import { learnerNodes } from "../schema/graph/nodes";
import { events } from "../schema/interaction/events";
import { momentPins } from "../schema/interaction/moment_pins";
import { assessmentEvidence } from "../schema/learner/assessment_evidence";
import { type HandlerRegistry, defaultRegistry } from "./registry";
import { projectEvent } from "./runner";
import { createDrizzleProjectionStore } from "./store/drizzle-store";
import { PROJECTOR_NAME, type ProjectableEvent } from "./types";

const PAGE_SIZE = 500;

// Removes everything the projector derives for one learner. Deletes only derived rows: events, moments,
// ai.invocations and evidence that predates evidence.recorded (event_id IS NULL) are source data.
async function clearProjection(tx: AporiaTx, learnerId: string): Promise<void> {
  await tx.delete(graphFrontier).where(eq(graphFrontier.learnerId, learnerId));
  await tx.delete(graphMastery).where(eq(graphMastery.learnerId, learnerId));
  await tx.delete(learnerEdges).where(eq(learnerEdges.learnerId, learnerId));
  await tx.delete(learnerConceptLinks).where(eq(learnerConceptLinks.learnerId, learnerId));
  await tx.delete(learnerNodes).where(eq(learnerNodes.learnerId, learnerId));
  await tx.delete(momentPins).where(eq(momentPins.learnerId, learnerId));
  await tx
    .delete(assessmentEvidence)
    .where(and(eq(assessmentEvidence.learnerId, learnerId), isNotNull(assessmentEvidence.eventId)));
  await tx
    .delete(projectionCursor)
    .where(
      and(
        eq(projectionCursor.learnerId, learnerId),
        eq(projectionCursor.projector, PROJECTOR_NAME),
      ),
    );
}

async function pageOfEvents(
  tx: AporiaTx,
  learnerId: string,
  after: string,
): Promise<(typeof events.$inferSelect)[]> {
  return tx
    .select()
    .from(events)
    .where(and(eq(events.learnerId, learnerId), gt(events.id, after)))
    .orderBy(asc(events.id))
    .limit(PAGE_SIZE);
}

async function toProjectable(
  cipher: FieldCipher,
  row: typeof events.$inferSelect,
): Promise<ProjectableEvent> {
  return {
    id: row.id,
    learnerId: row.learnerId,
    threadId: row.threadId,
    sessionId: row.sessionId,
    ts: row.ts,
    type: row.type,
    payload: await open(cipher, row.learnerId, row.payload),
  };
}

// Replays the learner's whole log through the current projector version, in ULID order, inside the
// caller's transaction (so readers never see a half-built projection). Returns the number of events replayed.
export async function rebuildProjection(
  tx: AporiaTx,
  cipher: FieldCipher,
  learnerId: string,
  registry: HandlerRegistry = defaultRegistry,
): Promise<number> {
  await clearProjection(tx, learnerId);
  const store = createDrizzleProjectionStore(tx, cipher);
  let after = "";
  let replayed = 0;
  for (;;) {
    const page = await pageOfEvents(tx, learnerId, after);
    for (const row of page) {
      await projectEvent(store, await toProjectable(cipher, row), registry);
    }
    replayed += page.length;
    const last = page.at(-1);
    if (last === undefined || page.length < PAGE_SIZE) {
      return replayed;
    }
    after = last.id;
  }
}
