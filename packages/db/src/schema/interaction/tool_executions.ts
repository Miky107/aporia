import { integer, jsonb, real, text, uuid } from "drizzle-orm/pg-core";
import { uuidPrimaryKey } from "../_shared/columns";
import { interaction } from "../_shared/pg-schemas";
import { sessions } from "./sessions";

export const toolExecutions = interaction.table("tool_executions", {
  id: uuidPrimaryKey(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => sessions.id),
  capabilityId: text("capability_id").notNull(),
  version: text("version"),
  inputsRef: text("inputs_ref"),
  outputsRef: text("outputs_ref"),
  env: jsonb("env"),
  durationMs: integer("duration_ms"),
  cost: real("cost"),
  status: text("status").notNull(),
});
