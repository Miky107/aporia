import { type SQL, sql } from "drizzle-orm";
import type { AporiaTx } from "../../_shared/scope";
import { rowCountOf } from "../../../driver/result";

// One statement of the account purge and the report key its affected-row count is filed under.
export interface Step {
  readonly label: string;
  readonly query: SQL;
}

// Subqueries that resolve the rows of one account or learner. They run under the same RLS scopes as the statements
// that embed them, so a row the active scope cannot see is not matched and is reported as a foreign-key failure.
export const userProjects = (userId: string): SQL =>
  sql`SELECT id FROM project.projects WHERE owner_id = ${userId}`;
export const userDocuments = (userId: string): SQL =>
  sql`SELECT id FROM knowledge.source_documents WHERE owner_id = ${userId}`;
export const userNodes = (userId: string): SQL =>
  sql`SELECT id FROM knowledge.knowledge_nodes WHERE created_by = ${userId}`;
export const userSpans = (userId: string): SQL =>
  sql`SELECT id FROM knowledge.source_spans WHERE document_id IN (${userDocuments(userId)})`;
export const userObjectives = (userId: string): SQL =>
  sql`SELECT id FROM knowledge.learning_objectives WHERE node_id IN (${userNodes(userId)})`;
export const userExperiments = (userId: string): SQL =>
  sql`SELECT id FROM project.experiments WHERE project_id IN (${userProjects(userId)})`;
export const userArtifacts = (userId: string): SQL =>
  sql`SELECT id FROM project.artifacts WHERE project_id IN (${userProjects(userId)})`;
export const learnerSessions = (learnerId: string): SQL =>
  sql`SELECT id FROM interaction.sessions WHERE learner_id = ${learnerId}`;
export const learnerThreads = (learnerId: string): SQL =>
  sql`SELECT id FROM interaction.threads WHERE learner_id = ${learnerId}`;
export const learnerMoments = (learnerId: string): SQL =>
  sql`SELECT id FROM interaction.moments WHERE thread_id IN (${learnerThreads(learnerId)}) OR session_id IN (${learnerSessions(learnerId)})`;

// Table names come from this package's own step lists, never from input.
export function deleteWhere(table: string, where: SQL): Step {
  return { label: table, query: sql`DELETE FROM ${sql.raw(table)} WHERE ${where}` };
}

// Runs the steps in order inside the caller's transaction and files each affected-row count under its label.
export async function runSteps(
  tx: AporiaTx,
  steps: readonly Step[],
  counts: Record<string, number>,
): Promise<void> {
  for (const step of steps) {
    const result = await tx.execute(step.query);
    counts[step.label] = (counts[step.label] ?? 0) + rowCountOf(result);
  }
}
