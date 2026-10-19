import { real, text, uuid } from "drizzle-orm/pg-core";
import { timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";
import { learners } from "./learners";

// Knowledge components (ADR-018 amendment). Retention acts on these per user, not per thread (ADR-024 section 7).
export const kcs = learner.table("kcs", {
  id: uuidPrimaryKey(),
  learnerId: uuid("learner_id")
    .notNull()
    .references(() => learners.id),
  name: text("name").notNull(),
  pMastery: real("p_mastery"),
  evidenceIds: uuid("evidence_ids").array(),
  updatedAt: timestampTz("updated_at").notNull().defaultNow(),
});
