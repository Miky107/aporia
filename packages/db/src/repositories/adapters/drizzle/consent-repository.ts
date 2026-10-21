import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { consents } from "../../../schema/security/consents";
import { requireRow } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import type { Consent } from "../../ports/contract-types";
import type { ConsentRepository } from "../../ports/consent-repository";

type ConsentRow = typeof consents.$inferSelect;

export function toConsent(row: ConsentRow): Consent {
  return {
    id: row.id,
    kind: row.kind,
    scope: row.scope,
    grantedAt: row.grantedAt,
    revokedAt: row.revokedAt,
  };
}

export function createDrizzleConsentRepository(db: AporiaDriverDb): ConsentRepository {
  return {
    grant: (learnerId, input) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .insert(consents)
          .values({ learnerId, kind: input.kind, scope: input.scope })
          .returning();
        return toConsent(requireRow(rows, "consent"));
      }),

    revoke: (learnerId, consentId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .update(consents)
          .set({ revokedAt: sql`now()` })
          .where(
            and(
              eq(consents.id, consentId),
              eq(consents.learnerId, learnerId),
              isNull(consents.revokedAt),
            ),
          )
          .returning();
        return toConsent(requireRow(rows, "active consent"));
      }),

    listActive: (learnerId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(consents)
          .where(and(eq(consents.learnerId, learnerId), isNull(consents.revokedAt)))
          .orderBy(asc(consents.grantedAt));
        return rows.map(toConsent);
      }),
  };
}
