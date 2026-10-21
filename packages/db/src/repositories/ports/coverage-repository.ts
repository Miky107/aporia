import type { CoverageMarkSummary } from "@aporia/graph";

// Coverage marks for one thread (ADR-036 decision 6, SPEC-07), summarised per concept and mark. Read-only: rows are
// written by the event appender in the same transaction as the event, so a replayed event cannot add a second mark.
export interface CoverageRepository {
  listForThread(learnerId: string, threadId: string): Promise<CoverageMarkSummary[]>;
}
