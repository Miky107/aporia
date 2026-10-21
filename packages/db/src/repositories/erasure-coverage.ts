// Coverage registry for account erasure (ADR-025). Every table with an owner column (user_id, learner_id, owner_id,
// created_by), a learner or account foreign key, or rows derived from those has an explicit strategy here. The
// introspection test in erasure-coverage.test.ts fails when such a table has no entry, so a new table cannot ship without
// a decision about how its rows are erased. Keys are `schema.table` as produced by drizzle's getTableConfig.

export type ErasureStrategy =
  // owned: the account purge filters the table by an owner column or key suffix.
  | "owned"
  // derived: no owner column; rows are removed through the parent rows the purge deletes (named in `note`).
  | "derived"
  // cascade: removed by ON DELETE CASCADE from `parent`.
  | "cascade"
  // function: append-only; removed only by security.erase_learner_append_only.
  | "function"
  // guarded: append-only with no privileged path; the purge refuses (ErasureBlocked) while rows reach the account.
  | "guarded"
  // nulled: the row survives as shared knowledge; its personal reference is cleared.
  | "nulled"
  // tombstone: the audit row survives; user and target identifiers are cleared at completion.
  | "tombstone"
  // unlinked: no owner column and no reversible link to an account; pruned by the retention job when idle (ADR-041 a).
  | "unlinked";

export interface CoverageEntry {
  readonly strategy: ErasureStrategy;
  readonly note: string;
  readonly parent?: string;
}

const owned = (note: string): CoverageEntry => ({ strategy: "owned", note });
const derived = (note: string): CoverageEntry => ({ strategy: "derived", note });

// Tables with no owner column, no learner or account foreign key, and no per-account rows. Reviewed: curriculum publish
// sequence only. Anything else must have a registry entry instead.
export const SHARED_REFERENCE_ALLOW_LIST: readonly string[] = ["knowledge.curriculum_versions"];

