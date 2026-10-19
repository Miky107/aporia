import { jsonb, uuid } from "drizzle-orm/pg-core";
import { timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { security } from "../_shared/pg-schemas";
import { learners } from "../learner/learners";

// Kinds from contracts/schemas/consent.schema.yaml.
export const consentKind = security.enum("consent_kind", [
  "data_for_evals",
  "audio_retention_days",
  "mcp_server",
  "provider_without_zdr",
  "debug_consent",
]);

// Consent is revoked by setting revoked_at, never deleted (audit trail).
export const consents = security.table("consents", {
  id: uuidPrimaryKey(),
  learnerId: uuid("learner_id")
    .notNull()
    .references(() => learners.id),
  kind: consentKind("kind").notNull(),
  scope: jsonb("scope").$type<Record<string, unknown>>(),
  grantedAt: timestampTz("granted_at").notNull().defaultNow(),
  revokedAt: timestampTz("revoked_at"),
});
