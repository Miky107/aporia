import { type SQL, sql } from "drizzle-orm";
import { requireRow } from "../../_shared/rows";
import type { AporiaTx } from "../../_shared/scope";
import { ErasureBlocked } from "../../ports/erasure-repository";
import {
  type Step,
  deleteWhere,
  userDocuments,
  userNodes,
  userObjectives,
  userProjects,
  userSpans,
} from "./account-erasure-steps";
import { executeRows } from "../../../driver/result";

const byUser = (userId: string): SQL => sql`user_id = ${userId}`;
const ofProjects = (userId: string): SQL => sql`project_id IN (${userProjects(userId)})`;

type AppendOnlyBlocker = readonly [table: string, where: (userId: string) => SQL];

// Append-only tables the purge cannot erase yet. A row that reaches the account blocks the purge: the transaction throws
// ErasureBlocked before anything is deleted, so nothing is half-erased. Project append-only rows have an erase path
// (eraseProjectAppendOnly), so the list is empty today.
const UNHANDLED_APPEND_ONLY: readonly AppendOnlyBlocker[] = [];

export async function assertNoAppendOnlyRows(tx: AporiaTx, userId: string): Promise<void> {
  for (const [table, where] of UNHANDLED_APPEND_ONLY) {
    const rows = await executeRows<{ n: number }>(
      tx,
      sql`SELECT count(*)::int AS n FROM ${sql.raw(table)} WHERE ${where(userId)}`,
    );
    if (requireRow(rows, "append-only guard").n > 0) {
      throw new ErasureBlocked(table);
    }
  }
}

// security.erase_user_project_append_only removes the user's artifact versions and protocol snapshots. It needs
// app.user_id set to this user, which the purge transaction has done. It must run before projectChildSteps: artifact
// versions reference artifacts, and experiments point at snapshots.
export async function eraseProjectAppendOnly(
  tx: AporiaTx,
  userId: string,
  counts: Record<string, number>,
): Promise<void> {
  const rows = await executeRows<{ artifact_versions: number; protocol_snapshots: number }>(
    tx,
    sql`SELECT artifact_versions::int AS artifact_versions, protocol_snapshots::int AS protocol_snapshots FROM security.erase_user_project_append_only(${userId}::uuid)`,
  );
  const removed = requireRow(rows, "project append-only erasure");
  counts["project.artifact_versions"] = removed.artifact_versions;
  counts["project.protocol_snapshots"] = removed.protocol_snapshots;
}

// Blob keys of the account's export bundles, read before data_exports is deleted. The caller removes the blobs.
export async function dataExportBlobKeys(tx: AporiaTx, userId: string): Promise<string[]> {
  const rows = await executeRows<{ blob_key: string }>(
    tx,
    sql`SELECT blob_key FROM security.data_exports WHERE user_id = ${userId} AND blob_key IS NOT NULL`,
  );
  return rows.map((row) => row.blob_key);
}

// Project children that reference graph nodes or projects. Permissions reference projects; the rest reference graph
// nodes as well, so they all go before the learner's graph nodes.
export function projectChildSteps(userId: string): readonly Step[] {
  return [
    deleteWhere("security.permissions", byUser(userId)),
    deleteWhere("project.deliverables", ofProjects(userId)),
    deleteWhere("project.objections", ofProjects(userId)),
    deleteWhere("project.claims", ofProjects(userId)),
    deleteWhere("project.graph_edges", ofProjects(userId)),
    deleteWhere("project.experiments", ofProjects(userId)),
    deleteWhere("project.artifacts", ofProjects(userId)),
  ];
}

// Account-created knowledge. Curated rows (created_by NULL) are shared knowledge and survive; edges touching the
// account's nodes go, and curated edges keep their rows with the account's source span cleared. Children first.
export function knowledgeSteps(userId: string): readonly Step[] {
  const nodes = userNodes(userId);
  const documents = userDocuments(userId);
  const spans = userSpans(userId);
  const objectives = userObjectives(userId);
  return [
    deleteWhere(
      "knowledge.section_objective_links",
      sql`objective_id IN (${objectives}) OR document_id IN (${documents})`,
    ),
    deleteWhere(
      "knowledge.node_sources",
      sql`node_id IN (${nodes}) OR document_id IN (${documents}) OR span_id IN (${spans})`,
    ),
    deleteWhere("knowledge.knowledge_edges", sql`from_id IN (${nodes}) OR to_id IN (${nodes})`),
    {
      label: "knowledge.knowledge_edges.source_span_cleared",
      query: sql`UPDATE knowledge.knowledge_edges SET source_span_id = NULL WHERE source_span_id IN (${spans})`,
    },
    deleteWhere("knowledge.learning_objectives", sql`node_id IN (${nodes})`),
    deleteWhere("knowledge.knowledge_nodes", sql`created_by = ${userId}`),
    deleteWhere("knowledge.source_spans", sql`document_id IN (${documents})`),
    deleteWhere("knowledge.source_documents", sql`owner_id = ${userId}`),
  ];
}

// Account-owned rows that go last among the user's data, after the projects and learner rows that reference them.
export function userOwnedSteps(userId: string): readonly Step[] {
  return [
    deleteWhere("project.projects", sql`owner_id = ${userId}`),
    deleteWhere("interaction.jobs", sql`owner_id = ${userId}`),
    deleteWhere("security.data_exports", byUser(userId)),
    deleteWhere("security.consent_events", byUser(userId)),
    deleteWhere("security.companion_devices", byUser(userId)),
    deleteWhere("security.provider_credentials", byUser(userId)),
    // security.rate_limit_buckets is not listed: its keys are HMAC digests (ADR-041 decision a), so the purge cannot find
    // an account's buckets. Idle buckets are pruned by the retention job instead.
  ];
}
