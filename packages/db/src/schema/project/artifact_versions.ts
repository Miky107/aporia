import { text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { project } from "../_shared/pg-schemas";
import { artifacts } from "./artifacts";

// Append-only (trigger in the hand-written migration).
export const artifactVersions = project.table("artifact_versions", {
  id: uuidPrimaryKey(),
  artifactId: uuid("artifact_id")
    .notNull()
    .references(() => artifacts.id),
  storageRef: text("storage_ref").notNull(),
  hash: text("hash").notNull(),
  generatedFrom: text("generated_from").array(),
  createdAt: createdAtColumn(),
});
