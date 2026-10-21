import { sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import type { ExpiredExportRef, RetentionRepository } from "../../ports/retention-repository";
import { executeRows } from "../../../driver/result";

// A type alias, not an interface: only an alias satisfies db.execute's Record<string, unknown> row constraint.
type ExpiredExportRow = {
  readonly export_id: string;
  readonly owner_id: string;
  readonly blob_key: string | null;
};

/** Calls the privileged retention functions (migration 0011). The database returns bigint counts as strings. */
export function createDrizzleRetentionRepository(db: AporiaDriverDb): RetentionRepository {
  return {
    async purgeAiInvocationsBefore(cutoff) {
      // Dates go over the wire as ISO strings: postgres-js rejects a raw Date bound inside sql``.
      const rows = await executeRows<{ removed: string | number }>(
        db,
        sql`SELECT security.purge_ai_invocations_before(${cutoff.toISOString()}::timestamptz) AS removed`,
      );
      return Number(rows[0]?.removed ?? 0);
    },

    async listExpiredExports(now, limit) {
      const rows = await executeRows<ExpiredExportRow>(
        db,
        sql`SELECT export_id, owner_id, blob_key FROM security.list_expired_exports(${now.toISOString()}::timestamptz, ${limit}::integer)`,
      );
      return rows.map((row): ExpiredExportRef => ({
        exportId: row.export_id,
        ownerId: row.owner_id,
        blobKey: row.blob_key,
      }));
    },
  };
}
