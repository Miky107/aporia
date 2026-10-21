import { and, eq, isNull, ne, sql } from "drizzle-orm";
import type { FieldCipher } from "../../crypto/field-cipher";
import { seal } from "../../crypto/envelope";
import type { AporiaTx } from "../../repositories/_shared/scope";
import { graphFrontier } from "../../schema/graph/frontier";
import { graphMastery } from "../../schema/graph/mastery";
import { learnerEdges } from "../../schema/graph/edges";
import { learnerNodes } from "../../schema/graph/nodes";
import { learnerConceptLinks } from "../../schema/graph/concept-links";
import { momentPins } from "../../schema/interaction/moment_pins";
import { assessmentEvidence } from "../../schema/learner/assessment_evidence";
import type {
  AddEdge,
  AddEvidence,
  AddLink,
  AddNode,
  ClosePin,
  DecideLink,
  Delta,
  DropFrontier,
  Invalidate,
  OpenPin,
  UpsertFrontier,
  UpsertMastery,
} from "../types";
import { chunked } from "./batching";

type Of<T extends Delta["op"]> = Extract<Delta, { op: T }>;

function only<T extends Delta["op"]>(deltas: readonly Delta[], op: T): Of<T>[] {
  return deltas.filter((delta): delta is Of<T> => delta.op === op);
}

// Every row is written: one INSERT per batch, in order, on the caller's transaction (no row is truncated).
async function insertInBatches<T>(
  rows: readonly T[],
  insert: (batch: T[]) => PromiseLike<unknown>,
): Promise<void> {
  for (const batch of chunked(rows)) {
    await insert(batch);
  }
}

async function insertNodes(
  tx: AporiaTx,
  cipher: FieldCipher,
  deltas: readonly AddNode[],
): Promise<void> {
  const values = await Promise.all(
    deltas.map(async (d) => ({
      id: d.id,
      learnerId: d.learnerId,
      threadId: d.threadId,
      kind: d.nodeKind,
      title: d.title,
      body: await seal(cipher, d.learnerId, d.body),
      origin: d.origin,
      confidence: d.confidence,
      sourceEventId: d.sourceEventId,
      aiInvocationId: d.aiInvocationId,
      tValid: d.tValid,
    })),
  );
  await insertInBatches(values, (batch) =>
    tx.insert(learnerNodes).values(batch).onConflictDoNothing({ target: learnerNodes.id }),
  );
}

async function insertEdges(tx: AporiaTx, deltas: readonly AddEdge[]): Promise<void> {
  const values = deltas.map((d) => ({
    id: d.id,
    learnerId: d.learnerId,
    kind: d.edgeKind,
    fromId: d.fromId,
    toId: d.toId,
    toKnId: d.toKnId,
    weight: d.weight,
    polarity: d.polarity,
    confidence: d.confidence,
    origin: d.origin,
    sourceEventId: d.sourceEventId,
    aiInvocationId: d.aiInvocationId,
    tValid: d.tValid,
  }));
  await insertInBatches(values, (batch) =>
    tx.insert(learnerEdges).values(batch).onConflictDoNothing({ target: learnerEdges.id }),
  );
}

async function invalidate(tx: AporiaTx, deltas: readonly Invalidate[]): Promise<void> {
  for (const d of deltas) {
    const table = d.target === "node" ? learnerNodes : learnerEdges;
    await tx
      .update(table)
      .set({ tInvalid: d.at })
      .where(and(eq(table.id, d.id), eq(table.learnerId, d.learnerId), isNull(table.tInvalid)));
  }
}

async function upsertMastery(tx: AporiaTx, deltas: readonly UpsertMastery[]): Promise<void> {
  const values = deltas.map(({ row, learnerId, eventId, at }) => ({
    learnerId,
    knId: row.knId,
    alpha: row.alpha,
    beta: row.beta,
    state: row.state,
    counts: { ...row.counts },
    lastTransferAt: row.lastTransferAt,
    lastReviewAt: row.lastReviewAt,
    nextReviewAt: row.nextReviewAt,
    intervalDays: row.intervalDays,
    helpProfile: row.helpProfile === null ? null : { ...row.helpProfile },
    lastEventId: eventId,
    updatedAt: at,
  }));
  await insertInBatches(values, (batch) =>
    tx
      .insert(graphMastery)
      .values(batch)
      .onConflictDoUpdate({
        target: [graphMastery.learnerId, graphMastery.knId],
        set: {
          alpha: sql`excluded.alpha`,
          beta: sql`excluded.beta`,
          state: sql`excluded.state`,
          counts: sql`excluded.counts`,
          lastTransferAt: sql`excluded.last_transfer_at`,
          lastReviewAt: sql`excluded.last_review_at`,
          nextReviewAt: sql`excluded.next_review_at`,
          intervalDays: sql`excluded.interval_days`,
          helpProfile: sql`excluded.help_profile`,
          lastEventId: sql`excluded.last_event_id`,
          updatedAt: sql`excluded.updated_at`,
        },
      }),
  );
}

