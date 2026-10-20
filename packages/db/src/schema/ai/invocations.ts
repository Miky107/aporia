import { bigint, index, integer, text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, uuidPrimaryKey } from "../_shared/columns";
import { ai } from "../_shared/pg-schemas";
import { events } from "../interaction/events";
import { sessions } from "../interaction/sessions";
import { learners } from "../learner/learners";

export const invocationOutcome = ai.enum("invocation_outcome", [
  "ok",
  "error",
  "timeout",
  "refused",
  "cached",
  "fallback",
]);

// One row per model call (ADR-020, ADR-034, R-10 section 2.5). Metadata only: prompts and completions
// never land here, only hashes, so "which nodes did task X@vN with model M produce" is an indexed join
// from graph.*.ai_invocation_id.
export const invocations = ai.table(
  "invocations",
  {
    id: uuidPrimaryKey(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => sessions.id),
    // Turn (event) that triggered the call.
    eventId: text("event_id").references(() => events.id),
    taskId: text("task_id").notNull(),
    promptId: text("prompt_id").notNull(),
    promptVersion: integer("prompt_version").notNull(),
    templateHash: text("template_hash").notNull(),
    provider: text("provider").notNull(),
    modelId: text("model_id").notNull(),
    modelVersion: text("model_version"),
    inputHash: text("input_hash").notNull(),
    requestHash: text("request_hash").notNull(),
    outputHash: text("output_hash"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    cachedTokens: integer("cached_tokens"),
    costMicroUsd: bigint("cost_micro_usd", { mode: "number" }),
    latencyMs: integer("latency_ms"),
    outcome: invocationOutcome("outcome").notNull(),
    errorCode: text("error_code"),
    createdAt: createdAtColumn(),
  },
  (table) => [
    index("invocations_learner_id_created_at_idx").on(table.learnerId, table.createdAt.desc()),
    index("invocations_task_id_prompt_version_idx").on(table.taskId, table.promptVersion),
    index("invocations_request_hash_idx").on(table.requestHash),
    index("invocations_event_id_idx").on(table.eventId),
  ],
);
