import { integer, text } from "drizzle-orm/pg-core";
import { timestampTz } from "../_shared/columns";
import { knowledge } from "../_shared/pg-schemas";

// Every publish of the shared knowledge layer takes the next version; prereq_closure and
// contract_scope rows carry it so a stale projection is detectable.
export const curriculumVersions = knowledge.table("curriculum_versions", {
  version: integer("version").primaryKey().generatedAlwaysAsIdentity(),
  publishedAt: timestampTz("published_at").notNull().defaultNow(),
  note: text("note"),
});
