import { boolean, jsonb, text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { knowledge } from "../_shared/pg-schemas";
import { knowledgeNodes } from "./knowledge_nodes";

export const learningObjectives = knowledge.table("learning_objectives", {
  id: uuidPrimaryKey(),
  nodeId: uuid("node_id")
    .notNull()
    .references(() => knowledgeNodes.id),
  statement: text("statement").notNull(),
  requires: text("requires").array(),
  competencies: text("competencies").array(),
  evidenceRequired: jsonb("evidence_required"),
  depthBranch: boolean("depth_branch").notNull().default(false),
  mandatory: boolean("mandatory").notNull().default(false),
});
