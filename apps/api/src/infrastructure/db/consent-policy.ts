import { createDrizzleConsentEventRepository, type AporiaDriverDb } from "@aporia/db";
import type { ConsentPolicy } from "../../ports/consent.js";

/** Consent history in `security.consent_events`. Rows are scoped to the learner by app.user_id through row-level security. */
export function createDbConsentPolicy(db: AporiaDriverDb): ConsentPolicy {
  const events = createDrizzleConsentEventRepository(db);
  return {
    latest: (userId) => events.latestByPurpose(userId),
    record: (userId, change) => events.append(userId, change),
  };
}
