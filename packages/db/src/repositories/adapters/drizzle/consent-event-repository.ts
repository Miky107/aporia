import { desc, eq } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { CONSENT_PURPOSES, consentEvents } from "../../../schema/security/privacy";
import { requireRow } from "../../_shared/rows";
import { withUserScope } from "../../_shared/scope";
import type {
  ConsentEventPurpose,
  ConsentEventRecord,
  ConsentEventRepository,
  NewConsentEvent,
} from "../../ports/consent-event-repository";

type ConsentEventRow = typeof consentEvents.$inferSelect;

function isConsentEventPurpose(value: string): value is ConsentEventPurpose {
  return (CONSENT_PURPOSES as readonly string[]).includes(value);
}

function toRecord(row: ConsentEventRow): ConsentEventRecord {
  // The CHECK constraint keeps the column inside CONSENT_PURPOSES, so a miss means the schema has drifted.
  if (!isConsentEventPurpose(row.purpose))
    throw new Error(`unknown consent purpose in storage: ${row.purpose}`);
  return {
    purpose: row.purpose,
    granted: row.granted,
    policyVersion: row.policyVersion,
    recordedAt: row.recordedAt,
  };
}

/** Standalone (not in Repositories): the policy port in apps/api is the only consumer. Every call runs under app.user_id. */
export function createDrizzleConsentEventRepository(db: AporiaDriverDb): ConsentEventRepository {
  return {
    append: (userId, event: NewConsentEvent) =>
      withUserScope(db, userId, async (tx) => {
        const rows = await tx
          .insert(consentEvents)
          .values({
            userId,
            purpose: event.purpose,
            granted: event.granted,
            policyVersion: event.policyVersion,
          })
          .returning();
        return toRecord(requireRow(rows, "consent event"));
      }),

    latestByPurpose: (userId) =>
      withUserScope(db, userId, async (tx) => {
        const rows = await tx
          .selectDistinctOn([consentEvents.purpose])
          .from(consentEvents)
          .where(eq(consentEvents.userId, userId))
          .orderBy(consentEvents.purpose, desc(consentEvents.recordedAt));
        return rows.map(toRecord);
      }),
  };
}