export const ERASURE_COVERAGE: Readonly<Record<string, CoverageEntry>> = {
  "auth.users": owned("account row; deleted last"),
  "auth.oauth_identities": owned("external identity links of the account"),
  "auth.one_time_tokens": owned("one-time tokens of the account"),
  "auth.password_credentials": owned("password hash of the account"),
  "auth.personal_access_tokens": owned("personal access tokens of the account"),
  "auth.sessions": owned("sessions of the account"),
  "ai.invocations": owned(
    "AI invocation records of the learner; deleted before events (no-action FK)",
  ),
  "graph.concept_links": owned(
    "concept links of the learner; deleted before events (no-action FK)",
  ),
  "graph.edges": owned("learner graph edges; deleted before events and invocations"),
  "graph.frontier": owned("learner frontier"),
  "graph.mastery": owned("learner mastery; deleted before events"),
  "graph.nodes": owned("learner graph nodes; deleted before events, invocations and threads"),
  "graph.projection_cursor": owned("learner projection cursor; deleted before events"),
  "interaction.activities": derived("removed with the account's sessions and moments"),
  "interaction.annotations": derived("removed with the account's moments (no-action FK)"),
  "interaction.decisions": derived("removed with the account's sessions and activities"),
  "interaction.events": {
    strategy: "function",
    note: "append-only; removed by security.erase_learner_append_only",
  },
  "interaction.jobs": owned("jobs owned by the account; the erasure job's own row is removed last"),
  "interaction.moment_pins": owned("moment pins of the learner; deleted before events and moments"),
  "interaction.moments": {
    strategy: "function",
    note: "append-only; removed by security.erase_learner_append_only",
  },
  "interaction.notebook_cursors": owned("notebook cursors of the learner"),
  "interaction.notebook_entries": owned(
    "notebook entries of the learner; deleted before events and moments",
  ),
  "interaction.reflections": derived("removed with the account's sessions and events"),
  "interaction.review_answers": {
    strategy: "function",
    note: "append-only; removed by security.erase_learner_review_answers",
  },
  "interaction.review_items": owned("review items of the learner; deleted before threads"),
  "interaction.challenges": owned("challenge tracks of the learner; deleted before threads"),
  "interaction.slow_layers": owned(
    "slow-layer drawing code of the learner; deleted before threads",
  ),
  "interaction.sessions": owned("sessions of the learner; deleted after events and moments"),
  "interaction.thread_summaries": owned("thread summaries of the learner; deleted before threads"),
  "interaction.threads": owned(
    "threads of the learner; deleted after events, moments and graph nodes",
  ),
  "interaction.tool_executions": derived("removed with the account's sessions"),
  "knowledge.contract_scope": {
    strategy: "cascade",
    note: "removed with its learning contract",
    parent: "learner.learning_contracts",
  },
  "knowledge.knowledge_edges": {
    strategy: "nulled",
    note: "curated edges survive with source_span_id cleared; edges touching account-created nodes are removed",
  },
  "knowledge.knowledge_nodes": {
    strategy: "owned",
    note: "created_by = account; curated rows (created_by NULL) are shared knowledge and survive",
  },
  "knowledge.learning_objectives": derived(
    "curated objectives survive; objectives of account-created nodes are removed",
  ),
  "knowledge.node_sources": derived("removed with the account's documents or created nodes"),
  "knowledge.prereq_closure": {
    strategy: "cascade",
    note: "removed with its knowledge node",
    parent: "knowledge.knowledge_nodes",
  },
  "knowledge.section_objective_links": derived("links from the account's documents are removed"),
  "knowledge.source_documents": owned("source documents uploaded by the account"),
  "knowledge.source_spans": derived("removed with the account's documents"),
  "learner.assessment_evidence": owned(
    "assessment evidence of the learner; deleted before events and moments",
  ),
  "learner.coverage_ledger": owned(
    "coverage ledger of the learner; deleted before source documents",
  ),
  "learner.coverage_marks": owned(
    "coverage marks of the learner; deleted before events and threads",
  ),
  "learner.learners": owned("learner profile; deleted after every learner-scoped row"),
  "learner.learning_attempts": owned("learning attempts of the learner; deleted before activities"),
  "learner.learning_contracts": owned(
    "learning contracts of the learner; deleted after sessions and threads",
  ),
  "learner.mastery_migration_orphans": owned("mastery migration orphans of the learner"),
  "learner.thread_curriculum_versions": owned(
    "curriculum versions pinned by the learner's threads",
  ),
  "materials.chunks": owned(
    "passages of the account's study materials; also removed with their document by cascade",
  ),
  "materials.documents": owned(
    "study materials of the account; blob keys are returned by eraseOwner and deleted after commit",
  ),
  "project.artifact_versions": {
    strategy: "function",
    note: "append-only; removed by security.erase_user_project_append_only",
  },
  "project.artifacts": derived("removed with the account's projects"),
  "project.claims": derived("removed with the account's projects"),
  "project.deliverables": derived("removed with the account's projects"),
  "project.experiments": derived("removed with the account's projects"),
  "project.graph_edges": derived("removed with the account's projects"),
  "project.graph_nodes": owned(
    "project graph nodes of the learner; deleted after project children",
  ),
  "project.objections": derived("removed with the account's projects"),
  "project.projects": owned("projects owned by the account"),
  "project.protocol_snapshots": {
    strategy: "function",
    note: "append-only; removed by security.erase_user_project_append_only",
  },
  "security.companion_devices": owned("companion devices of the account"),
  "security.consent_events": owned(
    "consent history (product decision: accountability retention, flagged)",
  ),
  "security.consents": owned("current consents of the learner"),
  "security.data_exports": owned("export jobs; blob keys are returned and deleted after commit"),
  "security.erasures": {
    strategy: "tombstone",
    note: "audit row; user and target identifiers cleared at completion",
  },
  "security.permissions": owned("permissions granted by the account; deleted before projects"),
  "security.provider_credentials": owned("provider credentials of the account"),
  "security.rate_limit_buckets": {
    strategy: "unlinked",
    note: "keys are HMAC digests of the logical key; idle buckets are pruned by the retention job",
  },
};
