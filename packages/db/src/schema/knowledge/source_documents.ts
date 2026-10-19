import { text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { knowledge } from "../_shared/pg-schemas";

export const sourceDocuments = knowledge.table("source_documents", {
  id: uuidPrimaryKey(),
  ownerId: uuid("owner_id").notNull(),
  title: text("title").notNull(),
  kind: text("kind").notNull(),
  license: text("license"),
  originUrl: text("origin_url"),
  storageRef: text("storage_ref"),
  hash: text("hash"),
  status: text("status").notNull(),
  createdAt: createdAtColumn(),
});
