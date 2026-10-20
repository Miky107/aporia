import type { Consent } from "@aporia/core/generated";
import type { Repositories } from "@aporia/db";
import type { ConsentReader } from "../../ports/repositories.js";

export function createConsentReader(repos: Repositories): ConsentReader {
  return {
    listActive: async (ownerId) => {
      const rows = await repos.consents.listActive(ownerId);
      return rows.map(
        (row): Consent => ({
          id: row.id,
          kind: row.kind,
          ...(row.scope === null ? {} : { scope: row.scope }),
          grantedAt: row.grantedAt.toISOString(),
          revokedAt: row.revokedAt === null ? null : row.revokedAt.toISOString(),
        }),
      );
    },
  };
}
