import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { momentPins } from "../../../schema/interaction/moment_pins";
import { firstOrNull } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import { LIMITS, assertMaxLength } from "../../_shared/validation";
import type { MomentPin, PinCommand, PinRepository } from "../../ports/pin-repository";
import { appendEventInTx } from "./event-repository";

type PinRow = typeof momentPins.$inferSelect;

export function toPin(row: PinRow): MomentPin {
  return {
    sourceEventId: row.sourceEventId,
    threadId: row.threadId,
    momentId: row.momentId,
    name: row.name,
    pinnedAt: row.pinnedAt,
    unpinnedAt: row.unpinnedAt,
  };
}

function recordPin(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  command: PinCommand & { readonly name: string },
): Promise<MomentPin | null> {
  assertMaxLength(command.name, LIMITS.pinnedName, "moment.pinnedName");
  return withLearnerScope(db, learnerId, async (tx) => {
    const event = await appendEventInTx(tx, cipher, learnerId, {
      id: command.eventId,
      sessionId: command.sessionId,
      type: "moment.pin",
      payload: { momentId: command.momentId, pinnedName: command.name },
      causationId: null,
    });
    if (event === null) {
      return null;
    }
    const rows = await tx
      .select()
      .from(momentPins)
      .where(eq(momentPins.sourceEventId, event.id))
      .limit(1);
    const row = firstOrNull(rows);
    return row === null ? null : toPin(row);
  });
}

export function createDrizzlePinRepository(db: AporiaDriverDb, cipher: FieldCipher): PinRepository {
  return {
    pin: (learnerId, command) => recordPin(db, cipher, learnerId, command),

    unpin: (learnerId, command) =>
      withLearnerScope(db, learnerId, async (tx) => {
        await appendEventInTx(tx, cipher, learnerId, {
          id: command.eventId,
          sessionId: command.sessionId,
          type: "moment.unpin",
          payload: { momentId: command.momentId },
          causationId: null,
        });
      }),

    listOpenByThread: (learnerId, threadId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(momentPins)
          .where(
            and(
              eq(momentPins.learnerId, learnerId),
              eq(momentPins.threadId, threadId),
              isNull(momentPins.unpinnedAt),
            ),
          )
          .orderBy(desc(momentPins.pinnedAt))
          .limit(LIMITS.listPage);
        return rows.map(toPin);
      }),

    history: (learnerId, momentId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(momentPins)
          .where(and(eq(momentPins.learnerId, learnerId), eq(momentPins.momentId, momentId)))
          .orderBy(asc(momentPins.pinnedAt))
          .limit(LIMITS.listPage);
        return rows.map(toPin);
      }),
  };
}