async function frontier(
  tx: AporiaTx,
  upserts: readonly UpsertFrontier[],
  drops: readonly DropFrontier[],
): Promise<void> {
  for (const d of drops) {
    await tx
      .delete(graphFrontier)
      .where(
        and(
          eq(graphFrontier.learnerId, d.learnerId),
          eq(graphFrontier.contractId, d.contractId),
          eq(graphFrontier.knId, d.knId),
        ),
      );
  }
  const values = upserts.map((d) => ({
    learnerId: d.learnerId,
    contractId: d.contractId,
    knId: d.knId,
    score: d.score,
    stretch: d.stretch,
    reason: d.reason,
  }));
  await insertInBatches(values, (batch) =>
    tx
      .insert(graphFrontier)
      .values(batch)
      .onConflictDoUpdate({
        target: [graphFrontier.learnerId, graphFrontier.contractId, graphFrontier.knId],
        set: {
          score: sql`excluded.score`,
          stretch: sql`excluded.stretch`,
          reason: sql`excluded.reason`,
          updatedAt: sql`now()`,
        },
      }),
  );
}

async function insertEvidence(tx: AporiaTx, deltas: readonly AddEvidence[]): Promise<void> {
  const values = deltas.map((d) => ({
    learnerId: d.learnerId,
    knIds: [...d.knIds],
    eventId: d.eventId,
    momentId: d.momentId,
    threadId: d.threadId,
    sessionId: d.sessionId,
    itemHash: d.itemHash,
    kind: d.kind,
    outcome: d.outcome,
    weight: d.weight,
    confidence: d.confidence,
    helpLevel: d.helpLevel,
    createdAt: d.createdAt,
  }));
  await insertInBatches(values, (batch) =>
    tx.insert(assessmentEvidence).values(batch).onConflictDoNothing(),
  );
}

async function openPins(tx: AporiaTx, deltas: readonly OpenPin[]): Promise<void> {
  for (const d of deltas) {
    await tx
      .update(momentPins)
      .set({ unpinnedAt: d.at })
      .where(
        and(
          eq(momentPins.momentId, d.momentId),
          isNull(momentPins.unpinnedAt),
          ne(momentPins.sourceEventId, d.eventId),
        ),
      );
    await tx
      .insert(momentPins)
      .values({
        sourceEventId: d.eventId,
        learnerId: d.learnerId,
        threadId: d.threadId,
        momentId: d.momentId,
        name: d.name,
        pinnedAt: d.at,
      })
      .onConflictDoNothing({ target: momentPins.sourceEventId });
  }
}

async function closePins(tx: AporiaTx, deltas: readonly ClosePin[]): Promise<void> {
  for (const d of deltas) {
    await tx
      .update(momentPins)
      .set({ unpinnedAt: d.at })
      .where(
        and(
          eq(momentPins.momentId, d.momentId),
          eq(momentPins.learnerId, d.learnerId),
          isNull(momentPins.unpinnedAt),
        ),
      );
  }
}

async function insertLinks(tx: AporiaTx, deltas: readonly AddLink[]): Promise<void> {
  const values = deltas.map((d) => ({
    id: d.id,
    learnerId: d.learnerId,
    nodeAId: d.nodeAId,
    nodeBId: d.nodeBId,
    relation: d.relation,
    mapping: d.mapping,
    status: "suggested",
    score: d.score,
    origin: d.origin,
    suggestedEventId: d.suggestedEventId,
    recordedAt: d.recordedAt,
  }));
  // No conflict target: a repeated id or a repeated pair (learner, nodes, relation) keeps the first row.
  await insertInBatches(values, (batch) =>
    tx.insert(learnerConceptLinks).values(batch).onConflictDoNothing(),
  );
}

// Only a suggested link takes a decision; a replayed or conflicting decision matches no row.
async function settleLinks(tx: AporiaTx, deltas: readonly DecideLink[]): Promise<void> {
  for (const d of deltas) {
    await tx
      .update(learnerConceptLinks)
      .set({ status: d.status, decidedEventId: d.eventId, decidedAt: d.at })
      .where(
        and(
          eq(learnerConceptLinks.id, d.linkId),
          eq(learnerConceptLinks.learnerId, d.learnerId),
          eq(learnerConceptLinks.status, "suggested"),
        ),
      );
  }
}

// Applies deltas in dependency order (nodes before edges, mastery before frontier).
export async function applyDeltas(
  tx: AporiaTx,
  cipher: FieldCipher,
  deltas: readonly Delta[],
): Promise<void> {
  await insertNodes(tx, cipher, only(deltas, "AddNode"));
  await insertEdges(tx, only(deltas, "AddEdge"));
  await invalidate(tx, only(deltas, "Invalidate"));
  await insertEvidence(tx, only(deltas, "AddEvidence"));
  await upsertMastery(tx, only(deltas, "UpsertMastery"));
  await frontier(tx, only(deltas, "UpsertFrontier"), only(deltas, "DropFrontier"));
  await openPins(tx, only(deltas, "OpenPin"));
  await closePins(tx, only(deltas, "ClosePin"));
  await insertLinks(tx, only(deltas, "AddLink"));
  await settleLinks(tx, only(deltas, "DecideLink"));
}
