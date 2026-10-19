import { jsonb, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { learner } from "../_shared/pg-schemas";

// user_id links to the external identity provider; there is no users table in SPEC-14.
export const learners = learner.table("learners", {
  id: uuidPrimaryKey(),
  userId: uuid("user_id").notNull().unique(),
  profile: jsonb("profile").notNull().default({}),
});
