import { index, integer, primaryKey, smallint, uuid } from "drizzle-orm/pg-core";
import { knowledge } from "../_shared/pg-schemas";
import { curriculumVersions } from "./curriculum_versions";
import { knowledgeNodes } from "./knowledge_nodes";

// Transitive closure of `prerequisite` edges, bounded to depth 6 and rebuilt at publish time
// (R-10 section 3.2). descendant depends on ancestor, `depth` hops away. Reads never recurse.
export const prereqClosure = knowledge.table(
  "prereq_closure",
  {
    descendant: uuid("descendant")
      .notNull()
      .references(() => knowledgeNodes.id, { onDelete: "cascade" }),
    ancestor: uuid("ancestor")
      .notNull()
      .references(() => knowledgeNodes.id, { onDelete: "cascade" }),
    depth: smallint("depth").notNull(),
    version: integer("version")
      .notNull()
      .references(() => curriculumVersions.version),
  },
  (table) => [
    primaryKey({ columns: [table.descendant, table.ancestor] }),
    index("prereq_closure_descendant_depth_idx").on(table.descendant, table.depth),
    index("prereq_closure_ancestor_depth_idx").on(table.ancestor, table.depth),
  ],
);
